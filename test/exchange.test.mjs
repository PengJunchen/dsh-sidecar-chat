import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestExchange } from '../src/client/exchange.ts';
import { sidechatAddress, parseSidechatAddress } from '../src/client/link.ts';

const event = (type, data = {}) => ({ type: 'event', event: { type, data } });
const user = (text, kind = 'user') => event('user/message', { source: { kind }, content: [{ type: 'text', text }] });
const answer = (...content) => event('assistant/message', { message: { content } });
const text = text => ({ type: 'text', text });

test('a sidebar address stores identities only and distinguishes legacy forks', () => {
  const link = { parent: 'session-main', child: 'session-side' };
  const address = sidechatAddress(link.parent, link.child);
  assert.deepEqual(parseSidechatAddress(address), link);
  assert.deepEqual(parseSidechatAddress(address.replace('session-main/', '')), { child: link.child });
  for (const invalid of [address + '/more', address.replace('session-side','session-main'), address + '?query', address + '%2f']) {
    assert.equal(parseSidechatAddress(invalid), undefined);
  }
});

test('only the latest completed turn contributes visible text to an explicit quote', () => {
  const completed = event('turn/end', { reason: { kind: 'completed' } });
  const events = [
    event('turn/start'), user('older'), answer(text('previous')), completed,
    event('turn/start'), user('latest human'), user('synthetic', 'context'),
    answer(text('intermediate')), event('tool/result', { text: 'secret tool data' }),
    answer({ type: 'reasoning', text: 'private reasoning' }, text('visible reply')), completed,
    event('turn/start'), user('still running'),
    { type: 'transient', event: { type: 'assistant/live-chunk' } },
  ];
  assert.deepEqual(latestExchange(events), { question: 'latest human', answer: 'visible reply' });
  assert.deepEqual(latestExchange(events.slice(9)), { question: '', answer: 'visible reply' });
  assert.equal(latestExchange(events.slice(-2)), undefined);
  assert.deepEqual(latestExchange(events.slice(-2), { allowQuestion: true }), { question: 'still running', answer: '' });
});
