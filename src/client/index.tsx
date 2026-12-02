import { useEffect } from 'react';
import { SidechatControl } from './control.ts';
import { parseSidechatAddress, SIDECHAT_ADDRESS } from './link.ts';
import { sidechatResourceProvider } from './resource.ts';
import { sidePrompt, selectionDraft } from './prompt.ts';
import { isScopedSidecar } from '../session-scope.ts';

const id = 'dsh-sidecar-chat';
const ns = 'communitySidecar';
const messages = {
  en: {
    open: 'Open side chat', ask: 'Ask in side chat', title: 'Side chat',
    description: 'Open a separate conversation beside this one',
    waiting: 'Loading side chat…', failed: 'Could not open this side chat.',
    dismiss: 'Close', draftFailed: 'Could not prepare the side chat draft.',
    createFailed: 'Could not create a side chat.',
    subagentSource: 'Side chats are unavailable in delegated sessions.',
    attachments: 'Send attachments from the side chat composer.',
    tooLong: 'The side chat question is too long.',
    excerpt: 'Excerpt from the main chat', returned: 'Note from side chat',
    read: 'Quote main chat', sendBack: 'Draft back to main', question: 'User', answer: 'Assistant',
    noExcerpt: 'No completed text is available to quote yet.', excerptFailed: 'Could not read this conversation.',
    excerptAdded: 'Main chat excerpt added to the side draft.',
    returnAdded: 'Side chat note added to the main draft. Review it before sending.',
    wrongParent: 'Return to the linked main chat to move text between these conversations.',
    legacy: 'This older tab predates session isolation. Open a new side chat to continue here.',
    scope: 'By default this side chat sees only its own messages. Quote this main chat or select another session with @ to share it explicitly.',
  },
  zh: {
    open: '打开侧边对话', ask: '在侧边对话中提问', title: '侧边对话',
    description: '在当前会话旁开启独立对话',
    waiting: '正在加载侧边对话…', failed: '无法打开此侧边对话。',
    dismiss: '关闭', draftFailed: '无法准备侧边对话草稿。',
    createFailed: '无法创建侧边对话。',
    subagentSource: '委派会话暂不支持侧边对话。',
    attachments: '请在侧边对话输入框中发送附件。',
    tooLong: '侧边对话的问题过长。',
    excerpt: '主会话摘录', returned: '来自侧边对话的结论',
    read: '引用主会话', sendBack: '带回主会话草稿', question: '用户', answer: '助手',
    noExcerpt: '暂时没有可引用的已完成文本。', excerptFailed: '无法读取此会话。',
    excerptAdded: '已将主会话摘录加入右侧草稿。',
    returnAdded: '已将侧边对话的结论加入主会话草稿，可检查后发送。',
    wrongParent: '请回到关联的主会话，再在两边引用内容。',
    legacy: '此旧标签创建时还没有会话隔离。请新开侧边对话继续。',
    scope: '侧边默认只读取自己的消息。可引用当前主会话，或用 @ 明确选择要引用的其他会话。',
  },
};
const panelStyle = { display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, width: '100%', height: '100%' };
const noticeStyle = { margin: 0, padding: '12px 16px', color: 'var(--dsw-alias-label-secondary)' };
const actionStyle = { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 8px', whiteSpace: 'nowrap',
  border: '1px solid var(--dsw-alias-separator-primary, #a0a0a055)', borderRadius: 6,
  background: 'var(--dsw-alias-surface-1, Canvas)', color: 'inherit', cursor: 'pointer', font: 'inherit' };

function SideIcon() {
  return <span aria-hidden="true" style={{ fontSize: '16px', lineHeight: 1 }}>◫</span>;
}

function HeaderAction({ open, useSession, t }) {
  const disabled = useSession(session => session?.subagent != null);
  if (disabled) return null;
  return <button type="button" style={actionStyle} onClick={open} title={t('description')}>
    <SideIcon />{t('title')}
  </button>;
}

function SelectionAction({ ask, dismiss, readText, clearSelection, t }) {
  return <button type="button" style={actionStyle} onPointerDown={event => event.preventDefault()} onClick={() => {
    const excerpt = readText();
    if (excerpt === null) { dismiss(); return; }
    clearSelection();
    dismiss();
    ask(selectionDraft(excerpt, t('excerpt')));
  }}>{t('ask')}</button>;
}

function SidecarTab({ useResource, useTabInfo, SessionProvider, renderSlot, t, transfer, openIndependent }) {
  const { tab } = useTabInfo();
  const link = parseSidechatAddress(tab.contentId);
  if (link?.parent === undefined || !isScopedSidecar(link.child)) {
    return <div style={panelStyle} data-sidecar-legacy="">
      <p style={noticeStyle}>{t('legacy')}</p>
      <div style={{ display: 'flex', gap: 8, padding: '0 12px', flexWrap: 'wrap' }}>
        <button type="button" style={actionStyle} onClick={openIndependent}>{t('open')}</button>
      </div>
    </div>;
  }
  const labels = { excerpt: t('excerpt'), returned: t('returned'), question: t('question'), answer: t('answer') };
  return <div style={panelStyle} data-sidecar-chat="" data-sidebar-chat="">
    <div title={t('scope')} style={{ display: 'flex', gap: 8, padding: '8px 12px', flexWrap: 'wrap' }}>
      <button type="button" style={actionStyle} onClick={() => transfer(link, 'read', labels)}>{t('read')}</button>
      <button type="button" style={actionStyle} onClick={() => transfer(link, 'return', labels)}>{t('sendBack')}</button>
    </div>
    <SidecarContent address={tab.contentId} {...{useResource, SessionProvider, renderSlot, t}} />
  </div>;
}

function SidecarContent({ address, useResource, SessionProvider, renderSlot, t }) {
  const resource = useResource(address);
  if (resource.value === undefined) {
    const failed = resource.status === 'failed';
    return <p style={noticeStyle} role={failed ? 'alert' : 'status'}>{t(failed ? 'failed' : 'waiting')}</p>;
  }
  return <SessionProvider session={resource.value}>{renderSlot('sidecarChat.conversation', {})}</SessionProvider>;
}

const renderChat = ({ renderSlot }) => renderSlot('conversation.session', { view: 'chat' });
const contentSlots = { views: renderChat };
function SidecarConversation({ useSession, renderFactorySlot }) {
  const phase = useSession(session => session.openState === 'loading' ? 'settling' : 'active');
  return renderFactorySlot('conversation.content', {
    variant: 'embedded', phase, hero: false, onWorkspaceSelected: async () => {},
  }, { slots: contentSlots });
}

function SidecarTitle({ useTabInfo, useSessions, t }) {
  const child = parseSidechatAddress(useTabInfo().tab.contentId)?.child;
  const title = useSessions(value => child === undefined ? undefined : value.byId[child]?.displayTitle);
  return <><SideIcon />{title ?? t('title')}</>;
}

function Notice({ useNotice, dismiss, t }) {
  const item = useNotice(value => value);
  useEffect(() => {
    if (item === null) return;
    const timer = setTimeout(dismiss, 5000);
    return () => clearTimeout(timer);
  }, [item, dismiss]);
  if (item === null) return null;
  return <div role="status" style={{ ...actionStyle, position: 'fixed', top: '48px', left: '50%',
    transform: 'translateX(-50%)', zIndex: 20 }}><span>{t(item.key)}</span>
    <button type="button" aria-label={t('dismiss')} onClick={dismiss}>×</button>
  </div>;
}

export const inject = [
  'slots', 'locale', 'sessions', 'resources', 'sidebarRight', 'sidebarRightTabs', 'commandUi',
  'inputTriggers', 'uiConversation', 'conversation',
];

export function apply(ctx) {
  const control = new SidechatControl(ctx);
  const t = ctx.locale.bind(ns);
  const slot = (name, spec, view) => ctx.effect(
    () => ctx.slots.inject(name, () => ctx.slots.register({ name, ...spec }, view)), name,
  );
  ctx.effect(() => ctx.locale.register(ns, messages), 'sidecar: translations');
  ctx.effect(() => () => control.dispose(), 'sidecar: cancel publication on unload');
  ctx.effect(() => ctx.commandUi.register({
    name: 'side', label: () => t('open'), description: () => t('description'),
    available: () => true,
    ui: { kind: 'action', run: ({ sessionId }) => { void control.open(sessionId); } },
  }), 'sidecar: bare /side');
  // The native action handles the bare command. This trigger claims only a line with an argument.
  ctx.effect(() => ctx.inputTriggers.registerSource({
    name: id, trigger: '/', showGroupTitle: false,
    async candidates() { return []; },
    onPick() { return undefined; },
    async matchEnter({ sessionId }, line, signal, envelope) {
      const prompt = sidePrompt(line);
      if (prompt === undefined) return undefined;
      if (envelope.attachments > 0) throw new Error(t('attachments'));
      if (prompt.length > 16000) throw new Error(t('tooLong'));
      return { claim: {
        name: 'side', token: '/side ',
        async submit() {
          signal.throwIfAborted();
          const error = await control.open(sessionId, prompt);
          return error === undefined ? { kind: 'success' } : { kind: 'error', text: t(error) };
        },
      } };
    },
  }), 'sidecar: /side prompt');
  slot('conversation.session.header.actions', {
    id, locale: ns, order: 70, inject: sessionId => ({ open: () => { void control.open(sessionId); } }),
  }, HeaderAction);
  ctx.effect(() => ctx.uiConversation.interactions.register({
    id,
    onInteraction(request) {
      // Keep Harness's built-in selection/quote popover as the primary selection action.
      if (request.trigger !== 'contextmenu' || !request.hasSelection || !request.readText()) return;
      if (ctx.sessions.subagentAddress(request.sessionId) !== undefined) return;
      request.preventDefault();
      request.open();
    },
  }), 'sidecar: selection context menu');
  slot('conversation.chat.text-interaction', {
    key: id, locale: ns,
    inject: sessionId => ({ ask: text => { void control.open(sessionId, text); } }),
  }, SelectionAction);
  slot('shell.overlay', {
    id, locale: ns, inject: () => ({ hooks: { notice: control.notice }, dismiss: () => control.dismiss() }),
  }, Notice);
  ctx.effect(() => ctx.resources.register(sidechatResourceProvider(ctx.sessions)), 'sidecar: child resources');
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id, kind: 'sidecarChat', patterns: [SIDECHAT_ADDRESS + '**'],
    canOpen: address => parseSidechatAddress(address) !== undefined,
    title: () => t('title'),
  }), 'sidecar: tab type');
  slot('sidebar.right.pane.tab', {
    key: id, locale: ns, children: { 'sidecarChat.conversation': { kind: 'single', scope: 'session' } },
    inject: () => ({
      transfer: (link, direction, labels) => { void control.transfer(link, direction, labels); },
      openIndependent: () => {
        const main = ctx.sidebarRight.mounted.getSnapshot();
        if (main !== undefined) void control.open(main);
      },
    }),
  }, SidecarTab);
  slot('sidecarChat.conversation', {}, SidecarConversation);
  slot('sidebar.right.pane.tab.title', { key: id, locale: ns }, SidecarTitle);
}
