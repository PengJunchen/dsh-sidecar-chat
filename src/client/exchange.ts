import type { SessionEventLikeEntry } from '@deepseek-ai/dsh-api-session-controller/client';

const maxExcerpt = 4000;

function textOf(content: readonly { type: string; text?: string }[]): string {
  let result = '';
  for (const part of content) {
    if (part.type !== 'text' || !part.text) continue;
    result += (result ? '\n' : '') + part.text.slice(0, maxExcerpt + 1 - result.length);
    if (result.length > maxExcerpt) break;
  }
  return result.trim();
}

/** Read visible text from the latest settled exchange. A paged window can
 * contain the answer and end marker without the opening event. */
type SessionEvent = Extract<SessionEventLikeEntry, { type: 'event' }>['event'];

export function latestExchange(entries: readonly SessionEventLikeEntry[], { allowQuestion = false } = {}) {
  return latestTextExchange(entries.length, index => {
    const entry = entries[index];
    return entry.type === 'event' ? entry.event : undefined;
  }, allowQuestion);
}

export function latestTextExchange(
  length: number, eventAt: (index: number) => SessionEvent | undefined, allowQuestion: boolean,
) {
  let turn: number | undefined;
  let settled = false;
  let question = '';
  let answer = '';
  let lastQuestion = '';

  for (let index = length - 1; index >= 0; index--) {
    const event = eventAt(index);
    if (!event) continue;
    if (event.type === 'user/message' && event.data.source.kind === 'user') {
      const visible = textOf(event.data.content);
      if (!lastQuestion) lastQuestion = visible;
      if (settled && !question) question = visible;
      continue;
    }
    if (event.type === 'turn/end') {
      if (answer) break;
      question = '';
      turn = event.data.turn;
      settled = event.data.reason.kind === 'completed' || event.data.reason.kind === 'max-tokens';
    } else if (event.type === 'turn/start' && settled) {
      if (answer) break;
      settled = false;
      question = '';
    } else if (event.type === 'assistant/message' && settled && !answer && !event.data.interrupted
        && (turn === undefined || event.data.turn === turn)) {
      answer = textOf(event.data.message.content);
    }
  }
  if (answer) return { question, answer };
  if (allowQuestion && lastQuestion) return { question: lastQuestion, answer: '' };
  return undefined;
}
