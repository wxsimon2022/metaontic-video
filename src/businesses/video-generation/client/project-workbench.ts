import { localMediaUrl, previewMediaFromBlock } from './media-preview.js';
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
  const materials = new Map<string, { total: number; pages: Map<number, string> }>();
  function visit(block: any) {
    if (!block || seen.has(block)) return;
    seen.add(block);
    const name = block.call?.name || block.name;
    if (block.kind === 'tool-result' && !block.isError) {
      if (name === 'film_project') {
        const result = jsonResult(block);
        const material = result?.approval_material;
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
    if (!entry || entry.pages.size !== entry.total) return [];
    return [[item.stage, [...entry.pages].sort(([a], [b]) => a - b).map(([, page]) => page).join('')]];
  }));
  return { film, production, video, previews };
}

const STYLE = `
.mov-workbench{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary,inherit);padding:clamp(14px,2vw,28px)}
[data-conversation-scroll]:has([data-metaontic-workbench]) > [data-composer-seat]{display:none}
.mov-workbench h2,.mov-workbench h3,.mov-workbench h4{margin:0}
.mov-workbench p{margin:8px 0}.mov-workbench small,.mov-workbench .mov-wb-muted{color:var(--dsw-alias-label-caption,#687381)}
.mov-wb-shell{display:grid;grid-template-columns:minmax(205px,245px) minmax(0,1fr);gap:22px;align-items:start}
.mov-wb-rail{display:grid;gap:18px;align-content:start;position:sticky;top:0}
.mov-wb-nav{display:grid;gap:4px}.mov-wb-nav button{display:flex;justify-content:space-between;gap:8px;text-align:left}
.mov-workbench button{padding:8px 11px;border:1px solid var(--dsw-alias-border-l2,#d9dfe6);border-radius:7px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}
.mov-workbench button[aria-current=true]{color:var(--dsw-alias-link,#245d91);background:var(--dsw-specific-input-major,#edf3f7);border-color:currentColor}
.mov-workbench button:disabled{opacity:.5;cursor:default}.mov-workbench :focus-visible{outline:2px solid var(--dsw-alias-link,#247bbf);outline-offset:2px}
.mov-wb-revise{display:grid;gap:8px}.mov-wb-revise textarea{resize:vertical;min-height:82px;box-sizing:border-box;width:100%;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2,#d9dfe6);border-radius:7px;color:inherit;background:transparent;font:inherit}
.mov-wb-page{min-width:0;display:grid;gap:16px}.mov-wb-title{padding:20px 0 15px;border-bottom:2px solid var(--dsw-alias-border-l2,#d9dfe6)}
.mov-wb-title h2{font-size:clamp(24px,4vw,42px);line-height:1.2;overflow-wrap:anywhere}
.mov-wb-materials{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}
.mov-workbench article{min-width:0;padding:16px;border:1px solid var(--dsw-alias-border-l2,#d9dfe6);border-radius:10px;overflow-wrap:anywhere}
.mov-wb-doc{max-height:32rem;overflow:auto;white-space:pre-wrap;font:inherit;line-height:1.65;margin:14px 0 0}
.mov-wb-storyboard img{width:100%;height:auto;display:block;margin:12px 0 4px;border-radius:6px}
.mov-wb-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;font-size:13px;margin-top:12px}
.mov-workbench[data-workbench-mode=sidebar]{overflow:visible}
.mov-workbench[data-workbench-mode=sidebar] .mov-wb-shell{grid-template-columns:minmax(0,1fr);gap:12px}
.mov-workbench[data-workbench-mode=sidebar] .mov-wb-rail{position:static}
.mov-workbench[data-workbench-mode=sidebar] .mov-wb-nav{display:flex;flex-wrap:wrap}
.mov-wb-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
@media(max-width:690px){.mov-wb-shell{grid-template-columns:1fr}.mov-wb-rail{position:static;gap:12px}.mov-wb-nav{display:flex;flex-wrap:wrap}}
`;

export function createProjectWorkbench({ React, h, t, MediaPreview, VideoProgressDock }: any) {
  function Workbench({ useChat, useInput, useSession, inputActions, openView, loadEarlier, useVideoExecutions, openSession, previewTitle }: any) {
    const chat = useChat(snapshot => snapshot);
    const draft = useInput?.(snapshot => snapshot.draft) || '';
    const phase = useInput?.(snapshot => snapshot.phase);
    const hasMore = useSession?.(snapshot => snapshot.hasMore);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(false);
    const [selected, setSelected] = React.useState('');
    const [revisionNote, setRevisionNote] = React.useState('');
    const [script, setScript] = React.useState('');
    const { film, production, video, previews } = React.useMemo(() => collectProjectWorkbench(chat), [chat]);
    const canWrite = typeof inputActions?.setDraft === 'function' && !['adjudicating', 'submitting', 'sending'].includes(phase);
    const selectedStage = film?.artifacts.find(item => item.stage === selected) ||
      film?.artifacts.find(item => item.stage === 'script') || film?.artifacts[0];
    const stage = (value: string) => t('workbenchStage_' + value);
    const openDraft = (request: string) => {
      if (!canWrite) return;
      inputActions.setDraft(appendAssetDraft(draft, request));
      inputActions.persistDraft?.();
      openView?.('chat');
    };
    const action = (label, request) => h('button', { type: 'button', disabled: !canWrite, onClick: () => openDraft(request) }, t(label));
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
    const storyboard = production?.storyboardPath && localMediaUrl(production.storyboardPath, document.baseURI);
    const resume = video?.resume && ['reference_review', 'task_pending', 'delivery_pending', 'segment_review', 'segment_approved'].includes(video.phase);
    const material = selectedStage ? previews[selectedStage.stage] : script;
    const filmActive = film && film.action !== 'stop';
    const revisionTarget = selectedStage ? stage(selectedStage.stage) : t('workbenchStage_script');
    const editId = film?.id || production?.id;
    return h('section', { className: 'mov-workbench', 'data-metaontic-workbench': '', 'data-workbench-mode': previewTitle === undefined ? 'conversation' : 'sidebar' },
      h('style', null, STYLE),
      h('div', { className: 'mov-wb-shell' },
        (previewTitle === undefined || film?.artifacts.length) ? h('aside', { className: 'mov-wb-rail' },
          previewTitle === undefined ? h('h3', null, t('workbenchTitle')) : null,
          film?.artifacts.length ? h('nav', { className: 'mov-wb-nav', 'aria-label': t('workbenchMaterials') },
            ...film.artifacts.map(item => h('button', { key: item.stage, type: 'button', 'aria-current': selectedStage?.stage === item.stage,
              onClick: () => { setSelected(item.stage); setRevisionNote(''); } }, stage(item.stage),
            h('small', null, t(item.stale ? 'workbenchStale' : item.approved ? 'workbenchApproved' : 'workbenchRevision', { revision: item.revision }))))) : null,
          editId && canWrite ? h('form', { className: 'mov-wb-revise', onSubmit: event => {
            event.preventDefault();
            if (!revisionNote.trim()) return;
            openDraft(t(film ? 'workbenchReviseFilmDraft' : 'workbenchReviseProductionDraft', { id: editId, target: revisionTarget, note: revisionNote.trim() }));
          } },
            h('label', { htmlFor: 'mov-workbench-revision-note' }, t('workbenchRevise', { target: revisionTarget })),
            h('textarea', { id: 'mov-workbench-revision-note', maxLength: 2000, value: revisionNote, placeholder: t('workbenchRevisePlaceholder'), onChange: event => setRevisionNote(event.target.value) }),
            h('button', { type: 'submit', disabled: !canWrite || !revisionNote.trim() }, t('assetAddToDraft'))) : null) : null,
        h('div', { className: 'mov-wb-page' },
          h('header', { className: 'mov-wb-title' },
            h('h2', null, film?.title || previewTitle || t(production ? 'workbenchProduction' : video ? 'workbenchVideo' : 'workbenchTitle')),
            h('div', { className: 'mov-wb-meta mov-wb-muted' },
              film ? h('span', null, t('workbenchRevision', { revision: film.revision })) : null,
              film?.action ? h('span', null, t('workbenchAction_' + film.action), film.stage ? ' · ' + stage(film.stage) : '') : null,
              production ? h('span', null, t('workbenchProduction_' + production.status)) : null),
            h('div', { className: 'mov-wb-actions' },
              openSession ? h('button', { type: 'button', onClick: openSession }, t('panelOpenConversation')) : null,
              canWrite && filmActive ? action('workbenchContinue', t('workbenchFilmDraft', { id: film.id })) : null,
              canWrite && production ? action('workbenchContinueProduction', t('workbenchProductionDraft', { id: production.id })) : null)),
          h(VideoProgressDock, { useChat, useVideoExecutions }),
          film || production ? h('div', { className: 'mov-wb-materials' },
            h('article', null, h('h3', null, revisionTarget),
              material ? h('pre', { className: 'mov-wb-doc', tabIndex: 0 }, material) : h('p', { className: 'mov-wb-muted' }, t('workbenchMaterialUnavailable')),
              canWrite && selectedStage ? h('div', { className: 'mov-wb-actions' }, action('workbenchView', t('workbenchReadDraft', { id: film.id, stage: selectedStage.stage, label: revisionTarget }))) : null),
            h('article', { className: 'mov-wb-storyboard' },
              h('h3', null, t('workbenchStage_shots')),
              production?.storyboard ? h('small', null, t('workbenchRevision', { revision: production.storyboard })) : null,
              storyboard ? h('a', { href: storyboard, target: '_blank', rel: 'noopener noreferrer' },
                h('img', { src: storyboard, alt: t('workbenchStage_shots'), loading: 'lazy' }))
                : h('p', { className: 'mov-wb-muted' }, t('workbenchStoryboardUnavailable')))) : null,
          video ? h('article', null, h('h3', null, t('workbenchVideo')),
            h('div', { className: 'mov-wb-meta' },
              h('span', null, t('workbenchVideo_' + video.phase)),
              video.completed > 0 ? h('span', null, t('workbenchCompleted', { count: video.completed })) : null,
              video.remaining > 0 ? h('span', null, t('workbenchRemaining', { seconds: video.remaining })) : null),
            video.media.length ? h(MediaPreview, { key: video.resume || video.phase, items: video.media, initialLimit: 2 }) : null,
            canWrite && resume ? h('div', { className: 'mov-wb-actions' }, action('workbenchContinueVideo', t('workbenchVideoDraft', { tool: video.tool, resume: JSON.stringify(video.resume) }))) : null) : null,
          !film && !production && !video ? h('article', null,
            h('h3', null, t('panelNewProject')),
            h('p', { className: 'mov-wb-muted' }, t('workbenchStartHint')),
            canWrite ? h('form', { className: 'mov-wb-revise', onSubmit: event => {
              event.preventDefault();
              if (revisionNote.trim()) openDraft(revisionNote.trim());
              else if (draft.trim()) openView?.('chat');
            } },
              h('label', { htmlFor: 'mov-workbench-new-idea' }, t('panelIdea')),
              h('textarea', { id: 'mov-workbench-new-idea', maxLength: 4000, value: revisionNote, placeholder: t('panelIdeaPlaceholder'), onChange: event => setRevisionNote(event.target.value) }),
              h('button', { type: 'submit', disabled: !revisionNote.trim() && !draft.trim() }, t('assetAddToDraft'))) : null) : null)),
      hasMore && loadEarlier ? h('button', { type: 'button', disabled: loading, onClick: async () => {
        setLoading(true); setError(false);
        try { await loadEarlier(); } catch { setError(true); } finally { setLoading(false); }
      } }, t(loading ? 'assetLoading' : 'assetLoadEarlier')) : null,
      error ? h('p', { role: 'alert' }, t('assetLoadError')) : null);
  }
  return function ProjectWorkbench(props: any) {
    if (typeof props.useChat !== 'function') return h('p', { role: 'status' }, t('assetUnavailable'));
    return h(Workbench, { ...props, key: props.sessionId });
  };
}
