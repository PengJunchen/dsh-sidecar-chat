window.__ModuleLoader__.load({id:"dsh-sidecar-chat",factory(require){
const module = { exports: {} };
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");

// src/client/resource.ts
var import_dsh_typert_protocol = require("@deepseek-ai/cordis");
var SIDECHAT_ADDRESS = "dsh-resource://community-sidecar/session/";
function sidechatAddress(id2) {
  return `${SIDECHAT_ADDRESS}${encodeURIComponent(id2)}`;
}
function parseSidechatAddress(address) {
  if (!address.startsWith(SIDECHAT_ADDRESS)) return void 0;
  const encoded = address.slice(SIDECHAT_ADDRESS.length);
  if (encoded === "" || /[/?#]/u.test(encoded)) return void 0;
  try {
    const id2 = decodeURIComponent(encoded);
    return /^session-[\w-]+$/u.test(id2) ? id2 : void 0;
  } catch (_invalidEncoding) {
    return void 0;
  }
}
function sidechatResourceProvider(sessions) {
  return {
    protocol: "community-sidecar",
    async *open(address, { signal }) {
      const id2 = parseSidechatAddress(address);
      if (id2 === void 0) {
        yield { ok: false, error: new import_dsh_typert_protocol.RemoteError("gateway/bad-request", `sidechat: invalid resource address "${address}"`, {}) };
        return;
      }
      if (signal.aborted) return;
      let reference;
      try {
        reference = sessions.retain(id2, { source: "communitySidecar", facets: { conversation: true }, signal });
      } catch (error) {
        yield { ok: false, error: (0, import_dsh_typert_protocol.remoteErrorOf)(error) ?? new import_dsh_typert_protocol.RemoteError("gateway/internal", error instanceof Error ? error.message : String(error), {}) };
        return;
      }
      try {
        yield { ok: true, value: reference };
        await new Promise((resolve) => {
          if (signal.aborted) resolve();
          else signal.addEventListener("abort", () => {
            resolve();
          }, { once: true });
        });
      } finally {
        reference.release();
      }
    }
  };
}

// src/client/control.ts
function createNoticeStore(value) {
  const listeners = /* @__PURE__ */ new Set();
  return {
    getSnapshot: () => value,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next) {
      if (Object.is(value, next)) return;
      value = next;
      for (const listener of listeners) listener();
    }
  };
}
function forkUnavailable(error) {
  return error instanceof Error && error.name === "SessionForkError" && error.rpcError?.code === "session/fork-unavailable";
}
var SidechatControl = class {
  constructor(ctx) {
    this.ctx = ctx;
  }
  ctx;
  notice = createNoticeStore(null);
  serial = 0;
  closed = false;
  pending = /* @__PURE__ */ new Set();
  async fork(source, draft) {
    const main = this.ctx.sidebarRight.mounted.getSnapshot();
    if (main === void 0 || this.closed || this.pending.has(source)) return "createFailed";
    if (this.ctx.sessions.subagentAddress(source) !== void 0 || this.ctx.sessions.list.getSnapshot().byId[source]?.origin === "subagent") {
      return this.fail("subagentSource");
    }
    this.pending.add(source);
    try {
      let child;
      try {
        await this.ctx.sessions.fork({
          sessionId: source,
          origin: "side",
          increaseTitle: true,
          onCreated: (id2) => {
            child = id2;
          }
        });
      } catch (error) {
        if (child === void 0) return this.fail(forkUnavailable(error) ? "noTurn" : "createFailed");
      }
      if (child === void 0 || this.closed) return "createFailed";
      if (draft !== void 0) {
        try {
          if (this.prepareDraft(child, draft) === "blocked") return this.fail("draftFailed");
        } catch {
          return this.fail("draftFailed");
        }
      }
      this.ctx.sidebarRight.openResourceIn(main, sidechatAddress(child));
    } finally {
      this.pending.delete(source);
    }
  }
  prepareDraft(child, draft) {
    const reference = this.ctx.sessions.retain(child, { source: "communitySidecar", facets: { conversation: true } });
    try {
      const binding = this.ctx.sessions.binding(child);
      if (binding === void 0) return "blocked";
      return this.ctx.conversation.input.requestDraftInitialization(binding, {
        prompt: draft,
        whenDraftExists: "keep"
      });
    } finally {
      reference.release();
    }
  }
  fail(key) {
    if (!this.closed) this.notice.set({ serial: ++this.serial, key });
    return key;
  }
  dispose() {
    this.closed = true;
  }
  dismiss() {
    this.notice.set(null);
  }
};

// src/client/prompt.ts
function sidePrompt(line) {
  const value = /^\/side\s+([\s\S]+)$/u.exec(line)?.[1]?.trim();
  return value || void 0;
}
function selectionDraft(text, label) {
  const characters = [...text.trim()];
  const quote = characters.slice(0, 4e3).join("") + (characters.length > 4e3 ? "\u2026" : "");
  return label + ":\n" + quote.split(/\r?\n/u).map((line) => "> " + line).join("\n") + "\n\n";
}

// src/client/index.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var id = "dsh-sidecar-chat";
var ns = "communitySidecar";
var messages = {
  en: {
    open: "Open side chat",
    ask: "Ask in side chat",
    title: "Side chat",
    description: "Open a separate conversation beside this one",
    waiting: "Loading side chat\u2026",
    failed: "Could not open this side chat.",
    dismiss: "Close",
    draftFailed: "Could not prepare the side chat draft.",
    noTurn: "Finish a turn before opening a side chat.",
    createFailed: "Could not create a side chat.",
    subagentSource: "Side chats are unavailable in delegated sessions.",
    attachments: "Send attachments from the side chat composer.",
    tooLong: "The side chat question is too long.",
    excerpt: "Excerpt from the conversation"
  },
  zh: {
    open: "\u6253\u5F00\u4FA7\u8FB9\u5BF9\u8BDD",
    ask: "\u5728\u4FA7\u8FB9\u5BF9\u8BDD\u4E2D\u63D0\u95EE",
    title: "\u4FA7\u8FB9\u5BF9\u8BDD",
    description: "\u5728\u5F53\u524D\u4F1A\u8BDD\u65C1\u5F00\u542F\u72EC\u7ACB\u5BF9\u8BDD",
    waiting: "\u6B63\u5728\u52A0\u8F7D\u4FA7\u8FB9\u5BF9\u8BDD\u2026",
    failed: "\u65E0\u6CD5\u6253\u5F00\u6B64\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    dismiss: "\u5173\u95ED",
    draftFailed: "\u65E0\u6CD5\u51C6\u5907\u4FA7\u8FB9\u5BF9\u8BDD\u8349\u7A3F\u3002",
    noTurn: "\u5B8C\u6210\u4E00\u8F6E\u5BF9\u8BDD\u540E\u5373\u53EF\u6253\u5F00\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    createFailed: "\u65E0\u6CD5\u521B\u5EFA\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    subagentSource: "\u59D4\u6D3E\u4F1A\u8BDD\u6682\u4E0D\u652F\u6301\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    attachments: "\u8BF7\u5728\u4FA7\u8FB9\u5BF9\u8BDD\u8F93\u5165\u6846\u4E2D\u53D1\u9001\u9644\u4EF6\u3002",
    tooLong: "\u4FA7\u8FB9\u5BF9\u8BDD\u7684\u95EE\u9898\u8FC7\u957F\u3002",
    excerpt: "\u4F1A\u8BDD\u6458\u5F55"
  }
};
var panelStyle = { display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, width: "100%", height: "100%" };
var noticeStyle = { margin: 0, padding: "12px 16px", color: "var(--dsw-alias-label-secondary)" };
var actionStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "5px 8px",
  whiteSpace: "nowrap",
  border: "1px solid var(--dsw-alias-separator-primary, #a0a0a055)",
  borderRadius: 6,
  background: "var(--dsw-alias-surface-1, Canvas)",
  color: "inherit",
  cursor: "pointer",
  font: "inherit"
};
function SideIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", style: { fontSize: "16px", lineHeight: 1 }, children: "\u25EB" });
}
function HeaderAction({ open, useSession, t }) {
  const disabled = useSession((session) => session?.subagent != null);
  if (disabled) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", style: actionStyle, onClick: open, title: t("description"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SideIcon, {}),
    t("title")
  ] });
}
function SelectionAction({ ask, dismiss, readText, clearSelection, t }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: actionStyle, onPointerDown: (event) => event.preventDefault(), onClick: () => {
    const excerpt = readText();
    if (excerpt === null) {
      dismiss();
      return;
    }
    clearSelection();
    dismiss();
    ask(selectionDraft(excerpt, t("excerpt")));
  }, children: t("ask") });
}
function SidecarTab({ useResource, useTabInfo, SessionProvider, renderSlot, t }) {
  const { tab } = useTabInfo();
  const resource = useResource(tab.contentId);
  const failed = resource.status === "failed";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: panelStyle, "data-sidecar-chat": "", "data-sidebar-chat": "", children: resource.value === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: noticeStyle, role: failed ? "alert" : "status", children: t(failed ? "failed" : "waiting") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SessionProvider, { session: resource.value, children: renderSlot("sidecarChat.conversation", {}) }) });
}
var renderChat = ({ renderSlot }) => renderSlot("conversation.session", { view: "chat" });
var contentSlots = { views: renderChat };
function SidecarConversation({ useSession, renderFactorySlot }) {
  const phase = useSession((session) => session.openState === "loading" ? "settling" : "active");
  return renderFactorySlot("conversation.content", {
    variant: "embedded",
    phase,
    hero: false,
    onWorkspaceSelected: async () => {
    }
  }, { slots: contentSlots });
}
function SidecarTitle({ useTabInfo, useSessions, t }) {
  const child = parseSidechatAddress(useTabInfo().tab.contentId);
  const title = useSessions((value) => child === void 0 ? void 0 : value.byId[child]?.displayTitle);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SideIcon, {}),
    title ?? t("title")
  ] });
}
function Notice({ useNotice, dismiss, t }) {
  const item = useNotice((value) => value);
  (0, import_react.useEffect)(() => {
    if (item === null) return;
    const timer = setTimeout(dismiss, 5e3);
    return () => clearTimeout(timer);
  }, [item, dismiss]);
  if (item === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "status", style: {
    ...actionStyle,
    position: "fixed",
    top: "48px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: 20
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(item.key) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-label": t("dismiss"), onClick: dismiss, children: "\xD7" })
  ] });
}
var inject = [
  "slots",
  "locale",
  "sessions",
  "resources",
  "sidebarRight",
  "sidebarRightTabs",
  "commandUi",
  "inputTriggers",
  "uiConversation",
  "conversation"
];
function apply(ctx) {
  const control = new SidechatControl(ctx);
  const t = ctx.locale.bind(ns);
  const slot = (name, spec, view) => ctx.effect(
    () => ctx.slots.inject(name, () => ctx.slots.register({ name, ...spec }, view)),
    name
  );
  ctx.effect(() => ctx.locale.register(ns, messages), "sidecar: translations");
  ctx.effect(() => () => control.dispose(), "sidecar: cancel publication on unload");
  ctx.effect(() => ctx.commandUi.register({
    name: "side",
    label: () => t("open"),
    description: () => t("description"),
    available: () => true,
    ui: { kind: "action", run: ({ sessionId }) => {
      void control.fork(sessionId);
    } }
  }), "sidecar: bare /side");
  ctx.effect(() => ctx.inputTriggers.registerSource({
    name: id,
    trigger: "/",
    showGroupTitle: false,
    async candidates() {
      return [];
    },
    onPick() {
      return void 0;
    },
    async matchEnter({ sessionId }, line, signal, envelope) {
      const prompt = sidePrompt(line);
      if (prompt === void 0) return void 0;
      if (envelope.attachments > 0) throw new Error(t("attachments"));
      if (prompt.length > 16e3) throw new Error(t("tooLong"));
      return { claim: {
        name: "side",
        token: "/side ",
        async submit() {
          signal.throwIfAborted();
          const error = await control.fork(sessionId, prompt);
          return error === void 0 ? { kind: "success" } : { kind: "error", text: t(error) };
        }
      } };
    }
  }), "sidecar: /side prompt");
  slot("conversation.session.header.actions", {
    id,
    locale: ns,
    order: 70,
    inject: (sessionId) => ({ open: () => {
      void control.fork(sessionId);
    } })
  }, HeaderAction);
  ctx.effect(() => ctx.uiConversation.interactions.register({
    id,
    onInteraction(request) {
      if (request.trigger !== "contextmenu" || !request.hasSelection || !request.readText()) return;
      if (ctx.sessions.subagentAddress(request.sessionId) !== void 0) return;
      request.preventDefault();
      request.open();
    }
  }), "sidecar: selection context menu");
  slot("conversation.chat.text-interaction", {
    key: id,
    locale: ns,
    inject: (sessionId) => ({ ask: (text) => {
      void control.fork(sessionId, text);
    } })
  }, SelectionAction);
  slot("shell.overlay", {
    id,
    locale: ns,
    inject: () => ({ hooks: { notice: control.notice }, dismiss: () => control.dismiss() })
  }, Notice);
  ctx.effect(() => ctx.resources.register(sidechatResourceProvider(ctx.sessions)), "sidecar: child resources");
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id,
    kind: "sidecarChat",
    patterns: [SIDECHAT_ADDRESS + "**"],
    canOpen: (address) => parseSidechatAddress(address) !== void 0,
    title: () => t("title")
  }), "sidecar: tab type");
  slot("sidebar.right.pane.tab", {
    key: id,
    locale: ns,
    children: { "sidecarChat.conversation": { kind: "single", scope: "session" } }
  }, SidecarTab);
  slot("sidecarChat.conversation", {}, SidecarConversation);
  slot("sidebar.right.pane.tab.title", { key: id, locale: ns }, SidecarTitle);
}

return module.exports;
}});
