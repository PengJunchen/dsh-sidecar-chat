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

// src/client/link.ts
var SIDECHAT_ADDRESS = "dsh-resource://community-sidecar/session/";
function sidechatAddress(parent, child) {
  return SIDECHAT_ADDRESS + encodeURIComponent(parent) + "/" + encodeURIComponent(child);
}
function parseSidechatAddress(address) {
  if (!address.startsWith(SIDECHAT_ADDRESS)) return void 0;
  try {
    const ids = address.slice(SIDECHAT_ADDRESS.length).split("/").map(decodeURIComponent);
    if (ids.length > 2 || ids.some((id2) => !/^session-[\w-]+$/u.test(id2))) return void 0;
    if (ids.length === 1) return { child: ids[0] };
    if (ids[0] === ids[1]) return void 0;
    return { parent: ids[0], child: ids[1] };
  } catch {
    return void 0;
  }
}

// src/client/exchange.ts
var maxExcerpt = 4e3;
function textOf(content) {
  let result = "";
  for (const part of content) {
    if (part.type !== "text" || !part.text) continue;
    result += (result ? "\n" : "") + part.text.slice(0, maxExcerpt + 1 - result.length);
    if (result.length > maxExcerpt) break;
  }
  return result.trim();
}
function latestExchange(entries) {
  for (let end = entries.length - 1; end >= 0; end--) {
    const tail = entries[end];
    if (tail.type !== "event" || tail.event.type !== "turn/end" || tail.event.data.reason.kind !== "completed") continue;
    let question = "";
    let answer = "";
    for (let index = end - 1; index >= 0; index--) {
      const entry = entries[index];
      if (entry.type !== "event") continue;
      const event = entry.event;
      if (event.type === "turn/end") break;
      if (event.type === "turn/start") return { question, answer };
      if (event.type === "assistant/message" && !answer && !event.data.interrupted) {
        answer = textOf(event.data.message.content);
      }
      if (event.type === "user/message" && !question && event.data.source.kind === "user") {
        question = textOf(event.data.content);
      }
    }
    return void 0;
  }
  return void 0;
}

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

// src/session-scope.ts
var sidecarSessionId = /^session-sidecar-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
function isScopedSidecar(id2) {
  return typeof id2 === "string" && sidecarSessionId.test(id2);
}
function createSidecarId() {
  return "session-sidecar-" + globalThis.crypto.randomUUID();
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
var SidechatControl = class {
  constructor(ctx) {
    this.ctx = ctx;
  }
  ctx;
  notice = createNoticeStore(null);
  serial = 0;
  closed = false;
  creating = /* @__PURE__ */ new Set();
  transferring = /* @__PURE__ */ new Set();
  async open(source, draft) {
    const parent = this.ctx.sidebarRight.mounted.getSnapshot();
    if (parent === void 0 || this.closed || this.creating.has(parent)) return "createFailed";
    if (this.ctx.sessions.subagentAddress(source) !== void 0) return this.notify("subagentSource");
    this.creating.add(parent);
    try {
      const cwd = this.ctx.sessions.list.getSnapshot().byId[parent]?.cwd;
      const expectedId = createSidecarId();
      const child = await this.ctx.sessions.create({ sessionId: expectedId, ...cwd ? { cwd } : {} });
      if (child !== expectedId) return this.notify("createFailed");
      if (this.closed) return "createFailed";
      if (draft !== void 0 && !await this.stage(child, draft, "keep")) {
        return this.notify("draftFailed");
      }
      this.ctx.sidebarRight.openResourceIn(parent, sidechatAddress(parent, child));
    } catch {
      return this.notify("createFailed");
    } finally {
      this.creating.delete(parent);
    }
  }
  async transfer(link, direction, labels) {
    const { parent, child } = link;
    if (!parent || !isScopedSidecar(child) || this.closed || this.transferring.has(child)) return;
    if (this.ctx.sidebarRight.mounted.getSnapshot() !== parent) {
      this.notify("wrongParent");
      return;
    }
    this.transferring.add(child);
    try {
      const reading = direction === "read";
      const source = reading ? parent : child;
      const target = reading ? child : parent;
      const exchange = await this.ctx.sessions.using(source, { source: "communitySidecar" }, (reference) => latestExchange(reference.binding.eventSource.getSnapshot().entries));
      if (this.closed) return;
      const text = reading ? [
        exchange?.question && labels.question + ": " + exchange.question,
        exchange?.answer && labels.answer + ": " + exchange.answer
      ].filter(Boolean).join("\n") : exchange?.answer;
      if (!text) {
        this.notify("noExcerpt");
        return;
      }
      if (this.ctx.sidebarRight.mounted.getSnapshot() !== parent) {
        this.notify("wrongParent");
        return;
      }
      const label = reading ? labels.excerpt : labels.returned;
      if (!await this.stage(target, selectionDraft(text, label), "append")) {
        this.notify("draftFailed");
        return;
      }
      this.notify(reading ? "excerptAdded" : "returnAdded");
    } catch {
      this.notify("excerptFailed");
    } finally {
      this.transferring.delete(child);
    }
  }
  stage(session, prompt, whenDraftExists) {
    return this.ctx.sessions.using(session, { source: "communitySidecar", facets: { conversation: true } }, (reference) => !this.closed && this.ctx.conversation.input.requestDraftInitialization(reference.binding, {
      prompt,
      whenDraftExists
    }) === "applied");
  }
  notify(key) {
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

// src/client/resource.ts
var import_dsh_typert_protocol = require("@deepseek-ai/cordis");
function sidechatResourceProvider(sessions) {
  return {
    protocol: "community-sidecar",
    async *open(address, { signal }) {
      const id2 = parseSidechatAddress(address)?.child;
      if (!isScopedSidecar(id2)) {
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
    createFailed: "Could not create a side chat.",
    subagentSource: "Side chats are unavailable in delegated sessions.",
    attachments: "Send attachments from the side chat composer.",
    tooLong: "The side chat question is too long.",
    excerpt: "Excerpt from the main chat",
    returned: "Note from side chat",
    read: "Quote main chat",
    sendBack: "Draft back to main",
    question: "User",
    answer: "Assistant",
    noExcerpt: "No completed text is available to quote yet.",
    excerptFailed: "Could not read this conversation.",
    excerptAdded: "Main chat excerpt added to the side draft.",
    returnAdded: "Side chat note added to the main draft. Review it before sending.",
    wrongParent: "Return to the linked main chat to move text between these conversations.",
    legacy: "This older tab predates session isolation. Open a new side chat to continue here.",
    scope: "By default this side chat sees only its own messages. Quote this main chat or select another session with @ to share it explicitly."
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
    createFailed: "\u65E0\u6CD5\u521B\u5EFA\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    subagentSource: "\u59D4\u6D3E\u4F1A\u8BDD\u6682\u4E0D\u652F\u6301\u4FA7\u8FB9\u5BF9\u8BDD\u3002",
    attachments: "\u8BF7\u5728\u4FA7\u8FB9\u5BF9\u8BDD\u8F93\u5165\u6846\u4E2D\u53D1\u9001\u9644\u4EF6\u3002",
    tooLong: "\u4FA7\u8FB9\u5BF9\u8BDD\u7684\u95EE\u9898\u8FC7\u957F\u3002",
    excerpt: "\u4E3B\u4F1A\u8BDD\u6458\u5F55",
    returned: "\u6765\u81EA\u4FA7\u8FB9\u5BF9\u8BDD\u7684\u7ED3\u8BBA",
    read: "\u5F15\u7528\u4E3B\u4F1A\u8BDD",
    sendBack: "\u5E26\u56DE\u4E3B\u4F1A\u8BDD\u8349\u7A3F",
    question: "\u7528\u6237",
    answer: "\u52A9\u624B",
    noExcerpt: "\u6682\u65F6\u6CA1\u6709\u53EF\u5F15\u7528\u7684\u5DF2\u5B8C\u6210\u6587\u672C\u3002",
    excerptFailed: "\u65E0\u6CD5\u8BFB\u53D6\u6B64\u4F1A\u8BDD\u3002",
    excerptAdded: "\u5DF2\u5C06\u4E3B\u4F1A\u8BDD\u6458\u5F55\u52A0\u5165\u53F3\u4FA7\u8349\u7A3F\u3002",
    returnAdded: "\u5DF2\u5C06\u4FA7\u8FB9\u5BF9\u8BDD\u7684\u7ED3\u8BBA\u52A0\u5165\u4E3B\u4F1A\u8BDD\u8349\u7A3F\uFF0C\u53EF\u68C0\u67E5\u540E\u53D1\u9001\u3002",
    wrongParent: "\u8BF7\u56DE\u5230\u5173\u8054\u7684\u4E3B\u4F1A\u8BDD\uFF0C\u518D\u5728\u4E24\u8FB9\u5F15\u7528\u5185\u5BB9\u3002",
    legacy: "\u6B64\u65E7\u6807\u7B7E\u521B\u5EFA\u65F6\u8FD8\u6CA1\u6709\u4F1A\u8BDD\u9694\u79BB\u3002\u8BF7\u65B0\u5F00\u4FA7\u8FB9\u5BF9\u8BDD\u7EE7\u7EED\u3002",
    scope: "\u4FA7\u8FB9\u9ED8\u8BA4\u53EA\u8BFB\u53D6\u81EA\u5DF1\u7684\u6D88\u606F\u3002\u53EF\u5F15\u7528\u5F53\u524D\u4E3B\u4F1A\u8BDD\uFF0C\u6216\u7528 @ \u660E\u786E\u9009\u62E9\u8981\u5F15\u7528\u7684\u5176\u4ED6\u4F1A\u8BDD\u3002"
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
function SidecarTab({ useResource, useTabInfo, SessionProvider, renderSlot, t, transfer, openIndependent }) {
  const { tab } = useTabInfo();
  const link = parseSidechatAddress(tab.contentId);
  if (link?.parent === void 0 || !isScopedSidecar(link.child)) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: panelStyle, "data-sidecar-legacy": "", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: noticeStyle, children: t("legacy") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", gap: 8, padding: "0 12px", flexWrap: "wrap" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: actionStyle, onClick: openIndependent, children: t("open") }) })
    ] });
  }
  const labels = { excerpt: t("excerpt"), returned: t("returned"), question: t("question"), answer: t("answer") };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: panelStyle, "data-sidecar-chat": "", "data-sidebar-chat": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { title: t("scope"), style: { display: "flex", gap: 8, padding: "8px 12px", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: actionStyle, onClick: () => transfer(link, "read", labels), children: t("read") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: actionStyle, onClick: () => transfer(link, "return", labels), children: t("sendBack") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SidecarContent, { address: tab.contentId, ...{ useResource, SessionProvider, renderSlot, t } })
  ] });
}
function SidecarContent({ address, useResource, SessionProvider, renderSlot, t }) {
  const resource = useResource(address);
  if (resource.value === void 0) {
    const failed = resource.status === "failed";
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: noticeStyle, role: failed ? "alert" : "status", children: t(failed ? "failed" : "waiting") });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SessionProvider, { session: resource.value, children: renderSlot("sidecarChat.conversation", {}) });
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
  const child = parseSidechatAddress(useTabInfo().tab.contentId)?.child;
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
      void control.open(sessionId);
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
          const error = await control.open(sessionId, prompt);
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
      void control.open(sessionId);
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
      void control.open(sessionId, text);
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
    children: { "sidecarChat.conversation": { kind: "single", scope: "session" } },
    inject: () => ({
      transfer: (link, direction, labels) => {
        void control.transfer(link, direction, labels);
      },
      openIndependent: () => {
        const main = ctx.sidebarRight.mounted.getSnapshot();
        if (main !== void 0) void control.open(main);
      }
    })
  }, SidecarTab);
  slot("sidecarChat.conversation", {}, SidecarConversation);
  slot("sidebar.right.pane.tab.title", { key: id, locale: ns }, SidecarTitle);
}

return module.exports;
}});
