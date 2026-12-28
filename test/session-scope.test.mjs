import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../lib/index.js';
import { createSidecarId, isScopedSidecar, linkedMainId } from '../src/session-scope.ts';

test('only a side agent observes its linked main and gets a narrow history guard', async () => {
  const handlers = {};
  const requested = [];
  let bind;
  let context;
  let guard;
  let cwd = '/work';
  let question = 'Main-only text';
  apply({
    on(event, handler) { handlers[event] = handler; },
    sessionQuery: {
      async observeSession(parent, options) {
        requested.push(parent);
        assert.equal(options.projectionMode, 'none');
        return {
          header: { cwd },
          events: [{ type: 'user/message', data: {
            source: { kind: 'user' }, content: [{ type: 'text', text: question }],
          } }],
          [Symbol.dispose]() {},
        };
      },
    },
  });
  const ctx = {
    async inject(services, setup) {
      assert.deepEqual(services, ['commands']);
      setup({ commands: { register(definition) { bind = definition.handler; } } });
    },
    tools: { register() {}, guard(handler) { guard = handler; } },
    systemPrompt: {
      section(section) { assert.match(section.text, /linked main chat/); },
      context(definition) { context = definition.text; },
    },
  };
  const create = async (id, source) => {
    const agent = { id, ctx, session: { header: { cwd: '/work' } } };
    await handlers['agent/created']({ agent, source });
    return agent;
  };
  const enter = (agent, kind = 'user') => handlers['agent/pre-step']({
    agent, signal: new AbortController().signal,
  }, async () => ({ kind: 'enter', messages: [{ source: { kind } }] }));
  await enter(await create('session-ordinary'));
  assert.deepEqual(requested, []);
  assert.equal(guard, undefined);

  const parent = 'session-main';
  const id = createSidecarId(parent);
  assert.equal(isScopedSidecar(id), true);
  assert.equal(linkedMainId(id), parent);
  assert.equal(isScopedSidecar('session-sidecar-prefix-only'), false);
  for (const source of ['create', 'resume']) {
    const agent = await create(id, source);
    await enter(agent);
    assert.match(context(), /Main-only text/);
    await enter(agent, 'runtime-context');
    for (const name of ['bash', 'read', 'some_mcp_tool']) assert.equal(guard({ name }), undefined);
    assert.ok(guard({ name: 'session_search' }));
    assert.ok(guard({ name: 'list_session' }));
    assert.ok(guard({ name: 'session_event_trace', arguments: { session_id: parent } }));
    assert.ok(guard({ name: 'session_event_read', arguments: { session_id: 'session-unrelated' } }));
    for (const target of [undefined, parent, id]) {
      assert.equal(guard({ name: 'session_event_read', arguments: { session_id: target } }), undefined);
    }
  }
  assert.deepEqual(requested, [parent, parent]);
  const legacy = await create(createSidecarId(), 'resume');
  await enter(legacy);
  assert.equal(context(), '');
  assert.ok(guard({ name: 'session_event_read', arguments: { session_id: parent } }));
  assert.equal(bind({ rawInput: ' ' + parent }).kind, 'success');
  assert.equal(bind({ rawInput: ' session-other' }).kind, 'error');
  question = 'Latest main update';
  await enter(legacy);
  assert.match(context(), /Latest main update/);
  assert.equal(guard({ name: 'session_event_read', arguments: { session_id: parent } }), undefined);
  cwd = '/unrelated-workspace';
  await enter(legacy);
  assert.equal(context(), '');
  assert.ok(guard({ name: 'session_event_read', arguments: { session_id: parent } }));
});

test('only targeted storage paths are blocked by the Sidecar guard', async () => {
  const { touchesHistoryStorage } = await import('../src/storage-scope.ts');
  for (const command of [
    'find ~/.dsh/sessions -name "*.zstd"',
    'zstd -dc "$HOME/.dsh/sessions/session-example.jsonl.zstd"',
    'cd ~/.dsh && find sessions -type f',
    'ls "${DSH_HOME}/storages/session-query"',
  ]) assert.equal(touchesHistoryStorage('bash', { command }), true, command);
  assert.equal(touchesHistoryStorage('read', { file_path: '/Users/local/.dsh/./sessions/fixture' }), true);
  assert.equal(touchesHistoryStorage('bash', { command: 'find ./sessions -name "*.ts"' }), false);
  assert.equal(touchesHistoryStorage('bash', { command: 'rg "session" src/' }), false);
  assert.equal(touchesHistoryStorage('read', { file_path: '/workspace/.dsh/session-fixtures/fixtures.json' }), false);
});
