import { WORKBENCH_THEME, workbenchIcon } from './workbench-theme.js';
const EMPTY_SESSIONS = { ids: [], byId: {} };
const NO_SUBSCRIPTION = () => () => {};
const NO_SNAPSHOT = () => undefined;
import { isVideoWorkbenchSession } from './workbench-sessions.js';

const EMPTY_ELIGIBLE = new Set<string>();
const IDEAS = [
  ['drama', 'video'], ['product', 'file'], ['documentary', 'mountain'],
  ['presenter', 'mic'], ['scenery', 'image'], ['free', 'spark'],
];

export function workbenchSessions(snapshot: any, eligible: ReadonlySet<string>) {
  return (snapshot?.ids || []).flatMap(id => {
    const row = snapshot.byId?.[id];
    if (!eligible.has(id) || !isVideoWorkbenchSession(row)) return [];
    return [{ id, title: row.displayTitle || row.title || '', updatedAt: row.updatedAt, running: row.running === true }];
  });
}

/** Open just the selected conversation and release it when the selection changes. */
export async function connectWorkbenchSession(sessions: any, conversation: any, id: string, signal: AbortSignal) {
  const reference = sessions.retain(id, { source: 'metaonticVideoWorkbench', signal });
  try {
    const binding = await reference.ready;
    signal.throwIfAborted();
    const chat = conversation.binding(binding).target('chat');
    return { binding, chat, release: () => reference.release() };
  } catch (error) {
    reference.release();
    throw error;
  }
}

/** Sidebar workbench uses the Host session catalog. Projects still live in their original sessions. */
export function createSidebarPanel({ React, h, t, PANEL_ID, GUIDE_URL, LOGO_SVG, ProjectWorkbench, videoExecutionSource, templateCovers = {} }: any) {
  const logo = LOGO_SVG ? `data:image/svg+xml,${encodeURIComponent(LOGO_SVG)}` : '';

  function PanelIcon({ size = 18 }: any) {
    const pixels = Number(size) || 18;
    if (logo) return h('img', { src: logo, alt: '', width: pixels, height: pixels, 'aria-hidden': true });
    return h('svg', {
      width: pixels, height: pixels, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true,
    }, [
      h('rect', { key: 'frame', x: 2.5, y: 4.5, width: 13.5, height: 15, rx: 2.5 }),
      h('path', { key: 'lens', d: 'M16 10.4 21.5 7.3v9.4L16 13.6z' }),
    ]);
  }

  function Preview({ connection, id, openSession, title, updatedAt, stageDraft, savedProject }: any) {
    const useChat = selector => selector(React.useSyncExternalStore(
      connection ? listener => connection.chat.subscribe(listener) : NO_SUBSCRIPTION,
      connection ? () => connection.chat.getSnapshot() : NO_SNAPSHOT, NO_SNAPSHOT,
    ));
    const useSession = selector => selector(React.useSyncExternalStore(
      connection ? listener => connection.binding.session.subscribe(listener) : NO_SUBSCRIPTION,
      connection ? () => connection.binding.session.getSnapshot() : NO_SNAPSHOT, NO_SNAPSHOT,
    ));
    const execution = React.useMemo(() => connection ? videoExecutionSource(connection.binding.eventSource) : null, [connection]);
    const useVideoExecutions = selector => selector(React.useSyncExternalStore(
      execution?.subscribe || NO_SUBSCRIPTION, execution?.getSnapshot || NO_SNAPSHOT, NO_SNAPSHOT,
    ));
    const session = connection?.binding.session;
    return h(ProjectWorkbench, {
      sessionId: id, savedProject, useChat, ...(session?.subscribe && session.getSnapshot ? { useSession } : {}), useVideoExecutions, previewTitle: title, updatedAt,
      openSession: typeof openSession === 'function' ? () => openSession(id) : undefined,
      prepareDraft: connection && typeof stageDraft === 'function' && typeof openSession === 'function' ? (request: string) => {
        if (!stageDraft(connection.binding, request)) return false;
        openSession(id);
        return true;
      } : undefined,
      loadEarlier: typeof session?.loadOlder === 'function' && typeof session.consumeOlder === 'function'
        ? async () => { await session.loadOlder({ deferConsumption: true }); await session.consumeOlder(); } : undefined,
    });
  }

  const css = `
.mov-panel-brand{display:flex;align-items:center;gap:8px;min-width:0}
.mov-panel-rail-footer{flex:none;margin-top:auto;padding:8px 12px;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-rail-footer .mov-wb-button{width:100%;justify-content:flex-start;border-color:transparent;background:transparent}
.mov-panel-icon-button.mov-wb-button{width:var(--wb-control-height);padding:0}
.mov-panel[data-rail=collapsed] .mov-panel-grid{grid-template-columns:var(--wb-collapse-width) minmax(0,1fr)}
.mov-panel[data-rail=collapsed] .mov-panel-session-scroll,.mov-panel[data-rail=collapsed] .mov-panel-recent,.mov-panel[data-rail=collapsed] .mov-panel-search,.mov-panel[data-rail=collapsed] .mov-panel-nav-text{display:none}
.mov-panel[data-rail=collapsed] .mov-panel-rail-head,.mov-panel[data-rail=collapsed] .mov-panel-rail-footer{padding:8px}
.mov-panel[data-rail=collapsed] .mov-panel-nav{flex-direction:column;padding:3px;border-radius:14px}
.mov-panel[data-rail=collapsed] .mov-panel-nav button{flex:none;width:100%;min-height:34px!important}
.mov-panel[data-rail=collapsed] .mov-panel-nav button,.mov-panel[data-rail=collapsed] .mov-panel-new,.mov-panel[data-rail=collapsed] .mov-panel-rail-footer .mov-wb-button{justify-content:center!important;padding:0}

.mov-panel { height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--wb-bg) }
.mov-panel-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;height:var(--wb-toolbar-height);padding:0 16px;border-bottom:var(--wb-border-width) solid var(--wb-line);background:var(--wb-bg)}
.mov-panel-path{min-width:0;display:flex;align-items:center;gap:8px;font-size:12px}
.mov-panel-path h1{font-family:inherit;font-size:15px;font-weight:600;letter-spacing:-.01em;margin:0;white-space:nowrap}
.mov-panel-path .mov-panel-breadcrumb{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mov-panel-actions{display:flex;align-items:center;gap:6px}
.mov-panel-actions .mov-wb-button{border-color:transparent;background:transparent;box-shadow:none}
.mov-panel-grid{display:grid;grid-template-columns:var(--wb-sidebar-width) minmax(0,1fr);flex:1;min-height:0}
.mov-panel-rail{min-height:0;display:flex;flex-direction:column;background:var(--wb-sidebar);border-right:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-rail-head{display:grid;gap:8px;padding:12px 10px 8px;flex:none}
.mov-panel-rail-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mov-panel-rail-title h2,.mov-panel-recent{margin:0;font-size:14px;font-weight:600}
.mov-panel-recent{padding:8px 12px 4px;font-size:12px;font-weight:500;color:var(--wb-muted)}
.mov-panel-search{display:flex;align-items:center;gap:7px;height:32px;padding:0 9px;background:var(--wb-bg);border:var(--wb-border-width) solid var(--wb-line);border-radius:6px;color:var(--wb-muted);box-shadow:none}
.mov-panel-search input{min-width:0;width:100%;border:0;background:transparent;color:var(--wb-text);font-size:12px;outline:none}
.mov-panel-search:focus-within{border-color:var(--wb-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--wb-accent) 14%,transparent)}
.mov-panel-session-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px 8px 10px}
.mov-panel-session-scroll nav{display:grid;gap:3px}
.mov-panel-row{height:var(--wb-row-height);display:flex;align-items:center;border-radius:6px;min-width:0;transition:background-color var(--wb-motion) ease}
.mov-panel-row:hover,.mov-panel-row:focus-within{background:var(--wb-hover)}
.mov-panel-row[data-active]{background:var(--wb-active)}
.mov-panel-project{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:8px;padding:0 8px;border:0;border-radius:6px;color:var(--wb-text);background:transparent;text-align:left;cursor:pointer}
.mov-panel-project>.mov-wb-icon{color:var(--wb-muted)}
.mov-panel-row[data-active] .mov-panel-project>.mov-wb-icon{color:var(--wb-text)}
.mov-panel-project-body{display:grid;gap:1px;min-width:0}
.mov-panel-project-title{font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mov-panel-project-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--wb-muted);white-space:nowrap}
.mov-panel-project-live{color:var(--wb-accent)}
.mov-panel-row .mov-panel-open{padding:0;width:28px;min-height:28px;border-color:transparent;background:transparent;margin-right:3px;opacity:0;box-shadow:none}
.mov-panel-row:hover .mov-panel-open,.mov-panel-row:focus-within .mov-panel-open,.mov-panel-row[data-active] .mov-panel-open{opacity:1}
.mov-panel-page{min-width:0;min-height:0;overflow:auto;container-type:inline-size;background:var(--wb-bg)}
.mov-panel[data-layout=project] .mov-panel-grid{grid-template-columns:minmax(0,1fr)}
.mov-panel[data-layout=project] .mov-panel-page{overflow:hidden}
.mov-panel-home{max-width:1040px;min-height:100%;padding:28px clamp(16px,3.6cqi,32px) 40px;margin:0 auto;background:var(--wb-bg)}
.mov-panel-home h2{max-width:760px;font-size:28px;font-weight:600;line-height:1.3;letter-spacing:-.015em;margin:6px 0 0}
.mov-panel-home-intro{padding:0 0 20px}.mov-panel-home-intro p{max-width:620px;margin:4px 0 0;color:var(--wb-muted);font-size:14px;line-height:1.6}
.mov-panel-home-intro>.mov-wb-hint{display:block;padding:0;background:transparent;font-size:12px;letter-spacing:0}
.mov-panel-composer{display:grid;grid-template-rows:auto minmax(68px,1fr) auto;min-height:176px;gap:8px;padding:12px 14px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-composer-radius);background:var(--wb-surface);box-shadow:none;transition:border-color var(--wb-motion) ease,box-shadow var(--wb-motion) ease}
.mov-panel-composer:focus-within{border-color:var(--wb-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--wb-accent) 12%,transparent)}
.mov-panel-composer-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;padding-bottom:8px;border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-composer-head .mov-wb-icon{color:var(--wb-muted)}
.mov-panel-composer[data-template]{border-color:var(--wb-line-strong)}
.mov-panel-composer-footer .mov-panel-current-type{display:flex;align-items:center;gap:6px}
.mov-panel-current-type img{width:28px;height:18px;object-fit:cover;border-radius:4px}
.mov-panel-current-type[data-picked]{color:var(--wb-text);font-weight:500}
.mov-panel-composer textarea{width:100%;min-height:68px;border:0;padding:2px;background:transparent;color:var(--wb-text);font-size:14px;resize:none;line-height:1.6}
.mov-panel-composer textarea:focus-visible{outline:0}.mov-panel-composer textarea::placeholder{color:var(--wb-muted)}
.mov-panel-composer-footer,.mov-panel-section-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.mov-panel-composer-footer{padding-top:8px;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-composer-footer span{font-size:12px;color:var(--wb-muted)}
.mov-panel-current-type{padding:0;border-radius:0;background:transparent}
.mov-panel-home-section{margin-top:24px}.mov-panel-section-head h3{font-size:15px;font-weight:600;margin:0}
.mov-panel-template-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px}
.mov-panel-template{display:grid;align-content:start;min-width:0;text-align:left;padding:6px;overflow:hidden;border:var(--wb-border-width) solid transparent;border-radius:8px;color:var(--wb-text);background:transparent;box-shadow:none;cursor:pointer;transition:background-color var(--wb-motion) ease,border-color var(--wb-motion) ease}
.mov-panel-template:hover{background:var(--wb-surface-secondary);border-color:var(--wb-line)}
.mov-panel-template[aria-pressed=true]{background:var(--wb-surface-secondary);border-color:var(--wb-line-strong)}
.mov-panel-template-media{position:relative;display:grid;place-items:center;aspect-ratio:16/9;margin:0;overflow:hidden;border-radius:6px;background:var(--wb-hover);color:var(--wb-muted)}
.mov-panel-template-media{overflow:hidden}.mov-panel-template-media>*{grid-area:1/1}
.mov-panel-template-media img{display:block;width:100%;height:100%;object-fit:cover;min-height:0}
.mov-panel-template-media img[hidden]{display:none}
.mov-panel-template-media .mov-wb-icon{width:24px;height:24px}
.mov-panel-template-label{padding:8px 2px 2px;display:grid;grid-template-columns:minmax(0,1fr) 16px;align-items:center;gap:2px 8px}
.mov-panel-template-label small{grid-column:1}.mov-panel-template-choice{grid-column:2;grid-row:1/3;justify-self:end;color:var(--wb-accent)}
.mov-panel-template:not([aria-pressed=true]) .mov-panel-template-choice{color:var(--wb-muted);opacity:0}.mov-panel-template:hover .mov-panel-template-choice,.mov-panel-template:focus-visible .mov-panel-template-choice{opacity:1}.mov-panel-template-label strong{font-size:14px;font-weight:500}
.mov-panel-template-label small{font-size:12px;color:var(--wb-muted)}
@container(max-width:440px){.mov-panel-template-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.mov-panel-home{padding:16px}}
@container(max-width:290px){.mov-panel-template-grid{grid-template-columns:1fr}}
.mov-panel-nav{display:flex;gap:2px;padding:3px;border-radius:7px;background:var(--wb-hover)}
.mov-panel-nav button{flex:1;min-width:0;min-height:var(--wb-nav-height)!important;font-size:13px;font-weight:500;justify-content:center!important;border-color:transparent!important;background:transparent!important;width:auto;padding:0 7px;box-shadow:none!important}
.mov-panel-nav button[aria-current=page]{background:var(--wb-active)!important;color:var(--wb-text);box-shadow:inset 0 0 0 var(--wb-border-width) var(--wb-line-strong)!important}
.mov-panel-new{width:100%;justify-content:flex-start!important;min-height:var(--wb-primary-height)!important;border-radius:7px!important;font-size:13px!important}
.mov-panel-project-table{list-style:none;display:grid;gap:0;margin:8px 0 16px;padding:0;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-project-table li{display:flex;align-items:center;min-height:44px;padding:0 2px;border:0;border-bottom:var(--wb-border-width) solid var(--wb-line);border-radius:0;background:transparent;transition:background-color var(--wb-motion) ease}
.mov-panel-project-table li:hover{background:var(--wb-hover)}
.mov-panel-project-table li button{display:flex;flex:1;min-width:0;align-items:center;gap:8px;text-align:left}
.mov-panel-empty{max-width:620px;padding:var(--wb-content-padding)}
.mov-panel-empty h2{font-size:20px;font-weight:600;margin:6px 0}
.mov-panel-empty p{margin:0 0 12px}.mov-panel-empty .mov-wb-icon{color:var(--wb-muted)}
.mov-panel-empty form{display:grid;gap:8px}.mov-panel-empty label{font-weight:600}
.mov-panel-empty textarea{min-height:90px;resize:vertical;box-sizing:border-box;width:100%;padding:10px 12px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);color:var(--wb-text);background:var(--wb-bg)}
.mov-panel-empty .mov-wb-button{justify-self:start}
.mov-panel-banner:empty{display:none}.mov-panel-banner{padding:0;font-size:12px;container-type:inline-size}
.mov-panel-banner>aside{margin:10px 12px}
.mov-panel-update{border-bottom:var(--wb-border-width) solid var(--wb-line);background:var(--wb-surface-secondary)}
.mov-panel-update>.mov-notice{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-auto-rows:min-content;align-items:start;gap:2px 20px;margin:0;padding:10px 16px;color:var(--wb-muted);font-size:12px;line-height:1.5}
.mov-panel-update>.mov-notice>strong{min-width:0;color:var(--wb-text);font-size:13px;font-weight:600;line-height:1.4}
.mov-panel-update>.mov-notice>p{grid-column:1;margin:0}
.mov-panel-update>.mov-notice>.mov-cmd-row{grid-column:2;grid-row:1/span 3;align-self:center;justify-self:end;display:flex;align-items:center;gap:8px;flex-wrap:nowrap}
.mov-panel-update .mov-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:28px;min-height:28px;padding:0 10px;border:var(--wb-border-width) solid var(--wb-line-strong);border-radius:6px;background:transparent;color:var(--wb-text);font:inherit;font-size:12px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color var(--wb-motion) ease,border-color var(--wb-motion) ease,color var(--wb-motion) ease,opacity var(--wb-motion) ease}
.mov-panel-update .mov-btn:hover:not(:disabled){background:var(--wb-hover);border-color:var(--wb-line-strong);color:var(--wb-text)}
.mov-panel-update .mov-btn:active:not(:disabled){background:var(--wb-active)}
.mov-panel-update .mov-btn:focus-visible{outline:2px solid var(--wb-accent);outline-offset:2px}
.mov-panel-update .mov-btn:disabled{opacity:.45;cursor:default;pointer-events:none}
.mov-panel-update .mov-btn-primary{border-color:var(--wb-primary);background:var(--wb-primary);color:var(--wb-on-primary)}
.mov-panel-update .mov-btn-primary:hover:not(:disabled){border-color:transparent;background:color-mix(in srgb,var(--wb-primary) 88%,var(--wb-text) 12%);color:var(--wb-on-primary);opacity:1}
.mov-panel-update .mov-btn-primary:active:not(:disabled){background:color-mix(in srgb,var(--wb-primary) 82%,var(--wb-text) 18%)}
.mov-panel-update-line{margin:0;padding:0 16px 10px;color:var(--wb-muted);font-size:12px;line-height:1.5}
@container(max-width:620px){.mov-panel-update>.mov-notice{grid-template-columns:1fr;gap:6px}.mov-panel-update>.mov-notice>.mov-cmd-row{grid-column:1;grid-row:auto;justify-self:start}}
@media(max-width:1023px){
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) .mov-panel-grid{grid-template-columns:var(--wb-collapse-width) minmax(0,1fr)}
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) :is(.mov-panel-session-scroll,.mov-panel-recent,.mov-panel-search,.mov-panel-nav-text){display:none}
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) :is(.mov-panel-rail-head,.mov-panel-rail-footer){padding:8px}
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) .mov-panel-nav{flex-direction:column;padding:3px;border-radius:14px}
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) .mov-panel-nav button{flex:none;width:100%;min-height:34px!important}
.mov-panel[data-layout=workspace]:not([data-rail=expanded]) :is(.mov-panel-nav button,.mov-panel-new,.mov-panel-rail-footer .mov-wb-button){justify-content:center!important;padding:0}
.mov-panel-empty{padding:16px}
}
@media(max-width:485px){.mov-panel[data-layout=workspace][data-rail=expanded] .mov-panel-grid{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.mov-panel-rail{border-right:0;border-bottom:var(--wb-border-width) solid var(--wb-line)}.mov-panel-session-scroll{max-height:110px}.mov-panel-toolbar{gap:6px}}
`;

  function VideoPanel({ form, sessions, workbenchSessions: sessionScope, conversation, startSession, openSession, stageDraft, openSettings, noticeBanner, updateBanner, requestWorkbench }: any) {
    const snapshot = React.useSyncExternalStore(
      form ? listener => form.subscribe(listener) : NO_SUBSCRIPTION,
      () => form?.getSnapshot(), () => undefined,
    );
    const sessionSnapshot = React.useSyncExternalStore(
      sessions?.list ? listener => sessions.list.subscribe(listener) : NO_SUBSCRIPTION,
      () => sessions?.list?.getSnapshot() || EMPTY_SESSIONS, () => EMPTY_SESSIONS,
    );
    const [selected, setSelected] = React.useState(null);
    const [view, setView] = React.useState('home');
    const [rail, setRail] = React.useState('auto');
    const [ideaType, setIdeaType] = React.useState('');
    const [templateListOpen, setTemplateListOpen] = React.useState(false);
    const ideaInput = React.useRef(null);
    const [search, setSearch] = React.useState('');
    const [idea, setIdea] = React.useState('');
    const [attempt, setAttempt] = React.useState(0);
    const [loaded, setLoaded] = React.useState(null);
    const eligible = React.useSyncExternalStore(
      sessionScope?.subscribe || NO_SUBSCRIPTION, sessionScope?.getSnapshot || (() => EMPTY_ELIGIBLE), () => EMPTY_ELIGIBLE,
    );
    const [catalog, setCatalog] = React.useState(null);
    const [detail, setDetail] = React.useState(null);
    const scope = JSON.stringify((sessionSnapshot.ids || []).filter(id =>
      isVideoWorkbenchSession(sessionSnapshot.byId?.[id]) || eligible.has(id)).map(id =>
      [id, sessionSnapshot.byId?.[id]?.updatedAt]));
    React.useEffect(() => {
      if (!requestWorkbench || sessionSnapshot.phase !== 'ready') return;
      const controller = new AbortController();
      const sessionIds = JSON.parse(scope).map(([id]) => id);
      void requestWorkbench({ action:'list', sessionIds }, controller.signal).then(projects => {
        if (!controller.signal.aborted) setCatalog(projects);
      }, () => {
        if (!controller.signal.aborted) setCatalog(null);
      });
      return () => controller.abort();
    }, [requestWorkbench, sessionSnapshot.phase, scope, attempt]);
    const legacyRows = workbenchSessions(sessionSnapshot, eligible);
    const rows = catalog ? catalog.filter(row => sessionSnapshot.byId?.[row.sessionId]).map(row => {
      const session = sessionSnapshot.byId[row.sessionId];
      return { ...row, id:row.kind + ':' + row.id, projectId:row.id, running:session.running === true,
        title:row.title || session.displayTitle || session.title || '' };
    }) : legacyRows;
    const active = view === 'project' ? rows.find(row => row.id === selected) : null;
    React.useEffect(() => {
      if (!active?.projectId || !requestWorkbench) return;
      const controller = new AbortController();
      void requestWorkbench({ action:'read', sessionId:active.sessionId, kind:active.kind, id:active.projectId }, controller.signal)
        .then(value => {
          if (!controller.signal.aborted) setDetail({ id:active.id, value });
        }, () => {
          if (!controller.signal.aborted) setDetail({ id:active.id, error:true });
        });
      return () => controller.abort();
    }, [requestWorkbench, active?.id, active?.updatedAt, scope, attempt]);
    React.useEffect(() => {
      if (!active || typeof sessions?.retain !== 'function' || typeof conversation?.binding !== 'function') return;
      const controller = new AbortController();
      let connection;
      setLoaded(null);
      void connectWorkbenchSession(sessions, conversation, active.sessionId || active.id, controller.signal).then(value => {
        if (controller.signal.aborted) { value.release(); return; }
        connection = value;
        setLoaded({ id: active.id, connection: value });
      }, () => {
        if (!controller.signal.aborted) setLoaded({ id: active.id, error: true });
      });
      return () => { controller.abort(); connection?.release(); };
    }, [active?.id, sessions, conversation, attempt]);
    const values = snapshot?.value;
    const needsSetup = values && !String(values[values.connectionMode === 'volcengine' ? 'volcengineApiKey' : 'metaonticApiKey'] || '').trim();
    const supported = typeof sessions?.retain === 'function' && typeof conversation?.binding === 'function';
    const visible = rows.filter(row => row.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
    const begin = () => needsSetup ? openSettings?.() : startSession?.(idea.trim());
    const primary = needsSetup ? t('panelSetupFirst') : t('panelBeginCreation');
    const viewing = loaded?.id === active?.id ? loaded : null;
    const stored = detail?.id === active?.id ? detail : null;
    const showCreate = () => { setView('home'); setSelected(null); setSearch(''); setIdea(''); setIdeaType(''); };
    const selectProject = (id: string) => { setSelected(id); setView('project'); };
    const showProjects = () => { setSelected(null); setView('projects'); };
    const selectIdea = (type: string) => {
      const previous = ideaType ? t('panelIdeaSeed_' + ideaType) : '';
      setIdeaType(type);
      if (!idea.trim() || idea === previous) setIdea(t('panelIdeaSeed_' + type));
      ideaInput.current?.focus();
    };
    const icon = (name: string) => workbenchIcon(h, name);
    const date = (timestamp: number) => {
      const value = new Date(timestamp);
      return timestamp > 0 && Number.isFinite(value.getTime())
        ? h('time', { key:'time', dateTime:value.toISOString() }, value.toLocaleDateString(undefined, { month:'short', day:'numeric' })) : null;
    };
    const empty = (iconName, title, message, controls = []) => h('section', { className:'mov-panel-empty' }, [
      h('span', { key:'icon' }, icon(iconName)),
      h('h2', { key:'title' }, title),
      h('p', { key:'state', role:active ? 'status' : undefined, className:'mov-wb-muted' }, message),
      ...controls,
    ]);
    const openOriginal = active && openSession ? h('button', {
      key:'open', type:'button', className:'mov-wb-button', onClick:() => openSession(active.sessionId || active.id),
    }, t('panelOpenConversation')) : null;
    const home = h('div', { className:'mov-panel-home', 'data-workbench-home':'' }, [
      h('header', { key:'intro', className:'mov-panel-home-intro' }, [
        h('div', { key:'path', className:'mov-wb-hint' }, t('panelHomePath')),
        h('h2', { key:'title' }, t('panelHomeHeadline')),
        h('p', { key:'description' }, t('panelHomeDescription')),
      ]),
      h('form', { key:'idea', className:'mov-panel-composer', 'data-template':ideaType || undefined, onSubmit:event => { event.preventDefault(); begin(); } }, [
        h('label', { key:'label', className:'mov-panel-composer-head', htmlFor:'mov-sidebar-idea' }, [icon('spark'), t('panelSmartCreation')]),
        h('textarea', { key:'input', ref:ideaInput, id:'mov-sidebar-idea', value:idea, maxLength:4000,
          placeholder:t('panelIdeaPlaceholder'), onChange:event => setIdea(event.target.value),
          onKeyDown:event => {
            if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229 || event.nativeEvent?.isComposing) return;
            event.preventDefault();
            begin();
          } }),
        h('div', { key:'footer', className:'mov-panel-composer-footer' }, [
          h('span', { key:'mode', className:'mov-panel-current-type', 'data-picked':ideaType ? '' : undefined },
            ideaType && templateCovers[ideaType] ? h('img', { src:templateCovers[ideaType], alt:'' }) : null,
            t(ideaType ? 'panelQuick_' + ideaType : 'panelDraftMode')),
          h('button', { key:'submit', type:'submit', className:'mov-wb-button', 'data-primary':'', disabled:typeof (needsSetup ? openSettings : startSession) !== 'function' }, [primary, icon('arrow')]),
        ]),
      ]),
      h('section', { key:'templates', className:'mov-panel-home-section' }, [
        h('div', { key:'heading', className:'mov-panel-section-head' }, [
          h('h3', { key:'title' }, t('panelQuickCreation')),
          h('button', { key:'toggle', type:'button', className:'mov-wb-button', 'aria-expanded':templateListOpen,
            onClick:() => setTemplateListOpen(!templateListOpen) }, t(templateListOpen ? 'panelFewerTemplates' : 'panelAllTemplates')),
        ]),
        h('div', { key:'templates', className:'mov-panel-template-grid' }, IDEAS.slice(0, templateListOpen ? IDEAS.length : 3).map(([type, graphic]) => h('button', {
          key:type, type:'button', className:'mov-panel-template', 'aria-pressed':ideaType === type, onClick:() => selectIdea(type),
        }, [h('span', { key:'media', className:'mov-panel-template-media', 'aria-hidden':true }, icon(graphic),
          templateCovers[type] ? h('img', { src:templateCovers[type], alt:'', loading:'lazy', decoding:'async',
            onError:event => { event.currentTarget.hidden = true; } }) : null),
          h('span', { key:'copy', className:'mov-panel-template-label' }, [
            h('strong', { key:'name' }, t('panelQuick_' + type)), h('small', { key:'hint' }, t('panelQuickHint_' + type)),
            h('span', { key:'choice', className:'mov-panel-template-choice' }, icon(ideaType === type ? 'check' : 'arrow')),
          ])]))),
      ]),
    ]);
    const projects = h('div', { className:'mov-panel-home', 'data-workbench-projects':'' }, [
      h('h2', { key:'title' }, t('panelAllProjects')),
      visible.length ? h('ul', { key:'list', className:'mov-panel-project-table' }, visible.map(row => h('li', { key:row.id }, [
        h('button', { key:'open', type:'button', className:'mov-panel-project', onClick:() => selectProject(row.id) },
          [icon('video'), h('span', { key:'name', className:'mov-panel-project-title' }, row.title || t('panelUntitled'))]),
        h('span', { key:'date', className:'mov-wb-hint' }, date(row.updatedAt)),
      ]))) : h('p', { key:'empty' }, t(rows.length ? 'panelNoMatch' : 'panelNoProjects')),
    ]);
    const canPreview = active?.projectId ? stored?.value : viewing?.connection;
    const previewError = active?.projectId ? stored?.error : viewing?.error || !supported;
    const page = active
      ? canPreview
        ? h(Preview, { key:active.id, id:active.sessionId || active.id, connection:viewing?.connection,
          savedProject:stored?.value, openSession, title:active.title, updatedAt:active.updatedAt, stageDraft })
        : empty(previewError ? 'alert' : 'file', active.title || t('panelUntitled'),
          t(previewError ? 'panelPreviewUnavailable' : 'panelPreviewLoading'), [
            previewError && (active.projectId || supported) ? h('button', { key:'retry', type:'button', className:'mov-wb-button', onClick:() => setAttempt(attempt + 1) }, t('panelPreviewRetry')) : null,
            openOriginal,
          ])
      : view === 'projects' ? projects : home;

    return h('section', { className:'mov-panel mov-wb-theme', 'data-metaontic-sidebar-workbench':'', 'data-rail':rail, 'data-layout':active ? 'project' : 'workspace' }, [
      h('style', { key:'style' }, WORKBENCH_THEME + css),
      h('header', { key:'header', className:'mov-panel-toolbar' }, [
        h('div', { key:'path', className:'mov-panel-path' }, [
          active ? h('button', { key:'back', type:'button', className:'mov-wb-button mov-panel-icon-button', title:t('panelAllProjects'), 'aria-label':t('panelAllProjects'), onClick:showProjects }, icon('back')) : null,
          h('span', { key:'brand', className:'mov-panel-brand' }, [h(PanelIcon, { size:16 }), h('h1', null, 'MetaOnticVideo')]),
          active ? h('span', { key:'separator', className:'mov-wb-muted', 'aria-hidden':true }, '/') : null,
          active ? h('span', { key:'current', className:'mov-wb-muted mov-panel-breadcrumb' }, active.title || t('panelUntitled')) : null,
        ]),
        h('div', { key:'actions', className:'mov-panel-actions' }, [
          !active ? h('button', { key:'rail', type:'button', className:'mov-wb-button mov-panel-icon-button', title:t('panelToggleRail'), 'aria-label':t('panelToggleRail'),
            onClick:() => setRail(rail === 'collapsed' || rail === 'auto' && window.matchMedia('(max-width:1023px)').matches ? 'expanded' : 'collapsed') }, icon('rail')) : null,
          active ? openOriginal : h('a', { key:'guide', className:'mov-wb-button', href:GUIDE_URL, target:'_blank', rel:'noopener noreferrer' }, t('panelGuide')),
        ]),
      ]),
      h('div', { key:'banner', className:'mov-panel-banner' }, [updateBanner?.(), noticeBanner?.()]),
      h('div', { key:'workspace', className:'mov-panel-grid' }, [
        !active ? h('aside', { key:'rail', className:'mov-panel-rail' }, [
          h('div', { key:'head', className:'mov-panel-rail-head' }, [
            h('button', { key:'new', type:'button', className:'mov-wb-button mov-panel-new', 'data-primary':'', onClick:showCreate, title:t('panelNewCreation'), 'aria-label':t('panelNewCreation') }, [icon('plus'), h('span', { className:'mov-panel-nav-text' }, t('panelNewCreation'))]),
            h('nav', { key:'nav', className:'mov-panel-nav', 'aria-label':t('panelProjects') }, [
              h('button', { key:'home', type:'button', className:'mov-wb-button', 'aria-current':view === 'home' ? 'page' : undefined,
                onClick:() => { setSelected(null); setView('home'); }, title:t('panelHome'), 'aria-label':t('panelHome') }, [icon('home'), h('span', { className:'mov-panel-nav-text' }, t('panelHome'))]),
              h('button', { key:'projects', type:'button', className:'mov-wb-button', 'aria-current':view === 'projects' ? 'page' : undefined,
                onClick:showProjects, title:t('panelAllProjects'), 'aria-label':t('panelAllProjects') }, [icon('folder'), h('span', { className:'mov-panel-nav-text' }, t('panelAllProjects'))]),
            ]),
            h('label', { key:'search', className:'mov-panel-search' }, [
              icon('search'),
              h('input', { key:'input', type:'search', value:search, 'aria-label':t('panelSearchProjects'), placeholder:t('panelSearchProjects'), onChange:event => setSearch(event.target.value) }),
            ]),
          ]),
          rows.length ? h('h3', { key:'recent', className:'mov-panel-recent' }, t('panelRecentProjects')) : null,
          h('div', { key:'scroll', className:'mov-panel-session-scroll' }, visible.length
            ? h('nav', { 'aria-label':t('panelProjects') }, visible.map(row => h('div', {
              key:row.id, className:'mov-panel-row', 'data-active':active?.id === row.id ? '' : undefined,
            }, [
              h('button', { key:'select', type:'button', className:'mov-panel-project', 'aria-current':active?.id === row.id,
                title:row.title, onClick:() => selectProject(row.id) }, [
                icon('video'),
                h('span', { key:'body', className:'mov-panel-project-body' }, [
                  h('span', { key:'title', className:'mov-panel-project-title' }, row.title || t('panelUntitled')),
                  row.updatedAt > 0 || row.running ? h('span', { key:'meta', className:'mov-panel-project-meta' }, [
                    date(row.updatedAt), row.running ? h('span', { key:'live', className:'mov-panel-project-live' }, t('panelProjectRunning')) : null,
                  ]) : null,
                ]),
              ]),
              typeof openSession === 'function' ? h('button', {
                key:'open', type:'button', className:'mov-wb-button mov-panel-open', title:t('panelOpenConversation'),
                'aria-label':t('panelOpenConversation') + ' · ' + (row.title || t('panelUntitled')), onClick:() => openSession(row.sessionId || row.id),
              }, icon('arrow')) : null,
            ])))
            : h('p', { className:'mov-wb-hint', role:'status' }, t(rows.length ? 'panelNoMatch' : 'panelNoProjects'))),
          h('footer', { key:'settings', className:'mov-panel-rail-footer' },
            h('button', { type:'button', className:'mov-wb-button', disabled:typeof openSettings !== 'function', onClick:openSettings, title:t('panelSettings'), 'aria-label':t('panelSettings') },
              [icon('settings'), h('span', { className:'mov-panel-nav-text' }, t('panelSettings'))])),
        ]) : null,
        h('main', { key:'page', className:'mov-panel-page' }, page),
      ]),
    ]);

  }

  return { PANEL_ID, PanelIcon, VideoPanel };
}
