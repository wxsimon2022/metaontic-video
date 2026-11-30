const EMPTY_SESSIONS = { ids: [], byId: {} };
const NO_SUBSCRIPTION = () => () => {};
import { isVideoWorkbenchSession } from './workbench-sessions.js';

const EMPTY_ELIGIBLE = new Set<string>();

export function workbenchSessions(snapshot: any, eligible: ReadonlySet<string>) {
  return (snapshot?.ids || []).flatMap(id => {
    const row = snapshot.byId?.[id];
    if (!eligible.has(id) || !isVideoWorkbenchSession(row)) return [];
    return [{ id, title: row.displayTitle || row.title || '' }];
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
export function createSidebarPanel({ React, h, PAGE_CSS, t, PANEL_ID, GUIDE_URL, LOGO_SVG, ProjectWorkbench, videoExecutionSource }: any) {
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

  function Preview({ connection, id, openSession, title }: any) {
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
      sessionId: id, useChat, ...(session.subscribe && session.getSnapshot ? { useSession } : {}), useVideoExecutions, previewTitle: title,
      openSession: typeof openSession === 'function' ? () => openSession(id) : undefined,
      loadEarlier: typeof session.loadOlder === 'function' && typeof session.consumeOlder === 'function'
        ? async () => { await session.loadOlder({ deferConsumption: true }); await session.consumeOlder(); } : undefined,
    });
  }

  const css = `
.mov-panel { height:100%;min-height:0;display:flex;flex-direction:column;overflow:auto;color:var(--dsw-alias-label-primary,inherit) }
.mov-panel-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--dsw-alias-border-l2,#d9dfe6)}
.mov-panel-toolbar h1{margin:0;font-size:18px}.mov-panel-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mov-panel-grid{display:grid;grid-template-columns:minmax(205px,260px) minmax(0,1fr);flex:1;min-height:0}
.mov-panel-rail{display:flex;flex-direction:column;gap:12px;padding:18px 14px;border-right:1px solid var(--dsw-alias-border-l2,#d9dfe6);overflow:auto}
.mov-panel-rail h2{font-size:14px;margin:0}.mov-panel-rail nav{display:grid;gap:5px}.mov-panel-rail button{text-align:left;white-space:normal;overflow-wrap:anywhere}
.mov-panel-rail button[aria-current=true]{background:var(--dsw-specific-input-major,#edf3f7);color:var(--dsw-alias-link,#245d91)}
.mov-panel-page{min-width:0;min-height:0;overflow:auto}.mov-panel-empty{max-width:680px;margin:0 auto;padding:clamp(20px,5vw,54px) 20px}
.mov-panel-empty h2{font-size:clamp(23px,4vw,36px);margin:0 0 14px}.mov-panel-empty form{display:grid;gap:11px}
.mov-panel-empty textarea,.mov-panel-rail input{box-sizing:border-box;width:100%;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2,#d9dfe6);border-radius:8px;font:inherit;color:inherit;background:transparent}
.mov-panel-empty textarea{min-height:125px;resize:vertical}.mov-panel-banner{padding:0 20px}
@media(max-width:730px){.mov-panel-grid{grid-template-columns:1fr;min-height:auto}.mov-panel-rail{border-right:0;border-bottom:1px solid var(--dsw-alias-border-l2,#d9dfe6);max-height:225px}.mov-panel-page{overflow:visible}}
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
    const active = selected === null ? rows[0] : rows.find(row => row.id === selected);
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
    return h('section', { className: 'mov-panel', 'data-metaontic-sidebar-workbench': '' }, [
      h('style', { key: 'style' }, PAGE_CSS + css),
      h('header', { key: 'header', className: 'mov-panel-toolbar' }, [
        h('h1', { key: 'title' }, t('panelTitle')),
        h('div', { key: 'actions', className: 'mov-panel-actions' }, [
          h('button', { key: 'new', type: 'button', className: 'mov-btn', onClick: () => setSelected('') }, t('panelNewProject')),
          h('button', { key: 'settings', type: 'button', className: 'mov-btn', disabled: typeof openSettings !== 'function', onClick: openSettings }, t('panelSettings')),
          h('a', { key: 'guide', href: GUIDE_URL, target: '_blank', rel: 'noopener noreferrer' }, t('panelGuide')),
        ]),
      ]),
      h('div', { key: 'banner', className: 'mov-panel-banner' }, [updateBanner?.(), noticeBanner?.()]),
      h('div', { key: 'workspace', className: 'mov-panel-grid' }, [
        h('aside', { key: 'rail', className: 'mov-panel-rail' }, [
          h('h2', { key: 'heading' }, t('panelProjects')),
          rows.length ? h('input', { key: 'search', type: 'search', value: search, 'aria-label': t('panelSearchProjects'), placeholder: t('panelSearchProjects'), onChange: event => setSearch(event.target.value) }) : null,
          visible.length ? h('nav', { key: 'list', 'aria-label': t('panelProjects') }, visible.map(row => h('button', {
            key: row.id, type: 'button', className: 'mov-btn', 'aria-current': active?.id === row.id, onClick: () => setSelected(row.id),
          }, row.title || t('panelUntitled')))) : h('small', { key: 'empty' }, t(rows.length ? 'panelNoMatch' : 'panelNoProjects')),
        ]),
        h('main', { key: 'page', className: 'mov-panel-page' }, !active ? h('div', { className: 'mov-panel-empty' }, [
          h('h2', { key: 'title' }, t('panelNewProject')),
          h('form', { key: 'idea', onSubmit: event => { event.preventDefault(); begin(); } }, [
            h('label', { key: 'label', htmlFor: 'mov-sidebar-idea' }, t('panelIdea')),
            h('textarea', { key: 'input', id: 'mov-sidebar-idea', value: idea, maxLength: 4000, placeholder: t('panelIdeaPlaceholder'), onChange: event => setIdea(event.target.value) }),
            h('button', { key: 'submit', type: 'submit', className: 'mov-btn mov-btn-primary', disabled: typeof (needsSetup ? openSettings : startSession) !== 'function', }, primary),
          ]),
        ]) : viewing?.connection ? h(Preview, { key: active.id, id: active.id, connection: viewing.connection, openSession, title: active.title }) :
          h('div', { className: 'mov-panel-empty' }, [
            h('h2', { key: 'title' }, active.title || t('panelUntitled')),
            h('p', { key: 'state', role: 'status' }, t(!supported || viewing?.error ? 'panelPreviewUnavailable' : 'panelPreviewLoading')),
            supported && viewing?.error ? h('button', { key: 'retry', type: 'button', className: 'mov-btn', onClick: () => setAttempt(attempt + 1) }, t('panelPreviewRetry')) : null,
            openSession ? h('button', { key: 'open', type: 'button', className: 'mov-btn mov-btn-primary', onClick: () => openSession(active.id) }, t('panelOpenConversation')) : null,
          ])),
      ]),
    ]);
  }

  return { PANEL_ID, PanelIcon, VideoPanel };
}
