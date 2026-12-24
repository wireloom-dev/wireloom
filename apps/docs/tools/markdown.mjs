// The subset of Markdown the guides are written in, as a tree. Nothing becomes HTML here: the application
// draws the tree with templates, so every piece of text is escaped by Angular. What the subset does not have
// is an error, so a guide never shows something other than what its author meant.

/** The languages of a fence in a guide. TypeScript and templates are samples: real files that are compiled. */
const FENCES = new Set(['sh', 'css', 'json', 'text']);

const SITE_LINK = /^\/(guides|reference)\/[a-z0-9-]+(#[A-Za-z0-9_-]+)?$/;

/** The anchor of a heading. */
export function slug(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The text of a parsed line, without its marks. */
export function plain(inline) {
  return inline
    .map((part) => (typeof part === 'string' ? part : 'code' in part ? part.code : plain(part.parts)))
    .join('');
}

/** `code`, **strong** and [links](target); everything else is text. */
export function parseInline(source, fail) {
  const parts = [];
  const mark = /`([^`]+)`|\*\*(.+?)\*\*|\[((?:`[^`]*`|[^\]`])+)\]\(([^)\s]+)\)/g;
  let end = 0;
  for (const match of source.matchAll(mark)) {
    if (match.index > end) parts.push(source.slice(end, match.index));
    end = match.index + match[0].length;
    const [, code, strong, label, href] = match;
    if (code !== undefined) parts.push({ code });
    else if (strong !== undefined) parts.push({ strong: true, parts: parseInline(strong, fail) });
    else {
      if (!SITE_LINK.test(href) && !href.startsWith('https://')) fail(`a link to "${href}"`);
      parts.push({ href, parts: parseInline(label, fail) });
    }
  }
  if (end < source.length) parts.push(source.slice(end));
  return parts;
}

const cells = (line) =>
  line
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));

const ITEM = /^(?:-|\d+\.) +(.*)$/;
const startsBlock = (line) => /^(#|```|\||::)/.test(line) || ITEM.test(line);

/** Parses a guide into blocks; `file` only names it in errors. */
export function parseMarkdown(source, file) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let at = 0;
  const fail = (what) => {
    throw new Error(`${file}:${String(at + 1)}: ${what} is not in the Markdown subset of the guides.`);
  };
  const inline = (text) => parseInline(text, fail);

  while (at < lines.length) {
    const line = lines[at];
    let match;
    if (line.trim() === '') {
      at++;
    } else if ((match = /^(#{1,3}) +(.+)$/.exec(line))) {
      const text = inline(match[2]);
      blocks.push({ kind: 'heading', level: match[1].length, id: slug(plain(text)), text });
      at++;
    } else if ((match = /^```(\w*)$/.exec(line))) {
      const lang = match[1];
      if (!FENCES.has(lang)) fail(`a "${lang}" fence (put the code in a sample file and use ::sample)`);
      const end = lines.indexOf('```', at + 1);
      if (end < 0) fail('a fence that is not closed');
      blocks.push({ kind: 'code', lang, text: lines.slice(at + 1, end).join('\n') });
      at = end + 1;
    } else if ((match = /^::(sample|example) +(\S+)$/.exec(line))) {
      blocks.push({ kind: match[1], name: match[2] });
      at++;
    } else if (line.startsWith('|')) {
      const rows = [];
      while (lines[at]?.startsWith('|')) rows.push(cells(lines[at++].trimEnd()));
      const [head, rule, ...body] = rows;
      if (!rule?.every((cell) => /^:?-+:?$/.test(cell))) fail('a table without a header rule');
      if (body.some((row) => row.length !== head.length)) fail('a table row with another number of cells');
      blocks.push({ kind: 'table', head: head.map(inline), rows: body.map((row) => row.map(inline)) });
    } else if (ITEM.test(line)) {
      const ordered = /^\d/.test(line);
      const items = [];
      while ((match = ITEM.exec(lines[at] ?? ''))) {
        let item = match[1];
        at++;
        // Lines indented by two or more continue the item.
        while (/^ {2,}\S/.test(lines[at] ?? '')) {
          if (ITEM.test(lines[at].trim())) fail('a list inside a list');
          item += ` ${lines[at++].trim()}`;
        }
        items.push(inline(item));
      }
      blocks.push({ kind: 'list', ordered, items });
    } else if (/^(<|>|!\[|\s|::|#)/.test(line)) {
      fail(`a line that starts like "${line.slice(0, 12)}"`);
    } else {
      let text = line;
      at++;
      while (lines[at] && !startsBlock(lines[at])) text += ` ${lines[at++].trim()}`;
      blocks.push({ kind: 'paragraph', text: inline(text) });
    }
  }
  return blocks;
}
