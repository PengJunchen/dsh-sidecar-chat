/** Session branching adapted from DeepSeek Harness Side Chat. See NOTICE.md. */
import type { Context } from '@deepseek-ai/cordis';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import { sidechatAddress } from './resource.ts';

function createNoticeStore<T>(value: T) {
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(next: T) {
      if (Object.is(value, next)) return;
      value = next;
      for (const listener of listeners) listener();
    },
  };
}

type Failure = 'createFailed' | 'noTurn' | 'subagentSource' | 'draftFailed';

function forkUnavailable(error: unknown): boolean {
  return error instanceof Error && error.name === 'SessionForkError'
    && (error as Error & { rpcError?: { code: string } }).rpcError?.code === 'session/fork-unavailable';
}

/** Capture the owner before awaiting a fork and keep draft text in the new child. */
export class SidechatControl {
  readonly notice = createNoticeStore<{ serial: number; key: Failure } | null>(null);
  private serial = 0;
  private closed = false;
  private readonly pending = new Set<SessionId>();

  constructor(private readonly ctx: Context) {}

  async fork(source: SessionId, draft?: string): Promise<Failure | undefined> {
    const main = this.ctx.sidebarRight.mounted.getSnapshot();
    if (main === undefined || this.closed || this.pending.has(source)) return 'createFailed';
    if (this.ctx.sessions.subagentAddress(source) !== undefined
        || this.ctx.sessions.list.getSnapshot().byId[source]?.origin === 'subagent') {
      return this.fail('subagentSource');
    }
    this.pending.add(source);
    try {
      let child: SessionId | undefined;
      try {
        await this.ctx.sessions.fork({ sessionId: source, origin: 'side', increaseTitle: true,
          onCreated: id => { child = id; } });
      } catch (error) {
        // A failed title rename can follow a successful fork. The child can still open.
        if (child === undefined) return this.fail(forkUnavailable(error) ? 'noTurn' : 'createFailed');
      }
      if (child === undefined || this.closed) return 'createFailed';
      if (draft !== undefined) {
        try {
          if (this.prepareDraft(child, draft) === 'blocked') return this.fail('draftFailed');
        } catch {
          return this.fail('draftFailed');
        }
      }
      this.ctx.sidebarRight.openResourceIn(main, sidechatAddress(child));
    } finally {
      this.pending.delete(source);
    }
  }

  private prepareDraft(child: SessionId, draft: string) {
    const reference = this.ctx.sessions.retain(child, { source: 'communitySidecar', facets: { conversation: true } });
    try {
      const binding = this.ctx.sessions.binding(child);
      if (binding === undefined) return 'blocked';
      return this.ctx.conversation.input.requestDraftInitialization(binding, {
        prompt: draft, whenDraftExists: 'keep',
      });
    } finally {
      reference.release();
    }
  }

  private fail(key: Failure): Failure {
    if (!this.closed) this.notice.set({ serial: ++this.serial, key });
    return key;
  }

  dispose(): void { this.closed = true; }
  dismiss(): void { this.notice.set(null); }
}
