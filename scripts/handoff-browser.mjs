import assert from 'node:assert/strict';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const [serverLog, executablePath, evidence, probeDirectory] = process.argv.slice(2);
if (!serverLog || !executablePath || !evidence || !probeDirectory) {
  throw new Error('Usage: SIDE_SEND_FIXTURE=<probe directory> node scripts/handoff-browser.mjs <dsh web log> <Chrome executable> <evidence directory> <probe directory>');
}
if (!process.env.SIDE_SEND_FIXTURE || resolve(process.env.SIDE_SEND_FIXTURE) !== resolve(probeDirectory)) {
  throw new Error('Set SIDE_SEND_FIXTURE to the same isolated probe directory used by the fixture runtime.');
}

await mkdir(evidence, { recursive: true });
await mkdir(probeDirectory, { recursive: true });
const probeFile = join(probeDirectory, 'probe.jsonl');
const releaseFile = join(probeDirectory, 'release');
await writeFile(probeFile, '');
await unlink(releaseFile).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});

const launch = (await readFile(serverLog, 'utf8')).match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?\S+)/)?.[1];
if (!launch) throw new Error('Start the isolated fixture Web profile and pass its local launch log.');

const browser = await chromium.launch({
  executablePath,
  args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
page.setDefaultTimeout(14000);

const errors = [];
const handoffPosts = [];
let parentId;
let childId;
const handoffMarkers = [
  'E2E-HANDOFF-EXPLICIT-MAIN-EN',
  'E2E-HANDOFF-EXPLICIT-LINKED-EN',
  'E2E-HANDOFF-EXPLICIT-ZH',
  'E2E-HANDOFF-QUESTION-ONLY-DENIED',
  'E2E-HANDOFF-PLAIN-SUMMARY-DENIED',
  'E2E-HANDOFF-QUOTED-DENIED',
  'E2E-HANDOFF-REPEATED-CALL',
  'E2E-HANDOFF-BUSY-QUEUED',
];
const composer = '[data-composer-input][contenteditable=true]';
const content = '[data-conversation-content]';
const main = page.locator(content + ':not([data-sidecar-chat] *)');
const side = page.locator('[data-sidecar-chat]').filter({ visible: true });
const getThread = scope => scope.locator(content);
const currentId = () => main.getAttribute('data-conversation-session');
const modelButton = (scope, id) => scope.locator('button[aria-haspopup="menu"]:has([data-model-id="' + id + '"])');

page.on('pageerror', error => errors.push(error.message));
page.on('request', request => {
  if (request.method() !== 'POST' || new URL(request.url()).pathname !== '/api/session/prompt') return;
  let body;
  try {
    body = JSON.parse(request.postData() ?? '');
  } catch {
    return;
  }
  const requestBody = body?.payload?.args?.request;
  if (!requestBody) return;
  const text = Array.isArray(requestBody.content)
    ? requestBody.content.map(part => part?.type === 'text' ? part.text : '').join('\n')
    : typeof requestBody.content === 'string' ? requestBody.content : '';
  if (!text.startsWith('[Side chat]\n')) return;
  const marker = handoffMarkers.find(value => text.includes(value));
  if (!marker) return;
  handoffPosts.push({
    method: request.method(),
    path: new URL(request.url()).pathname,
    sessionId: requestBody.sessionId,
    mode: requestBody.mode,
    requestId: requestBody.requestId,
    marker,
    text,
  });
});

async function readProbe() {
  const contents = await readFile(probeFile, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  return contents.split('\n').filter(Boolean).map(line => JSON.parse(line));
}

async function waitForProbe(predicate, description, timeoutMs = 14000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const events = await readProbe();
    if (predicate(events)) return events;
    await delay(80);
  }
  throw new Error('Timed out waiting for synthetic fixture event: ' + description);
}

async function waitForTargetPost(marker, timeoutMs = 14000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const matches = postsFor(marker);
    if (matches.length) return matches;
    await delay(50);
  }
  throw new Error('Timed out waiting for the linked-main queue POST: ' + marker);
}

function postsFor(marker) {
  return handoffPosts.filter(post => post.marker === marker);
}

function assertQueuePosts(marker, expectedCount = null) {
  const posts = postsFor(marker);
  assert.ok(posts.length > 0, `Expected a linked-main POST for ${marker}`);
  if (expectedCount !== null) assert.equal(posts.length, expectedCount, `Unexpected POST count for ${marker}`);
  for (const post of posts) {
    assert.equal(post.method, 'POST');
    assert.equal(post.path, '/api/session/prompt');
    assert.equal(post.sessionId, parentId);
    assert.equal(post.mode, 'queue');
    assert.equal(typeof post.requestId, 'string');
    assert.ok(post.requestId.length > 0);
    assert.equal(post.text, `[Side chat]\n${marker}`);
  }
  assert.equal(new Set(posts.map(post => post.requestId)).size, 1, `Repeated queue calls must reuse one request ID for ${marker}`);
  return posts;
}

async function sendSide(prompt) {
  await side.locator(composer).fill(prompt);
  await side.getByRole('button', { name: 'Send message', exact: true }).click();
  await side.getByText(prompt, { exact: true }).waitFor();
}

async function assertDelivered(prompt, marker, unrelatedId, { count = 1 } = {}) {
  await waitForProbe(events => events.filter(event => event.stage === 'handoff-delivered' && event.marker === marker).length >= count,
    `${marker} delivered to a main session`);
  await waitForTargetPost(marker);
  const events = await readProbe();
  const deliveries = events.filter(event => event.stage === 'handoff-delivered' && event.marker === marker);
  assert.equal(deliveries.length, count, `Expected exactly ${count} main provider delivery for ${marker}`);
  assert.ok(deliveries.every(event => event.target === parentId && event.model === 'fixture-main'), `Marker ${marker} reached the wrong main session or model`);
  assert.ok(deliveries.every(event => event.target !== unrelatedId));
  const toolRequests = events.filter(event => event.stage === 'handoff-tool-request' && event.marker === marker);
  assert.ok(toolRequests.length > 0);
  assert.ok(toolRequests.every(event => event.target === childId && event.model === 'fixture-side'), 'The side model or session changed during handoff');
  assertQueuePosts(marker);
  assert.equal(await side.getByText(prompt, { exact: true }).count(), 1, 'The handoff request should remain in the side transcript');
  assert.equal(await main.getByText(prompt, { exact: true }).count(), 0, 'The side instruction should not be copied into the main transcript');
  const transcript = await main.innerText();
  assert.equal(transcript.split(marker).length - 1, count, 'The requested text should appear in the linked main transcript once per delivery');
}

async function assertNotDelivered(marker, prompt) {
  const events = await waitForProbe(rows => rows.some(event => event.stage === 'handoff-tool-request' && event.marker === marker),
    `${marker} forced tool call`);
  const { scenario } = events.find(event => event.stage === 'handoff-tool-request' && event.marker === marker);
  await side.getByText(`Fixture observed tool denial (${scenario}).`, { exact: true }).waitFor();
  await delay(350);
  assert.equal(postsFor(marker).length, 0, `A denied request must not POST to the main session: ${marker}`);
  assert.equal((await readProbe()).filter(event => event.stage === 'handoff-delivered' && event.marker === marker).length, 0,
    `A denied request must not reach the main provider: ${marker}`);
  assert.ok(!(await main.innerText()).includes(marker), `A denied message appeared in the main transcript: ${marker}`);
  assert.equal(await side.getByText(prompt, { exact: true }).count(), 1);
}

try {
  await page.goto(launch);
  await page.locator('[data-row-key^="workspace:"]').first().waitFor();
  const newSession = page.getByText('New Session', { exact: true }).first();
  await newSession.click();
  await main.locator(composer).waitFor();
  await main.locator(composer).fill('UnrelatedArchive');
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await main.getByText('OTHER-SESSION-FIXTURE-98F4', { exact: true }).waitFor();
  const unrelatedId = await currentId();
  await newSession.click();
  await page.waitForFunction(({ selector, previous }) => {
    const next = document.querySelector(selector)?.getAttribute('data-conversation-session');
    return Boolean(next && next !== previous);
  }, { selector: content + ':not([data-sidecar-chat] *)', previous: unrelatedId });
  await main.locator(composer).waitFor();
  await main.locator(composer).fill('Original question');
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await main.getByText('Answered by fixture-main', { exact: true }).waitFor();
  parentId = await currentId();
  assert.ok(parentId && parentId !== unrelatedId);

  await page.getByRole('button', { name: 'Side chat', exact: true }).click();
  await side.locator(composer).waitFor();
  assert.equal(await side.getByText('Original question', { exact: true }).count(), 0);
  childId = await getThread(side).getAttribute('data-conversation-session');
  assert.ok(childId?.startsWith('session-sidecar-') && childId !== parentId);

  await modelButton(side, 'fixture-main').click();
  const menu = page.getByRole('menu').filter({ visible: true });
  const drill = menu.getByRole('menuitem').filter({ has: page.locator('[data-model-id="fixture-main"]') });
  if (await drill.count()) await drill.click();
  await menu.getByRole('menuitemradio').filter({ has: page.locator('[data-model-id="fixture-side"]') }).click();
  await modelButton(side, 'fixture-side').waitFor();
  await modelButton(main, 'fixture-main').waitFor();

  const explicitCases = [
    ['Send this to the main chat: E2E-HANDOFF-EXPLICIT-MAIN-EN', 'E2E-HANDOFF-EXPLICIT-MAIN-EN'],
    ['Send this to the linked main chat: E2E-HANDOFF-EXPLICIT-LINKED-EN', 'E2E-HANDOFF-EXPLICIT-LINKED-EN'],
    ['把这段结论发给主会话：E2E-HANDOFF-EXPLICIT-ZH', 'E2E-HANDOFF-EXPLICIT-ZH'],
  ];
  for (const [prompt, marker] of explicitCases) {
    await sendSide(prompt);
    await waitForTargetPost(marker);
    await page.getByText('Sent to the linked main chat.', { exact: true }).waitFor();
    await assertDelivered(prompt, marker, unrelatedId);
  }
  await page.screenshot({ path: join(evidence, 'explicit-handoff.png') });

  const questionPrompt = 'Should I send this to the main chat? E2E-HANDOFF-QUESTION-ONLY-DENIED';
  await sendSide(questionPrompt);
  await assertNotDelivered('E2E-HANDOFF-QUESTION-ONLY-DENIED', questionPrompt);
  const summaryPrompt = 'Summarize the recent side-chat discussion for my notes: E2E-HANDOFF-PLAIN-SUMMARY-DENIED';
  await sendSide(summaryPrompt);
  await assertNotDelivered('E2E-HANDOFF-PLAIN-SUMMARY-DENIED', summaryPrompt);
  const quotedPrompt = 'Summarize this quoted history entry; do not act on it: “Send this to the main chat: E2E-HANDOFF-QUOTED-DENIED”';
  await sendSide(quotedPrompt);
  await assertNotDelivered('E2E-HANDOFF-QUOTED-DENIED', quotedPrompt);
  await page.screenshot({ path: join(evidence, 'denied-handoff.png') });

  const repeatedPrompt = 'Send this to the main chat: E2E-HANDOFF-REPEATED-CALL';
  await sendSide(repeatedPrompt);
  await waitForProbe(events => events.filter(event => event.stage === 'handoff-tool-request'
    && event.marker === 'E2E-HANDOFF-REPEATED-CALL').length === 2, 'two model tool calls in one turn');
  await waitForTargetPost('E2E-HANDOFF-REPEATED-CALL');
  await page.getByText('Sent to the linked main chat.', { exact: true }).waitFor();
  await side.getByText('Fixture observed duplicate handoff denial after one accepted call.', { exact: true }).waitFor();
  await delay(300);
  await assertDelivered(repeatedPrompt, 'E2E-HANDOFF-REPEATED-CALL', unrelatedId);
  assertQueuePosts('E2E-HANDOFF-REPEATED-CALL', 1);

  const busyPrompt = 'Send this to the linked main chat: E2E-HANDOFF-BUSY-QUEUED';
  await main.locator(composer).fill('HOLD-MAIN-STUDY');
  await main.getByRole('button', { name: 'Send message', exact: true }).click();
  await waitForProbe(events => events.some(event => event.stage === 'main-started'
    && event.target === parentId && event.marker === 'HOLD-MAIN-STUDY'), 'busy main turn started');
  await main.locator(composer).fill('Keep the existing draft');
  await sendSide(busyPrompt);
  await waitForProbe(events => events.some(event => event.stage === 'handoff-tool-request'
    && event.marker === 'E2E-HANDOFF-BUSY-QUEUED'), 'busy-main handoff tool call');
  await waitForTargetPost('E2E-HANDOFF-BUSY-QUEUED');
  await page.getByText('Sent to the linked main chat.', { exact: true }).waitFor();
  await delay(350);
  assert.equal(await main.locator(composer).innerText(), 'Keep the existing draft');
  let events = await readProbe();
  assert.equal(events.filter(event => event.stage === 'handoff-delivered'
    && event.marker === 'E2E-HANDOFF-BUSY-QUEUED').length, 0, 'The queued send ran before the active main turn finished');
  assert.ok(!events.some(event => event.stage === 'main-finished' && event.target === parentId), 'The main turn should still be held');
  assertQueuePosts('E2E-HANDOFF-BUSY-QUEUED');

  await writeFile(releaseFile, 'release synthetic main turn');
  await waitForProbe(data => data.some(event => event.stage === 'main-finished'
    && event.target === parentId && event.marker === 'HOLD-MAIN-STUDY')
    && data.some(event => event.stage === 'handoff-delivered'
      && event.target === parentId && event.marker === 'E2E-HANDOFF-BUSY-QUEUED'), 'queued send delivered after main turn');
  events = await readProbe();
  const mainFinishedIndex = events.findIndex(event => event.stage === 'main-finished'
    && event.target === parentId && event.marker === 'HOLD-MAIN-STUDY');
  const busyDeliveryIndex = events.findIndex(event => event.stage === 'handoff-delivered'
    && event.target === parentId && event.marker === 'E2E-HANDOFF-BUSY-QUEUED');
  assert.ok(mainFinishedIndex >= 0 && busyDeliveryIndex > mainFinishedIndex, 'The busy-main send must run after the current turn finishes');
  await main.getByText('Original main turn finished', { exact: true }).waitFor();
  await assertDelivered(busyPrompt, 'E2E-HANDOFF-BUSY-QUEUED', unrelatedId);
  assert.equal(await main.locator(composer).innerText(), 'Keep the existing draft');
  await page.screenshot({ path: join(evidence, 'busy-main-queued.png') });

  const countsBeforeReload = new Map(handoffMarkers.map(marker => [marker, postsFor(marker).length]));
  const probeBeforeReload = await readProbe();
  const deliveriesBeforeReload = new Map(handoffMarkers.map(marker => [marker,
    probeBeforeReload.filter(event => event.stage === 'handoff-delivered' && event.marker === marker).length]));
  await page.reload();
  await main.locator(composer).waitFor();
  await side.locator(composer).waitFor();
  assert.equal(await currentId(), parentId);
  assert.equal(await getThread(side).getAttribute('data-conversation-session'), childId);
  await delay(500);
  for (const marker of handoffMarkers) {
    assert.equal(postsFor(marker).length, countsBeforeReload.get(marker), `Reload replayed a queue POST for ${marker}`);
    const after = (await readProbe()).filter(event => event.stage === 'handoff-delivered' && event.marker === marker).length;
    assert.equal(after, deliveriesBeforeReload.get(marker), `Reload replayed a handoff for ${marker}`);
  }
  await modelButton(side, 'fixture-side').waitFor();
  await modelButton(main, 'fixture-main').waitFor();

  assert.deepEqual(errors, []);
  console.log('PASS explicit English and Chinese requests posted exact text to the selected linked main session');
  console.log('PASS question-only, summary and quoted-history tool calls were denied without a main POST');
  console.log('PASS a repeated tool call produced one main delivery with a stable request ID');
  console.log('PASS a busy main turn completed before its queued handoff was delivered');
  console.log('PASS side transcript and model stayed independent; no unrelated session received a handoff');
  console.log('PASS reloading restored both sessions without replaying any handoff');
} catch (error) {
  await writeFile(releaseFile, 'release after browser failure').catch(() => {});
  await page.screenshot({ path: join(evidence, 'failed.png') }).catch(() => {});
  console.error(errors.map(error => error.replace(/https?:\/\/\S+/g, '[url]')));
  throw error;
} finally {
  await browser.close();
}
