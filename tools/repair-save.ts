/**
 * 修复旧版本留在存档里的数据问题，生成一份可以重新导入的新存档（原存档不动；导入时 App 会分配新 ID）。
 *
 * 用法：
 *   bun tools/repair-save.ts <输入存档 .save.zip 或 .json> <输出 .save.zip> [--eras "9:绍圣"] [--text-clock-until 96]
 *
 *   --eras              解析旧快照里「绍圣 1年」这类年号纪年用的年号更替表（格式同世界编辑器的「年号更替」）。
 *                       只用来读旧时间，不写进存档里的世界；要让界面显示新年号，请在世界编辑器里填同样的内容。
 *   --text-clock-until  这一轮及之前的时钟按快照里的「当前时间」文字重算（导入的旧回合时钟读数与文字不一致时用）；
 *                       默认取导入回合（消息 ID 含 -mod-）的最后一轮。之后的回合用当前规则按正文与回执重放。
 *
 * 修复内容：
 *   1. 世界时钟：导入回合按「当前时间」文字重算；实玩回合用当前的推进规则重放，正文以外推进的时间原样保留。
 *   2. 人物事迹：旧版本整份重写人物档案时会丢掉历史事迹，这里按快照顺序把丢掉的事迹并回去。
 *   3. 在场人物：最近三轮正文都没出现的「在场」人物改为「离场」（同伴等重要人物不动）。
 *   4. 小数误差：25792.800000000003 这类浮点误差保留 6 位小数。
 *   5. 记忆：从回滚检查点里找回被热态上限直接删掉的事件，转为归档卡；导入回合里早已丢失的事件按导入时的回合摘要重建。
 *   6. 记忆检查点：按当前读档逻辑压缩成账本位置，收拢重复的叙事线。
 */
// 记忆仓库初始化时会读写 localStorage；脚本运行在 Bun 里，先装上内存实现。
import '../scripts/test-localStorage-shim';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { decodeSaveFile, encodeSaveFile } from '../src/storage/saveFileCodec';
import {
  advanceWorldClockForTurn, formatWorldClock, getTimeSystemFromWorld, normalizeTimeSystemConfig, normalizeWorldClockState,
  parseEraChangesText, reconcileEditedWorldClock, resolveTurnTimeAdvance, type WorldClockState,
} from '../src/time/worldClock';
import { extractContentForPrompt } from '../src/engine/responseExtractor';
import { demoteAbsentNpcs, isNpcNamed, normalizeNpcChronicles, npcActivitySignatures } from '../src/utils/npcHelpers';
import { archiveEventCard } from '../src/memory/eventRetention';
import { isCurrentMemory } from '../src/memory/threadDedupe';
import { useMemoryStore } from '../src/memory/memoryStore';
import type { NarrativeArchiveCard, NarrativeCheckpoint, NarrativeEventCard } from '../src/memory/types';

type Json = Record<string, any>;

function usage(): never {
  console.error('用法：bun tools/repair-save.ts <输入存档> <输出 .save.zip> [--eras "9:绍圣"] [--text-clock-until 96]');
  process.exit(1);
}

const args = process.argv.slice(2);
const positional: string[] = [];
const options = new Map<string, string>();
for (let index = 0; index < args.length; index++) {
  if (args[index].startsWith('--')) {
    if (args[index + 1] === undefined) usage();
    options.set(args[index], args[++index]);
  } else positional.push(args[index]);
}
const [inputPath, outputPath] = positional;
if (!inputPath || !outputPath) usage();

const doc = await decodeSaveFile(new Blob([readFileSync(inputPath)])) as Json;
if (doc?.type !== 'omni-plane-travels-save' || !doc.save?.gameState || !Array.isArray(doc.save.messages)) throw new Error('不是 App 导出的存档');
const save = doc.save as Json;
const world = save.customWorld ?? (await import('../src/data/worldLoader')).findWorldDef(save.worldId);
const config = getTimeSystemFromWorld(world);
const parseConfig = normalizeTimeSystemConfig({ ...config, eras: [...(config.eras ?? []), ...parseEraChangesText(options.get('--eras') ?? '')] });
const messages = save.messages as Json[];
const turns = messages.filter(message => message.role === 'assistant' && message.snapshot && typeof message.snapshot === 'object');
const finalState = save.gameState as Json;
const report: string[] = [];

// ─── 1. 世界时钟 ───────────────────────────────────────────

const importedRounds = turns.filter(message => /-mod-\d+$/.test(String(message.id))).map(message => Number(message.round));
const textClockUntil = options.has('--text-clock-until') ? Number(options.get('--text-clock-until')) : Math.max(-1, ...importedRounds);
if (!Number.isFinite(textClockUntil)) usage();

function userTextBefore(message: Json): string {
  const index = messages.indexOf(message);
  for (let cursor = index - 1; cursor >= 0; cursor--) if (messages[cursor].role === 'user') return String(messages[cursor].rawText ?? '');
  return '';
}

let clock: WorldClockState | null = null;
let previousOldElapsed: number | null = null;
let replayed = 0, stalledBefore = 0, stalledAfter = 0;
const oldFinalElapsed = normalizeWorldClockState(finalState.世界?.时间系统?.时钟, config).elapsedMinutes;
for (const message of turns) {
  const time = message.snapshot.世界?.时间系统;
  if (!time) continue;
  const old = normalizeWorldClockState(time.时钟, config);
  const oldDelta = previousOldElapsed == null ? 0 : old.elapsedMinutes - previousOldElapsed;
  previousOldElapsed = old.elapsedMinutes;
  const ownAdvance = old.recentAdvance && old.recentAdvance.round === message.round ? old.recentAdvance.minutes : 0;
  let next: WorldClockState;
  if (message.round <= textClockUntil) {
    const text = String(time.当前时间 ?? '');
    const parsed = reconcileEditedWorldClock({ schemaVersion: 2, elapsedMinutes: 0 }, parseConfig, text);
    if (!/\d/.test(text) || (clock && parsed.elapsedMinutes < clock.elapsedMinutes)) {
      throw new Error(`第 ${message.round} 轮的「当前时间」无法按时间顺序解析：${text}（年号不对时用 --eras 指定）`);
    }
    const minutes = clock ? parsed.elapsedMinutes - clock.elapsedMinutes : 0;
    next = { ...old, elapsedMinutes: parsed.elapsedMinutes };
    if (old.recentAdvance && old.recentAdvance.round === message.round) next.recentAdvance = { ...old.recentAdvance, minutes };
  } else {
    if (!clock) throw new Error('实玩回合之前没有可用的起点时钟');
    replayed++;
    if (oldDelta === 0) stalledBefore++;
    const suggestion = resolveTurnTimeAdvance({
      rawResponse: String(message.rawText ?? ''),
      narrativeText: extractContentForPrompt(String(message.rawText ?? '')),
      userText: userTextBefore(message),
      clock,
      config,
    });
    next = suggestion && suggestion.minutes > 0
      ? advanceWorldClockForTurn(clock, config, suggestion.minutes, {
        reason: suggestion.reason,
        source: suggestion.source === 'player-explicit' ? 'local-estimate' : suggestion.source,
        turnId: String(message.id),
        round: Number(message.round),
      })
      : { ...clock };
    if (next.elapsedMinutes === clock.elapsedMinutes) stalledAfter++;
    // 玩法行动、手动校正等正文以外推进的时间原样保留。
    const extra = oldDelta - ownAdvance;
    if (extra > 0) next = { ...next, elapsedMinutes: next.elapsedMinutes + extra };
  }
  time.时钟 = next;
  time.当前时间 = formatWorldClock(next, config);
  clock = next;
}
if (clock) {
  const lastOldElapsed = previousOldElapsed ?? oldFinalElapsed;
  const finalClock = { ...clock, elapsedMinutes: clock.elapsedMinutes + Math.max(0, oldFinalElapsed - lastOldElapsed) };
  finalState.世界.时间系统.时钟 = finalClock;
  finalState.世界.时间系统.当前时间 = formatWorldClock(finalClock, config);
  report.push(`时钟：前 ${textClockUntil + 1} 轮按「当前时间」文字重算，${replayed} 个实玩回合按当前规则重放`
    + `（原来 ${stalledBefore} 轮时钟没动，现在 ${stalledAfter} 轮）。`);
  report.push(`  当前时间：${formatWorldClock(normalizeWorldClockState({ elapsedMinutes: oldFinalElapsed }, config), config)} → ${finalState.世界.时间系统.当前时间}`
    + `（按年号表显示为 ${formatWorldClock(finalClock, parseConfig)}）`);
}

// ─── 2. 人物事迹 ───────────────────────────────────────────

const deedsSoFar = new Map<string, string[]>();
const restoredDeeds = new Map<string, Set<string>>();
function unionDeeds(npcs: Json | undefined, record: boolean) {
  for (const [id, npc] of Object.entries(npcs ?? {})) {
    if (!npc || typeof npc !== 'object') continue;
    const current = normalizeNpcChronicles(npc.人物事迹);
    const known = deedsSoFar.get(id) ?? [];
    const merged = [...known, ...current.filter(deed => !known.includes(deed))];
    if (merged.length !== current.length) {
      npc.人物事迹 = merged;
      if (record) for (const deed of merged) if (!current.includes(deed)) {
        const set = restoredDeeds.get(id) ?? new Set<string>();
        set.add(deed);
        restoredDeeds.set(id, set);
      }
    }
    deedsSoFar.set(id, merged);
  }
}
for (const message of turns) unionDeeds(message.snapshot.人物档案, false);
unionDeeds(finalState.人物档案, true);
report.push(`人物事迹：${restoredDeeds.size} 个人物找回了被整份重写丢掉的事迹。`);
for (const [id, deeds] of restoredDeeds) report.push(`  ${id}：找回 ${deeds.size} 条（现共 ${normalizeNpcChronicles(finalState.人物档案[id].人物事迹).length} 条）`);

// ─── 3. 在场人物 ───────────────────────────────────────────

// 与回合结算相同：看最后一轮之前三次回复后的人物档案有没有变化、最近三轮正文有没有写到名字。
const recentNarratives = turns.slice(-3).map(message => extractContentForPrompt(String(message.rawText ?? '')));
const previousSignatures = turns.slice(-4, -1).map(message => npcActivitySignatures(message.snapshot));
const demoted = demoteAbsentNpcs(finalState as any, recentNarratives, previousSignatures);
if (turns.length > 0) demoteAbsentNpcs(turns[turns.length - 1].snapshot, recentNarratives, previousSignatures);
report.push(`在场人物：${demoted.length ? demoted.join('、') : '无'} 连续三次回复没有动静，改为离场。`);

// ─── 4. 浮点误差 ───────────────────────────────────────────

let roundedNumbers = 0;
function roundFloatNoise(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value as Json)) {
    if (typeof child === 'number' && !Number.isInteger(child)) {
      const rounded = Math.round(child * 1e6) / 1e6;
      if (rounded !== child && Math.abs(rounded - child) < 1e-9) { (value as Json)[key] = rounded; roundedNumbers++; }
    } else if (child && typeof child === 'object') roundFloatNoise(child);
  }
}
roundFloatNoise(finalState);
for (const message of turns) roundFloatNoise(message.snapshot);
report.push(`浮点误差：修正 ${roundedNumbers} 处（例如 ${finalState.玩家?.货币资源?.主货币?.数量 ?? '—'}）。`);

// ─── 5. 记忆事件 ───────────────────────────────────────────

const runtime = save.memoryRuntime as Json | undefined;
if (runtime && typeof runtime === 'object') {
  const hot: NarrativeEventCard[] = Array.isArray(runtime.eventCards) ? runtime.eventCards : [];
  const archive: NarrativeArchiveCard[] = Array.isArray(runtime.archiveCards) ? runtime.archiveCards : [];
  const checkpoints: NarrativeCheckpoint[] = (Array.isArray(runtime.checkpoints) ? runtime.checkpoints as NarrativeCheckpoint[] : [])
    .slice().sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const knownIds = new Set([...hot.map(card => card.id), ...archive.map(card => String(card.id).replace(/^event_archive_/, ''))]);
  const knownTitles = new Set([...hot, ...archive].map(card => card.title));

  // 5a. 回滚检查点里还留着、但已被旧版本的热态上限删掉的事件（取最后一次出现时的版本）。
  const lastSeen = new Map<string, { card: NarrativeEventCard; index: number }>();
  checkpoints.forEach((checkpoint, index) => {
    for (const card of (checkpoint.snapshot?.eventCards ?? []) as NarrativeEventCard[]) lastSeen.set(card.id, { card, index });
  });
  const restored: Array<{ card: NarrativeArchiveCard; evictedAt: number }> = [];
  for (const { card, index } of lastSeen.values()) {
    if (knownIds.has(card.id) || knownTitles.has(card.title) || !isCurrentMemory(card)) continue;
    const evictedAt = checkpoints[index + 1]?.createdAt ?? checkpoints[index].createdAt ?? Date.now();
    restored.push({ card: archiveEventCard(card, evictedAt), evictedAt });
    knownIds.add(card.id);
    knownTitles.add(card.title);
  }

  // 5b. 导入回合的事件卡与该回合时钟回执用的是同一段摘要；在第一个检查点之前就被删掉的那些按摘要重建。
  const importedCards = [...hot, ...[...lastSeen.values()].map(entry => entry.card)].filter(card => /^event_mod_\d+$/.test(card.id));
  const advanceByRound = new Map<number, { reason: string; snapshot: Json }>();
  for (const message of turns) {
    const advance = message.snapshot.世界?.时间系统?.时钟?.recentAdvance;
    if (message.round >= 1 && message.round <= textClockUntil && advance?.round === message.round && advance.reason) {
      advanceByRound.set(Number(message.round), { reason: String(advance.reason), snapshot: message.snapshot });
    }
  }
  const sameSource = importedCards.length > 0 && importedCards.every(card => advanceByRound.get(Number(card.id.slice('event_mod_'.length)))?.reason === card.summary);
  const rebuilt: NarrativeArchiveCard[] = [];
  if (sameSource) {
    const refCounts = new Map<string, number>();
    for (const card of importedCards) for (const ref of card.entityRefs ?? []) refCounts.set(ref, (refCounts.get(ref) ?? 0) + 1);
    const playerName = String(finalState.玩家?.姓名 ?? [...refCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '');
    const firstLiveCheckpoint = checkpoints[0]?.createdAt ?? Date.now();
    for (const [round, { reason, snapshot }] of advanceByRound) {
      const id = `event_mod_${round}`;
      if (knownIds.has(id)) continue;
      // 人物标签只用于检索关键词：全名，或「天山童姥」写作「童姥」这类后两三个字的称呼都算。
      const people = Object.entries(finalState.人物档案 ?? {}).filter(([npcId, npc]) => isNpcNamed(npcId, (npc as Json)?.姓名, reason)
        || [npcId, String((npc as Json)?.姓名 ?? '')].some(key => key.length >= 4 && /^[\u3400-\u9fff]+$/.test(key)
          && (reason.includes(key.slice(-2)) || reason.includes(key.slice(-3))))).map(([npcId]) => npcId);
      const location = String(snapshot.世界?.空间定位?.当前位置 ?? '').trim();
      const card = {
        id, title: reason.slice(0, 24), summary: reason, importance: 3, status: 'warm',
        entityRefs: [...new Set([playerName, ...people].filter(Boolean))], locationRefs: location ? [location] : [],
        validFromRound: round, validUntilRound: null, sourceType: 'plot_fact', layer: 'fact', confidence: 0.95, conflictStatus: 'none',
        createdAt: firstLiveCheckpoint - 1,
      } as unknown as NarrativeEventCard;
      rebuilt.push(archiveEventCard(card, firstLiveCheckpoint - 1));
      knownIds.add(id);
    }
  }

  const older = [...rebuilt, ...restored.sort((a, b) => a.evictedAt - b.evictedAt).map(entry => entry.card)];
  runtime.archiveCards = [...older, ...archive];
  // 回滚到较早的消息时也要能看到这些归档：每个检查点补上在它之前就已被删掉的事件。
  const evictedAt = new Map(restored.map(entry => [entry.card.id, entry.evictedAt]));
  for (const checkpoint of checkpoints) {
    const snapshot = checkpoint.snapshot as Json | undefined;
    if (!snapshot) continue;
    const present = new Set([...(snapshot.eventCards ?? []).map((card: Json) => `event_archive_${card.id}`), ...(snapshot.archiveCards ?? []).map((card: Json) => card.id)]);
    const missing = older.filter(card => !present.has(card.id) && (evictedAt.get(card.id) ?? 0) <= (checkpoint.createdAt ?? 0));
    if (missing.length) snapshot.archiveCards = [...missing, ...(snapshot.archiveCards ?? [])];
  }
  report.push(`记忆事件：从检查点找回 ${restored.length} 条被删掉的事件，按导入摘要重建 ${rebuilt.length} 条，归档卡 ${archive.length} → ${runtime.archiveCards.length} 条。`);

  // ─── 6. 记忆检查点与叙事线（与 App 读档时的处理相同） ───
  const beforeChars = JSON.stringify(runtime).length;
  // 重复的叙事线会被标成已取代而不是删除，所以数仍在进行、仍有效的那些。
  const openThreads = (threads: Json[] | undefined) => (threads ?? []).filter(thread => thread.status !== 'resolved' && isCurrentMemory(thread as any)).length;
  const beforeThreads = openThreads(runtime.activeThreads);
  const store = useMemoryStore.getState();
  store.fromJSON({ memoryRuntime: runtime, vectorMemory: save.vectorMemory, config: save.memoryConfig });
  const normalized = useMemoryStore.getState().toJSON().memoryRuntime as Json;
  save.memoryRuntime = normalized;
  const compacted = (normalized.checkpoints ?? []).filter((checkpoint: Json) => checkpoint.ledger).length;
  report.push(`记忆检查点：${compacted}/${(normalized.checkpoints ?? []).length} 个改存账本位置；进行中的叙事线 ${beforeThreads} → ${openThreads(normalized.activeThreads)} 条；`
    + `记忆数据 ${(beforeChars / 1e6).toFixed(1)}M → ${(JSON.stringify(normalized).length / 1e6).toFixed(1)}M 字符。`);
}

// ─── 写出 ─────────────────────────────────────────────────

save.name = `${String(save.name ?? '存档').replace(/·修复$/, '')}·修复`;
doc.exportedAt = Date.now();
const zip = await encodeSaveFile(new Blob([JSON.stringify(doc)], { type: 'application/json' }));
writeFileSync(outputPath, new Uint8Array(await zip.arrayBuffer()));
report.push(`输出：${outputPath}（${(statSync(inputPath).size / 1e6).toFixed(1)}MB → ${(statSync(outputPath).size / 1e6).toFixed(1)}MB）`);
console.log(report.join('\n'));
