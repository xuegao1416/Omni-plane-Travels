import type { PlayerCommandResult } from '../core/playerCommands';
import type { ReactNode } from 'react';
import type { VariableManager } from './variableManager';
import type { WorldBookManager } from '../worldbook/index';
import type { GameSave } from '../storage/db';
import type { PipelineStatus, PipelineTaskId } from './pipelineTypes';
import type { WorldDef } from '../data/worlds-schema';
import type { GameState } from '../schema/variables';
import type { CombatCheckpointRestore } from '../gameplay/combatV2';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** 完整 API 响应（唯一存储源）。用户消息则为用户输入文本。 */
  rawText: string;
  /** 摘要（可选，用于老消息压缩，很短） */
  summary?: string;
  round: number;
  timestamp: number;
  streaming?: boolean;
  snapshot?: unknown;
  snapshotTime?: number;
  memoryCheckpointId?: string;
  /** 成功正文实际用到的世界书条目与计时，不含世界书正文。 */
  worldBook?: import('../worldbook/worldInfoEngine').WorldBookTurnRecord;
  /** 世界演化引擎快照 ID */
  simulationSnapshotId?: string;
  /** Only unfinished accepted work; restored with its owning save, never global sessionStorage. */
  turnRecovery?: import('./turnRecovery').TurnRecovery;
  /**
   * 消息序号（单调递增，用于增量存档）
   * 在消息创建时由引擎分配，确保存档时 seq 对齐
   */
  seq?: number;
}

export interface SendMessageOutcome {
  success: boolean;
  /** Normalized narrative actually written to the assistant message. */
  content?: string;
  error?: string;
}

export interface SendMessageOptions {
  /** Internal continuation text is sent to the model without a visible user bubble. */
  displayUserMessage?: boolean;
  /** Combat-owned state is restored after variable extraction/normal narration stages. */
  combatContinuation?: { protectedState: GameState; fallbackText?: string };
  /** The input has entered the current turn; generation can still fail later. */
  onAccepted?: () => void;
  onComplete?: (outcome: SendMessageOutcome) => void;
}

export interface GameEngine {
  sendMessage: (userText: string, options?: SendMessageOptions) => Promise<void>;
  cancel: () => void;
  cancelAndWait: () => Promise<void>;
  readonly isReadOnly: boolean;
  /** Accept a synchronous player result and refresh its complete rollback checkpoint. */
  commitPlayerState: (state: GameState) => boolean;
  /**
   * 界面发起的玩法命令（如 resources.craft、economy.sell、dice.roll）：先查旅程是否可操作，
   * 再交给玩法宿主结算，成功后一次性提交并刷新最新检查点；失败时不改状态。
   */
  dispatch: (command: string, args?: Record<string, unknown>, label?: string) => PlayerCommandResult;
  preparePlayerStateJSON: (json: string) => GameState | null;
  prepareSaveCapture: () => void;
  isGenerating: boolean;
  messages: ChatMessage[];
  variableManager: VariableManager;
  worldBook: WorldBookManager | null;
  pipelineStatus: PipelineStatus | null;
  deleteSingleMessage: (id: string) => void;
  editMessage: (id: string, content: string) => void;
  resendFromMessage: (id: string) => Promise<void>;
  resendFromAssistantMessage: (id: string) => Promise<void>;
  rollbackToSnapshot: (msgIndex: number) => void;
  loadSave: (save: GameSave) => void;
  restoreCombatCheckpoint: (restore: CombatCheckpointRestore, saveId?: string) => void;
  reset: (worldDef?: WorldDef) => void;
  addMessage: (msg: ChatMessage) => void;
  retryPipeline: () => Promise<void>;
  retrySingleStage: (taskId: PipelineTaskId) => Promise<void>;
  DialogUI: ReactNode;
}
