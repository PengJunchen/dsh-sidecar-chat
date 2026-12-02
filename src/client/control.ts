import type { Context } from '@deepseek-ai/cordis';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import { sidechatAddress, type SidechatLink } from './link.ts';
import { latestExchange } from './exchange.ts';
import { selectionDraft } from './prompt.ts';
import { createSidecarId, isScopedSidecar } from '../session-scope.ts';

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

type NoticeKey = 'createFailed' | 'subagentSource' | 'draftFailed' | 'noExcerpt' | 'excerptFailed'
  | 'excerptAdded' | 'returnAdded' | 'wrongParent';
type Direction = 'read' | 'return';
type Labels = { excerpt: string; returned: string; question: string; answer: string };

export class SidechatControl {
  readonly notice = createNoticeStore<{ serial: number; key: NoticeKey } | null>(null);
  private serial = 0;
  private closed = false;
  private readonly creating = new Set<SessionId>();
  private readonly transferring = new Set<SessionId>();

  constructor(private readonly ctx: Context) {}

  async open(source: SessionId, draft?: string): Promise<NoticeKey | undefined> {
    const parent = this.ctx.sidebarRight.mounted.getSnapshot();
    if (parent === undefined || this.closed || this.creating.has(parent)) return 'createFailed';
    if (this.ctx.sessions.subagentAddress(source) !== undefined) return this.notify('subagentSource');

    this.creating.add(parent);
    try {
      const cwd = this.ctx.sessions.list.getSnapshot().byId[parent]?.cwd;
      const expectedId = createSidecarId() as SessionId;
      const child = await this.ctx.sessions.create({ sessionId: expectedId, ...(cwd ? { cwd } : {}) });
      if (child !== expectedId) return this.notify('createFailed');
      if (this.closed) return 'createFailed';
      if (draft !== undefined && !await this.stage(child, draft, 'keep')) {
        return this.notify('draftFailed');
      }
      this.ctx.sidebarRight.openResourceIn(parent, sidechatAddress(parent, child));
    } catch {
      return this.notify('createFailed');
    } finally {
      this.creating.delete(parent);
    }
  }

  async transfer(link: SidechatLink, direction: Direction, labels: Labels): Promise<void> {
    const { parent, child } = link;
    if (!parent || !isScopedSidecar(child) || this.closed || this.transferring.has(child)) return;
    if (this.ctx.sidebarRight.mounted.getSnapshot() !== parent) {
      this.notify('wrongParent');
      return;
    }
    this.transferring.add(child);
    try {
      const reading = direction === 'read';
      const source = reading ? parent : child;
      const target = reading ? child : parent;
      const exchange = await this.ctx.sessions.using(source, { source: 'communitySidecar' }, reference =>
        latestExchange(reference.binding.eventSource.getSnapshot().entries));
      if (this.closed) return;
      const text = reading
        ? [exchange?.question && (labels.question + ': ' + exchange.question),
          exchange?.answer && (labels.answer + ': ' + exchange.answer)].filter(Boolean).join('\n')
        : exchange?.answer;
      if (!text) { this.notify('noExcerpt'); return; }
      if (this.ctx.sidebarRight.mounted.getSnapshot() !== parent) { this.notify('wrongParent'); return; }
      const label = reading ? labels.excerpt : labels.returned;
      if (!await this.stage(target, selectionDraft(text, label), 'append')) {
        this.notify('draftFailed');
        return;
      }
      this.notify(reading ? 'excerptAdded' : 'returnAdded');
    } catch {
      this.notify('excerptFailed');
    } finally {
      this.transferring.delete(child);
    }
  }

  private stage(session: SessionId, prompt: string, whenDraftExists: 'keep' | 'append') {
    return this.ctx.sessions.using(session, { source: 'communitySidecar', facets: { conversation: true } }, reference =>
      !this.closed && this.ctx.conversation.input.requestDraftInitialization(reference.binding, {
        prompt, whenDraftExists,
      }) === 'applied');
  }

  private notify(key: NoticeKey): NoticeKey {
    if (!this.closed) this.notice.set({ serial: ++this.serial, key });
    return key;
  }

  dispose(): void { this.closed = true; }
  dismiss(): void { this.notice.set(null); }
}
