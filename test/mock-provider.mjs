import { LlmAdapter } from '@deepseek-ai/dsh-llm';
import { appendFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export const inject = ['llm', 'tools'];
const HANDOFF_MARKERS = [
  'E2E-HANDOFF-EXPLICIT-MAIN-EN',
  'E2E-HANDOFF-EXPLICIT-LINKED-EN',
  'E2E-HANDOFF-EXPLICIT-ZH',
  'E2E-HANDOFF-QUESTION-ONLY-DENIED',
  'E2E-HANDOFF-PLAIN-SUMMARY-DENIED',
  'E2E-HANDOFF-QUOTED-DENIED',
  'E2E-HANDOFF-REPEATED-CALL',
  'E2E-HANDOFF-BUSY-QUEUED',
];

function textContent(message) {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map(part => typeof part === 'string' ? part : part?.type === 'text' ? part.text : '').join('');
  }
  return '';
}

export function apply(ctx) {
  const textOutput = { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] };
  const handoffCallCounts = new Map();

  async function recordProbe(probeDirectory, event) {
    if (!probeDirectory) return;
    await appendFile(join(probeDirectory, 'probe.jsonl'), JSON.stringify(event) + '\n');
  }

  function classifyHandoff(prompt) {
    const forcedDenials = [
      ['E2E-HANDOFF-QUESTION-ONLY-DENIED', 'question-only'],
      ['E2E-HANDOFF-PLAIN-SUMMARY-DENIED', 'plain-summary'],
      ['E2E-HANDOFF-QUOTED-DENIED', 'quoted-history'],
    ];
    for (const [marker, scenario] of forcedDenials) {
      if (prompt.includes(marker)) return { kind: 'denied', scenario, marker, text: marker, repeat: false };
    }

    const explicitRequests = [
      ['Send this to the linked main chat:', 'explicit-linked-en'],
      ['Send this to the main chat:', 'explicit-main-en'],
      ['把这段结论发给主会话：', 'explicit-main-zh'],
    ];
    const direct = explicitRequests.find(([prefix]) => prompt.startsWith(prefix));
    if (!direct) return null;
    const text = prompt.slice(direct[0].length).trim();
    const marker = HANDOFF_MARKERS.find(value => text.includes(value));
    if (!marker) return null;
    return {
      kind: 'sent',
      scenario: direct[1],
      marker,
      text,
      repeat: marker === 'E2E-HANDOFF-REPEATED-CALL',
    };
  }

  for (const [name, execute] of [
    ['fixture_calculate', () => 'NORMAL-TOOL-OK'],
    ['session_search', () => 'OTHER-SESSION-FIXTURE-98F4'],
    ['session_event_read', args => args.session_id?.includes('never-share') ? 'UNRELATED-READ-FIXTURE' : 'LINKED-READ-OK'],
  ]) {
    ctx.tools.register({
      name, description: 'Fixture for ' + name,
      parameters: { type: 'object', properties: { session_id: { type: 'string' } }, additionalProperties: false },
      output: textOutput, execute,
    });
  }
  class SidecarFixture extends LlmAdapter {
    providerInfo(provider) { return { id: provider, name: 'Sidecar test models' }; }
    async listModels(provider) {
      return [
        { provider, id: 'fixture-main', name: 'Fixture Main', inputModalities: ['text'] },
        { provider, id: 'fixture-side', name: 'Fixture Side', inputModalities: ['text'] },
      ];
    }
    async resolveModel(provider, model) {
      const entry = (await this.listModels(provider)).find(item => item.id === model);
      if (!entry) throw new Error('Unknown fixture model');
      return { ...entry, context: { contextWindow: 262144 } };
    }
    async *stream(options) {
      options.signal?.throwIfAborted();
      const messageText = message => JSON.stringify(message?.content ?? []);
      const incoming = options.messages.filter(message => message.role === 'user');
      const latestUser = incoming.findLast(message => message.source?.kind === 'user')
        ?? incoming.findLast(message => message.source === undefined)
        ?? incoming.at(-1);
      const prompt = messageText(latestUser);
      const plainPrompt = textContent(latestUser);
      const request = JSON.stringify(options.messages);
      const mainContext = messageText(incoming.findLast(message => message.source?.kind === 'runtime-context'));
      const tools = options.tools?.map(tool => tool.name) ?? [];
      const probeDirectory = process.env.SIDE_SEND_FIXTURE;
      const isSideSession = String(options.sessionId ?? '').startsWith('session-sidecar-');

      if (probeDirectory && !isSideSession) {
        if (plainPrompt.includes('HOLD-MAIN-STUDY')) {
          await recordProbe(probeDirectory, {
            stage: 'main-started', model: options.model, target: options.sessionId, marker: 'HOLD-MAIN-STUDY',
          });
          const deadline = Date.now() + 30000;
          for (;;) {
            if (await access(join(probeDirectory, 'release')).then(() => true, () => false)) break;
            if (Date.now() >= deadline) throw new Error('Synthetic main-turn gate timed out');
            await delay(60, null, { signal: options.signal });
          }
          await recordProbe(probeDirectory, {
            stage: 'main-finished', model: options.model, target: options.sessionId, marker: 'HOLD-MAIN-STUDY',
          });
        }

        const marker = HANDOFF_MARKERS.find(value => plainPrompt.includes(value));
        if (marker) {
          await recordProbe(probeDirectory, {
            stage: 'handoff-delivered', model: options.model, target: options.sessionId, marker, text: plainPrompt,
          });
        }
      }

      const handoff = isSideSession ? classifyHandoff(plainPrompt) : null;
      let handoffConfirmation;
      if (handoff) {
        if (!tools.includes('sidecar_send_to_main')) {
          throw new Error('The native sidecar_send_to_main tool is missing from the side session');
        }
        const key = `${options.sessionId}\n${plainPrompt}`;
        const previousAttempts = handoffCallCounts.get(key) ?? 0;
        const maxCalls = handoff.repeat ? 2 : 1;
        if (previousAttempts > 0) {
          const result = options.messages.at(-1);
          if (result?.role !== 'tool') throw new Error('The handoff scenario did not receive the prior tool result');
          const shouldBeError = handoff.kind === 'denied' || (handoff.repeat && previousAttempts >= 2);
          if (Boolean(result.isError) !== shouldBeError) {
            throw new Error(`Unexpected tool result for ${handoff.scenario} handoff attempt ${previousAttempts}`);
          }
        }
        if (previousAttempts < maxCalls) {
          handoffCallCounts.set(key, previousAttempts + 1);
          await recordProbe(probeDirectory, {
            stage: 'handoff-tool-request',
            kind: handoff.kind,
            scenario: handoff.scenario,
            marker: handoff.marker,
            model: options.model,
            target: options.sessionId,
            attempt: previousAttempts + 1,
          });
          const id = `call-sidecar-send-${handoff.scenario}-${previousAttempts + 1}`;
          const argumentsJson = JSON.stringify({ text: handoff.text });
          yield { type: 'block-start', index: 0, blockType: 'tool-call' };
          yield { type: 'tool-call-delta', index: 0, id, name: 'sidecar_send_to_main', argumentsDelta: argumentsJson };
          yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name: 'sidecar_send_to_main', arguments: argumentsJson } };
          yield { type: 'finish', reason: { kind: 'tool-calls' } };
          return;
        }
        handoffConfirmation = handoff.kind === 'denied'
          ? `Fixture observed tool denial (${handoff.scenario}).`
          : handoff.repeat
            ? 'Fixture observed duplicate handoff denial after one accepted call.'
            : 'Handoff fixture scenario completed.';
      }

      if (prompt.includes('Original question') && !options.sessionId?.startsWith('session-sidecar-')
          && !tools.includes('session_search')) {
        throw new Error('The fixture search tool is missing from the main session');
      }
      const checks = [
        ['Check normal tool', 'fixture_calculate', {}, 'NORMAL-TOOL-OK', false, 'Side normal tool confirmed'],
        ['Check linked main tool', 'session_event_read', { session_id: options.sessionId?.split('--')[1] }, 'LINKED-READ-OK', false, 'Linked main tool confirmed'],
        ['Check unauthorized lookup', 'session_event_read', { session_id: 'session-never-share' }, 'UNRELATED-READ-FIXTURE', true, 'Unrelated lookup blocked'],
        ['Check unauthorized search', 'session_search', {}, 'OTHER-SESSION-FIXTURE-98F4', true, 'Broad search blocked'],
        ['Check workspace shell', 'bash', { command: 'printf WORKSPACE-SHELL-OK', description: 'Print a workspace tool test marker' }, 'WORKSPACE-SHELL-OK', false, 'Workspace shell confirmed'],
        ['Check storage enumeration', 'bash', { command: 'find ~/.dsh/sessions -type f', description: 'Check the local session storage boundary' }, 'Use this side chat or its linked main chat', true, 'Storage enumeration blocked'],
      ];
      const check = checks.find(([phrase]) => prompt.includes(phrase));
      let toolConfirmation;
      if (check) {
        const [phrase, name, args, marker, blocked, confirmation] = check;
        const result = options.messages.at(-1);
        if (result?.role !== 'tool') {
          if (!tools.includes(name)) throw new Error('Expected the native tool schema in the side session');
          const id = 'call-' + phrase.toLowerCase().replaceAll(' ', '-');
          const argumentsJson = JSON.stringify(args);
          yield { type: 'block-start', index: 0, blockType: 'tool-call' };
          yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: argumentsJson };
          yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: argumentsJson } };
          yield { type: 'finish', reason: { kind: 'tool-calls' } };
          return;
        }
        const containsMarker = messageText(result).includes(marker);
        if (Boolean(result.isError) !== blocked || containsMarker !== (!blocked || phrase === 'Check storage enumeration')) {
          throw new Error('Unexpected permission result for ' + name);
        }
        toolConfirmation = confirmation;
      }
      const text = toolConfirmation ?? handoffConfirmation ?? (function () {
        if (prompt.includes('Read the selected reference')) {
          if (!request.includes('OTHER-SESSION-FIXTURE-98F4')) throw new Error('The explicitly selected session was not supplied');
          return 'Explicit session reference confirmed';
        }
        if (prompt.includes('HOLD-MAIN-STUDY')) return 'Original main turn finished';
        if (prompt.includes('UnrelatedArchive')) return 'OTHER-SESSION-FIXTURE-98F4';
        if (prompt.includes('Side question') && (!mainContext.includes('Original question')
          || !mainContext.includes('Answered by fixture-main') || request.includes('OTHER-SESSION-FIXTURE-98F4'))) {
          throw new Error('The side model request was not scoped to the linked main chat');
        }
        if (prompt.includes('Check refreshed main') || prompt.includes('Check legacy main')) {
          if (!mainContext.includes('Returned note confirmed by fixture-main') || request.includes('OTHER-SESSION-FIXTURE-98F4')) {
            throw new Error('The resumed side chat did not receive the current main excerpt');
          }
          return 'Current main excerpt confirmed';
        }
        if (prompt.includes('Inspect quoted context')) {
          if (!prompt.includes('Original question')) throw new Error('Explicit quotation failed');
          return 'Quoted context confirmed by ' + options.model;
        }
        if (prompt.includes('Keep my main draft')) {
          if (!prompt.includes('Quoted context confirmed by fixture-side')) throw new Error('The main prompt is missing the side note');
          return 'Returned note confirmed by ' + options.model;
        }
        return 'Answered by ' + options.model;
      })();
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text };
      yield { type: 'block-end', index: 0, block: { type: 'text', text } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    }
  }
  ctx.llm.registerAdapter(['sidecar-fixture'], new SidecarFixture());
}
