import { WORKBENCH_THEME, workbenchIcon } from './workbench-theme.js';
import { localMediaUrl, previewMediaFromBlock, remoteMediaUrl } from './media-preview.js';
import { appendAssetDraft } from './asset-actions.js';

const STAGES = ['creative', 'script', 'assets', 'shots', 'prompts', 'review'];
const FILM_ACTIONS = ['approve', 'submit', 'chapter_plan', 'chapter_submit', 'configure_profile', 'independent_review', 'recheck', 'repair', 'compile', 'scope_required', 'stop'];
const PROJECT_ID = /^[a-f0-9-]{36}$/i;
const VIDEO_PHASES = ['reference_review', 'task_pending', 'delivery_pending', 'segment_review', 'partial', 'failed', 'complete', 'generated', 'unknown', 'submission_unknown'];

function jsonResult(block: any) {
  const parts = Array.isArray(block.content) ? block.content.filter(part => part.type === 'text') : [];
  if (parts.length !== 1 || typeof parts[0].text !== 'string') return null;
  try { return JSON.parse(parts[0].text); } catch { return null; }
}

/** Project the host conversation snapshot. No project files or credentials are read by the client. */
export function collectProjectWorkbench(chat: any) {
  let film = null, production = null, video = null;
  const seen = new Set();
  const revisions = new Map<string, number>();
  const scriptRevisions = new Map<string, string>();
  const assetRevisions = new Map<string, ReturnType<typeof workbenchAssets>>();
  const promptRevisions = new Map<string, Map<string, string>>();
  const shotRevisions = new Map<string, ReturnType<typeof workbenchShots>>();
  const materials = new Map<string, { total: number; pages: Map<number, string> }>();
  function visit(block: any) {
    if (!block || seen.has(block)) return;
    seen.add(block);
    const name = block.call?.name || block.name;
    if (block.kind === 'tool-result' && !block.isError) {
      if (name === 'film_project') {
        const result = jsonResult(block);
        const material = result?.approval_material;
        const artifactFor = (stage: string) => result?.artifacts?.[stage] || result?.nextTask?.inputs?.[stage] || (result?.stage === stage ? result.artifact : null);
        const stored = (artifact: any) => PROJECT_ID.test(result?.project_id) && Number.isInteger(artifact?.revision);
        const assetArtifact = artifactFor('assets');
        if (stored(assetArtifact) && assetArtifact.data) assetRevisions.set(`${result.project_id}:${assetArtifact.revision}`, workbenchAssets(assetArtifact.data));
        const promptArtifact = artifactFor('prompts');
        if (stored(promptArtifact) && Array.isArray(promptArtifact.data?.prompts)) {
          const shotsRevision = promptArtifact.source_revisions?.shots;
          if (Number.isInteger(shotsRevision)) {
            promptRevisions.set(`${result.project_id}:${promptArtifact.revision}:${shotsRevision}`, new Map(
              promptArtifact.data.prompts.filter(row => typeof row?.shot_id === 'string' && typeof row?.prompt === 'string')
                .map(row => [row.shot_id, row.prompt]),
            ));
          }
        }
        const scriptArtifact = result?.artifacts?.script || result?.nextTask?.inputs?.script || (result?.stage === 'script' ? result.artifact : null);
        if (PROJECT_ID.test(result?.project_id) && Number.isInteger(scriptArtifact?.revision) && typeof scriptArtifact?.data?.screenplay === 'string') {
          scriptRevisions.set(`${result.project_id}:${scriptArtifact.revision}`, scriptArtifact.data.screenplay);
        }
        const shotArtifact = result?.artifacts?.shots || result?.nextTask?.inputs?.shots || (result?.stage === 'shots' ? result.artifact : null);
        if (PROJECT_ID.test(result?.project_id) && Number.isInteger(shotArtifact?.revision) && Array.isArray(shotArtifact?.data?.shots)) {
          shotRevisions.set(`${result.project_id}:${shotArtifact.revision}`, workbenchShots(shotArtifact.data.shots));
        }
        if (PROJECT_ID.test(result?.project_id) && STAGES.includes(material?.stage) &&
          Number.isInteger(material.revision) && typeof material.markdown === 'string') {
          const key = [result.project_id, material.stage, material.revision].join(':');
          const total = Number.isInteger(material.parts) && material.parts > 0 ? material.parts : 1;
          const part = material.part ?? 1;
          const entry = materials.get(key) ?? { total, pages: new Map() };
          if (entry.total === total && Number.isInteger(part) && part >= 1 && part <= total) entry.pages.set(part, material.markdown);
          materials.set(key, entry);
        }
        if (PROJECT_ID.test(result?.project_id) && Number.isInteger(result.revision) && typeof result.title === 'string' && result.nextTask &&
            result.revision >= (revisions.get(result.project_id) ?? -1)) {
          revisions.set(result.project_id, result.revision);
          const artifacts = result.artifact_summary || result.artifacts || {};
          film = {
            id: result.project_id, title: result.title, revision: result.revision,
            seconds: Number.isFinite(result.duration_ms) && result.duration_ms > 0 ? result.duration_ms / 1000 : null,
            ratio: workbenchText(result.project_spec?.aspect_ratio), workType: workbenchText(result.project_spec?.work_type),
            tasks: (Array.isArray(result.task_summary || result.tasks) ? result.task_summary || result.tasks : [])
              .filter(row => STAGES.includes(row?.stage) && ['running', 'completed', 'failed', 'queued', 'pending'].includes(row.status))
              .slice(-20).reverse().map(row => ({
                key: workbenchText(row.key || row.task_id), stage: row.stage, status: row.status,
                error: workbenchText(row.error_code),
              })),
            productionId: PROJECT_ID.test(result.production?.videoProjectId) && result.production.source_revision === result.revision ? result.production.videoProjectId : '',
            action: FILM_ACTIONS.includes(result.nextTask.action) ? result.nextTask.action : '',
            stage: STAGES.includes(result.nextTask.stage) ? result.nextTask.stage : '',
            artifacts: STAGES.filter(stage => Number.isInteger(artifacts[stage]?.revision)).map(stage => ({
              stage, revision: artifacts[stage].revision, stale: artifacts[stage].stale === true,
              approved: result.approvals?.[stage] === artifacts[stage].revision && artifacts[stage].stale !== true,
            })),
          };
        }
      } else if (name === 'video_project') {
        const result = jsonResult(block);
        if (PROJECT_ID.test(result?.projectId) && ['draft', 'approved', 'pending', 'prepared', 'blocked'].includes(result.status)) {
          const previous = production?.id === result.projectId ? production : {};
          production = {
            ...previous, id: result.projectId, status: result.status,
            seconds: Number.isFinite(result.duration) && result.duration > 0 ? result.duration : previous.seconds,
            ...(Number.isInteger(result.version) && typeof result.path === 'string' ? {
              storyboard: result.version, storyboardPath: result.path, scriptPath: result.scriptPath,
            } : {}),
          };
        }
        if (video?.phase === 'segment_review' && result?.resumeDir === video.resume && result?.status === 'approved' &&
          Number.isInteger(result.done) && result.done === video.completed) video = { ...video, phase: 'segment_approved' };
      } else if (name === 'video_generate' || name === 'video_extend') {
        const state = block.meta?.metaonticWorkbench;
        if (state?.version === 1 && VIDEO_PHASES.includes(state.phase)) {
          video = {
            projectId: PROJECT_ID.test(state.projectId) ? state.projectId : '',
            tool: name, phase: state.phase, completed: state.completed,
            media: previewMediaFromBlock(block, name),
            resume: typeof state.resume === 'string' ? state.resume : '',
            remaining: Number.isFinite(state.remaining) ? state.remaining : null,
          };
        }
      }
    }
    for (const child of block.subCalls || []) visit(child);
  }
  for (const node of chat?.nodes?.values?.() ?? []) {
    if (node?.kind === 'tool-call') visit(node.data?.root);
  }
  const previews = Object.fromEntries((film?.artifacts || []).flatMap(item => {
    const entry = materials.get([film.id, item.stage, item.revision].join(':'));
    if (!entry || entry.pages.size !== entry.total) {
      const screenplay = item.stage === 'script' && scriptRevisions.get(`${film.id}:${item.revision}`);
      return screenplay ? [[item.stage, screenplay]] : [];
    }
    return [[item.stage, [...entry.pages].sort(([a], [b]) => a - b).map(([, page]) => page).join('')]];
  }));
  const shotVersion = film?.artifacts.find(item => item.stage === 'shots');
  const rawShots = shotVersion ? shotRevisions.get(`${film.id}:${shotVersion.revision}`) || [] : [];
  const promptVersion = film?.artifacts.find(item => item.stage === 'prompts' && !item.stale);
  const prompts = shotVersion && !shotVersion.stale && promptVersion
    ? promptRevisions.get(`${film.id}:${promptVersion.revision}:${shotVersion.revision}`) : undefined;
  const shots = rawShots.map(shot => ({ ...shot, prompt: prompts?.get(shot.id) || '' }));
  const assetVersion = film?.artifacts.find(item => item.stage === 'assets');
  const assets = assetVersion ? assetRevisions.get(`${film.id}:${assetVersion.revision}`) || [] : [];
  return { film, production, video, previews, shots, assets };
}

function workbenchText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function workbenchAssets(data: any) {
  return [['characters', 'character_id'], ['scenes', 'scene_id'], ['props', 'prop_id']].flatMap(([group, key]) =>
    (Array.isArray(data[group]) ? data[group] : []).filter(row => typeof row?.[key] === 'string').map(row => ({
      group, id: row[key], label: workbenchText(row.name || row.title) || row[key],
    })));
}

const WORKFLOW = [['creative', 'creative'], ['script', 'script'], ['shots', 'storyboard'], ['assets', 'assets'], ['video', 'video']];

export function workbenchSteps(film: any, production: any, video: any) {
  const relatedProduction = !film || film.productionId === production?.id ? production : null;
  const relatedVideo = film ? film.productionId && film.productionId === video?.projectId ? video : null
    : !production || production.id === video?.projectId ? video : null;
  const videoState = relatedVideo?.phase;
  return WORKFLOW.map(([stage, tab]) => {
    const item = film?.artifacts.find(row => row.stage === stage);
    let state = 'waiting';
    if (stage === 'video') {
      if (['complete', 'generated'].includes(videoState)) state = 'done';
      else if (videoState === 'failed') state = 'failed';
      else if (videoState || relatedProduction?.status === 'approved' || film?.action === 'compile') state = 'current';
    } else if (item?.stale) state = 'stale';
    else if (film?.stage === stage) state = 'current';
    else if (item || stage === 'shots' && relatedProduction?.storyboard || stage === 'script' && relatedProduction?.status === 'approved') state = 'done';
    else if (stage === 'script' && !film && relatedProduction) state = 'current';
    return { stage, tab, state };
  });
}

function workbenchShots(rows: any[]) {
  return rows.filter(shot => typeof shot?.shot_id === 'string').map(shot => ({
    id: shot.shot_id,
    seconds: Number.isFinite(shot.duration_ms) && shot.duration_ms > 0 ? shot.duration_ms / 1000 : null,
    title: workbenchText(shot.title || shot.name),
    framing: workbenchText(shot.framing || shot.shot_size),
    movement: workbenchText(shot.camera_movement || shot.camera_move),
    thumbnail: remoteMediaUrl(shot.thumbnail_url || shot.image_url),
    description: [shot.visual_description, shot.visual, shot.description, shot.narrative_purpose].find(value => typeof value === 'string' && value.trim()) || '',
  }));
}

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

const STYLE = `
.mov-workbench{height:100%;min-height:0;overflow:auto;padding:var(--wb-content-padding);container-type:inline-size;background:var(--wb-bg);scrollbar-gutter:stable}
.mov-workbench[data-workbench-mode=sidebar]{height:auto;min-height:100%;overflow:visible}
.mov-wb-actions,.mov-wb-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
.mov-wb-meta{color:var(--wb-muted);font-size:12px;margin:6px 0}
.mov-wb-content h3,.mov-wb-cardhead h3{font-size:15px;font-weight:600;line-height:1.4;margin:0}
.mov-wb-content p{margin:8px 0 12px}
.mov-wb-content>section{padding:0;border:0;border-radius:0;background:transparent;box-shadow:none}
.mov-wb-content>section+section{margin-top:20px;padding-top:20px;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-cardhead{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}
.mov-wb-doc{max-width:72ch;line-height:1.65;overflow-wrap:anywhere}
.mov-wb-doc>:first-child{margin-top:0}.mov-wb-doc>:last-child{margin-bottom:0}
.mov-wb-doc :is(h1,h2,h3,h4,h5,h6){font-weight:600;line-height:1.35;margin:18px 0 7px}
.mov-wb-doc h1,.mov-wb-doc h2{font-size:20px}.mov-wb-doc h3{font-size:16px}.mov-wb-doc h4{font-size:15px}
.mov-wb-doc h5,.mov-wb-doc h6{font-size:14px}
.mov-wb-doc p{margin:0 0 12px}.mov-wb-doc ul,.mov-wb-doc ol{margin:6px 0 14px;padding-left:22px}
.mov-wb-doc li{margin:4px 0}.mov-wb-doc li>p{margin:0}
.mov-wb-doc blockquote{margin:10px 0 14px;padding:8px 12px;border-left:2px solid var(--wb-line-strong);border-radius:0;background:var(--wb-hover);color:var(--wb-muted)}
.mov-wb-doc code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;padding:1px 5px;border-radius:5px;background:var(--wb-hover)}
.mov-wb-doc pre{margin:10px 0 14px;padding:12px 14px;border-radius:6px;background:var(--wb-hover);overflow:auto;white-space:pre}
.mov-wb-doc pre code{padding:0;background:transparent;white-space:pre}
.mov-wb-doc a{color:var(--wb-accent);text-decoration:underline;text-underline-offset:2px}
.mov-wb-doc hr{margin:16px 0;border:0;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-doc img{display:block;max-width:100%;max-height:360px;object-fit:contain;margin:10px 0;border-radius:6px}
.mov-wb-doc table{width:100%;margin:10px 0 16px;border-collapse:collapse;font-size:13px}
.mov-wb-doc th,.mov-wb-doc td{padding:7px 9px;text-align:left;vertical-align:top;border-bottom:var(--wb-border-width) solid var(--wb-line);overflow-wrap:anywhere}
.mov-wb-doc th{background:var(--wb-hover);font-weight:600}
.mov-wb-tablewrap{overflow-x:auto}
.mov-wb-rowlist{list-style:none;margin:4px 0 12px;padding:0}
.mov-wb-rowlist li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:40px;padding:5px 0;border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-rowlist li span{min-width:0;overflow-wrap:anywhere}.mov-wb-rowlist small{font-size:12px;color:var(--wb-muted)}
.mov-wb-revise{display:grid;gap:8px;max-width:76ch}
.mov-wb-revise label{font-size:13px;font-weight:600}
.mov-wb-revise textarea{min-height:78px;resize:vertical;width:100%;padding:10px 12px;border:var(--wb-border-width) solid var(--wb-line);border-radius:12px;color:var(--wb-text);background:var(--wb-hover);outline:none}
.mov-wb-revise textarea:focus{border-color:var(--wb-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--wb-accent) 14%,transparent)}
.mov-wb-revise .mov-wb-button{justify-self:start}
.mov-wb-storyboard img{display:block;width:auto;max-width:100%;max-height:360px;object-fit:contain;border:0;border-radius:14px;margin:8px 0;box-shadow:var(--wb-card-shadow)}
.mov-wb-shot-list{list-style:none;padding:0;margin:4px 0 12px}
.mov-wb-shot{display:grid;grid-template-columns:minmax(74px,132px) minmax(0,1fr);gap:12px;padding:12px 0;border-bottom:var(--wb-border-width) solid var(--wb-line);font-size:14px;overflow-wrap:anywhere}
.mov-wb-shot-media{aspect-ratio:16/9;display:grid;place-items:center;overflow:hidden;border:0;border-radius:12px;background:var(--wb-hover);color:var(--wb-muted)}
.mov-wb-shot-media img{width:100%;height:100%;max-height:none;object-fit:cover;margin:0;border:0}
.mov-wb-shot-prompt{margin-top:8px;background:var(--wb-hover);padding:10px 12px;border-left:2px solid color-mix(in srgb,var(--wb-accent) 55%,var(--wb-line));border-radius:0 10px 10px 0;white-space:pre-wrap}
.mov-wb-studio-layout{position:relative;display:grid;grid-template-columns:var(--wb-project-width) minmax(0,1fr);min-height:0;height:100%;overflow:hidden}
.mov-wb-studio-layout[data-inspector=on]{grid-template-columns:var(--wb-project-width) minmax(0,1fr) var(--wb-inspector-width)}
.mov-workbench[data-workbench-mode=sidebar]{height:100%;padding:0;overflow:hidden}
.mov-wb-project-rail,.mov-wb-center,.mov-wb-inspector{min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}
.mov-wb-project-rail{background:var(--wb-sidebar);padding:20px 12px;border-right:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-project-caption strong,.mov-wb-project-caption small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mov-wb-project-caption strong,.mov-wb-inspector-head h3{font-size:15px;font-weight:600;margin:0}
.mov-wb-project-caption small{margin-top:4px;font-size:12px;color:var(--wb-muted)}
.mov-wb-project-nav{display:grid;gap:3px;margin-top:16px}
.mov-wb-project-nav button{height:40px;display:grid;grid-template-columns:16px minmax(0,1fr) auto;align-items:center;gap:9px;padding:0 10px;border:0;border-radius:11px;background:transparent;color:var(--wb-text);cursor:pointer;text-align:left;font-size:13px;transition:background-color var(--wb-motion),color var(--wb-motion),box-shadow var(--wb-motion)}
.mov-wb-project-nav button:hover{background:var(--wb-surface);box-shadow:var(--wb-control-shadow)}
.mov-wb-project-nav button[aria-current=page]{background:var(--wb-primary);color:var(--wb-on-primary);font-weight:600;box-shadow:0 8px 20px -14px color-mix(in srgb,var(--wb-primary) 70%,transparent)}
.mov-wb-project-nav button[aria-current=page] .mov-wb-icon,.mov-wb-project-nav button[aria-current=page] .mov-wb-stage-indicator{color:var(--wb-on-primary)}
.mov-wb-project-nav button>span:first-of-type{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mov-wb-stage-indicator{width:6px;height:6px;border-radius:50%;background:var(--wb-accent)}
.mov-wb-project-nav [data-state=done] .mov-wb-icon:last-child{color:var(--wb-success)}
.mov-wb-project-nav [data-state=stale] .mov-wb-stage-indicator{background:var(--wb-warning)}
.mov-wb-project-nav [data-state=failed] .mov-wb-stage-indicator{background:var(--wb-error)}
.mov-wb-project-nav .mov-wb-section-label{margin:12px 0 5px;padding:0 10px;color:var(--wb-muted);font-size:12px;font-weight:500}
.mov-wb-project-nav .mov-wb-section-label[data-group=tools]{border-top:var(--wb-border-width) solid var(--wb-line);padding-top:12px}
.mov-wb-center{padding:22px clamp(14px,2.5cqi,28px) 30px;background:radial-gradient(42% 24% at 95% 0%,color-mix(in srgb,var(--wb-accent) 6%,transparent),transparent 74%),var(--wb-bg)}
.mov-wb-center-head,.mov-wb-inspector-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:36px;margin-bottom:10px}
.mov-wb-center-head h2{font-size:clamp(22px,2.4cqi,28px);line-height:1.25;font-weight:500;letter-spacing:-.015em;margin:0;overflow-wrap:anywhere}
.mov-wb-inspector-toggle.mov-wb-button{padding:0;width:32px;flex:none}
.mov-wb-inspector{padding:18px 16px 24px;border-left:var(--wb-border-width) solid var(--wb-line);background:var(--wb-inspector)}
.mov-wb-inspector-section{margin-top:12px;padding:14px;border:0;border-radius:14px;background:var(--wb-surface);box-shadow:var(--wb-control-shadow)}
.mov-wb-inspector-section h4{font-size:13px;font-weight:600;margin:0 0 8px}
.mov-wb-inspector-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0}
.mov-wb-inspector-field{min-width:0}.mov-wb-inspector-field[data-wide]{grid-column:1/-1}
.mov-wb-inspector-field dt{font-size:12px;color:var(--wb-muted);margin-bottom:3px}
.mov-wb-inspector-field dd,.mov-wb-inspector-prompt{overflow-wrap:anywhere;white-space:pre-wrap;margin:0;padding:7px 9px;background:var(--wb-hover);border:0;border-radius:9px;font-size:13px}
.mov-wb-inspector-prompt{max-height:260px;overflow:auto}
.mov-wb-shot-list{display:grid;gap:6px}
.mov-wb-shot-list .mov-wb-shot{display:grid;grid-template-columns:minmax(80px,110px) minmax(0,1fr);gap:10px;padding:10px 0}
.mov-wb-shot-list .mov-wb-shot[data-selected]{grid-template-columns:1fr;border:0;border-radius:16px;padding:0;overflow:hidden;background:var(--wb-surface);box-shadow:0 0 0 1.5px var(--wb-accent),var(--wb-card-shadow)}
.mov-wb-shot-list .mov-wb-shot[data-selected] .mov-wb-shot-media{width:100%;border:0;border-radius:0}
.mov-wb-shot-target{color:inherit;background:transparent;border:0;padding:0;cursor:pointer;text-align:left;min-width:0}
.mov-wb-shot-target:hover .mov-wb-shot-media{background:var(--wb-hover)}
.mov-wb-shot-copy{padding:4px 0}.mov-wb-shot[data-selected] .mov-wb-shot-copy{padding:0 8px 8px}
.mov-wb-context{margin-top:12px;padding:18px;border:0;border-radius:16px;background:var(--wb-surface);box-shadow:var(--wb-card-shadow)}
@container(max-width:1040px){
 .mov-wb-studio-layout[data-inspector=on]{grid-template-columns:var(--wb-project-width) minmax(0,1fr)}
 .mov-wb-inspector{position:absolute;z-index:2;inset:0 0 0 auto;width:min(320px,100%);border-left-color:var(--wb-line)}
}
@container(max-width:620px){
 .mov-wb-studio-layout,.mov-wb-studio-layout[data-inspector=on]{grid-template-columns:44px minmax(0,1fr)}
 .mov-wb-project-rail{padding:8px 4px}.mov-wb-project-caption,.mov-wb-project-nav .mov-wb-section-label,.mov-wb-project-nav button>span{display:none}
 .mov-wb-project-nav{margin-top:0}.mov-wb-project-nav button{padding:0;display:flex;justify-content:center}
 .mov-wb-project-nav button>.mov-wb-icon:nth-of-type(2){display:none}
}
.mov-wb-state{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border-radius:999px;background:var(--wb-hover);color:var(--wb-muted);font-size:12px;font-weight:500}
.mov-wb-state[data-phase=complete],.mov-wb-state[data-phase=generated]{color:var(--wb-success)}
.mov-wb-state[data-phase=failed]{color:var(--wb-error)}
.mov-wb-shot p{margin:3px 0 0}
.mov-wb-empty{max-width:600px;padding:10px 0}.mov-wb-empty>.mov-wb-icon{color:var(--wb-muted);margin-bottom:5px}
.mov-wb-footer{margin-top:14px}
`;

export function createProjectWorkbench({ React, h, t, MediaPreview, VideoProgressDock }: any) {
  function Workbench({ useChat, useInput, useSession, inputActions, loadEarlier, useVideoExecutions, openSession, previewTitle, updatedAt, prepareDraft }: any) {
    const chat = useChat(snapshot => snapshot);
    const draft = useInput?.(snapshot => snapshot.draft) || '';
    const phase = useInput?.(snapshot => snapshot.phase);
    const hasMore = useSession?.(snapshot => snapshot.hasMore);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(false);
    const [selected, setSelected] = React.useState('');
    const [tab, setTab] = React.useState('overview');
    const [revisionNote, setRevisionNote] = React.useState('');
    const [script, setScript] = React.useState('');
    const [feedback, setFeedback] = React.useState('');
    const [selectedShotId, selectShotId] = React.useState('');
    const [inspectorChoice, setInspectorChoice] = React.useState(null);
    const [wide, setWide] = React.useState(false);
    const studioRef = React.useRef(null);
    const [shotLimit, setShotLimit] = React.useState(12);
    const { film, production, video, previews, shots, assets } = React.useMemo(() => collectProjectWorkbench(chat), [chat]);
    const nativeInput = typeof inputActions?.setDraft === 'function';
    const canWrite = (nativeInput || typeof prepareDraft === 'function') && !['adjudicating', 'submitting', 'sending'].includes(phase);
    React.useEffect(() => {
      const target = studioRef.current;
      if (!target || typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(entries => setWide(entries[0].contentRect.width > 1040));
      observer.observe(target);
      return () => observer.disconnect();
    }, []);
    const selectedStage = film?.artifacts.find(item => item.stage === selected) ||
      film?.artifacts.find(item => item.stage === 'script') || film?.artifacts[0];
    const stage = (value: string) => t('workbenchStage_' + value);
    const openDraft = (request: string) => {
      if (!canWrite) return false;
      if (!nativeInput) {
        if (prepareDraft(request)) return true;
        setFeedback(t('workbenchDraftUnavailable'));
        return false;
      }
      inputActions.setDraft(appendAssetDraft(draft, request));
      inputActions.persistDraft?.();
      setFeedback(t('workbenchDraftReady'));
      return true;
    };
    const action = (label, request) => h('button', { type: 'button', className:'mov-wb-button', disabled: !canWrite, onClick: () => openDraft(request) }, t(label));
    const scriptPath = !film ? production?.scriptPath : '';
    React.useEffect(() => {
      setScript('');
      const url = localMediaUrl(scriptPath, document.baseURI);
      if (!url) return;
      const controller = new AbortController();
      fetch(url, { signal: controller.signal }).then(async response => {
        if (!response.ok || !/^(?:text\/|application\/octet-stream)/i.test(response.headers.get('content-type') || '')) return;
        const content = await response.text();
        if (!controller.signal.aborted) setScript(content.slice(0, 80000));
      }).catch(() => {});
      return () => controller.abort();
    }, [scriptPath]);
    const storyboard = (!film || film.productionId === production?.id) && production?.storyboardPath && localMediaUrl(production.storyboardPath, document.baseURI);
    const resume = video?.resume && ['reference_review', 'task_pending', 'delivery_pending', 'segment_review', 'segment_approved'].includes(video.phase);
    const material = selectedStage ? previews[selectedStage.stage] : script;
    const copyMaterial = async (text = material) => {
      try { await navigator.clipboard.writeText(text); setFeedback(t('workbenchCopied')); }
      catch { setFeedback(t('workbenchCopyFailed')); }
    };
    const filmActive = film && film.action !== 'stop';
    const revisionTarget = selectedStage ? stage(selectedStage.stage) : t('workbenchStage_script');
    const editId = film?.id || production?.id;
    const existing = previewTitle !== undefined || Boolean(editId || video);
    const hasContent = Boolean(film || production || video);
    const title = film?.title || previewTitle || t(production ? 'workbenchProduction' : video ? 'workbenchVideo' : 'workbenchTitle');
    const timestamp = new Date(updatedAt);
    const steps = workbenchSteps(film, production, video);
    const seconds = film?.seconds || (!film ? production?.seconds : null);
    const type = film?.workType;
    const specs = [type && ['DRAMA', 'COMEDY', 'LIFESTYLE', 'DOCUMENTARY', 'COMMERCIAL', 'PROMOTIONAL'].includes(type) ? t('workbenchType_' + type) : type,
      seconds ? t('workbenchSeconds', { seconds }) : '', film?.ratio].filter(Boolean);
    const productionStatus = !film || film.productionId === production?.id ? production?.status : null;
    const sourceVideo = film ? film.productionId && film.productionId === video?.projectId ? video : null
      : !production || production.id === video?.projectId ? video : null;
    const summary = sourceVideo?.phase ? t('workbenchVideo_' + sourceVideo.phase)
      : productionStatus ? t('workbenchProduction_' + productionStatus)
        : film?.action ? t('workbenchAction_' + film.action) : '';
    const showTabs = existing || hasContent;
    const selectedShot = tab === 'storyboard' ? shots.find(shot => shot.id === selectedShotId) || shots[0] : null;
    const inspectable = Boolean(selectedShot || tab === 'overview' && (film || production || updatedAt > 0)
      || tab === 'script' && selectedStage || tab === 'video' && video);
    const inspectorOpen = inspectable && (inspectorChoice ?? wide);
    const button = (label, onClick, extra = {}) => h('button', { type:'button', className:'mov-wb-button', onClick, ...extra }, t(label));
    const empty = (label, detail) => h('section', { className:'mov-wb-empty' },
      workbenchIcon(h, 'file'), h('h3', null, t(label)), h('p', { className:'mov-wb-muted' }, t(detail)));
    const draftForm = (editing: boolean) => h('form', {
      className:'mov-wb-revise', onSubmit:event => {
        event.preventDefault();
        const note = revisionNote.trim();
        if (!note || !canWrite) return;
        const request = editing && selectedShot && film
          ? t('workbenchShotContextDraft', { id:film.id, shot:selectedShot.id, revision:film.revision, note })
          : editing ? t(film ? 'workbenchReviseFilmDraft' : 'workbenchReviseProductionDraft', { id:editId, target:revisionTarget, note }) : note;
        if (openDraft(request)) setRevisionNote('');
      },
    },
      h('label', { htmlFor:'mov-workbench-note' }, editing ? t('workbenchRevise', { target: tab === 'storyboard' ? stage('shots') : revisionTarget }) : t('panelIdea')),
      h('textarea', { id:'mov-workbench-note', maxLength:editing ? 2000 : 4000, value:revisionNote,
        placeholder:t(editing ? 'workbenchRevisePlaceholder' : 'panelIdeaPlaceholder'), onChange:event => setRevisionNote(event.target.value) }),
      h('button', { type:'submit', className:'mov-wb-button', 'data-primary':'', disabled:!canWrite || !revisionNote.trim() }, t('assetAddToDraft')));
    const videoStatus = video ? h('section', null,
      h('h3', null, t('workbenchGeneration')),
      h('div', { className:'mov-wb-meta' },
        h('span', null, t('workbenchVideo_' + video.phase)),
        video.completed > 0 ? h('span', null, t('workbenchCompleted', { count:video.completed })) : null,
        video.remaining > 0 ? h('span', null, t('workbenchRemaining', { seconds:video.remaining })) : null),
      canWrite && resume ? action('workbenchContinueVideo', t('workbenchVideoDraft', { tool:video.tool, resume:JSON.stringify(video.resume) })) : null) : null;
    const overview = hasContent ? h('section', null,
      h('h3', null, t('workbenchTab_overview')),
      h('ul', { className:'mov-wb-rowlist' },
        film ? h('li', null, h('span', null, t('workbenchRevision', { revision:film.revision })),
          h('small', null, film.action ? t('workbenchAction_' + film.action) : '', film.stage ? ' · ' + stage(film.stage) : '')) : null,
        production ? h('li', null, h('span', null, t('workbenchProductionShort')), h('small', null, t('workbenchProduction_' + production.status))) : null,
        video ? h('li', null, h('span', null, t('workbenchGeneration')), h('small', null, t('workbenchVideo_' + video.phase))) : null),
      h('div', { className:'mov-wb-actions' },
        canWrite && filmActive ? action('workbenchContinue', t('workbenchFilmDraft', { id:film.id })) : null,
        canWrite && production ? action('workbenchContinueProduction', t('workbenchProductionDraft', { id:production.id })) : null))
      : existing ? empty('workbenchNoContent', 'workbenchNoContentHint')
      : h('section', { className:'mov-wb-empty' },
        workbenchIcon(h, 'file'), h('h3', null, t('panelNewProject')), h('p', { className:'mov-wb-muted' }, t('workbenchStartHint')),
        canWrite ? draftForm(false) : null);
    const scriptPanel = h('section', null,
      h('header', { className:'mov-wb-cardhead' }, h('h3', null, revisionTarget),
        material ? button('workbenchCopy', () => copyMaterial()) : canWrite && selectedStage
          ? action('workbenchRead', t('workbenchReadDraft', { id:film.id, stage:selectedStage.stage, label:revisionTarget })) : null),
      material ? h('div', { className:'mov-wb-doc' }, ...renderWorkbenchMarkdown(h, material))
        : h('p', { className:'mov-wb-muted' }, t('workbenchMaterialUnavailable')));
    const storyboardPanel = h('section', { className:'mov-wb-storyboard' },
      h('header', { className:'mov-wb-cardhead' },
        h('div', { className:'mov-wb-actions' }, h('h3', null, t('workbenchStage_shots')),
          shots.length ? h('span', { className:'mov-wb-hint' }, t('workbenchShotCount', { count:shots.length })) : null,
          !film && production?.storyboard ? h('span', { className:'mov-wb-hint' }, t('workbenchRevision', { revision:production.storyboard })) : null),
        canWrite && productionStatus === 'approved' && !sourceVideo && action('workbenchStartVideo', t('workbenchProductionDraft', { id:production.id }))),
      storyboard ? h('a', { href:storyboard, target:'_blank', rel:'noopener noreferrer' }, h('img', { src:storyboard, alt:t('workbenchStage_shots'), loading:'lazy' }))
        : !shots.length ? h('p', { className:'mov-wb-muted' }, t('workbenchStoryboardUnavailable')) : null,
      shots.length ? h('ul', { className:'mov-wb-shot-list' }, ...shots.slice(0, shotLimit).map((shot, index) =>
        h('li', { key:shot.id, className:'mov-wb-shot', 'data-selected':selectedShot?.id === shot.id ? '' : undefined },
          h('button', { type:'button', className:'mov-wb-shot-target', onClick:() => { selectShotId(shot.id); setInspectorChoice(true); },
            'aria-pressed':selectedShot?.id === shot.id, 'aria-label':shot.title || t('workbenchShot', { index:index + 1 }) },
            h('span', { className:'mov-wb-shot-media' }, shot.thumbnail
              ? h('img', { src:shot.thumbnail, alt:'', loading:'lazy', referrerPolicy:'no-referrer',
                onError:event => { event.currentTarget.hidden = true; } })
              : workbenchIcon(h, 'video'))),
          h('div', { className:'mov-wb-shot-copy' },
            h('button', { type:'button', className:'mov-wb-shot-target', onClick:() => { selectShotId(shot.id); setInspectorChoice(true); } },
              h('strong', null, t('workbenchShot', { index:index + 1 }), shot.title ? ' · ' + shot.title : '')),
            h('div', { className:'mov-wb-hint' }, [shot.framing, shot.movement, shot.seconds ? t('workbenchSeconds', { seconds:shot.seconds }) : ''].filter(Boolean).join(' · ')),
            shot.description ? h('p', null, shot.description) : null)))) : null,
      shots.length > shotLimit ? button('workbenchMoreShots', () => setShotLimit(shotLimit + 12)) : null);
    const processPanel = h('section', null,
      h('h3', null, t('workbenchTab_process')),
      film?.artifacts.length ? h('ul', { className:'mov-wb-rowlist' }, ...film.artifacts.map(item => h('li', { key:item.stage },
        h('span', null, stage(item.stage), ' · ', h('small', null, t(item.stale ? 'workbenchStale' : item.approved ? 'workbenchApproved' : 'workbenchRevision', { revision:item.revision }))),
        h('button', { type:'button', className:'mov-wb-button', onClick:() => { setSelected(item.stage); setTab('script'); setFeedback(''); } }, t('workbenchView'))))) : null,
      film?.action ? h('p', { className:'mov-wb-muted' }, t('workbenchAction_' + film.action)) : null,
      film?.tasks.length ? h('details', null, h('summary', null, t('workbenchExecutionDetails')),
        h('ul', { className:'mov-wb-rowlist' }, ...film.tasks.map((task, index) => h('li', { key:task.key || index },
          h('span', null, stage(task.stage)), h('small', null, t('workbenchTask_' + task.status), task.error ? ' · ' + task.error : ''))))) : null,
      !film && !production && !video ? h('p', { className:'mov-wb-muted' }, t('workbenchNoContentHint')) : null);
    const panels = {
      overview,
      creative: previews.creative ? h('section', null,
        h('h3', null, stage('creative')),
        h('div', { className:'mov-wb-doc' }, ...renderWorkbenchMarkdown(h, previews.creative)))
        : empty('workbenchStage_creative', 'workbenchMaterialUnavailable'),
      assets: assets.length ? h('section', null, h('h3', null, stage('assets')),
        h('ul', { className:'mov-wb-rowlist' }, ...assets.map(item => h('li', { key:item.group + ':' + item.id },
          h('span', null, item.label), h('small', null, t('workbenchAsset_' + item.group))))))
        : empty('workbenchStage_assets', 'workbenchAssetsUnavailable'),
      script: scriptPanel,
      storyboard: storyboardPanel,
      video: video ? h(React.Fragment, null, videoStatus,
        video.media.length ? h('section', null, h(MediaPreview, { key:video.resume || video.phase, items:video.media, initialLimit:2 })) : null)
        : empty('workbenchNoVideos', 'workbenchNoVideosHint'),
      generate: videoStatus || empty('workbenchGeneration', 'workbenchNoVideosHint'),
      process: processPanel,
    };
    const selectTab = (value: string) => {
      if (value === 'script') setSelected('');
      setTab(value);
      setFeedback('');
      setInspectorChoice(null);
    };
    const links = [
      ['overview', 'home'], ['creative', 'spark'], ['script', 'file'], ['storyboard', 'rail'],
      ['assets', 'image'], ['generate', 'video'], ['video', 'video'], ['process', 'clock'],
    ];
    const nav = (link) => {
      const [key, graphic] = link;
      const progress = steps.find(step => step.tab === (key === 'generate' ? 'video' : key));
      const topStatus = key !== 'video' ? progress?.state : undefined;
      return h('button', { key, type:'button', 'aria-current':tab === key ? 'page' : undefined,
        'aria-label':t('workbenchStudio_' + key), title:t('workbenchStudio_' + key), 'data-state':topStatus,
        onClick:() => selectTab(key) }, workbenchIcon(h, graphic), h('span', null, t('workbenchStudio_' + key)),
        topStatus === 'done' ? workbenchIcon(h, 'check')
          : topStatus && topStatus !== 'waiting' ? h('span', { 'aria-label':t('workbenchStep_' + topStatus), className:'mov-wb-stage-indicator' }) : null);
    };
    const field = (label, value, wideField = false) => value ? h('div', { key:label, className:'mov-wb-inspector-field', 'data-wide':wideField ? '' : undefined },
      h('dt', null, t(label)), h('dd', null, value)) : null;
    const inspector = inspectorOpen ? h('aside', { className:'mov-wb-inspector', 'aria-label':t('workbenchInspector') },
      h('header', { className:'mov-wb-inspector-head' },
        h('h3', null, t(selectedShot ? 'workbenchShotProperties' : 'workbenchInspector')),
        h('button', { type:'button', className:'mov-wb-button mov-wb-inspector-toggle', title:t('workbenchInspectorClose'),
          'aria-label':t('workbenchInspectorClose'), onClick:() => setInspectorChoice(false) }, workbenchIcon(h, 'inspector'))),
      h('section', { className:'mov-wb-inspector-section' },
        h('dl', { className:'mov-wb-inspector-fields' },
          selectedShot ? field('workbenchShotName', selectedShot.title || t('workbenchShot', { index:shots.indexOf(selectedShot) + 1 }), true) : field('workbenchProjectName', title, true),
          field('workbenchDuration', selectedShot?.seconds ? t('workbenchSeconds', { seconds:selectedShot.seconds }) : !selectedShot && seconds ? t('workbenchSeconds', { seconds }) : ''),
          field('workbenchRatio', film?.ratio),
          selectedShot ? field('workbenchFraming', selectedShot.framing) : '',
          selectedShot ? field('workbenchMovement', selectedShot.movement) : '',
          !selectedShot && tab === 'script' && selectedStage ? field('workbenchCurrentRevision', String(selectedStage.revision)) : '',
          !selectedShot && tab === 'video' && video ? field('workbenchGeneration', t('workbenchVideo_' + video.phase), true) : '',
          !selectedShot && updatedAt > 0 && Number.isFinite(timestamp.getTime()) ? field('workbenchLastUpdated', timestamp.toLocaleDateString(), true) : null)),
      selectedShot?.prompt ? h('section', { className:'mov-wb-inspector-section' },
        h('div', { className:'mov-wb-cardhead' }, h('h4', null, t('workbenchVideoPrompt')),
          button('workbenchPromptCopy', () => copyMaterial(selectedShot.prompt))),
        h('p', { className:'mov-wb-inspector-prompt' }, selectedShot.prompt)) : null,
      selectedShot?.thumbnail ? h('section', { className:'mov-wb-inspector-section' },
        h('h4', null, t('workbenchShotMedia')),
        h('span', { className:'mov-wb-shot-media' }, h('img', { src:selectedShot.thumbnail, alt:'', referrerPolicy:'no-referrer' }))) : null,
      selectedShot && canWrite && film ? action('workbenchShotEdit', t('workbenchShotEditDraft', { id:film.id, shot:selectedShot.id, revision:film.revision })) : null) : null;
    const content = h('div', { className:'mov-wb-center' },
      h('header', { className:'mov-wb-center-head' },
        h('h2', null, showTabs ? t('workbenchStudio_' + tab) : title),
        h('div', { className:'mov-wb-actions' },
          summary ? h('span', { className:'mov-wb-state', 'data-phase':sourceVideo?.phase || '' }, summary) : null,
          openSession && previewTitle === undefined ? button('panelOpenConversation', openSession) : null,
          inspectable && !inspectorOpen ? h('button', { type:'button', className:'mov-wb-button mov-wb-inspector-toggle',
            title:t('workbenchInspectorOpen'), 'aria-label':t('workbenchInspectorOpen'), onClick:() => setInspectorChoice(true) }, workbenchIcon(h, 'inspector')) : null)),
      feedback ? h('p', { role:'status', className:'mov-wb-hint' }, feedback) : null,
      h(VideoProgressDock, { useChat, useVideoExecutions }),
      h('div', { className:'mov-wb-content' }, panels[tab] || overview),
      hasContent && canWrite && editId && ['overview','creative','script','storyboard','assets'].includes(tab)
        ? h('section', { className:'mov-wb-context' }, draftForm(true)) : null,
      hasMore && loadEarlier ? h('div', { className:'mov-wb-footer' }, button(loading ? 'assetLoading' : 'assetLoadEarlier', async () => {
        setLoading(true); setError(false);
        try { await loadEarlier(); } catch { setError(true); } finally { setLoading(false); }
      }, { disabled:loading })) : null,
      error ? h('p', { role:'alert', className:'mov-wb-hint' }, t('assetLoadError')) : null);
    return h('section', {
      ref:studioRef, className:'mov-workbench mov-wb-theme', 'data-metaontic-workbench':'', 'data-workbench-mode':previewTitle === undefined ? 'conversation' : 'sidebar',
    },
      h('style', null, WORKBENCH_THEME + STYLE),
      showTabs ? h('div', { className:'mov-wb-studio-layout', 'data-inspector':inspectorOpen ? 'on' : 'off' },
        h('aside', { className:'mov-wb-project-rail' },
          h('div', { className:'mov-wb-project-caption' }, h('strong', { title }, title),
            specs.length ? h('small', null, specs.join(' · ')) : null),
          h('nav', { className:'mov-wb-project-nav', 'aria-label':t('workbenchWorkflow') },
            h('div', { className:'mov-wb-section-label' }, t('workbenchWorkflow')),
            ...links.slice(0, 7).map(link => nav(link)),
            h('div', { className:'mov-wb-section-label', 'data-group':'tools' }, t('workbenchStudioTools')),
            nav(links[7]))),
        content, inspector) : content);

  }
  return function ProjectWorkbench(props: any) {
    if (typeof props.useChat !== 'function') return h('p', { role: 'status' }, t('assetUnavailable'));
    return h(Workbench, { ...props, key: props.sessionId });
  };
}
