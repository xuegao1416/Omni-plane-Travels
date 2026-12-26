// 管线类型定义
// 执行顺序：正文 → 记忆写入 → 摘要保存 → 检索规划 → 上下文编译 → 变量提取
import { STORAGE_KEYS } from '@/config/storageKeys';

/** 管线任务 ID */
export type PipelineTaskId =
  | 'main'              // 正文生成
  | 'memory_write'      // 叙事记忆写入（热态对象提取）
  | 'memory_summary'    // 摘要保存（3类记忆）
  | 'memory_query_rewrite'    // 查询改写
  | 'memory_retrieve_plan'    // 检索规划（AI规划）
  | 'memory_multi_round'      // 多轮补充
  | 'memory_rerank'           // 精排
  | 'memory_retrieve_finalize' // 检索收尾（本地匹配 + 去重）
  | 'memory_compile'    // 上下文编译（组装注入文本）
  | 'memory_vector'     // 向量事实提取
  | 'variable'
  | 'settlement';       // 本地玩法、时间及模块回合收尾

/** 管线阶段状态 */
export type PipelineStageStatus = 'pending' | 'running' | 'success' | 'warning' | 'error' | 'skipped';

/** 管线阶段结果 */
export interface PipelineStageResult {
  status: PipelineStageStatus;
  label: string;
  attempts?: number;
  maxAttempts?: number;
  dataLength?: number;
  error?: string;
  skipped?: boolean;
  startTime?: number;
  endTime?: number;
  /** 附加数据（如记忆条数、命中数等） */
  extra?: Record<string, unknown>;
}

/** 管线状态（快照，用于 UI 渲染） */
export interface PipelineStatus {
  round: number;
  stages: Record<PipelineTaskId, PipelineStageResult>;
  startTime: number;
  endTime?: number;
}

/** 管线执行配置 */
export interface PipelineConfig {
  /** 执行顺序：二维数组，同层并行，层间串行 */
  executionOrder: PipelineTaskId[][];
  /** 变量系统是否启用 */
  variableEnabled: boolean;
  /** 变量提取延迟（毫秒） */
  variableDelayMs: number;
  /** 变量提取最大重试次数 */
  variableMaxRetries: number;
  /** 记忆系统是否启用 */
  memoryEnabled: boolean;
}

/**
 * 默认执行顺序
 * 1. memory_retrieve_plan — 发送前检索：关键词召回、可选的语义召回、AI 检索规划与编译，结果注入本轮正文
 * 2. main — 正文生成
 * 3. memory_write + memory_summary + memory_vector — 写入阶段（并行，都只依赖正文结果）
 * 4. variable — 变量提取
 *
 * 检索曾排在正文之后，结果要等到下一轮才用，又会被下一轮的发送前召回覆盖，
 * 等于每轮白跑查询改写、检索规划和精排三次调用。参考实现（异界转生录）同样是在发送前整理记忆。
 */
export const DEFAULT_EXECUTION_ORDER: PipelineTaskId[][] = [
  ['memory_retrieve_plan'],
  ['main'],
  ['memory_write', 'memory_summary', 'memory_vector'],  // 写入阶段并行
  ['variable'],
];

/**
 * 已并入发送前检索的旧阶段。ID 保留下来，旧存档里的回合恢复记录仍能被读取；
 * 新回合里它们一开始就是「已跳过」，管线监控也不再显示。
 */
export const RETIRED_STAGES: readonly PipelineTaskId[] = [
  'memory_query_rewrite',
  'memory_multi_round',
  'memory_rerank',
  'memory_retrieve_finalize',
  'memory_compile',
];

/** 只为当轮正文服务的阶段：正文已经生成后补交回合时不再重跑它们，它们失败也不需要补交。 */
export function preMainStages(order: readonly PipelineTaskId[][]): Set<PipelineTaskId> {
  const mainIndex = order.findIndex(step => step.includes('main'));
  const stages = new Set<PipelineTaskId>(mainIndex > 0 ? order.slice(0, mainIndex).flat() : []);
  // 旧版回合恢复记录里检索规划还排在正文之后；它现在同样只为当轮正文准备记忆。
  stages.add('memory_retrieve_plan');
  return stages;
}

/** 阶段标签 */
export const STAGE_LABELS: Record<PipelineTaskId, string> = {
  main: '正文生成',
  memory_write: '记忆写入',
  memory_summary: '摘要保存',
  memory_query_rewrite: '查询改写',
  memory_retrieve_plan: '发送前检索',
  memory_multi_round: '多轮补充',
  memory_rerank: '精排',
  memory_retrieve_finalize: '检索收尾',
  memory_compile: '上下文编译',
  memory_vector: '向量提取',
  variable: '变量提取',
  settlement: '玩法结算',
};

/** 创建默认管线状态 */
export function createPipelineStatus(round: number): PipelineStatus {
  return {
    round,
    stages: {
      main: { status: 'pending', label: STAGE_LABELS.main },
      memory_write: { status: 'pending', label: STAGE_LABELS.memory_write },
      memory_summary: { status: 'pending', label: STAGE_LABELS.memory_summary },
      memory_vector: { status: 'pending', label: STAGE_LABELS.memory_vector },
      memory_retrieve_plan: { status: 'pending', label: STAGE_LABELS.memory_retrieve_plan },
      // 已并入发送前检索的旧阶段（见 RETIRED_STAGES），新回合不会再执行。
      memory_query_rewrite: { status: 'skipped', skipped: true, label: STAGE_LABELS.memory_query_rewrite },
      memory_multi_round: { status: 'skipped', skipped: true, label: STAGE_LABELS.memory_multi_round },
      memory_rerank: { status: 'skipped', skipped: true, label: STAGE_LABELS.memory_rerank },
      memory_retrieve_finalize: { status: 'skipped', skipped: true, label: STAGE_LABELS.memory_retrieve_finalize },
      memory_compile: { status: 'skipped', skipped: true, label: STAGE_LABELS.memory_compile },
      variable: { status: 'pending', label: STAGE_LABELS.variable },
      settlement: { status: 'pending', label: STAGE_LABELS.settlement },
    },
    startTime: Date.now(),
  };
}

/** 从 localStorage 读取管线配置 */
export function loadPipelineConfig(): PipelineConfig {
  let variableEnabled = true;
  let variableDelayMs = 1000;
  let variableMaxRetries = 3;
  let memoryEnabled = true;

  try { variableEnabled = localStorage.getItem(STORAGE_KEYS.PIPELINE_VARIABLE_ENABLED) !== 'false'; } catch { console.warn('[PipelineConfig] 读取 variable_enabled 失败'); }
  try {
    const sec = Math.max(0, Math.min(10, parseFloat(localStorage.getItem(STORAGE_KEYS.PIPELINE_VARIABLE_DELAY) || '1') || 1));
    variableDelayMs = sec * 1000;
  } catch { console.warn('[PipelineConfig] 读取 variable_delay 失败'); }
  try { variableMaxRetries = Math.max(0, Math.min(5, parseInt(localStorage.getItem(STORAGE_KEYS.PIPELINE_VARIABLE_RETRIES) || '3') || 3)); } catch { console.warn('[PipelineConfig] 读取 variable_retries 失败'); }
  try { memoryEnabled = localStorage.getItem(STORAGE_KEYS.PIPELINE_MEMORY_ENABLED) !== 'false'; } catch { console.warn('[PipelineConfig] 读取 memory_enabled 失败'); }

  return {
    executionOrder: DEFAULT_EXECUTION_ORDER,
    variableEnabled,
    variableDelayMs,
    variableMaxRetries,
    memoryEnabled,
  };
}
