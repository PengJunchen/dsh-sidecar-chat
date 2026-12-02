const sidecarSessionId = /^session-sidecar-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

export function isScopedSidecar(id: unknown): boolean {
  return typeof id === 'string' && sidecarSessionId.test(id);
}

export function createSidecarId(): string {
  return 'session-sidecar-' + globalThis.crypto.randomUUID();
}
