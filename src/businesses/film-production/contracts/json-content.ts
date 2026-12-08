/** Strip only an outer Markdown JSON fence; never repair or rewrite the JSON body. */
export function normalizeJsonContent(value: string): string {
  const text = value.replace(/^\uFEFF/, '').trim();
  const fenced = text.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  return (fenced ? fenced[1] : text).trim();
}

export function parseJsonContent(value: string): any {
  return JSON.parse(normalizeJsonContent(value));
}
