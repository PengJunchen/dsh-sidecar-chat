import type { Context } from '@deepseek-ai/cordis';
import type {} from '@deepseek-ai/dsh-agent';
import type {} from '@deepseek-ai/dsh-tools';
import type {} from '@deepseek-ai/dsh-system-prompt';
import { isScopedSidecar, linkedMainId } from './session-scope.ts';

export const inject = ['agents', 'tools', 'systemPrompt'];

const relatedEventTools = new Set(['session_event_read', 'session_event_search']);
const broadHistoryTools = new Set(['session_search', 'list_session', 'session_trace', 'session_event_trace']);
const unrelated = 'Use this side chat or its linked main chat. For another chat, ask the user to select it with @.';

export function apply(ctx: Context): void {
  ctx.on('agent/created', ({ agent }) => {
    const side = agent.id;
    if (!isScopedSidecar(side)) return;
    const parent = linkedMainId(side);
    agent.ctx.tools.guard(execution => {
      if (broadHistoryTools.has(execution.name)) return unrelated;
      if (!relatedEventTools.has(execution.name)) return undefined;
      const args = execution.arguments as { session_id?: unknown } | null | undefined;
      const target = args?.session_id;
      return target === undefined || target === side || target === parent ? undefined : unrelated;
    });
    agent.ctx.systemPrompt.section({
      name: 'sidecar:session-scope',
      order: 3000,
      text: 'For conversation history, use this side chat or its linked main chat'
        + (parent ? ' (session_id: ' + parent + ')' : '') + '. '
        + 'For an unrelated conversation, ask the user to select it with @. '
        + 'Ordinary tools follow the active Harness profile and its permissions.',
    });
  });
}
