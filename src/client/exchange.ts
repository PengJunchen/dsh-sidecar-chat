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

/** Select the newest completed turn from the known event window. Only user text
 * and the most recent settled assistant text are transferable. */
export function latestExchange(entries: readonly SessionEventLikeEntry[]) {
  for (let end = entries.length - 1; end >= 0; end--) {
    const tail = entries[end];
    if (tail.type !== 'event' || tail.event.type !== 'turn/end'
        || tail.event.data.reason.kind !== 'completed') continue;
    let question = '';
    let answer = '';
    for (let index = end - 1; index >= 0; index--) {
      const entry = entries[index];
      if (entry.type !== 'event') continue;
      const event = entry.event;
      if (event.type === 'turn/end') break;
      if (event.type === 'turn/start') return { question, answer };
      if (event.type === 'assistant/message' && !answer && !event.data.interrupted) {
        answer = textOf(event.data.message.content);
      }
      if (event.type === 'user/message' && !question && event.data.source.kind === 'user') {
        question = textOf(event.data.content);
      }
    }
    return undefined;
  }
  return undefined;
}
