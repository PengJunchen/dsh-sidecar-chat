// src/session-scope.ts
var sidecarSessionId = /^session-sidecar-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
function isScopedSidecar(id) {
  return typeof id === "string" && sidecarSessionId.test(id);
}

// src/index.ts
var inject = ["agents", "tools", "systemPrompt"];
function apply(ctx) {
  ctx.on("agent/created", ({ agent }) => {
    if (!isScopedSidecar(agent.id)) return;
    agent.ctx.tools.restrict({ allow: [] });
    agent.ctx.systemPrompt.section({
      name: "sidecar:session-scope",
      order: 3e3,
      text: "This is an isolated side chat. Use only this conversation and text or session references the user has explicitly provided. If the user wants information from another chat, ask them to select the specific session with @ in the composer. Use the side chat toolbar to quote the linked main conversation."
    });
  });
  ctx.tools.guard(({ agent }) => isScopedSidecar(agent?.id) ? "Side chats can use their own messages and references explicitly provided by the user." : void 0);
}
export {
  apply,
  inject
};
