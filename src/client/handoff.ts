import type { ISessions, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client';
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller/types';
import { handoffLimit, handoffToolName } from '../handoff-contract.ts';
import type { SidechatLink } from './link.ts';

const requestId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
export type HandoffStatus = 'handoffAccepted' | 'handoffRejected' | 'handoffUnknown';

/** Relay only live results from this side tab through its authenticated Session client. */
export function watchHandoff(
  sessions: Pick<ISessions, 'using'>, reference: SessionReference, link: SidechatLink,
  signal: AbortSignal, notify: (status: HandoffStatus) => void,
) {
  const { parent } = link;
  const events = reference.binding.eventSource;
  const calls = new Set<string>();
  let revision = events.getSnapshot().revision;
  return events.subscribe(() => {
    const snapshot = events.getSnapshot();
    if (snapshot.revision === revision) return;
    revision = snapshot.revision;
    if (snapshot.change.kind !== 'append') return;
    for (const entry of snapshot.change.entries) {
      if (entry.type !== 'event') continue;
      const { event } = entry;
      if (event.type === 'turn/start' || event.type === 'turn/end') calls.clear();
      if (event.type === 'tool/call' && event.data.name === handoffToolName) {
        calls.add(event.data.callId);
      }
      if (event.type !== 'tool/result' || !calls.delete(event.data.message.toolCallId) || event.data.message.isError) continue;
      const meta = event.data.meta as { kind?: unknown; request?: { id?: unknown; text?: unknown; parent?: unknown } } | undefined;
      const request = meta?.kind === handoffToolName ? meta.request : undefined;
      if (!request || !parent || request.parent !== parent || typeof request.id !== 'string' || !requestId.test(request.id)
          || typeof request.text !== 'string' || !request.text.trim() || request.text.length > handoffLimit) continue;
      const id = request.id as SessionRequestId;
      const text = '[Side chat]\n' + request.text;
      void sessions.using(parent, { source: 'communitySidecar', signal }, target =>
        target.binding.session.prompt([{ type: 'text', text }], 'queue', signal, id),
      ).then(result => {
        if (!signal.aborted) notify(result.ok && result.value.accepted ? 'handoffAccepted' : 'handoffRejected');
      }, () => {
        if (!signal.aborted) notify('handoffUnknown');
      });
    }
  });
}
