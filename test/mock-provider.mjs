import { LlmAdapter } from '@deepseek-ai/dsh-llm';

export const inject = ['llm'];
export function apply(ctx) {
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
      const prompt = messageText(incoming.at(-1));
      const text = (function () {
        if (prompt.includes('Side question') && incoming.some(message => messageText(message).includes('Original question'))) {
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
