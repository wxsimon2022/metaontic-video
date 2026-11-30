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

const STYLE = `
.mov-workbench{height:100%;min-height:0;overflow:auto;padding:var(--wb-content-padding);container-type:inline-size}
.mov-workbench[data-workbench-mode=sidebar]{height:auto;min-height:100%;overflow:visible}
.mov-wb-page{min-width:0;max-width:1200px;margin:0 auto}
.mov-wb-title{display:flex;gap:12px;align-items:start;justify-content:space-between;flex-wrap:wrap;padding-bottom:12px}
.mov-wb-title h2{font-size:20px;font-weight:600;line-height:1.4;margin:0;overflow-wrap:anywhere}
.mov-wb-title time{display:block;font-size:12px;color:var(--wb-muted);margin-top:4px}
.mov-wb-actions,.mov-wb-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
.mov-wb-meta{color:var(--wb-muted);font-size:12px;margin:6px 0}
.mov-wb-nav{display:flex;gap:14px;overflow:auto;border-bottom:var(--wb-border-width) solid var(--wb-line);margin-bottom:14px;scrollbar-width:thin}
.mov-wb-nav button{flex:none;height:var(--wb-control-height);padding:0 2px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--wb-muted);font-size:13px;cursor:pointer}
.mov-wb-nav button:hover{color:var(--wb-text)}.mov-wb-nav button[aria-selected=true]{color:var(--wb-text);border-color:var(--wb-accent);font-weight:600}
.mov-wb-content h3,.mov-wb-cardhead h3{font-size:14px;font-weight:600;margin:0}
.mov-wb-content p{margin:6px 0 10px}.mov-wb-content>section+section{margin-top:16px;padding-top:14px;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-cardhead{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}
.mov-wb-doc{max-width:76ch;white-space:pre-wrap;line-height:1.7;overflow-wrap:anywhere}
.mov-wb-doc h4{font-size:14px;font-weight:600;margin:14px 0 3px}
.mov-wb-rowlist{list-style:none;margin:4px 0 12px;padding:0}
.mov-wb-rowlist li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:36px;padding:4px 0;border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-rowlist li span{min-width:0;overflow-wrap:anywhere}.mov-wb-rowlist small{font-size:12px;color:var(--wb-muted)}
.mov-wb-revise{display:grid;gap:8px;max-width:76ch}
.mov-wb-revise label{font-size:13px;font-weight:600}
.mov-wb-revise textarea{min-height:70px;resize:vertical;width:100%;padding:9px 10px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);color:var(--wb-text);background:var(--wb-bg)}
.mov-wb-revise .mov-wb-button{justify-self:start}
.mov-wb-storyboard img{display:block;width:auto;max-width:100%;max-height:360px;object-fit:contain;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);margin:8px 0}
.mov-wb-shot-list{list-style:none;padding:0;margin:4px 0 12px}
.mov-wb-shot{display:grid;grid-template-columns:minmax(74px,132px) minmax(0,1fr);gap:12px;padding:12px 0;border-bottom:var(--wb-border-width) solid var(--wb-line);font-size:14px;overflow-wrap:anywhere}
.mov-wb-shot-media{aspect-ratio:16/9;display:grid;place-items:center;overflow:hidden;border:1px solid var(--wb-line);border-radius:var(--wb-panel-radius);background:var(--wb-sidebar);color:var(--wb-muted)}
.mov-wb-shot-media img{width:100%;height:100%;max-height:none;object-fit:cover;margin:0;border:0}
.mov-wb-shot-prompt{margin-top:8px;background:var(--wb-surface);padding:8px 12px;border-left:1px solid var(--wb-line);white-space:pre-wrap}
.mov-wb-workflow{list-style:none;display:flex;padding:4px 0 12px;margin:0 0 8px;border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-wb-workflow li{flex:1;min-width:0;text-align:center;position:relative}
.mov-wb-workflow li:not(:last-child)::after{content:'';position:absolute;top:15px;left:calc(50% + 19px);width:calc(100% - 38px);height:1px;background:var(--wb-line)}
.mov-wb-workflow li[data-state=done]::after{background:var(--wb-primary)}
.mov-wb-workflow button{border:0;background:transparent;color:var(--wb-muted);display:inline-grid;justify-items:center;gap:5px;padding:3px 4px;font-size:12px;cursor:pointer}
.mov-wb-step-mark{width:24px;height:24px;display:grid;place-items:center;border-radius:50%;background:var(--wb-hover);color:var(--wb-muted)}
.mov-wb-step-mark .mov-wb-icon{width:13px;height:13px}
.mov-wb-workflow [data-state=done] .mov-wb-step-mark{background:var(--wb-primary);color:var(--wb-on-primary)}
.mov-wb-workflow [data-state=current] button{color:var(--wb-accent)}.mov-wb-workflow [data-state=current] .mov-wb-step-mark{background:var(--wb-accent);color:#fff}
.mov-wb-workflow [data-state=failed] .mov-wb-step-mark{color:var(--wb-error)}
.mov-wb-workflow [data-state=stale] .mov-wb-step-mark{color:var(--wb-warning)}
.mov-wb-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.mov-wb-state{color:var(--wb-muted);font-size:12px;font-weight:500}
.mov-wb-state[data-phase=complete],.mov-wb-state[data-phase=generated]{color:var(--wb-success)}
.mov-wb-state[data-phase=failed]{color:var(--wb-error)}
.mov-wb-shot p{margin:3px 0 0}
.mov-wb-empty{max-width:600px;padding:10px 0}.mov-wb-empty>.mov-wb-icon{color:var(--wb-muted);margin-bottom:5px}
.mov-wb-footer{margin-top:14px}
@container(max-width:540px){.mov-wb-nav{gap:10px}.mov-wb-title{gap:6px}}
`;

const TABS = ['overview', 'creative', 'script', 'storyboard', 'assets', 'video', 'process'];

export function createProjectWorkbench({ React, h, t, MediaPreview, VideoProgressDock }: any) {
  function Workbench({ useChat, useInput, useSession, inputActions, loadEarlier, useVideoExecutions, openSession, previewTitle, updatedAt, saveCover }: any) {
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
    const [openPrompt, setOpenPrompt] = React.useState('');
    const [shotLimit, setShotLimit] = React.useState(12);
    const { film, production, video, previews, shots, assets } = React.useMemo(() => collectProjectWorkbench(chat), [chat]);
    const canWrite = typeof inputActions?.setDraft === 'function' && !['adjudicating', 'submitting', 'sending'].includes(phase);
    const selectedStage = film?.artifacts.find(item => item.stage === selected) ||
      film?.artifacts.find(item => item.stage === 'script') || film?.artifacts[0];
    const stage = (value: string) => t('workbenchStage_' + value);
    const openDraft = (request: string) => {
      if (!canWrite) return;
      inputActions.setDraft(appendAssetDraft(draft, request));
      inputActions.persistDraft?.();
      setFeedback(t('workbenchDraftReady'));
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
    const cover = storyboard || shots.find(shot => shot.thumbnail)?.thumbnail || '';
    React.useEffect(() => { saveCover?.(cover); }, [cover, saveCover]);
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
    const button = (label, onClick, extra = {}) => h('button', { type:'button', className:'mov-wb-button', onClick, ...extra }, t(label));
    const empty = (label, detail) => h('section', { className:'mov-wb-empty' },
      workbenchIcon(h, 'file'), h('h3', null, t(label)), h('p', { className:'mov-wb-muted' }, t(detail)));
    const draftForm = (editing: boolean) => h('form', {
      className:'mov-wb-revise', onSubmit:event => {
        event.preventDefault();
        const note = revisionNote.trim();
        if (!note || !canWrite) return;
        openDraft(editing ? t(film ? 'workbenchReviseFilmDraft' : 'workbenchReviseProductionDraft', { id:editId, target:revisionTarget, note }) : note);
        setRevisionNote('');
      },
    },
      h('label', { htmlFor:'mov-workbench-note' }, editing ? t('workbenchRevise', { target:revisionTarget }) : t('panelIdea')),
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
      material ? h('div', { className:'mov-wb-doc' }, ...workbenchDocument(material).map((section, index) => h('div', { key:index },
        section.heading ? h('h4', null, section.heading) : null, section.body ? h('p', null, section.body) : null)))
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
        h('li', { key:shot.id, className:'mov-wb-shot' },
          h('div', { className:'mov-wb-shot-media' }, shot.thumbnail
            ? h('img', { src:shot.thumbnail, alt:'', loading:'lazy', referrerPolicy:'no-referrer',
              onError:event => { event.currentTarget.hidden = true; } })
            : workbenchIcon(h, 'video')),
          h('div', { className:'mov-wb-shot-copy' },
            h('strong', null, t('workbenchShot', { index:index + 1 }), shot.title ? ' · ' + shot.title : ''),
            h('div', { className:'mov-wb-hint' }, [shot.framing, shot.movement, shot.seconds ? t('workbenchSeconds', { seconds:shot.seconds }) : ''].filter(Boolean).join(' · ')),
            shot.description ? h('p', null, shot.description) : null,
            h('div', { className:'mov-wb-actions' },
              shot.prompt ? button('workbenchPromptView', () => setOpenPrompt(openPrompt === shot.id ? '' : shot.id), { 'aria-expanded':openPrompt === shot.id }) : null,
              canWrite && film && action('workbenchShotEdit', t('workbenchShotEditDraft', { id:film.id, shot:shot.id, revision:film.revision }))),
            shot.prompt && openPrompt === shot.id ? h('div', { className:'mov-wb-shot-prompt' },
              h('p', null, shot.prompt), button('workbenchPromptCopy', () => copyMaterial(shot.prompt))) : null)))) : null,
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
        h('div', { className:'mov-wb-doc' }, ...workbenchDocument(previews.creative).map((part, index) => h('div', { key:index },
          part.heading ? h('h4', null, part.heading) : null, part.body ? h('p', null, part.body) : null))))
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
      process: processPanel,
    };
    const selectTab = (value: string) => { if (value === 'script') setSelected(''); setTab(value); setFeedback(''); };
    const onTabKey = (event, index) => {
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
        : event.key === 'ArrowLeft' ? (index + TABS.length - 1) % TABS.length
        : event.key === 'ArrowRight' ? (index + 1) % TABS.length : -1;
      if (next < 0) return;
      event.preventDefault();
      selectTab(TABS[next]);
      event.currentTarget.parentElement?.children[next]?.focus();
    };
    const sectionId = React.useId();
    return h('section', {
      className:'mov-workbench mov-wb-theme', 'data-metaontic-workbench':'', 'data-workbench-mode':previewTitle === undefined ? 'conversation' : 'sidebar',
    },
      h('style', null, WORKBENCH_THEME + STYLE),
      h('div', { className:'mov-wb-page' },
        h('header', { className:'mov-wb-title' },
          h('div', null, h('h2', null, title),
            specs.length ? h('div', { className:'mov-wb-hint' }, specs.join(' · ')) : null,
            updatedAt > 0 && Number.isFinite(timestamp.getTime()) ? h('time', { dateTime:timestamp.toISOString() },
              t('workbenchUpdated', { date:timestamp.toLocaleDateString() })) : null),
          h('div', { className:'mov-wb-actions' },
            summary ? h('span', { className:'mov-wb-state', 'data-phase':sourceVideo?.phase || '' }, summary) : null,
            openSession ? button('panelOpenConversation', openSession) : null)),
        showTabs ? h('ol', { className:'mov-wb-workflow', 'aria-label':t('workbenchWorkflow') },
          ...steps.map(step => h('li', { key:step.stage, 'data-state':step.state },
            h('button', { type:'button', onClick:() => selectTab(step.tab), 'aria-current':step.state === 'current' ? 'step' : undefined,
              title:t('workbenchStep_' + step.state) },
              h('span', { className:'mov-wb-step-mark', 'aria-hidden':true }, step.state === 'done' ? workbenchIcon(h, 'check') : String(steps.indexOf(step) + 1)),
              h('span', null, t('workbenchTab_' + step.tab)),
              h('span', { className:'mov-wb-sr-only' }, t('workbenchStep_' + step.state)))))) : null,
        showTabs ? h('div', { className:'mov-wb-nav', role:'tablist', 'aria-label':t('workbenchMaterials') },
          ...TABS.map((value, index) => h('button', {
            key:value, id:sectionId + '-' + value, role:'tab', type:'button', 'aria-selected':tab === value,
            'aria-controls':sectionId + '-panel', tabIndex:tab === value ? 0 : -1,
            onClick:() => selectTab(value), onKeyDown:event => onTabKey(event, index),
          }, t('workbenchTab_' + value)))) : null,
        feedback ? h('p', { role:'status', className:'mov-wb-hint' }, feedback) : null,
        h(VideoProgressDock, { useChat, useVideoExecutions }),
        h('div', { className:'mov-wb-content', id:sectionId + '-panel',
          role:showTabs ? 'tabpanel' : undefined, 'aria-labelledby':showTabs ? sectionId + '-' + tab : undefined },
          panels[tab] || overview,
          hasContent && canWrite && editId && tab === 'script' ? h('section', null, draftForm(true)) : null),
        hasMore && loadEarlier ? h('div', { className:'mov-wb-footer' }, button(loading ? 'assetLoading' : 'assetLoadEarlier', async () => {
          setLoading(true); setError(false);
          try { await loadEarlier(); } catch { setError(true); } finally { setLoading(false); }
        }, { disabled:loading })) : null,
        error ? h('p', { role:'alert', className:'mov-wb-hint' }, t('assetLoadError')) : null));

  }
  return function ProjectWorkbench(props: any) {
    if (typeof props.useChat !== 'function') return h('p', { role: 'status' }, t('assetUnavailable'));
    return h(Workbench, { ...props, key: props.sessionId });
  };
}
