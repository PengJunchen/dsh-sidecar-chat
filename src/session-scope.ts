const sidecarSessionId = /^session-sidecar-([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})(?:--(session-[\w-]{1,100}))?$/u;
const mainSessionId = /^session-[\w-]{1,100}$/u;

export const linkSidecarCommand = 'sidecar-link-main';

export function isLinkableMain(id: string): boolean {
  return mainSessionId.test(id);
}

export function isScopedSidecar(id: unknown): boolean {
  return typeof id === 'string' && sidecarSessionId.test(id);
}

export function linkedMainId(id: string): string | undefined {
  return sidecarSessionId.exec(id)?.[2];
}

export function createSidecarId(parent?: string): string {
  const suffix = parent && isLinkableMain(parent) ? '--' + parent : '';
  return 'session-sidecar-' + globalThis.crypto.randomUUID() + suffix;
}
