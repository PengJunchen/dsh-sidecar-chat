import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../lib/index.js';
import { createSidecarId, isScopedSidecar } from '../src/session-scope.ts';

test('only host-identified side sessions lose ambient tools on create and resume', () => {
  const calls = [];
  let handleCreated;
  let guard;
  apply({
    on(event, handler) { assert.equal(event, 'agent/created'); handleCreated = handler; },
    tools: { guard(handler) { guard = handler; } },
  });
  const ctx = {
    tools: { restrict(mask) { calls.push(mask); } },
    systemPrompt: { section(section) { assert.match(section.text, /explicitly provided/); } },
  };
  const id = createSidecarId();
  assert.equal(isScopedSidecar(id), true);
  assert.equal(isScopedSidecar('session-sidecar-prefix-only'), false);
  for (const source of ['create', 'resume']) handleCreated({ agent: { id, ctx }, source });
  handleCreated({ agent: { id: 'session-main', ctx } });
  assert.deepEqual(calls, [{ allow: [] }, { allow: [] }]);
  assert.ok(guard({ agent: { id }, name: 'session_search' }));
  assert.ok(guard({ agent: { id }, name: 'bash' }));
  assert.equal(guard({ agent: { id: 'session-main' }, name: 'session_search' }), undefined);
});
