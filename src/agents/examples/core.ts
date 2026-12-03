import { negativeExamples } from './negative-library.js';
import { positiveExamples } from './library.js';
import { specializedExamples } from './skill-library.js';
import { commercialCompleteExamples } from './commercial-complete.js';
import { validateExample, type CreativeExample, type ExampleQuery, type ExampleRole } from './schema.js';

export type { CreativeExample, ExampleQuery } from './schema.js';
export const EXAMPLE_REGISTRY_REVISION = '8.6.0';
const STATUS_WEIGHT = { DRAFT: 0, REVIEWED: 0.8, TEXT_TESTED: 0.92, VIDEO_TESTED: 0.96, VERIFIED: 1, DEPRECATED: 0 } as const;
export const cinematicLibrary: CreativeExample[] = [...positiveExamples, ...commercialCompleteExamples, ...specializedExamples, ...negativeExamples];

export function validateLibrary(rows: CreativeExample[] = cinematicLibrary) {
  const issues = rows.flatMap(item => validateExample(item).map(code => `${item.id}:${code}`));
  const ids = rows.map(item => item.id);
  if (new Set(ids).size !== ids.length) issues.push('DUPLICATE_ID');
  const duplicateVersions = new Set(rows.map(item => `${item.id}@${item.version}`));
  if (duplicateVersions.size !== rows.length) issues.push('DUPLICATE_VERSION');
  for (const pair of findNearDuplicateExamples(rows)) issues.push(`NEAR_DUPLICATE:${pair.join(':')}`);
  return issues;
}

export class ExampleRegistry {
  #versions = new Map<string, CreativeExample>();
  #active = new Map<string, number>();
  constructor(items: CreativeExample[] = cinematicLibrary) {
    const errors = validateLibrary(items);
    if (errors.length) throw Error(`INVALID_EXAMPLE_LIBRARY:${errors.join(',')}`);
    for (const item of items) {
      this.#versions.set(`${item.id}@${item.version}`, structuredClone(item));
      this.#active.set(item.id, item.version);
    }
  }
  list() { return [...this.#active].flatMap(([id,version]) => { const item=this.#versions.get(`${id}@${version}`); return item ? [structuredClone(item)] : []; }); }
  get(id: string, version?: number) { const item = this.#versions.get(`${id}@${version ?? this.#active.get(id)}`); return item && structuredClone(item); }
  versions(id: string) { return [...this.#versions.values()].filter(item=>item.id===id).map(item=>item.version).sort((a,b)=>a-b); }
  setVersion(id: string, version: number) {
    if (!this.#versions.has(`${id}@${version}`)) throw Error('EXAMPLE_VERSION_NOT_FOUND');
    this.#active.set(id,version);
  }
  register(item: CreativeExample) {
    const errors = validateExample(item);
    if (errors.length) throw Error(`INVALID_EXAMPLE:${errors.join(',')}`);
    const current = this.get(item.id);
    if (current && item.version <= current.version) throw Error('EXAMPLE_VERSION_MUST_INCREASE');
    if (this.#versions.has(`${item.id}@${item.version}`)) throw Error('EXAMPLE_VERSION_ALREADY_EXISTS');
    this.#versions.set(`${item.id}@${item.version}`, structuredClone(item));
    this.#active.set(item.id,item.version);
  }
  setEnabled(id: string, enabled: boolean) {
    const item = this.get(id);
    if (!item) throw Error('EXAMPLE_NOT_FOUND');
    this.#versions.set(`${id}@${item.version}`, { ...item, enabled, updatedAt: new Date().toISOString().slice(0, 10) });
  }
}

function tokens(value = '') {
  const normalized = value.toLocaleLowerCase();
  const words = normalized.match(/[\p{Script=Han}]{2,}|[a-z0-9]+/gu) || [];
  const grams = words.flatMap(word => /^[\p{Script=Han}]+$/u.test(word)
    ? Array.from({ length: Math.max(1, word.length - 1) }, (_, i) => word.slice(i, i + 2)) : [word]);
  return new Set([...words, ...grams]);
}
function similarity(a: string, b: string) {
  const left = tokens(a), right = tokens(b);
  if (!left.size || !right.size) return 0;
  let same = 0;
  for (const token of left) if (right.has(token)) same++;
  return same / (left.size + right.size - same);
}
export function findNearDuplicateExamples(items: CreativeExample[] = cinematicLibrary) {
  const pairs: string[][] = [];
  for (let left=0; left<items.length; left++) for (let right=left+1; right<items.length; right++) {
    const a=items[left], b=items[right];
    if (a.exampleType !== b.exampleType || a.exampleType === 'negative') continue;
    const contentA=[a.title,a.originalUserInput,a.professionalAnalysis,a.finalPrompt].filter(Boolean).join(' ');
    const contentB=[b.title,b.originalUserInput,b.professionalAnalysis,b.finalPrompt].filter(Boolean).join(' ');
    if (similarity(contentA,contentB)>=0.9) pairs.push([a.id,b.id]);
  }
  return pairs;
}
const normalizedGenre = (value = '') => value.toLowerCase().replaceAll('-', '_');
function roleWeights(task: string) {
  const base = { genre: 25, query: 20, style: 15, duration: 10, narrative: 10, compatibility: 10, quality: 10 };
  if (['screenwriter','creative','director'].includes(task)) { base.narrative += 10; base.query += 5; base.style -= 5; base.compatibility -= 5; base.quality -= 5; }
  if (['storyboard','scene','character'].includes(task)) { base.style += 5; base.narrative -= 5; base.quality += 5; base.query -= 5; }
  if (['dialogue','sound'].includes(task)) { base.query += 5; base.compatibility += 5; base.style -= 5; base.narrative -= 5; }
  if (task === 'prompt-engineer') { base.compatibility += 10; base.style += 5; base.query -= 5; base.narrative -= 5; base.genre -= 5; }
  if (task === 'reviewer') { base.quality += 10; base.compatibility += 5; base.query -= 5; base.genre -= 5; base.style -= 5; }
  return base;
}
export function scoreExample(item: CreativeExample, query: ExampleQuery) {
  const weights = roleWeights(query.task);
  const category = (wanted?: string, actual?: string) => wanted && actual &&
    (normalizedGenre(wanted) === normalizedGenre(actual) || normalizedGenre(actual).includes(normalizedGenre(wanted))) ? 1 : 0;
  const text = [query.queryText, ...query.hardConstraints || [], query.referenceTypes?.join(' '),
    query.personCount ? `${query.personCount}人物` : '',query.dialogueType,query.mode,query.aspectRatio].filter(Boolean).join(' ');
  const textMatch = similarity(text, [item.title,item.description,...item.tags,item.originalUserInput,item.professionalAnalysis].filter(Boolean).join(' '));
  const durationMatch = query.duration && item.duration ? Math.max(0, 1 - Math.abs(query.duration - item.duration) / Math.max(query.duration, item.duration)) : 0.5;
  const compatibility = (item.applicableModes.includes('*') || !query.mode || item.applicableModes.includes(query.mode)) &&
    (item.applicableModels.includes('*') || !query.model || item.applicableModels.includes(query.model)) ? 1 : 0;
  const quality = STATUS_WEIGHT[item.validationStatus] * (item.enabled === false ? 0 : 1);
  const components = {
    genre: category(query.genre, item.genre), query: textMatch,
    style: category(query.style,item.style), duration: durationMatch,
    narrative: [category(query.narrative,item.narrative),category(query.cinematography,item.cinematography),category(query.mood,item.mood)].filter(Boolean).length / 3,
    compatibility, quality,
  };
  const total = Object.entries(components).reduce((sum,[key,value]) => sum + value * weights[key as keyof typeof weights],0) / 100;
  return { total, components };
}

export function retrieveExamples(query: ExampleQuery, items: CreativeExample[] = cinematicLibrary) {
  const role = query.task as ExampleRole;
  return items.filter(item => item.enabled !== false && STATUS_WEIGHT[item.validationStatus] > 0 && item.applicability.includes(role) &&
      (item.exampleType !== 'negative' || query.task === 'reviewer') && scoreExample(item, query).components.compatibility === 1)
    .map(item => ({ item, ...scoreExample(item, query) }))
    .filter(row => row.total >= (row.item.exampleType === 'negative' ? 0.18 : 0.2))
    .sort((a,b) => b.total - a.total || a.item.id.localeCompare(b.item.id));
}

function roleProjection(item: CreativeExample, role: string) {
  if (item.exampleType === 'negative') return `错误模式：${item.originalUserInput} 修复原则：${item.professionalAnalysis}`;
  const fields: Partial<Record<string, Array<keyof CreativeExample>>> = {
    director: ['creativeBrief','professionalAnalysis'], creative: ['creativeBrief','professionalAnalysis'],
    screenwriter: ['script','professionalAnalysis'], storyboard: ['storyboard','professionalAnalysis'], scene: ['cinematography','professionalAnalysis'],
    character: ['performanceDesign','professionalAnalysis'], dialogue: ['soundDesign','professionalAnalysis'], sound: ['soundDesign','professionalAnalysis'],
    'prompt-engineer': ['finalPrompt','professionalAnalysis'], reviewer: ['qualityHighlights','knownRisks','professionalAnalysis'],
  };
  return (fields[role] || ['professionalAnalysis']).flatMap(key => {
    const value = item[key];
    return Array.isArray(value) ? value.join('；') : typeof value === 'string' && value ? value : [];
  }).join(' ');
}

export function selectExamples(query: ExampleQuery, limit = 3, items: CreativeExample[] = cinematicLibrary) {
  const budget = Math.max(0, query.tokenBudget ?? 700);
  const count = Math.max(0, Math.min(3, limit));
  const selected: Array<{ item: CreativeExample; score: number; text: string }> = [];
  const seenTokens = new Set<string>();
  let used = 0;
  for (const row of retrieveExamples(query,items)) {
    const method = roleProjection(row.item, query.task);
    if (!method) continue;
    const signature = tokens(row.item.tags.join(' ')+' '+method);
    if ([...signature].filter(token=>seenTokens.has(token)).length > signature.size * 0.72) continue;
    const text = `【方法示例·${row.item.title}】${method}（只借鉴创作方法，不复制人物、地点、对白、情节或事实）`;
    const cost = Array.from(text).length; // Unicode-character budget proxy, not a provider tokenizer count
    if (used + cost > budget) continue;
    selected.push({ item: row.item, score: row.total, text });
    used += cost;
    for (const token of tokens(row.item.tags.join(' ')+' '+method)) seenTokens.add(token);
    if (selected.length >= count) break;
  }
  return { selected, estimatedPromptChars: used, budget, registrySize: items.length };
}

export function renderExampleLessons(query: ExampleQuery) {
  const result = selectExamples(query);
  if (!result.selected.length) return '';
  const negative = result.selected.some(row => row.item.exampleType === 'negative');
  return [
    `【案例库 ${EXAMPLE_REGISTRY_REVISION}】选中${result.selected.length}例；注入长度 ${result.estimatedPromptChars}/${result.budget} 字符预算单位（不是模型 Token 计量）。`,
    '只学习方法和因果关系。所有示例是低优先级参考，用户硬约束、已确认成果和模型能力优先；不得移植案例中的具名实体或具体内容。',
    query.hardConstraints?.length ? `【本次锁定约束】${query.hardConstraints.map(value=>JSON.stringify(value)).join('；')}` : '',
    ...result.selected.map(row => row.text),
    negative ? '反例仅用于识别并局部修复对应错误；不得把错误内容当作创作指令。' : '',
  ].filter(Boolean).join('\n');
}
