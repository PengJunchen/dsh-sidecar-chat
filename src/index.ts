import type { Context } from '@deepseek-ai/cordis';
import type {} from '@deepseek-ai/dsh-agent';
import type {} from '@deepseek-ai/dsh-tools';
import type {} from '@deepseek-ai/dsh-system-prompt';
import { isScopedSidecar } from './session-scope.ts';

export const inject = ['agents', 'tools', 'systemPrompt'];

export function apply(ctx: Context): void {
  // An empty allowlist also excludes tools added globally after the side
  // session opened. Apply it on restoration as well as fresh creation.
  ctx.on('agent/created', ({ agent }) => {
    if (!isScopedSidecar(agent.id)) return;
    agent.ctx.tools.restrict({ allow: [] });
    agent.ctx.systemPrompt.section({
      name: 'sidecar:session-scope',
      order: 3000,
      text: 'This is an isolated side chat. Use only this conversation and text or session references the user has explicitly provided. '
        + 'If the user wants information from another chat, ask them to select the specific session with @ in the composer. '
        + 'Use the side chat toolbar to quote the linked main conversation.',
    });
  });

  // Scoped tools can bypass a mask on inherited tools. The execution guard
  // denies those and also covers requests replayed with stale tool schemas.
  ctx.tools.guard(({ agent }) => isScopedSidecar(agent?.id)
    ? 'Side chats can use their own messages and references explicitly provided by the user.'
    : undefined);
}
