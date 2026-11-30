import { WORKBENCH_THEME, workbenchIcon } from './workbench-theme.js';
const EMPTY_SESSIONS = { ids: [], byId: {} };
const NO_SUBSCRIPTION = () => () => {};
import { isVideoWorkbenchSession } from './workbench-sessions.js';

const EMPTY_ELIGIBLE = new Set<string>();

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

  function Preview({ connection, id, openSession, title, updatedAt }: any) {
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
    return h(ProjectWorkbench, {
      sessionId: id, useChat, ...(session.subscribe && session.getSnapshot ? { useSession } : {}), useVideoExecutions, previewTitle: title, updatedAt,
      openSession: typeof openSession === 'function' ? () => openSession(id) : undefined,
      loadEarlier: typeof session.loadOlder === 'function' && typeof session.consumeOlder === 'function'
        ? async () => { await session.loadOlder({ deferConsumption: true }); await session.consumeOlder(); } : undefined,
    });
  }

  const css = `
.mov-panel { height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden }
.mov-panel-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;height:var(--wb-toolbar-height);padding:0 var(--wb-sidebar-padding);border-bottom:var(--wb-border-width) solid var(--wb-line)}
.mov-panel-path{min-width:0;display:flex;align-items:center;gap:8px;font-size:12px}
.mov-panel-path h1{font-family:inherit;font-size:14px;font-weight:600;margin:0;white-space:nowrap}
.mov-panel-path span:last-child{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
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
.mov-panel-session-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;padding:3px var(--wb-sidebar-padding) var(--wb-sidebar-padding)}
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
.mov-panel-page{min-width:0;min-height:0;overflow:auto}
.mov-panel-empty{max-width:620px;padding:var(--wb-content-padding)}
.mov-panel-empty h2{font-size:20px;font-weight:600;margin:6px 0}
.mov-panel-empty p{margin:0 0 12px}.mov-panel-empty .mov-wb-icon{color:var(--wb-muted)}
.mov-panel-empty form{display:grid;gap:8px}.mov-panel-empty label{font-weight:600}
.mov-panel-empty textarea{min-height:90px;resize:vertical;box-sizing:border-box;width:100%;padding:10px 12px;border:var(--wb-border-width) solid var(--wb-line);border-radius:var(--wb-panel-radius);color:var(--wb-text);background:var(--wb-bg)}
.mov-panel-empty .mov-wb-button{justify-self:start}
.mov-panel-banner:empty{display:none}.mov-panel-banner{padding:0 var(--wb-sidebar-padding);font-size:12px}
@media(max-width:690px){.mov-panel-grid{grid-template-columns:minmax(155px,33%) minmax(0,1fr)}.mov-panel-empty{padding:16px}}
@media(max-width:485px){.mov-panel-grid{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.mov-panel-rail{border-right:0;border-bottom:var(--wb-border-width) solid var(--wb-line)}.mov-panel-session-scroll{max-height:110px}.mov-panel-toolbar{gap:6px}}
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
    const [search, setSearch] = React.useState('');
    const [idea, setIdea] = React.useState('');
    const [attempt, setAttempt] = React.useState(0);
    const [loaded, setLoaded] = React.useState(null);
    const eligible = React.useSyncExternalStore(
      sessionScope?.subscribe || NO_SUBSCRIPTION, sessionScope?.getSnapshot || (() => EMPTY_ELIGIBLE), () => EMPTY_ELIGIBLE,
    );
    const rows = workbenchSessions(sessionSnapshot, eligible);
    const active = rows.find(row => row.id === selected);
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
    const primary = needsSetup ? t('panelSetupFirst') : t('panelNew');
    const viewing = loaded?.id === active?.id ? loaded : null;
    const creating = selected === '';
    const showCreate = () => { setSearch(''); setSelected(''); };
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
    const page = active
      ? viewing?.connection
        ? h(Preview, { key:active.id, id:active.id, connection:viewing.connection, openSession, title:active.title, updatedAt:active.updatedAt })
        : empty(viewing?.error || !supported ? 'alert' : 'file', active.title || t('panelUntitled'),
          t(!supported || viewing?.error ? 'panelPreviewUnavailable' : 'panelPreviewLoading'), [
            supported && viewing?.error ? h('button', { key:'retry', type:'button', className:'mov-wb-button', onClick:() => setAttempt(attempt + 1) }, t('panelPreviewRetry')) : null,
            openOriginal,
          ])
      : creating
        ? empty('plus', t('panelNewProject'), t('workbenchStartHint'), [
          h('form', { key:'idea', onSubmit:event => { event.preventDefault(); begin(); } }, [
            h('label', { key:'label', htmlFor:'mov-sidebar-idea' }, t('panelIdea')),
            h('textarea', { key:'input', id:'mov-sidebar-idea', value:idea, maxLength:4000, placeholder:t('panelIdeaPlaceholder'), onChange:event => setIdea(event.target.value) }),
            h('button', { key:'submit', type:'submit', className:'mov-wb-button', 'data-primary':'', disabled:typeof (needsSetup ? openSettings : startSession) !== 'function' }, primary),
          ]),
        ])
        : empty('folder', t('panelSelectProject'), t(rows.length ? 'panelSelectProjectHint' : 'panelNoProjects'), [
          h('button', { key:'new', type:'button', className:'mov-wb-button', onClick:showCreate }, t('panelNewProject')),
        ]);

    return h('section', { className:'mov-panel mov-wb-theme', 'data-metaontic-sidebar-workbench':'' }, [
      h('style', { key:'style' }, WORKBENCH_THEME + css),
      h('header', { key:'header', className:'mov-panel-toolbar' }, [
        h('div', { key:'path', className:'mov-panel-path' }, [
          h('h1', { key:'title' }, t('panelTitle')),
          active || creating ? h('span', { key:'separator', className:'mov-wb-muted', 'aria-hidden':true }, '/') : null,
          active || creating ? h('span', { key:'current', className:'mov-wb-muted' }, active ? active.title || t('panelUntitled') : t('panelNewProject')) : null,
        ]),
        h('div', { key:'actions', className:'mov-panel-actions' }, [
          h('button', { key:'settings', type:'button', className:'mov-wb-button', disabled:typeof openSettings !== 'function', onClick:openSettings }, t('panelSettings')),
          h('a', { key:'guide', className:'mov-wb-button', href:GUIDE_URL, target:'_blank', rel:'noopener noreferrer' }, t('panelGuide')),
        ]),
      ]),
      h('div', { key:'banner', className:'mov-panel-banner' }, [updateBanner?.(), noticeBanner?.()]),
      h('div', { key:'workspace', className:'mov-panel-grid' }, [
        h('aside', { key:'rail', className:'mov-panel-rail' }, [
          h('div', { key:'head', className:'mov-panel-rail-head' }, [
            h('div', { key:'title', className:'mov-panel-rail-title' }, [
              h('h2', { key:'label' }, t('panelProjects')),
              h('button', { key:'new', type:'button', className:'mov-wb-button', onClick:showCreate }, [icon('plus'), t('panelNewProject')]),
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
                title:row.title, onClick:() => setSelected(row.id) }, [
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
        ]),
        h('main', { key:'page', className:'mov-panel-page' }, page),
      ]),
    ]);

  }

  return { PANEL_ID, PanelIcon, VideoPanel };
}
