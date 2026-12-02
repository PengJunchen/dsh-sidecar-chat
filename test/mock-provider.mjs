import { LlmAdapter } from '@deepseek-ai/dsh-llm';

export const inject = ['llm', 'tools'];
export function apply(ctx) {
  ctx.tools.register({
    name: 'session_search',
    description: 'Fixture for a global tool that could search other sessions.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    execute: () => 'OTHER-SESSION-FIXTURE-98F4',
  });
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
      const prompt = messageText(incoming.findLast(message => message.source?.kind === 'user') ?? incoming.findLast(message => message.source === undefined));
      const request = JSON.stringify(options.messages);
      const tools = options.tools?.map(tool => tool.name) ?? [];
      if (options.sessionId?.startsWith('session-sidecar-') && tools.length > 0) {
        throw new Error('Workspace tools were exposed to a scoped side model');
      }
      if (prompt.includes('Original question') && !options.sessionId?.startsWith('session-sidecar-')
          && !tools.includes('session_search')) {
        throw new Error('The fixture search tool is missing from the main session');
      }
      const text = (function () {
        if (prompt.includes('Read the selected reference')) {
          if (!request.includes('OTHER-SESSION-FIXTURE-98F4')) throw new Error('The explicitly selected session was not supplied');
          return 'Explicit session reference confirmed';
        }
        if (prompt.includes('UnrelatedArchive')) return 'OTHER-SESSION-FIXTURE-98F4';
        if (prompt.includes('Side question') && (request.includes('Original question') || request.includes('OTHER-SESSION-FIXTURE-98F4'))) {
          throw new Error('Main history was included in the side model request');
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
