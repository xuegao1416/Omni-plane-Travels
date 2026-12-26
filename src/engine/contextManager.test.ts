import { expect, test } from 'bun:test';
import { getContextWindowRounds, sanitizeForContext } from './contextManager';
import type { ChatMessage } from './types';

function turn(round: number, text = `第${round}轮正文`): ChatMessage[] {
  return [
    { id: `u${round}`, role: 'user', rawText: `第${round}轮输入`, round, timestamp: round },
    { id: `a${round}`, role: 'assistant', rawText: `<contenttext>${text}</contenttext>`, round, timestamp: round },
  ];
}

test('reports exactly the rounds whose narrative is sent as raw history', () => {
  const messages = Array.from({ length: 15 }, (_, index) => turn(index + 1)).flat();
  // 当前轮的占位消息不属于历史窗口。
  messages.push({ id: 'u16', role: 'user', rawText: '当前输入', round: 16, timestamp: 16 });

  const history = sanitizeForContext(messages, 16);
  expect(history).toHaveLength(20);
  expect(getContextWindowRounds(messages, 16)).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('rounds whose narrative is empty after sanitizing are not treated as already sent', () => {
  const messages = [...turn(1), ...turn(2, ''), ...turn(3)];
  expect(getContextWindowRounds(messages, 4)).toEqual([1, 3]);
});
