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
      const text = 'Answered by ' + options.model;
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text };
      yield { type: 'block-end', index: 0, block: { type: 'text', text } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    }
  }
  ctx.llm.registerAdapter(['sidecar-fixture'], new SidecarFixture());
}
