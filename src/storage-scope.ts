import { homedir } from 'node:os';
import { resolve } from 'node:path';

const fileTools = new Set(['bash', 'pwsh', 'read', 'grep', 'glob', 'ls', 'write', 'edit']);
const historyDirectory = '(?:sessions|storages)';
const defaultHome = /(?:^|[/\s"'=:])\.dsh/u.source;
const envHome = /\$(?:DSH_HOME|\{DSH_HOME\})/u.source;
const pathBoundary = /(?=$|[/\s"';:|)&])/u.source;
const toSlashes = (path: string) => path.replaceAll('\\', '/').replace(/\/+/gu, '/');
const escape = (literal: string) => literal.replace(/[.*+?^{}()|[\]\\]/gu, '\\$&');
const configuredHome = escape(toSlashes(resolve(process.env.DSH_HOME || resolve(homedir(), '.dsh'))));
const homes = '(?:' + defaultHome + '|' + envHome + '|' + configuredHome + ')';
const historyPath = new RegExp(homes + '(?:/\\.)*/' + historyDirectory + pathBoundary, 'iu');
const shellChangesHome = new RegExp(/(?:^|[;|&]\s*)(?:cd|pushd)\s+[^;|&\n]*/u.source
  + homes + /["']?\/?\s*(?:[;&|]|\n)/u.source, 'iu');
const relativeHistory = new RegExp(/(?:^|[/\s"'=:])/u.source + historyDirectory + pathBoundary, 'iu');

export function touchesHistoryStorage(name: string, args: unknown): boolean {
  if (!fileTools.has(name) || args === null || typeof args !== 'object') return false;
  const values = Object.values(args).flat().filter((value): value is string => typeof value === 'string');
  const shell = name === 'bash' || name === 'pwsh';
  return values.some(value => {
    const normalized = toSlashes(value);
    return historyPath.test(normalized)
      || (shell && shellChangesHome.test(normalized) && relativeHistory.test(normalized));
  });
}
