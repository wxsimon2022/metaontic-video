export function workbenchDocument(text: string) {
  return text.trim().split(/\r?\n\s*\r?\n/).filter(Boolean).map(section => {
    const match = /^(#{1,6})[ \t]+([^\r\n]+)(?:\r?\n|$)/.exec(section);
    return { heading: match?.[2] || '', body: match ? section.slice(match[0].length) : section };
  });
}

type WorkbenchInline = { type:'text'; value:string } | { type:'code'; value:string }
  | { type:'strong'|'em'|'del'; children:WorkbenchInline[] }
  | { type:'link'; href:string; children:WorkbenchInline[] }
  | { type:'image'; src:string; alt:string } | { type:'break' };
type WorkbenchBlock = { type:'heading'; level:number; text:string } | { type:'paragraph'; text:string }
  | { type:'list'; ordered:boolean; items:string[] } | { type:'quote'; text:string }
  | { type:'code'; lang:string; text:string } | { type:'table'; head:string[]; rows:string[][] }
  | { type:'hr' };

function safeMarkdownUrl(value: string) {
  const url = String(value || '').trim();
  if (!url || /[\u0000-\u001f\u007f]/.test(url) || /^(?:javascript|vbscript|data):/i.test(url)) return '';
  if (/^(?:https?:|mailto:|tel:)/i.test(url) || /^(?:[/#?]|\.\.?\/)/.test(url)) return url;
  return /^[a-z][a-z0-9+.-]*:/i.test(url) ? '' : url;
}

function inlineEnd(text: string, start: number, marker: string) {
  for (let index = start; index < text.length; index++) {
    if (text[index] === '\\') { index++; continue; }
    if (marker === '*' && text[index] === '*' && text[index + 1] === '*') { index++; continue; }
    if (text.startsWith(marker, index)) return index;
  }
  return -1;
}

/** 工作台正文的受限 Markdown 解析：只生成文本节点和基础结构，不解释原始 HTML。 */
export function workbenchInline(text: string): WorkbenchInline[] {
  const out: WorkbenchInline[] = [];
  let plain = '';
  const flush = () => { if (plain) { out.push({ type:'text', value:plain }); plain = ''; } };
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    if (text[index] === '\\' && index + 1 < text.length) { plain += text[index + 1]; index += 2; continue; }
    if (text[index] === '\n') { flush(); out.push({ type:'break' }); index++; continue; }
    if (text[index] === '`') {
      const end = text.indexOf('`', index + 1);
      if (end > index + 1) { flush(); out.push({ type:'code', value:text.slice(index + 1, end) }); index = end + 1; continue; }
    }
    const strong = rest.startsWith('**') ? '**' : rest.startsWith('__') ? '__' : '';
    if (strong) {
      const end = inlineEnd(text, index + 2, strong);
      if (end > index + 2) { flush(); out.push({ type:'strong', children:workbenchInline(text.slice(index + 2, end)) }); index = end + 2; continue; }
    }
    if (rest.startsWith('~~')) {
      const end = text.indexOf('~~', index + 2);
      if (end > index + 2) { flush(); out.push({ type:'del', children:workbenchInline(text.slice(index + 2, end)) }); index = end + 2; continue; }
    }
    if (text[index] === '*' || text[index] === '_') {
      const marker = text[index];
      const boundary = marker === '_' && /[\p{L}\p{N}]/u.test(text[index - 1] || '');
      if (!boundary) {
        const end = inlineEnd(text, index + 1, marker);
        if (end > index + 1) { flush(); out.push({ type:'em', children:workbenchInline(text.slice(index + 1, end)) }); index = end + 1; continue; }
      }
    }
    if (text[index] === '!' && text[index + 1] === '[') {
      const close = text.indexOf(']', index + 2);
      if (close > index + 1 && text[close + 1] === '(') {
        const end = text.indexOf(')', close + 2);
        const src = end > close + 2 ? safeMarkdownUrl(text.slice(close + 2, end)) : '';
        if (src) { flush(); out.push({ type:'image', src, alt:text.slice(index + 2, close) }); index = end + 1; continue; }
      }
    }
    if (text[index] === '[') {
      const close = text.indexOf(']', index + 1);
      if (close > index + 1 && text[close + 1] === '(') {
        const end = text.indexOf(')', close + 2);
        const raw = end > close + 2 ? text.slice(close + 2, end).trim() : '';
        const href = safeMarkdownUrl(/^<([^>]+)>/.exec(raw)?.[1] || raw.split(/\s+/)[0] || '');
        if (href) { flush(); out.push({ type:'link', href, children:workbenchInline(text.slice(index + 1, close)) }); index = end + 1; continue; }
      }
    }
    plain += text[index++];
  }
  flush();
  return out;
}

function tableRow(line: string) {
  let value = line.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);
  return value.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'));
}

function tableSeparator(line: string) {
  const cells = tableRow(line);
  return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
}

function blockStart(lines: string[], index: number) {
  const line = lines[index];
  return !line.trim() || /^\s*```/.test(line) || /^\s{0,3}#{1,6}\s*\S/.test(line)
    || /^\s*>\s?/.test(line) || /^\s*(?:[-+*]|\d+[.)])\s+/.test(line)
    || /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)
    || (line.includes('|') && index + 1 < lines.length && tableSeparator(lines[index + 1]));
}

export function workbenchMarkdown(markdown: string): WorkbenchBlock[] {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: WorkbenchBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    const fence = /^\s*```\s*([\w.+-]*)\s*$/.exec(line);
    if (fence) {
      const body: string[] = [];
      index++;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) body.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push({ type:'code', lang:fence[1] || '', text:body.join('\n') });
      continue;
    }
    const heading = /^\s{0,3}(#{1,6})\s*(\S.*?)\s*#*\s*$/.exec(line);
    if (heading) { blocks.push({ type:'heading', level:heading[1].length, text:heading[2] }); index++; continue; }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) { blocks.push({ type:'hr' }); index++; continue; }
    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''));
      blocks.push({ type:'quote', text:quote.join('\n') });
      continue;
    }
    if (line.includes('|') && index + 1 < lines.length && tableSeparator(lines[index + 1])) {
      const head = tableRow(line), rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) rows.push(tableRow(lines[index++]));
      blocks.push({ type:'table', head, rows });
      continue;
    }
    const list = /^(\s*)([-+*]|\d+[.)])\s+(.*)$/.exec(line);
    if (list) {
      const ordered = /\d/.test(list[2]), items: string[] = [];
      while (index < lines.length) {
        const item = /^(\s*)([-+*]|\d+[.)])\s+(.*)$/.exec(lines[index]);
        if (!item || /\d/.test(item[2]) !== ordered) break;
        const indent = item[1].length;
        let text = item[3];
        index++;
        while (index < lines.length && lines[index].trim()) {
          const next = /^(\s*)([-+*]|\d+[.)])\s+/.exec(lines[index]);
          if (next && next[1].length <= indent) break;
          text += '\n' + lines[index++].trim();
        }
        items.push(text);
      }
      blocks.push({ type:'list', ordered, items });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && !blockStart(lines, index)) paragraph.push(lines[index++]);
    blocks.push({ type:'paragraph', text:paragraph.join('\n') });
  }
  return blocks;
}

function renderInline(h: any, tokens: WorkbenchInline[], prefix: string): any[] {
  return tokens.map((token, index) => {
    const key = `${prefix}-${index}`;
    if (token.type === 'text') return token.value;
    if (token.type === 'code') return h('code', { key }, token.value);
    if (token.type === 'break') return h('br', { key });
    if (token.type === 'image') return h('img', { key, src:token.src, alt:token.alt, loading:'lazy' });
    if (token.type === 'link') return h('a', { key, href:token.href, target:'_blank', rel:'noopener noreferrer' },
      ...renderInline(h, token.children, key));
    return h(token.type, { key }, ...renderInline(h, token.children, key));
  });
}

export function renderWorkbenchMarkdown(h: any, markdown: string): any[] {
  return workbenchMarkdown(markdown).map((block, index) => {
    const key = `md-${index}`;
    if (block.type === 'heading') {
      const level = Math.min(6, block.level + 1);
      return h(`h${level}`, { key }, ...renderInline(h, workbenchInline(block.text), key));
    }
    if (block.type === 'paragraph') return h('p', { key }, ...renderInline(h, workbenchInline(block.text), key));
    if (block.type === 'list') return h(block.ordered ? 'ol' : 'ul', { key },
      ...block.items.map((item, itemIndex) => h('li', { key:`${key}-${itemIndex}` }, ...renderInline(h, workbenchInline(item), `${key}-${itemIndex}`))));
    if (block.type === 'quote') return h('blockquote', { key }, ...renderInline(h, workbenchInline(block.text), key));
    if (block.type === 'code') return h('pre', { key }, h('code', { className:block.lang ? `language-${block.lang}` : undefined }, block.text));
    if (block.type === 'table') {
      const head = h('thead', null, h('tr', null, ...block.head.map((cell, cellIndex) =>
        h('th', { key:cellIndex }, ...renderInline(h, workbenchInline(cell), `${key}-h-${cellIndex}`)))));
      const body = h('tbody', null, ...block.rows.map((row, rowIndex) => h('tr', { key:rowIndex },
        ...row.map((cell, cellIndex) => h('td', { key:cellIndex }, ...renderInline(h, workbenchInline(cell), `${key}-${rowIndex}-${cellIndex}`))))));
      return h('div', { key, className:'mov-wb-tablewrap' }, h('table', null, head, body));
    }
    return h('hr', { key });
  });
}

