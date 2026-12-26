import type { PlayerProfile } from '../../storage/db';
import type { WorldTimelineDef } from '../../data/worlds-schema';
import type { CombatRiskMode } from '../../gameplay/protocols';
import type { SegmentDef } from './StepCharacterHistory';
import {
ShieldCheck,User,Users,ScrollText,
} from 'lucide-react';
import {
DIFFICULTY_LABELS,
DIFFICULTY_DESCRIPTIONS,
DIFFICULTY_POINT_DESCRIPTIONS,
computeCreationPool,
type CreationSpending,
} from '../../gameplay/creation/creationPoints';

interface StepConfirmProps {
  personalInfo: PlayerProfile;
  segmentDefs: SegmentDef[];
  segments: Record<string, string>;
  selectedWorldName?: string;
  selectedTimeline?: WorldTimelineDef;
  worldSummary?: string;
  portraitSource?: string;
  onStartGame: () => void;
  onPrev: () => void;
  showNavigation?: boolean;
  hasProfession?: boolean;
  hasProfessionTree?: boolean;
  hasCombat?: boolean;
  showDifficulty?: boolean;
  combatRiskMode?: CombatRiskMode;
  pointScale?: number;
  creationSpending?: CreationSpending;
}

export default function StepConfirm({
  personalInfo, segmentDefs, segments, selectedWorldName, selectedTimeline, worldSummary, portraitSource, onStartGame, onPrev, showNavigation = true, hasProfession = false, hasProfessionTree = hasProfession, hasCombat = false, showDifficulty = false, combatRiskMode = 'normal', pointScale = 1, creationSpending,
}: StepConfirmProps) {
  const npcCount = personalInfo.customNpcs.length;
  const skillCount = hasProfessionTree ? 0 : Object.keys(personalInfo.initialSkills).length;
  const itemCount = Object.keys(personalInfo.initialItems).length;
  const hasSegments = Object.values(segments).some(v => v.trim());
  const creationPool = computeCreationPool(combatRiskMode, pointScale);
  const spending = creationSpending ?? {
    pool: creationPool,
    talentSpent: 0,
    drawSpent: 0,
    statSpent: 0,
    totalSpent: 0,
    remaining: creationPool,
    ok: true,
  };

  return (
    <div className="confirm-layout">
      <div className="confirm-journey-strip">
        {portraitSource && <img src={portraitSource} alt="人物形象" className="confirm-portrait" />}
        <div className="confirm-journey-strip__copy">
          <span className="confirm-eyebrow">启程契约</span>
          <strong>{personalInfo.name || '未命名旅者'}</strong>
          <span>{selectedWorldName || '尚未选择世界'}</span>
          {worldSummary && <small>{worldSummary}</small>}
        </div>
      </div>
      {/* 左栏：角色 + NPC */}
      <div className="confirm-left">
        <div className="confirm-card">
          <div className="confirm-card-header">
            <User size={16} />
            <span>角色状态</span>
          </div>
          <div className="confirm-card-body">
            <ConfirmRow label="姓名" value={personalInfo.name} />
            <ConfirmRow label="性别" value={personalInfo.gender} />
            <ConfirmRow label="年龄" value={personalInfo.age} />
            <ConfirmRow label="视角" value={personalInfo.perspective} />
            <ConfirmRow label="职业" value={personalInfo.career} />
            {selectedTimeline && <ConfirmRow label="时间线" value={`${selectedTimeline.name}（${selectedTimeline.eraLabel}）`} ok />}
            {hasProfession && <ConfirmRow label="先天天赋" value={`${personalInfo.innateTalentIds?.length ?? 0}个`} ok />}
            {skillCount > 0 && <ConfirmRow label="初始技能" value={`${skillCount}个`} ok />}
            {itemCount > 0 && <ConfirmRow label="初始物品" value={`${itemCount}个`} ok />}
          </div>
        </div>

        {npcCount > 0 && (
          <div className="confirm-card">
            <div className="confirm-card-header">
              <Users size={16} />
              <span>自建NPC</span>
              <span className="confirm-count">{npcCount}</span>
            </div>
            <div className="confirm-card-body">
              {personalInfo.customNpcs.map(npc => (
                <div key={npc.id} className="confirm-npc-row">
                  <span style={{ color: 'var(--success)', flexShrink: 0 }}>✓</span>
                  <span style={{ fontWeight: '600' }}>{npc.name}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)' }}>
                    {[npc.gender, npc.age && `${npc.age}岁`, npc.relationshipType].filter(Boolean).join(' / ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 右栏：开局内容 */}
      <div className="confirm-right">
        {hasSegments ? (
          <div className="confirm-card" style={{ flex: 1 }}>
            <div className="confirm-card-header">
              <ScrollText size={16} />
              <span>开局内容预览</span>
            </div>
            <div className="confirm-card-body">
              {segmentDefs.map(def => {
                const content = segments[def.id]?.trim();
                if (!content) return null;
                return (
                  <div key={def.id} className="confirm-segment">
                    <div className="confirm-segment-title">
                      {def.icon} {def.title}
                    </div>
                    <div className="confirm-segment-content">
                      {content.length > 300 ? content.slice(0, 300) + '...' : content}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="confirm-card confirm-empty">
            <ScrollText size={32} style={{ color: 'var(--text-muted)', opacity: 0.3 }} />
            <p>不预写经历，直接开启旅程</p>
          </div>
        )}
        {showDifficulty && (
          <div className="confirm-card" aria-labelledby="combat-risk-title">
            <div className="confirm-card-header">
              <ShieldCheck size={16} />
              <span id="combat-risk-title">降临难度（第一步已定）</span>
            </div>
            <div className="confirm-card-body">
              <div className="confirm-risk-readonly">
                <strong>{DIFFICULTY_LABELS[combatRiskMode]}</strong>
                <small>{hasCombat ? DIFFICULTY_DESCRIPTIONS[combatRiskMode] : DIFFICULTY_POINT_DESCRIPTIONS[combatRiskMode]}</small>
              </div>
            </div>
          </div>
        )}
        {showDifficulty && <div className="confirm-card confirm-creation-pool-card">
          <div className="confirm-card-header">
            <ShieldCheck size={16} />
            <span>降临点数</span>
          </div>
          <div className="confirm-card-body">
            <div className="confirm-creation-pool">
              <div className="confirm-creation-pool__total">
                <strong>{spending.pool}</strong>
                <small>点数池总量 · 世界系数 {pointScale.toFixed(1)}</small>
              </div>
              <dl className="confirm-creation-spending">
                <div><dt>天赋直选</dt><dd>{spending.talentSpent}</dd></div>
                <div><dt>命运抽卡</dt><dd>{spending.drawSpent}</dd></div>
                <div><dt>属性分配</dt><dd>{spending.statSpent}</dd></div>
                <div className="is-remaining"><dt>剩余</dt><dd>{spending.remaining}</dd></div>
              </dl>
            </div>
          </div>
        </div>}
      </div>

      {/* 导航 */}
      {showNavigation && (
        <div className="confirm-nav">
          <button className="btn-secondary" onClick={onPrev} style={{ padding: '10px 24px' }}>← 上一步</button>
          <button className="btn-primary" onClick={onStartGame} style={{ padding: '10px 32px', fontSize: 'var(--font-size-lg)' }}>
            开始冒险 →
          </button>
        </div>
      )}
    </div>
  );
}

/** 确认行：标签 + 值 + 状态指示 */
function ConfirmRow({ label, value, ok }: { label: string; value?: string; ok?: boolean }) {
  const hasValue = value?.trim();
  return (
    <div className="confirm-row">
      <span style={{ color: hasValue || ok ? 'var(--success)' : 'var(--text-muted)', flexShrink: 0 }}>
        {hasValue || ok ? '✓' : '–'}
      </span>
      <span className="confirm-row-label">{label}</span>
      <span className="confirm-row-value" style={{ color: hasValue ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: hasValue ? '500' : '400' }}>
        {hasValue || '未设定'}
      </span>
    </div>
  );
}
