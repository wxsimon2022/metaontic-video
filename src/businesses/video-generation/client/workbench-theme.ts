/** Visual tokens scoped to the two video workbench surfaces. */
export const WORKBENCH_TOKENS = `
.mov-wb-theme {
  --wb-bg:#fff; --wb-sidebar:#f7f7f8; --wb-hover:#efeff1; --wb-active:#e7e8ed;
  --wb-text:#18181b; --wb-muted:#71717a; --wb-faint:#a1a1aa; --wb-line:#e4e4e7;
  --wb-primary:#18181b; --wb-on-primary:#fff; --wb-accent:#2563eb;
  --wb-sidebar-width:248px; --wb-sidebar-padding:12px; --wb-toolbar-height:48px;
  --wb-control-height:32px; --wb-row-height:50px; --wb-radius:6px; --wb-panel-radius:8px;
  --wb-content-padding:24px; --wb-icon-size:16px; --wb-border-width:1px;
  color:var(--wb-text); background:var(--wb-bg);
  font:400 14px/1.5 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
}
.mov-wb-theme * { box-sizing:border-box }
.mov-wb-theme button,.mov-wb-theme input,.mov-wb-theme textarea { font:inherit }
.mov-wb-theme :focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px }
.mov-wb-theme .mov-wb-button {
  display:inline-flex; align-items:center; justify-content:center; gap:6px;
  min-height:var(--wb-control-height); padding:0 10px; border:var(--wb-border-width) solid var(--wb-line);
  border-radius:var(--wb-radius); background:var(--wb-bg); color:var(--wb-text);
  font-size:12px; text-decoration:none; cursor:pointer; white-space:nowrap;
}
.mov-wb-theme .mov-wb-button:hover { background:var(--wb-hover) }
.mov-wb-theme .mov-wb-button[data-primary] { color:var(--wb-on-primary); background:var(--wb-primary); border-color:var(--wb-primary) }
.mov-wb-theme .mov-wb-button[data-primary]:hover { opacity:.88 }
.mov-wb-theme .mov-wb-button:disabled { opacity:.5; cursor:default }
.mov-wb-theme .mov-wb-icon { width:var(--wb-icon-size); height:var(--wb-icon-size); flex:none; vertical-align:middle }
.mov-wb-theme .mov-wb-muted { color:var(--wb-muted) }
.mov-wb-theme .mov-wb-hint { color:var(--wb-muted); font-size:12px }
`;

const DARK = `
  --wb-bg:#18181b; --wb-sidebar:#202024; --wb-hover:#29292e; --wb-active:#34343c;
  --wb-text:#f4f4f5; --wb-muted:#a1a1aa; --wb-faint:#71717a; --wb-line:#38383f;
  --wb-primary:#e4e4e7; --wb-on-primary:#18181b; --wb-accent:#83aaff;
`;

export const WORKBENCH_THEME = WORKBENCH_TOKENS + `
:where(.dark,[data-theme=dark],[data-color-scheme=dark]) .mov-wb-theme { ${DARK} }
@media(prefers-color-scheme:dark) {
  :root:not([data-theme=light]):not([data-color-scheme=light]) .mov-wb-theme:not(:where(.light,[data-theme=light],[data-color-scheme=light]) *) { ${DARK} }
}
`;

export function workbenchIcon(h: any, name: string) {
  const paths: Record<string, string> = {
    home: 'M2 7.5L8 2l6 5.5M4 6.5V14h8V6.5M7 14v-4h2v4',
    mountain: 'M1.5 13l5-9 2.5 4 2-2 3.5 7z',
    mic: 'M6 4a2 2 0 0 1 4 0v4a2 2 0 0 1-4 0zM4 7v1a4 4 0 0 0 8 0V7M8 12v2M6 14h4',
    image: 'M2 3h12v10H2zM2 11l4-4 3 3 2-2 3 3M10 6h.01',
    spark: 'M8 2l1.6 4.4L14 8l-4.4 1.6L8 14l-1.6-4.4L2 8l4.4-1.6z',
    folder: 'M2 5h4l1.5 1.5H14v6.5H2z',
    video: 'M3 3.5h7v9H3zM10 6l3.5-2v8L10 10',
    plus: 'M8 3v10M3 8h10',
    search: 'M10.5 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM9.5 9.5l3.5 3.5',
    arrow: 'M4 12l8-8M6 4h6v6',
    alert: 'M8 2l6 11H2zM8 6v3m0 2h.01',
    file: 'M4 2h5l3 3v9H4zM9 2v3h3M6 8h4M6 10.5h4',
  };
  return h('svg', { className:'mov-wb-icon', viewBox:'0 0 16 16', fill:'none', stroke:'currentColor', strokeWidth:1.25, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':true }, h('path', { d:paths[name] }));
}
