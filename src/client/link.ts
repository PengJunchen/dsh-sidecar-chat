import type { SessionId } from '@deepseek-ai/dsh-session/types';
import { linkedMainId } from '../session-scope.ts';

export const SIDECHAT_ADDRESS = 'dsh-resource://community-sidecar/session/';

export interface SidechatLink {
  readonly child: SessionId;
  readonly parent?: SessionId;
}

export function sidechatAddress(parent: SessionId, child: SessionId): string {
  return SIDECHAT_ADDRESS + encodeURIComponent(parent) + '/' + encodeURIComponent(child);
}

export function parseSidechatAddress(address: string): SidechatLink | undefined {
  if (!address.startsWith(SIDECHAT_ADDRESS)) return undefined;
  try {
    const ids = address.slice(SIDECHAT_ADDRESS.length).split('/').map(decodeURIComponent);
    if (ids.length > 2 || ids.some(id => !/^session-[\w-]+$/u.test(id))) return undefined;
    if (ids.length === 1) return { child: ids[0] as SessionId }; // Legacy fork tab.
    const recordedMain = linkedMainId(ids[1]);
    if (ids[0] === ids[1] || (recordedMain !== undefined && ids[0] !== recordedMain)) return undefined;
    return { parent: ids[0] as SessionId, child: ids[1] as SessionId };
  } catch {
    return undefined;
  }
}
