import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [serverLog, executablePath, evidence] = process.argv.slice(2);
if (!serverLog || !executablePath || !evidence) throw new Error('Usage: npm run test:browser -- <dsh web log> <Chrome executable> <evidence directory>');
await mkdir(evidence, { recursive: true });
const launch = (await readFile(serverLog, 'utf8')).match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?\S+)/)?.[1];
if (!launch) throw new Error('Start the isolated fixture Web profile and pass its local launch log.');
const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
page.setDefaultTimeout(14000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const composer = '[data-composer-input][contenteditable=true]';
const content = '[data-conversation-content]';
const modelButton = (scope, id) => scope.locator('button[aria-haspopup="menu"]:has([data-model-id="' + id + '"])');
const getThread = scope => scope.locator(content);
try {
  await page.goto(launch);
  const main = page.locator(content + ':not([data-sidecar-chat] *)');
  await page.locator('[data-row-key^="workspace:"]').first().waitFor();
  await page.getByText('New Session', { exact: true }).first().click();
  await main.locator(composer).waitFor();
  await main.locator(composer).fill('UnrelatedArchive');
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await main.getByText('OTHER-SESSION-FIXTURE-98F4', { exact: true }).waitFor();
  const currentId = () => main.getAttribute('data-conversation-session');
  const unrelatedId = await currentId();
  await page.getByText('New Session', { exact: true }).first().click();
  await page.waitForFunction(({ selector, previous }) => {
    const next = document.querySelector(selector)?.getAttribute('data-conversation-session');
    return Boolean(next && next !== previous);
  }, { selector: content + ':not([data-sidecar-chat] *)', previous: unrelatedId });
  await main.locator(composer).waitFor();
  await main.locator(composer).fill('Original question');
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await main.getByText('Answered by fixture-main', { exact: true }).waitFor();
  const parent = await currentId();
  assert.ok(parent);
  const side = page.locator('[data-sidecar-chat]').filter({ visible: true });
  await page.getByRole('button', { name: 'Side chat', exact: true }).click();
  await side.locator(composer).waitFor();
  assert.equal(await side.getByText('Original question', { exact: true }).count(), 0);
  assert.equal(await side.getByText('Answered by fixture-main', { exact: true }).count(), 0);
  const child = await getThread(side).getAttribute('data-conversation-session');
  assert.ok(child?.startsWith('session-sidecar-') && child !== parent);
  await modelButton(side, 'fixture-main').click();
  const menu = page.getByRole('menu').filter({ visible: true });
  const drill = menu.getByRole('menuitem').filter({ has: page.locator('[data-model-id="fixture-main"]') });
  if (await drill.count()) await drill.click();
  await menu.getByRole('menuitemradio').filter({ has: page.locator('[data-model-id="fixture-side"]') }).click();
  await modelButton(side, 'fixture-side').waitFor();
  await modelButton(main, 'fixture-main').waitFor();
  await side.locator(composer).fill('Side question');
  await side.getByRole('button', { name: 'Send message', exact: true }).click();
  await side.getByText('Answered by fixture-side', { exact: true }).waitFor();
  assert.equal(await main.getByText('Side question', { exact: true }).count(), 0);
  assert.equal(await currentId(), parent);
  await page.screenshot({ path: join(evidence, 'independent-models.png') });
  await side.locator(composer).fill('Inspect quoted context');
  const actions = side.getByRole('group', { name: 'Side chat actions' });
  await actions.getByRole('button', { name: 'Quote main', exact: true }).click();
  await side.locator(composer).filter({ hasText: /Inspect quoted context[\s\S]*Original question/ }).waitFor();
  assert.equal(await main.getByText('Inspect quoted context', { exact: true }).count(), 0);
  await side.getByRole('button', { name: 'Send message', exact: true }).click();
  await side.getByText('Quoted context confirmed by fixture-side', { exact: true }).waitFor();
  await main.locator(composer).fill('Keep my main draft');
  await actions.getByRole('button', { name: 'Draft to main', exact: true }).click();
  await main.locator(composer).filter({ hasText: /Keep my main draft[\s\S]*Quoted context confirmed by fixture-side/ }).waitFor();
  assert.equal(await main.getByText('Returned note confirmed by fixture-main', { exact: true }).count(), 0);
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await main.getByText('Returned note confirmed by fixture-main', { exact: true }).waitFor();
  await page.reload();
  await side.getByText('Answered by fixture-side', { exact: true }).waitFor();
  assert.equal(await getThread(side).getAttribute('data-conversation-session'), child);
  await modelButton(side, 'fixture-side').waitFor();
  await modelButton(main, 'fixture-main').waitFor();
  assert.equal(await currentId(), parent);

  for (const [prompt, expected] of [
    ['Check refreshed main', 'Current main excerpt confirmed'],
    ['Check normal tool', 'Side normal tool confirmed'],
    ['Check linked main tool', 'Linked main tool confirmed'],
    ['Check unauthorized lookup', 'Unrelated lookup blocked'],
    ['Check unauthorized search', 'Broad search blocked'],
    ['Check workspace shell', 'Workspace shell confirmed'],
    ['Check storage enumeration', 'Storage enumeration blocked'],
  ]) {
    await side.locator(composer).fill(prompt);
    await side.getByRole('button', { name: 'Send message', exact: true }).click();
    await side.getByText(expected, { exact: true }).waitFor();
  }
  await side.locator(composer).fill('Read the selected reference ');
  await side.locator(composer).press('End');
  await page.keyboard.type('@UnrelatedArchive');
  await page.getByRole('option', { name: /UnrelatedArchive/ }).click();
  await side.getByRole('button', { name: 'Send message', exact: true }).click();
  await side.getByText('Explicit session reference confirmed', { exact: true }).waitFor();
  assert.equal(await main.getByText('OTHER-SESSION-FIXTURE-98F4', { exact: true }).count(), 0);

  await main.locator(composer).fill('/side');
  await main.locator(composer).press('Enter');
  await page.waitForFunction(({ selector, previous }) => {
    return [...document.querySelectorAll(selector)].some(node =>
      node.getClientRects().length > 0 && node.dataset.conversationSession !== previous);
  }, { selector: '[data-sidecar-chat] ' + content, previous: child });
  assert.equal(await main.getByText('/side', { exact: true }).count(), 0);

  await main.locator(composer).fill('/side Why is this independent?');
  await main.locator(composer).press('Enter');
  const sideDraft = side.locator(composer);
  await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(input =>
    input.getClientRects().length > 0 && input.textContent.trim() === 'Why is this independent?'),
    '[data-sidecar-chat] ' + composer);
  assert.equal(await side.getByText('Why is this independent?', { exact: true }).count(), 1);
  assert.equal(await main.getByText('/side Why is this independent?', { exact: true }).count(), 0);
  assert.equal(await sideDraft.innerText(), 'Why is this independent?');

  const answer = main.locator('[data-text-interaction-source]').filter({ hasText: 'Answered by fixture-main' }).last();
  await answer.evaluate(element => {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
    const rect = element.getBoundingClientRect();
    element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: rect.left + 5, clientY: rect.top + 5 }));
  });
  await page.getByRole('button', { name: 'Ask in side chat', exact: true }).click();
  const quoted = sideDraft.filter({ hasText: /Excerpt from the main chat:[\s\S]*Answered by fixture-main/ });
  await quoted.waitFor();
  assert.equal(await currentId(), parent);
  await page.screenshot({ path: join(evidence, 'quoted-draft.png') });
  await page.reload();
  await quoted.waitFor();
  assert.equal(await currentId(), parent);
  assert.deepEqual(errors, []);
  console.log('PASS: official Web runtime, header entry, child model switch, ordinary tool execution, linked-history access, unrelated lookup refusal, explicit foreign reference, explicit context and return drafts, slash and selected text, reload.');
} catch (error) {
  await page.screenshot({ path: join(evidence, 'failed.png') }).catch(() => {});
  console.error(errors.map(error => error.replace(/https?:\/\/\S+/g, '[url]')));
  throw error;
} finally {
  await browser.close();
}
