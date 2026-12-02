import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sidePrompt, selectionDraft } from '../src/client/prompt.ts';

test('/side with arguments claims exactly that command', () => {
  assert.equal(sidePrompt('/side  Why? '), 'Why?');
  assert.equal(sidePrompt('/side\nWhy?\nHow?'), 'Why?\nHow?');
  for (const line of ['/side', '/side  ', '/sidebar hello', '/side-note hello', 'say /side why']) {
    assert.equal(sidePrompt(line), undefined);
  }
});

test('selected text opens as a bounded literal excerpt in an editable draft', () => {
  assert.equal(selectionDraft(' one\r\ntwo ', 'Excerpt'), 'Excerpt:\n> one\n> two\n\n');
  const result = selectionDraft('😀'.repeat(4001), 'Excerpt');
  assert.ok(result.endsWith('…\n\n'));
  assert.equal([...result.match(/> (.*)…/u)[1]].length, 4000);
});
