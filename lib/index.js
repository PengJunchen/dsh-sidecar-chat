// src/session-scope.ts
var sidecarSessionId = /^session-sidecar-([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})(?:--(session-[\w-]{1,100}))?$/u;
function isScopedSidecar(id) {
  return typeof id === "string" && sidecarSessionId.test(id);
}
function linkedMainId(id) {
  return sidecarSessionId.exec(id)?.[2];
}

// src/index.ts
var inject = ["agents", "tools", "systemPrompt"];
var relatedEventTools = /* @__PURE__ */ new Set(["session_event_read", "session_event_search"]);
var broadHistoryTools = /* @__PURE__ */ new Set(["session_search", "list_session", "session_trace", "session_event_trace"]);
var unrelated = "Use this side chat or its linked main chat. For another chat, ask the user to select it with @.";
function apply(ctx) {
  ctx.on("agent/created", ({ agent }) => {
    const side = agent.id;
    if (!isScopedSidecar(side)) return;
    const parent = linkedMainId(side);
    agent.ctx.tools.guard((execution) => {
      if (broadHistoryTools.has(execution.name)) return unrelated;
      if (!relatedEventTools.has(execution.name)) return void 0;
      const args = execution.arguments;
      const target = args?.session_id;
      return target === void 0 || target === side || target === parent ? void 0 : unrelated;
    });
    agent.ctx.systemPrompt.section({
      name: "sidecar:session-scope",
      order: 3e3,
      text: "For conversation history, use this side chat or its linked main chat" + (parent ? " (session_id: " + parent + ")" : "") + ". For an unrelated conversation, ask the user to select it with @. Ordinary tools follow the active Harness profile and its permissions."
    });
  });
}
export {
  apply,
  inject
};
