/** Visual tokens scoped to the two video workbench surfaces. */
export const WORKBENCH_TOKENS = `
.mov-wb-theme {
  --wb-bg:var(--dsw-alias-bg-base,#fff); --wb-surface:var(--dsw-alias-bg-layer-2,#fff);
  --wb-sidebar:color-mix(in srgb,var(--wb-bg) 84%,var(--wb-hover) 16%);
  --wb-inspector:color-mix(in srgb,var(--wb-bg) 88%,var(--wb-hover) 12%);
  --wb-hover:var(--dsw-alias-interactive-bg-hover,#f3f3f5); --wb-active:var(--dsw-alias-interactive-bg-active,#e9e9ed);
  --wb-text:var(--dsw-alias-label-primary,#18181b); --wb-muted:var(--dsw-alias-label-secondary,#71717a); --wb-faint:var(--dsw-alias-label-caption,#a1a1aa);
  --wb-line:var(--dsw-alias-border-l2,#e4e4e7); --wb-line-strong:var(--dsw-alias-border-l4,#d4d4d8);
  --wb-primary:var(--dsw-alias-button-primary-fill,#18181b); --wb-on-primary:var(--dsw-alias-label-primary-inverted,#fff); --wb-accent:var(--dsw-alias-link,#2563eb);
  --wb-success:#16a34a; --wb-warning:#d97706; --wb-error:#dc2626;
  --wb-card-shadow:var(--dsw-elevation-soft,0 1px 2px rgb(15 23 42 / .04),0 18px 42px -26px rgb(15 23 42 / .24));
  --wb-control-shadow:0 1px 2px rgb(15 23 42 / .035);
  --wb-sidebar-width:232px; --wb-project-width:208px; --wb-inspector-width:320px; --wb-sidebar-padding:12px; --wb-toolbar-height:56px;
  --wb-control-height:36px; --wb-primary-height:40px; --wb-nav-height:32px; --wb-row-height:54px; --wb-radius:10px; --wb-panel-radius:16px;
  --wb-content-padding:30px; --wb-collapse-width:56px; --wb-composer-radius:22px; --wb-motion:180ms; --wb-icon-size:16px; --wb-border-width:.5px;
  color:var(--wb-text); background:var(--wb-bg);
  font:400 14px/1.55 var(--dsw-font-family,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);
  -webkit-font-smoothing:antialiased;
}
.mov-wb-theme * { box-sizing:border-box }
.mov-wb-theme button,.mov-wb-theme input,.mov-wb-theme textarea { font:inherit }
.mov-wb-theme :focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px }
.mov-wb-theme .mov-wb-button {
  display:inline-flex; align-items:center; justify-content:center; gap:6px;
  min-height:var(--wb-control-height); padding:0 12px; border:var(--wb-border-width) solid var(--wb-line-strong);
  border-radius:var(--wb-radius); background:var(--wb-surface); color:var(--wb-text); box-shadow:var(--wb-control-shadow);
  font-size:13px; text-decoration:none; cursor:pointer; white-space:nowrap;
  transition:background-color var(--wb-motion),border-color var(--wb-motion),box-shadow var(--wb-motion),transform var(--wb-motion);
}
.mov-wb-theme .mov-wb-button:hover { background:var(--wb-hover); box-shadow:var(--wb-card-shadow) }
.mov-wb-theme .mov-wb-button:active { transform:translateY(1px) }
.mov-wb-theme .mov-wb-button[data-primary] { min-height:var(--wb-primary-height); color:var(--wb-on-primary); background:var(--wb-primary); border-color:transparent; box-shadow:0 9px 22px -14px color-mix(in srgb,var(--wb-primary) 65%,transparent) }
.mov-wb-theme .mov-wb-button[data-primary]:hover { background:color-mix(in srgb,var(--wb-primary) 88%,var(--wb-text) 12%); opacity:1 }
.mov-wb-theme .mov-wb-button:disabled { opacity:.5; cursor:default }
.mov-wb-theme .mov-wb-icon { width:var(--wb-icon-size); height:var(--wb-icon-size); flex:none; vertical-align:middle }
.mov-wb-theme .mov-wb-muted { color:var(--wb-muted) }
.mov-wb-theme .mov-wb-hint { color:var(--wb-muted); font-size:12px }
`;

const DARK = `
  --wb-bg:var(--dsw-alias-bg-base,#141416); --wb-surface:var(--dsw-alias-bg-layer-2,#1f1f23);
  --wb-sidebar:color-mix(in srgb,var(--wb-bg) 84%,var(--wb-hover) 16%);
  --wb-inspector:color-mix(in srgb,var(--wb-bg) 88%,var(--wb-hover) 12%);
  --wb-hover:var(--dsw-alias-interactive-bg-hover,#27272a); --wb-active:var(--dsw-alias-interactive-bg-active,#303036);
  --wb-text:var(--dsw-alias-label-primary,#f4f4f5); --wb-muted:var(--dsw-alias-label-secondary,#a1a1aa); --wb-faint:var(--dsw-alias-label-caption,#71717a);
  --wb-line:var(--dsw-alias-border-l2,#303036); --wb-line-strong:var(--dsw-alias-border-l4,#3f3f46);
  --wb-primary:var(--dsw-alias-button-primary-fill,#f4f4f5); --wb-on-primary:var(--dsw-alias-label-primary-inverted,#18181b); --wb-accent:var(--dsw-alias-link,#83aaff);
  --wb-success:#4ade80; --wb-warning:#fbbf24; --wb-error:#f87171;
  --wb-card-shadow:var(--dsw-elevation-soft,0 1px 2px rgb(0 0 0 / .3),0 20px 48px -28px rgb(0 0 0 / .72));
  --wb-control-shadow:0 1px 2px rgb(0 0 0 / .22);
`;

export const WORKBENCH_THEME = WORKBENCH_TOKENS + `
:where(.dark,[data-theme=dark],[data-color-scheme=dark]) .mov-wb-theme { ${DARK} }
@media(prefers-color-scheme:dark) {
  :root:not([data-theme=light]):not([data-color-scheme=light]) .mov-wb-theme:not(:where(.light,[data-theme=light],[data-color-scheme=light]) *) { ${DARK} }
}
`;

export function workbenchIcon(h: any, name: string) {
  const paths: Record<string, string> = {
    rail: 'M2 3h12v10H2zM6 3v10',
    inspector: 'M2 3h12v10H2zM10 3v10',
    clock: 'M8 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8 5v3l2 1',
    settings: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 2v1m0 10v1M2 8h1m10 0h1M3.8 3.8l.8.8m6.8 6.8.8.8m0-8.4-.8.8m-6.8 6.8-.8.8',
    back: 'M12 8H4m4-4L4 8l4 4',
    check: 'M3 8l3 3 7-7',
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
