import { Component, computed, inject, input, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';

interface Token {
  text: string;
  kind?: string;
}

/** What is told apart, in the order in which it is tried. Enough for the languages of the guides. */
const SCRIPT: readonly [kind: string, pattern: string][] = [
  ['comment', String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->`],
  ['string', String.raw`'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\])*"`],
  ['tag', String.raw`<\/?[a-z][\w:-]*|\/?>(?=\s*(?:<|\n|$))`],
  ['mark', String.raw`@[A-Za-z]\w*|\[\(?[\w.-]+\)?\](?==)|\([\w.-]+\)(?==)|#\w+(?==)`],
  [
    'word',
    String.raw`\b(?:import|export|from|const|let|class|interface|type|return|new|if|else|for|of|function|extends|implements|readonly|protected|private|default|async|await|void|true|false|null|undefined|this|track)\b`,
  ],
  ['number', String.raw`\b\d[\w.]*\b`],
];
const SHELL: readonly [string, string][] = [
  ['comment', String.raw`#[^\n]*`],
  ['word', String.raw`(?<=^|\n)\s*\w+`],
];

export function tokens(text: string, lang: string): Token[] {
  const rules = /^(sh|bash|shell)$/.test(lang) ? SHELL : lang === 'text' ? [] : SCRIPT;
  if (rules.length === 0) return [{ text }];
  const pattern = new RegExp(rules.map(([kind, source]) => `(?<${kind}>${source})`).join('|'), 'g');
  const found: Token[] = [];
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > at) found.push({ text: text.slice(at, match.index) });
    const groups: Record<string, string | undefined> = match.groups ?? {};
    const kind = Object.entries(groups).find(([, value]) => value !== undefined)?.[0];
    found.push({ text: match[0], ...(kind ? { kind } : {}) });
    at = match.index + match[0].length;
  }
  if (at < text.length) found.push({ text: text.slice(at) });
  return found;
}

/** Source code with its colors and a button that copies it. Bound as text, so nothing in it becomes markup. */
@Component({
  selector: 'app-code',
  template: `<pre tabindex="0"><code>@for (token of tokens(); track $index) {@if (token.kind) {<span
      [class]="token.kind">{{ token.text }}</span>} @else {{{ token.text }}}}</code></pre>
    <button type="button" class="copy" (click)="copy()">{{ copied() ? 'Copied' : 'Copy' }}</button>`,
})
export class Code {
  readonly text = input.required<string>();
  readonly language = input('ts');
  protected readonly tokens = computed(() => tokens(this.text(), this.language()));
  protected readonly copied = signal(false);
  private readonly document = inject(DOCUMENT);

  protected async copy(): Promise<void> {
    await this.document.defaultView?.navigator.clipboard.writeText(this.text());
    this.copied.set(true);
    setTimeout(() => {
      this.copied.set(false);
    }, 1600);
  }
}
