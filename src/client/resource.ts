/** Ordinary Session references owned by Sidebar resource occurrences. */
import type { ISessions, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError, remoteErrorOf } from '@deepseek-ai/dsh-typert-protocol'

import { parseSidechatAddress } from './link.ts'
import { watchHandoff, type HandoffStatus } from './handoff.ts'
import { isScopedSidecar, linkedMainId, linkSidecarCommand } from '../session-scope.ts'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    communitySidecar: unknown
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface ResourceProtocolMap {
    'community-sidecar': SessionReference
  }
}

/**
 * Retain the child Session with its `conversation` facet while its resource is mounted, so the tab's Chat
 * folds the event window; releasing never cancels the Host Agent.
 * Acquisition failures and malformed addresses yield a failure frame.
 * @param sessions - ordinary Session reference owner.
 * @returns the resource provider.
 */
export function sidechatResourceProvider(
  sessions: Pick<ISessions, 'retain' | 'using'>, notify: (status: HandoffStatus) => void,
): ResourceProvider<'community-sidecar'> {
  return {
    protocol: 'community-sidecar',
    async *open(address, { signal }) {
      const link = parseSidechatAddress(address)
      if (!link?.parent) {
        yield { ok: false, error: new RemoteError('gateway/bad-request', `sidechat: invalid resource address "${address}"`, {}) }
        return
      }
      if (signal.aborted) return
      let reference: SessionReference
      try {
        reference = sessions.retain(link.child, { source: 'communitySidecar', facets: { conversation: true }, signal })
      } catch (error) {
        yield { ok: false, error: remoteErrorOf(error)
          ?? new RemoteError('gateway/internal', error instanceof Error ? error.message : String(error), {}) }
        return
      }
      let stopWatching: (() => void) | undefined
      try {
        if (linkedMainId(link.child) === link.parent) stopWatching = watchHandoff(sessions, reference, link, signal, notify)
        if (isScopedSidecar(link.child) && !linkedMainId(link.child)) {
          try {
            const { session } = await reference.ready
            if (signal.aborted) return
            await session.command('/' + linkSidecarCommand + ' ' + link.parent)
          } catch {
            // Keep the old transcript reachable even if the host cannot restore the automatic link.
          }
        }
        if (signal.aborted) return
        yield { ok: true, value: reference }
        await new Promise<void>((resolve) => {
          if (signal.aborted) resolve()
          else signal.addEventListener('abort', () => { resolve() }, { once: true })
        })
      } finally {
        stopWatching?.()
        reference.release()
      }
    },
  }
}
