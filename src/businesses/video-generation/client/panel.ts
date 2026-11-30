import { WORKBENCH_THEME, workbenchIcon } from './workbench-theme.js';
const EMPTY_SESSIONS = { ids: [], byId: {} };
const NO_SUBSCRIPTION = () => () => {};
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
export function createSidebarPanel({ React, h, t, PANEL_ID, GUIDE_URL, LOGO_SVG, ProjectWorkbench, videoExecutionSource }: any) {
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

  function Preview({ connection, id, openSession, title, updatedAt, storeCover }: any) {
    const useChat = selector => selector(React.useSyncExternalStore(
      listener => connection.chat.subscribe(listener), () => connection.chat.getSnapshot(), () => undefined,
    ));
    const useSession = selector => selector(React.useSyncExternalStore(
      listener => connection.binding.session.subscribe(listener), () => connection.binding.session.getSnapshot(), () => undefined,
    ));
    const execution = React.useMemo(() => videoExecutionSource(connection.binding.eventSource), [connection]);
    const useVideoExecutions = selector => selector(React.useSyncExternalStore(
      execution.subscribe, execution.getSnapshot, execution.getSnapshot,
    ));
    const session = connection.binding.session;
    const saveCover = React.useCallback((url: string) => storeCover(id, url), [storeCover, id]);
    return h(ProjectWorkbench, {
      sessionId: id, useChat, ...(session.subscribe && session.getSnapshot ? { useSession } : {}), useVideoExecutions, previewTitle: title, updatedAt, saveCover,
      openSession: typeof openSession === 'function' ? () => openSession(id) : undefined,
      loadEarlier: typeof session.loadOlder === 'function' && typeof session.consumeOlder === 'function'
        ? async () => { await session.loadOlder({ deferConsumption: true }); await session.consumeOlder(); } : undefined,
    });
  }

  const css = `
.mov-panel-brand{display:flex;align-items:center;gap:8px;min-width:0}
.mov-panel-rail-footer{flex:none;padding:8px 12px;border-top:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-rail-footer .mov-wb-button{width:100%;justify-content:flex-start;border-color:transparent;background:transparent}
.mov-panel-icon-button.mov-wb-button{width:var(--wb-control-height);padding:0}
.mov-panel[data-rail=collapsed] .mov-panel-grid{grid-template-columns:var(--wb-collapse-width) minmax(0,1fr)}
.mov-panel[data-rail=collapsed] .mov-panel-session-scroll,.mov-panel[data-rail=collapsed] .mov-panel-recent,.mov-panel[data-rail=collapsed] .mov-panel-search,.mov-panel[data-rail=collapsed] .mov-panel-nav-text{display:none}
.mov-panel[data-rail=collapsed] .mov-panel-rail-head,.mov-panel[data-rail=collapsed] .mov-panel-rail-footer{padding:8px}
.mov-panel[data-rail=collapsed] .mov-panel-nav button,.mov-panel[data-rail=collapsed] .mov-panel-new,.mov-panel[data-rail=collapsed] .mov-panel-rail-footer .mov-wb-button{justify-content:center!important;padding:0}

.mov-panel { height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden }
.mov-panel-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;height:var(--wb-toolbar-height);padding:0 var(--wb-sidebar-padding);border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-path{min-width:0;display:flex;align-items:center;gap:8px;font-size:12px}
.mov-panel-path h1{font-family:inherit;font-size:14px;font-weight:600;margin:0;white-space:nowrap}
.mov-panel-path .mov-panel-breadcrumb{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mov-panel-actions{display:flex;align-items:center;gap:6px}
.mov-panel-grid{display:grid;grid-template-columns:var(--wb-sidebar-width) minmax(0,1fr);flex:1;min-height:0}
.mov-panel-rail{min-height:0;display:flex;flex-direction:column;background:var(--wb-sidebar);border-right:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-rail-head{display:grid;gap:8px;padding:var(--wb-sidebar-padding);flex:none}
.mov-panel-rail-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mov-panel-rail-title h2,.mov-panel-recent{margin:0;font-size:14px;font-weight:600}
.mov-panel-recent{padding:4px var(--wb-sidebar-padding);font-size:12px;color:var(--wb-muted)}
.mov-panel-search{display:flex;align-items:center;gap:6px;height:var(--wb-control-height);padding:0 8px;background:var(--wb-bg);border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-radius);color:var(--wb-muted)}
.mov-panel-search input{min-width:0;width:100%;border:0;background:transparent;color:var(--wb-text);font-size:12px;outline:none}
.mov-panel-search:focus-within{outline:2px solid var(--wb-accent);outline-offset:1px}
.mov-panel-session-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:3px var(--wb-sidebar-padding) var(--wb-sidebar-padding)}
.mov-panel-session-scroll nav{display:grid;gap:2px}
.mov-panel-row{height:var(--wb-row-height);display:flex;align-items:center;border-radius:var(--wb-radius);min-width:0}
.mov-panel-row:hover,.mov-panel-row:focus-within{background:var(--wb-hover)}
.mov-panel-row[data-active]{background:var(--wb-active)}
.mov-panel-project{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:8px;padding:0 8px;border:0;border-radius:var(--wb-radius);color:var(--wb-text);background:transparent;text-align:left;cursor:pointer}
.mov-panel-project .mov-wb-icon{color:var(--wb-muted)}
.mov-panel-project-body{display:grid;gap:1px;min-width:0}
.mov-panel-project-title{font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mov-panel-project-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--wb-muted);white-space:nowrap}
.mov-panel-project-live{color:var(--wb-accent)}
.mov-panel-row .mov-panel-open{padding:0;width:var(--wb-control-height);border-color:transparent;background:transparent;margin-right:2px;opacity:0}
.mov-panel-row:hover .mov-panel-open,.mov-panel-row:focus-within .mov-panel-open,.mov-panel-row[data-active] .mov-panel-open{opacity:1}
.mov-panel-page{min-width:0;min-height:0;overflow:auto;container-type:inline-size}
.mov-panel-home{max-width:1200px;padding:var(--wb-content-padding);margin:0 auto}
.mov-panel-home h2{font-size:24px;font-weight:600;margin:0 0 2px}
.mov-panel-home h3{font-size:16px;font-weight:600;margin:0}
.mov-panel-home p{margin:0;color:var(--wb-muted);font-size:14px}
.mov-panel-home section{margin-top:24px}
.mov-panel-home-intro{margin-bottom:16px}
.mov-panel-composer{display:grid;grid-template-rows:1fr auto;min-height:144px;gap:8px;padding:12px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-composer-radius);background:var(--wb-surface)}
.mov-panel-composer:focus-within{border-color:var(--wb-accent)}
.mov-panel-composer textarea{width:100%;min-height:72px;border:0;padding:3px 2px;background:transparent;color:var(--wb-text);resize:vertical}
.mov-panel-composer textarea:focus-visible{outline:0}.mov-panel-composer textarea::placeholder{color:var(--wb-muted)}
.mov-panel-composer-footer,.mov-panel-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mov-panel-composer-footer span{font-size:12px;color:var(--wb-muted)}
.mov-panel-quick-grid,.mov-panel-recent-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}
.mov-panel-quick,.mov-panel-recent-card{display:grid;gap:4px;min-width:0;text-align:left;padding:16px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);color:var(--wb-text);background:var(--wb-bg);cursor:pointer}
.mov-panel-quick{min-height:100px;align-content:start}.mov-panel-quick .mov-wb-icon{width:24px;height:24px}
.mov-panel-quick:hover,.mov-panel-recent-card:hover{background:var(--wb-hover)}.mov-panel-quick[aria-pressed=true]{border-color:var(--wb-accent);background:var(--wb-active)}
.mov-panel-quick .mov-wb-icon{color:var(--wb-muted)}.mov-panel-quick strong,.mov-panel-recent-card strong{font-size:14px;font-weight:500}
.mov-panel-quick small,.mov-panel-recent-card small{font-size:12px;color:var(--wb-muted)}
.mov-panel-recent-card{grid-template-columns:minmax(0,1fr);align-content:start;gap:8px;padding:0;border-color:transparent;background:transparent}
.mov-panel-recent-cover{aspect-ratio:16/9;display:grid;place-items:center;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);background:var(--wb-sidebar);color:var(--wb-muted)}
.mov-panel-recent-cover img{grid-area:1/1;width:100%;height:100%;object-fit:cover;border-radius:calc(var(--wb-panel-radius) - 1px)}.mov-panel-recent-cover .mov-wb-icon{grid-area:1/1}.mov-panel-recent-cover .mov-wb-icon{width:24px;height:24px}.mov-panel-recent-copy{padding:0 6px 6px}
.mov-panel-recent-card strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mov-panel-recent-card small{display:flex;align-items:center;gap:5px}
.mov-panel-nav{display:grid;gap:2px}
.mov-panel-nav button{min-height:var(--wb-nav-height);font-size:13px;font-weight:500;justify-content:flex-start;border-color:transparent;background:transparent;width:100%}
.mov-panel-nav button[aria-current=page]{background:var(--wb-active);color:var(--wb-text)}
.mov-panel-new{width:100%;justify-content:flex-start!important}
.mov-panel-project-table{list-style:none;margin:8px 0;padding:0}
.mov-panel-project-table li{display:flex;align-items:center;min-height:44px;border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-project-table li button{display:flex;flex:1;min-width:0;align-items:center;gap:8px;text-align:left}
@container(max-width:540px){.mov-panel-quick-grid,.mov-panel-recent-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.mov-panel-home{padding:16px}}
@container(max-width:310px){.mov-panel-quick-grid,.mov-panel-recent-grid{grid-template-columns:1fr}}
.mov-panel-empty{max-width:620px;padding:var(--wb-content-padding)}
.mov-panel-empty h2{font-size:20px;font-weight:600;margin:6px 0}
.mov-panel-empty p{margin:0 0 12px}.mov-panel-empty .mov-wb-icon{color:var(--wb-muted)}
.mov-panel-empty form{display:grid;gap:8px}.mov-panel-empty label{font-weight:600}
.mov-panel-empty textarea{min-height:90px;resize:vertical;box-sizing:border-box;width:100%;padding:10px 12px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);color:var(--wb-text);background:var(--wb-bg)}
.mov-panel-empty .mov-wb-button{justify-self:start}
.mov-panel-banner:empty{display:none}.mov-panel-banner{padding:0 var(--wb-sidebar-padding);font-size:12px}
@media(max-width:1023px){
.mov-panel:not([data-rail=expanded]) .mov-panel-grid{grid-template-columns:var(--wb-collapse-width) minmax(0,1fr)}
.mov-panel:not([data-rail=expanded]) :is(.mov-panel-session-scroll,.mov-panel-recent,.mov-panel-search,.mov-panel-nav-text){display:none}
.mov-panel:not([data-rail=expanded]) :is(.mov-panel-rail-head,.mov-panel-rail-footer){padding:8px}
.mov-panel:not([data-rail=expanded]) :is(.mov-panel-nav button,.mov-panel-new,.mov-panel-rail-footer .mov-wb-button){justify-content:center!important;padding:0}
.mov-panel-empty{padding:16px}
}
@media(max-width:485px){.mov-panel[data-rail=expanded] .mov-panel-grid{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.mov-panel-rail{border-right:0;border-bottom:var(--wb-border-width) solid var(--wb-line)}.mov-panel-session-scroll{max-height:110px}.mov-panel-toolbar{gap:6px}}
`;

  function VideoPanel({ form, sessions, workbenchSessions: sessionScope, conversation, startSession, openSession, openSettings, noticeBanner, updateBanner }: any) {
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
    const ideaInput = React.useRef(null);
    const [search, setSearch] = React.useState('');
    const [idea, setIdea] = React.useState('');
    const [attempt, setAttempt] = React.useState(0);
    const [loaded, setLoaded] = React.useState(null);
    const [covers, setCovers] = React.useState({});
    const storeCover = React.useCallback((id: string, url: string) => {
      setCovers(current => (current[id] || '') === url ? current : { ...current, [id]:url });
    }, []);
    const eligible = React.useSyncExternalStore(
      sessionScope?.subscribe || NO_SUBSCRIPTION, sessionScope?.getSnapshot || (() => EMPTY_ELIGIBLE), () => EMPTY_ELIGIBLE,
    );
    const rows = workbenchSessions(sessionSnapshot, eligible);
    const active = view === 'project' ? rows.find(row => row.id === selected) : null;
    React.useEffect(() => {
      if (!active || typeof sessions?.retain !== 'function' || typeof conversation?.binding !== 'function') return;
      const controller = new AbortController();
      let connection;
      setLoaded(null);
      void connectWorkbenchSession(sessions, conversation, active.id, controller.signal).then(value => {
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
      key:'open', type:'button', className:'mov-wb-button', onClick:() => openSession(active.id),
    }, t('panelOpenConversation')) : null;
    const home = h('div', { className:'mov-panel-home', 'data-workbench-home':'' }, [
      h('header', { key:'intro', className:'mov-panel-home-intro' }, [
        h('h2', { key:'title' }, t('panelHomeHeadline')),
        h('p', { key:'description' }, t('panelHomeDescription')),
      ]),
      h('form', { key:'idea', className:'mov-panel-composer', onSubmit:event => { event.preventDefault(); begin(); } }, [
        h('textarea', { key:'input', ref:ideaInput, id:'mov-sidebar-idea', value:idea, maxLength:4000, 'aria-label':t('panelIdea'),
          placeholder:t('panelIdeaPlaceholder'), onChange:event => setIdea(event.target.value) }),
        h('div', { key:'footer', className:'mov-panel-composer-footer' }, [
          h('span', { key:'mode' }, t(ideaType ? 'panelQuick_' + ideaType : 'panelDraftMode')),
          h('button', { key:'submit', type:'submit', className:'mov-wb-button', 'data-primary':'', disabled:typeof (needsSetup ? openSettings : startSession) !== 'function' }, [primary, icon('arrow')]),
        ]),
      ]),
      h('section', { key:'quick' }, [
        h('h3', { key:'title' }, t('panelQuickCreation')),
        h('div', { key:'grid', className:'mov-panel-quick-grid' }, IDEAS.map(([type, graphic]) => h('button', {
          key:type, type:'button', className:'mov-panel-quick', 'aria-pressed':ideaType === type, onClick:() => selectIdea(type),
        }, [icon(graphic), h('strong', { key:'name' }, t('panelQuick_' + type)), h('small', { key:'hint' }, t('panelQuickHint_' + type))]))),
      ]),
      h('section', { key:'recent' }, [
        h('div', { key:'header', className:'mov-panel-section-head' }, [
          h('h3', { key:'title' }, t('panelRecentCreations')),
          rows.length ? h('button', { key:'all', type:'button', className:'mov-wb-button', onClick:showProjects }, t('panelViewAll')) : null,
        ]),
        rows.length ? h('div', { key:'cards', className:'mov-panel-recent-grid' }, rows.slice(0, 3).map(row => h('button', {
          key:row.id, type:'button', className:'mov-panel-recent-card', title:row.title, onClick:() => selectProject(row.id),
        }, [h('span', { key:'cover', className:'mov-panel-recent-cover', 'aria-hidden':true }, icon('video'), covers[row.id] ? h('img', {
          src:covers[row.id], alt:'', loading:'lazy', referrerPolicy:'no-referrer', onError:() => storeCover(row.id, ''),
        }) : null), h('span', { key:'text', className:'mov-panel-recent-copy' }, [
          h('strong', { key:'title' }, row.title || t('panelUntitled')),
          h('small', { key:'meta' }, [date(row.updatedAt), row.running ? h('span', { key:'live' }, t('panelProjectRunning')) : null]),
        ])]))) : h('p', { key:'empty' }, t('panelNoProjects')),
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
    const page = active
      ? viewing?.connection
        ? h(Preview, { key:active.id, id:active.id, connection:viewing.connection, openSession, title:active.title, updatedAt:active.updatedAt, storeCover })
        : empty(viewing?.error || !supported ? 'alert' : 'file', active.title || t('panelUntitled'),
          t(!supported || viewing?.error ? 'panelPreviewUnavailable' : 'panelPreviewLoading'), [
            supported && viewing?.error ? h('button', { key:'retry', type:'button', className:'mov-wb-button', onClick:() => setAttempt(attempt + 1) }, t('panelPreviewRetry')) : null,
            openOriginal,
          ])
      : view === 'projects' ? projects : home;

    return h('section', { className:'mov-panel mov-wb-theme', 'data-metaontic-sidebar-workbench':'', 'data-rail':rail }, [
      h('style', { key:'style' }, WORKBENCH_THEME + css),
      h('header', { key:'header', className:'mov-panel-toolbar' }, [
        h('div', { key:'path', className:'mov-panel-path' }, [
          active ? h('button', { key:'back', type:'button', className:'mov-wb-button mov-panel-icon-button', title:t('panelAllProjects'), 'aria-label':t('panelAllProjects'), onClick:showProjects }, icon('back')) : null,
          h('span', { key:'brand', className:'mov-panel-brand' }, [h(PanelIcon, { size:16 }), h('h1', null, 'SDH Studio')]),
          active ? h('span', { key:'separator', className:'mov-wb-muted', 'aria-hidden':true }, '/') : null,
          active ? h('span', { key:'current', className:'mov-wb-muted mov-panel-breadcrumb' }, active.title || t('panelUntitled')) : null,
        ]),
        h('div', { key:'actions', className:'mov-panel-actions' }, [
          h('button', { key:'rail', type:'button', className:'mov-wb-button mov-panel-icon-button', title:t('panelToggleRail'), 'aria-label':t('panelToggleRail'),
            onClick:() => setRail(rail === 'collapsed' || rail === 'auto' && window.matchMedia('(max-width:1023px)').matches ? 'expanded' : 'collapsed') }, icon('rail')),
          h('a', { key:'guide', className:'mov-wb-button', href:GUIDE_URL, target:'_blank', rel:'noopener noreferrer' }, t('panelGuide')),
        ]),
      ]),
      h('div', { key:'banner', className:'mov-panel-banner' }, [updateBanner?.(), noticeBanner?.()]),
      h('div', { key:'workspace', className:'mov-panel-grid' }, [
        h('aside', { key:'rail', className:'mov-panel-rail' }, [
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
                'aria-label':t('panelOpenConversation') + ' · ' + (row.title || t('panelUntitled')), onClick:() => openSession(row.id),
              }, icon('arrow')) : null,
            ])))
            : h('p', { className:'mov-wb-hint', role:'status' }, t(rows.length ? 'panelNoMatch' : 'panelNoProjects'))),
          h('footer', { key:'settings', className:'mov-panel-rail-footer' },
            h('button', { type:'button', className:'mov-wb-button', disabled:typeof openSettings !== 'function', onClick:openSettings, title:t('panelSettings'), 'aria-label':t('panelSettings') },
              [icon('settings'), h('span', { className:'mov-panel-nav-text' }, t('panelSettings'))])),
        ]),
        h('main', { key:'page', className:'mov-panel-page' }, page),
      ]),
    ]);

  }

  return { PANEL_ID, PanelIcon, VideoPanel };
}
