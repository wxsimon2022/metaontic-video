const STORE_KEY = 'metaontic-video.workbench.sessions';
const VIDEO_PRESETS = new Set(['video-director', 'creative-video-designer']);

export function isVideoWorkbenchSession(row: any) {
  return VIDEO_PRESETS.has(row?.projectionValues?.agentPreset);
}

/** The first ready catalog is the history boundary. Blank video sessions can still start new work. */
export function createWorkbenchSessions(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  let initial: unknown;
  try { initial = JSON.parse(storage?.getItem(STORE_KEY) || '[]'); } catch { /* Storage is optional. */ }
  let eligible = new Set<string>(Array.isArray(initial) ? initial.filter(id => typeof id === 'string') : []);
  const historical = new Set<string>();
  let initialized = false;
  const listeners = new Set<() => void>();

  function observe(snapshot: any) {
    if (snapshot?.phase !== 'ready') return;
    if (!initialized) {
      for (const id of snapshot.ids) {
        if (snapshot.byId[id]?.blank !== true) historical.add(id);
      }
      initialized = true;
    }
    const next = new Set<string>();
    for (const id of eligible) {
      const row = snapshot.byId?.[id];
      // 已确认是普通模式的旧记录不再沿用；缺行或投影未到时先保留。
      if (row?.projectionValues?.agentPreset === undefined || isVideoWorkbenchSession(row)) next.add(id);
    }
    for (const id of snapshot.ids) {
      const row = snapshot.byId[id];
      if (isVideoWorkbenchSession(row) && (!historical.has(id) || row.blank === true)) next.add(id);
    }
    if (next.size === eligible.size) return;
    eligible = next;
    try { storage?.setItem(STORE_KEY, JSON.stringify([...eligible])); } catch { /* Keep the in-memory state. */ }
    for (const listener of listeners) listener();
  }

  return {
    observe,
    getSnapshot: () => eligible,
    subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
