import {
  Button, IconCompareSplitOutlineRegular, IconContextInjectionOutlineRegular,
  IconEditOutlineRegular, Toast, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives';
import { SidechatControl } from './control.ts';
import { parseSidechatAddress, SIDECHAT_ADDRESS } from './link.ts';
import { sidechatResourceProvider } from './resource.ts';
import { sidePrompt, selectionDraft } from './prompt.ts';

const id = 'dsh-sidecar-chat';
const ns = 'communitySidecar';
const messages = {
  en: {
    open: 'Open side chat', ask: 'Ask in side chat', title: 'Side chat',
    description: 'Open a separate conversation beside this one',
    waiting: 'Loading side chat…', failed: 'Could not open this side chat.',
    draftFailed: 'Could not prepare the conversation draft.',
    createFailed: 'Could not create a side chat.',
    subagentSource: 'Side chats are unavailable in delegated sessions.',
    attachments: 'Send attachments from the side chat composer.',
    tooLong: 'The side chat question is too long.',
    excerpt: 'Excerpt from the main chat', returned: 'Note from side chat',
    read: 'Quote main', sendBack: 'Draft to main', question: 'User', answer: 'Assistant',
    noExcerpt: 'No completed text is available to quote yet.', excerptFailed: 'Could not read this conversation.',
    excerptAdded: 'Main chat excerpt added to the side draft.',
    handoffAccepted: 'Sent to the linked main chat.',
    handoffRejected: 'Could not send to the linked main chat.',
    handoffUnknown: 'Delivery could not be confirmed. Check the linked main chat before resending.',
    returnAdded: 'Side chat note added to the main draft. Review it before sending.',
    legacy: 'This older tab was created as a fork. Open a new side chat for a separate transcript.',
    actions: 'Side chat actions',
    readHint: 'Add a recent excerpt from the main chat to this draft',
    sendBackHint: 'Add the latest side reply to the main draft for review',
  },
  zh: {
    open: '打开侧边对话', ask: '在侧边对话中提问', title: '侧边对话',
    description: '在当前会话旁开启独立对话',
    waiting: '正在加载侧边对话…', failed: '无法打开此侧边对话。',
    draftFailed: '无法准备会话草稿。',
    createFailed: '无法创建侧边对话。',
    subagentSource: '委派会话暂不支持侧边对话。',
    attachments: '请在侧边对话输入框中发送附件。',
    tooLong: '侧边对话的问题过长。',
    excerpt: '主会话摘录', returned: '来自侧边对话的结论',
    read: '引用主会话', sendBack: '带回草稿', question: '用户', answer: '助手',
    noExcerpt: '暂时没有可引用的已完成文本。', excerptFailed: '无法读取此会话。',
    excerptAdded: '已将主会话摘录加入右侧草稿。',
    handoffAccepted: '已提交到关联的主会话。',
    handoffRejected: '无法发送到关联的主会话。',
    handoffUnknown: '无法确认投递。再次发送前，请先查看关联的主会话。',
    returnAdded: '已将侧边对话的结论加入主会话草稿，可检查后发送。',
    legacy: '此旧标签由会话分支创建。请新开侧边对话以使用独立记录。',
    actions: '侧边对话操作',
    readHint: '将主会话近期摘录加入当前草稿',
    sendBackHint: '将最新侧边答复加入主会话草稿，供检查后发送',
  },
};
const panelStyle = { display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, width: '100%', height: '100%' };
const noticeStyle = { margin: 0, padding: '12px 16px', color: 'var(--dsw-alias-label-secondary)' };
const compactAction = { whiteSpace: 'nowrap', paddingInline: 8 };
const transferBar = {
  display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, padding: '3px 8px',
  borderBottom: '1px solid var(--dsw-alias-border-l3, transparent)',
};

function HeaderAction({ open, useSession, t }) {
  const disabled = useSession(session => session?.subagent != null);
  if (disabled) return null;
  return <Tooltip portal side="bottom" delayMs={350} label={t('description')}>
    <Button size="sm" style={compactAction} icon={<IconCompareSplitOutlineRegular aria-hidden />} onClick={open}>
      {t('title')}
    </Button>
  </Tooltip>;
}

function SelectionAction({ ask, dismiss, readText, clearSelection, t }) {
  return <Button size="sm" icon={<IconCompareSplitOutlineRegular aria-hidden />}
    style={compactAction} onPointerDown={event => event.preventDefault()} onClick={() => {
    const excerpt = readText();
    if (excerpt === null) { dismiss(); return; }
    clearSelection();
    dismiss();
    ask(selectionDraft(excerpt, t('excerpt')));
  }}>{t('ask')}</Button>;
}

function SidecarTab({ useResource, useTabInfo, SessionProvider, renderSlot, t, transfer, openIndependent }) {
  const { tab } = useTabInfo();
  const link = parseSidechatAddress(tab.contentId);
  if (link?.parent === undefined) {
    return <div style={panelStyle} data-sidecar-legacy="">
      <p style={noticeStyle}>{t('legacy')}</p>
      <div style={{ paddingInline: 12 }}>
        <Button size="sm" icon={<IconCompareSplitOutlineRegular aria-hidden />} onClick={openIndependent}>{t('open')}</Button>
      </div>
    </div>;
  }
  const labels = { excerpt: t('excerpt'), returned: t('returned'), question: t('question'), answer: t('answer') };
  return <div style={panelStyle} data-sidecar-chat="" data-sidebar-chat="">
    <div role="group" aria-label={t('actions')} style={transferBar}>
      <Tooltip portal side="bottom" delayMs={350} label={t('readHint')}>
        <Button size="sm" style={compactAction} icon={<IconContextInjectionOutlineRegular aria-hidden />}
          onClick={() => transfer(link, 'read', labels)}>{t('read')}</Button>
      </Tooltip>
      <Tooltip portal side="bottom" delayMs={350} label={t('sendBackHint')}>
        <Button size="sm" style={compactAction} icon={<IconEditOutlineRegular aria-hidden />}
          onClick={() => transfer(link, 'return', labels)}>{t('sendBack')}</Button>
      </Tooltip>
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
  return <><IconCompareSplitOutlineRegular size={14} aria-hidden />{title ?? t('title')}</>;
}

function Notice({ useNotice, dismiss, t }) {
  const item = useNotice(value => value);
  if (item === null) return null;
  const success = item.key === 'excerptAdded' || item.key === 'returnAdded' || item.key === 'handoffAccepted';
  return <Toast key={item.serial} text={t(item.key)} tone={success ? 'success' : undefined} onDone={dismiss} />;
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
  ctx.effect(() => ctx.resources.register(sidechatResourceProvider(ctx.sessions, status => control.notify(status))), 'sidecar: child resources');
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
