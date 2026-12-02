/** Extract an argued command without claiming unrelated drafts such as /sidebar. */
export function sidePrompt(line: string): string | undefined {
  const value = /^\/side\s+([\s\S]+)$/u.exec(line)?.[1]?.trim();
  return value || undefined;
}

/** Prepare a visible, editable excerpt. Never send selected text automatically. */
export function selectionDraft(text: string, label: string): string {
  const characters = [...text.trim()];
  const quote = characters.slice(0, 4000).join('') + (characters.length > 4000 ? '…' : '');
  return label + ':\n' + quote.split(/\r?\n/u).map(line => '> ' + line).join('\n') + '\n\n';
}
