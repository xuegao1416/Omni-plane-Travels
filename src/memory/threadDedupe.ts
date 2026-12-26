import { sameMemoryVisibility } from './memoryVisibility';
import type { NarrativeArchiveCard, NarrativeThread } from './types';

/**
 * 叙事线程去重。
 *
 * 写入模型几乎每轮都会给同一条剧情线起一个新 id（thread_purge_x、thread_qingli_x……），
 * 而线程过去只按 id 匹配，于是每个副本都以 open 状态永久留在热态层：
 * 早已完成的线程（例如目标已被击杀的「清理门户」）会一直压在【热态线程】最前面。
 * 这里按标题把同一条线的当前副本收拢成一个版本，其余副本标记为 superseded。
 */

type CurrentAware = { conflictStatus?: string; validUntilRound?: number | null };

export function isCurrentMemory(value: CurrentAware): boolean {
  return value.conflictStatus !== 'superseded' && value.conflictStatus !== 'rejected' && value.validUntilRound == null;
}

export function threadTitleKey(title: unknown): string {
  return String(title ?? '').trim();
}

function threadRound(thread: NarrativeThread): number {
  const value = thread.validFromRound ?? thread.sourceEndIndex ?? thread.sourceStartIndex ?? 0;
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

/** 同标题副本中最新的一条：轮次优先，其次更新时间，最后是数组位置。 */
function latestThread(entries: Array<{ thread: NarrativeThread; index: number }>): { thread: NarrativeThread; index: number } | undefined {
  return [...entries].sort((a, b) =>
    threadRound(b.thread) - threadRound(a.thread)
    || (b.thread.updatedAt ?? 0) - (a.thread.updatedAt ?? 0)
    || b.index - a.index)[0];
}

function versionedId(list: readonly NarrativeThread[], id: string, round: number): string {
  const base = `${id}@${round}`;
  let candidate = base;
  let suffix = 2;
  while (list.some(item => item.id === candidate)) candidate = `${base}@${suffix++}`;
  return candidate;
}

function supersedeAt(list: NarrativeThread[], index: number, round: number): void {
  const thread = list[index];
  list[index] = {
    ...thread,
    id: versionedId(list, thread.id, round),
    conflictStatus: 'superseded',
    validUntilRound: round,
    updatedAt: Date.now(),
  };
}

/**
 * 写入前调用：选出 incoming 应该更新的那条当前线程（同 id 优先，否则同标题的最新副本），
 * 并把其余同标题的当前副本标记为 superseded。返回目标 id；没有可更新的线程时返回 undefined。
 */
export function resolveThreadUpsertTarget(list: NarrativeThread[], incoming: NarrativeThread, currentRound: number): string | undefined {
  const title = threadTitleKey(incoming.title);
  const candidates = list
    .map((thread, index) => ({ thread, index }))
    .filter(({ thread }) => isCurrentMemory(thread) && sameMemoryVisibility(thread, incoming));
  const byId = incoming.id ? candidates.find(({ thread }) => thread.id === incoming.id) : undefined;
  const sameTitle = title ? candidates.filter(({ thread }) => threadTitleKey(thread.title) === title) : [];
  const target = byId ?? latestThread(sameTitle);
  for (const copy of sameTitle) {
    if (copy.index !== target?.index) supersedeAt(list, copy.index, currentRound);
  }
  return target ? list[target.index].id : undefined;
}

/**
 * 读档 / 回滚时修复旧存档：
 * 1. 同标题的当前线程只保留最新一条；
 * 2. 已有「已解决线程归档」且归档轮次不早于该线程最后版本时，说明这条线后来已经解决，
 *    剩下的 open 副本只是没被模型复用 id 的旧拷贝，同样标记为 superseded。
 * 该函数是幂等的，返回新的数组，不修改入参。
 */
export function collapseDuplicateThreads(threads: NarrativeThread[], archiveCards: readonly NarrativeArchiveCard[] = []): NarrativeThread[] {
  const list = threads.map(thread => thread);
  // 同标题、同可见性分区的当前线程归为一组；不同知识分区即使同名也不能合并。
  const groups: Array<{ title: string; entries: Array<{ thread: NarrativeThread; index: number }> }> = [];
  list.forEach((thread, index) => {
    if (!thread || typeof thread !== 'object' || !isCurrentMemory(thread)) return;
    const title = threadTitleKey(thread.title);
    if (!title) return;
    const group = groups.find(item => item.title === title && sameMemoryVisibility(item.entries[0].thread, thread));
    if (group) group.entries.push({ thread, index });
    else groups.push({ title, entries: [{ thread, index }] });
  });

  for (const { entries } of groups) {
    if (entries.length < 2) continue;
    const latest = latestThread(entries)!;
    for (const entry of entries) {
      if (entry.index !== latest.index) supersedeAt(list, entry.index, threadRound(latest.thread));
    }
  }

  // createCheckpoint 只把 status=resolved 的线程转成 thread_archive_*，所以这类归档就是「已解决」的证据。
  const resolvedArchives = archiveCards.filter(card => card && typeof card === 'object'
    && String(card.id ?? '').startsWith('thread_archive_')
    && threadTitleKey(card.title)
    && Number.isFinite(Number(card.sourceEndIndex ?? card.sourceStartIndex)));
  list.forEach((thread, index) => {
    if (!thread || typeof thread !== 'object' || !isCurrentMemory(thread)) return;
    if (thread.status === 'resolved' || thread.status === 'failed') return;
    const title = threadTitleKey(thread.title);
    const resolvedAt = resolvedArchives
      .filter(card => threadTitleKey(card.title) === title && sameMemoryVisibility(card, thread))
      .reduce((latest, card) => Math.max(latest, Number(card.sourceEndIndex ?? card.sourceStartIndex)), -Infinity);
    if (Number.isFinite(resolvedAt) && resolvedAt >= threadRound(thread)) supersedeAt(list, index, resolvedAt);
  });
  return list;
}
