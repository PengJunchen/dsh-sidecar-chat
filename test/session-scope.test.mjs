import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../lib/index.js';
import { createSidecarId, isScopedSidecar, linkedMainId } from '../src/session-scope.ts';

test('only a side agent gets a narrow native history guard', () => {
  let handleCreated;
  let guard;
  apply({ on(event, handler) { assert.equal(event, 'agent/created'); handleCreated = handler; } });
  const ctx = {
    tools: { guard(handler) { guard = handler; } },
    systemPrompt: { section(section) { assert.match(section.text, /linked main chat/); } },
  };
  handleCreated({ agent: { id: 'session-ordinary', ctx } });
  assert.equal(guard, undefined);

  const parent = 'session-main';
  const id = createSidecarId(parent);
  assert.equal(isScopedSidecar(id), true);
  assert.equal(linkedMainId(id), parent);
  assert.equal(isScopedSidecar('session-sidecar-prefix-only'), false);
  for (const source of ['create', 'resume']) {
    handleCreated({ agent: { id, ctx }, source });
    for (const name of ['bash', 'read', 'some_mcp_tool']) assert.equal(guard({ name }), undefined);
    assert.ok(guard({ name: 'session_search' }));
    assert.ok(guard({ name: 'list_session' }));
    assert.ok(guard({ name: 'session_event_trace', arguments: { session_id: parent } }));
    assert.ok(guard({ name: 'session_event_read', arguments: { session_id: 'session-unrelated' } }));
    for (const target of [undefined, parent, id]) {
      assert.equal(guard({ name: 'session_event_read', arguments: { session_id: target } }), undefined);
    }
  }
  handleCreated({ agent: { id: createSidecarId(), ctx }, source: 'resume' });
  assert.ok(guard({ name: 'session_event_read', arguments: { session_id: parent } }));
});
