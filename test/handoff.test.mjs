import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handoffRequestId } from '../src/handoff.ts';
import { watchHandoff } from '../src/client/handoff.ts';

const owner = { kind: 'user', rpcId: 'direct-prompt' };
const user = (text, source = owner) => ({ source, content: [{ type: 'text', text }] });

test('only a current direct owner instruction authorizes the sidecar handoff', () => {
  for (const text of ['Send this to the linked main chat.', '请把这三条建议发给主会话', '发给主会话。',
    'Please forward the checklist to the main thread.', 'Send "All ready?" to the main chat.']) assert.ok(handoffRequestId(user(text), 'side-1'), text);
  for (const text of ['Summarize this.', 'Can you send this to the main chat?', '发给主会话可以吗？', '发给主会话行不行', '转发给主会话吗',
    '不要发给主会话。', '把结论发给主会话，但不要发送。', '“把建议发给主会话”',
    'Summarize: “Send this to the linked main chat.”', 'Send me a summary of “Send this to the main chat”', 'Send suggestions but do not send to the main chat.']) {
    assert.equal(handoffRequestId(user(text), 'side-1'), undefined, text);
  }
  const explicit = user('Send this to the main chat.');
  assert.equal(handoffRequestId(explicit, 'side-1'), handoffRequestId(explicit, 'side-1'));
  assert.notEqual(handoffRequestId(explicit, 'side-1'), handoffRequestId(explicit, 'side-2'));
  for (const source of [{ kind: 'user' }, { ...owner, principal: { kind: 'guest' } }, { kind: 'plugin' }, { kind: 'retry' }]) {
    assert.equal(handoffRequestId(user('Send this to the main chat.', source), 'side-1'), undefined);
  }
});

test('relay requires a live approved tool call on this link and ignores duplicate result notifications', async () => {
  const calls = [];
  const notifications = [];
  let listener;
  let snapshot = { revision: 0, change: { kind: 'replace', entries: [] } };
  const eventSource = {
    getSnapshot: () => snapshot,
    subscribe(callback) { listener = callback; return () => { listener = undefined; }; },
  };
  const sessions = { async using(id, _options, use) {
    return use({ binding: { session: { async prompt(content, mode, _signal, request) {
      calls.push({ id, content, mode, request });
      return { ok: true, value: { accepted: true } };
    } } } });
  } };
  const controller = new AbortController();
  const stop = watchHandoff(sessions, { binding: { eventSource } }, { child: 'session-side', parent: 'session-main' },
    controller.signal, status => notifications.push(status));
  const emit = (type, data, kind = 'append') => {
    snapshot = { revision: snapshot.revision + 1, change: { kind, entries: [{ type: 'event', event: { type, data } }] } };
    listener();
  };
  const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const tool = 'sidecar_send_to_main';
  const result = (callId, parent = 'session-main') => ({ message: { toolCallId: callId }, meta: {
    kind: tool, request: { id, parent, text: 'Three chairs.' },
  } });
  emit('tool/call', { callId: 'old', name: tool }, 'replace');
  emit('tool/result', result('old'));
  emit('tool/call', { callId: 'wrong', name: tool });
  emit('tool/result', result('wrong', 'session-other'));
  emit('tool/call', { callId: 'live', name: tool });
  emit('tool/result', result('live'));
  listener();
  emit('tool/result', result('live'));
  await new Promise(resolve => setImmediate(resolve));
  stop();
  assert.deepEqual(calls, [{ id: 'session-main', content: [{ type: 'text', text: '[Side chat]\nThree chairs.' }],
    mode: 'queue', request: id }]);
  assert.deepEqual(notifications, ['handoffAccepted']);
});
