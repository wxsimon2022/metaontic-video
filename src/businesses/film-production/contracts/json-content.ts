/** Strip only an outer Markdown JSON fence; never repair or rewrite the JSON body. */
export function normalizeJsonContent(value: string): string {
  const text = value.replace(/^\uFEFF/, '').trim();
  const fenced = text.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  return (fenced ? fenced[1] : text).trim();
}

export function parseJsonContent(value: string): any {
  return JSON.parse(normalizeJsonContent(value));
}

/** 把 JSON.parse 的字符位置转换成模型可直接修正的行列与局部上下文。 */
export function jsonParseDiagnostic(value: string, error: unknown, label: string) {
  const text = normalizeJsonContent(value);
  const detail = String((error as any)?.message || 'JSON 格式无效');
  const positionMatch = detail.match(/position\s+(\d+)/i);
  const locationMatch = detail.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  const position = Math.min(positionMatch ? Number(positionMatch[1]) : text.length, text.length);
  const before = text.slice(0, position);
  const line = locationMatch ? Number(locationMatch[1]) : before.split('\n').length;
  const column = locationMatch ? Number(locationMatch[2]) : position - (before.lastIndexOf('\n') + 1) + 1;
  const excerpt = text.slice(Math.max(0, position - 40), Math.min(text.length, position + 40)).replace(/[\r\n\t]+/g, ' ');
  const hint = /Expected ',' or '\}'|Expected ',' or ']'/.test(detail)
    ? '该位置通常缺少属性之间的逗号，或对象/数组括号没有正确闭合。'
    : /Unexpected end|Unterminated/i.test(detail)
      ? 'JSON 在结尾前被截断，检查引号、括号和最后一个属性。'
      : '检查该位置附近的逗号、引号、转义和括号配对。';
  return `${label} 不是合法 JSON：第 ${line} 行第 ${column} 列（字符位置 ${position}）附近${excerpt ? `为 ${JSON.stringify(excerpt)}` : '已到结尾'}。${hint}只修正 JSON 结构，保留原创作内容。`;
}
