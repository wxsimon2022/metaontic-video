/** Visual tokens scoped to the two video workbench surfaces. */
export const WORKBENCH_TOKENS = `
.mov-wb-theme {
  --wb-bg:var(--dsw-alias-bg-base,#fff); --wb-surface:var(--dsw-alias-bg-layer-2,#fff);
  --wb-surface-secondary:color-mix(in srgb,var(--wb-bg) 98%,var(--wb-text) 2%);
  --wb-sidebar:var(--dsw-alias-bg-secondary,#f7f7f8);
  --wb-inspector:var(--dsw-alias-bg-secondary,#fafafb);
  --wb-hover:var(--dsw-alias-interactive-bg-hover,#f0f0f2); --wb-active:var(--dsw-alias-interactive-bg-active,#e9e9ec);
  --wb-text:var(--dsw-alias-label-primary,#18181b); --wb-muted:var(--dsw-alias-label-secondary,#71717a); --wb-faint:var(--dsw-alias-label-caption,#a1a1aa);
  --wb-line:var(--dsw-alias-border-l2,#e4e4e7); --wb-line-strong:var(--dsw-alias-border-l4,#d4d4d8);
  --wb-primary:var(--dsw-alias-button-primary-fill,#18181b); --wb-on-primary:var(--dsw-alias-label-primary-inverted,#fff); --wb-accent:var(--dsw-alias-link,#2563eb);
  --wb-success:#16a34a; --wb-warning:#d97706; --wb-error:#dc2626;
  --wb-card-shadow:var(--dsw-elevation-soft,0 1px 2px rgb(24 24 27 / .04));
  --wb-control-shadow:none;
  --wb-sidebar-width:232px; --wb-project-width:208px; --wb-inspector-width:320px; --wb-sidebar-padding:12px; --wb-toolbar-height:56px;
  --wb-control-height:32px; --wb-primary-height:36px; --wb-nav-height:34px; --wb-row-height:46px; --wb-radius:7px; --wb-panel-radius:10px;
  --wb-content-padding:24px; --wb-collapse-width:56px; --wb-composer-radius:12px; --wb-motion:140ms; --wb-icon-size:16px; --wb-border-width:.5px;
  color:var(--wb-text); background:var(--wb-bg);
  font:400 14px/1.6 var(--dsw-font-family,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);
  -webkit-font-smoothing:antialiased;
}
.mov-wb-theme * { box-sizing:border-box }
.mov-wb-theme button,.mov-wb-theme input,.mov-wb-theme textarea { font:inherit }
.mov-wb-theme :focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px }
.mov-wb-theme ::selection { background:color-mix(in srgb,var(--wb-accent) 20%,transparent) }
.mov-wb-theme .mov-wb-button {
  display:inline-flex; align-items:center; justify-content:center; gap:6px;
  min-height:var(--wb-control-height); padding:0 10px; border:var(--wb-border-width) solid var(--wb-line-strong);
  border-radius:var(--wb-radius); background:transparent; color:var(--wb-text); box-shadow:none;
  font-size:13px; font-weight:500; line-height:1; text-decoration:none; cursor:pointer; white-space:nowrap;
  transition:background-color var(--wb-motion) ease,border-color var(--wb-motion) ease,color var(--wb-motion) ease;
}
.mov-wb-theme .mov-wb-button:hover { background:var(--wb-hover); border-color:var(--wb-line-strong) }
.mov-wb-theme .mov-wb-button:active { background:var(--wb-active) }
.mov-wb-theme .mov-wb-button[data-primary] { min-height:var(--wb-primary-height); padding:0 14px; color:var(--wb-on-primary); background:var(--wb-primary); border-color:var(--wb-primary) }
.mov-wb-theme .mov-wb-button[data-primary]:hover { background:color-mix(in srgb,var(--wb-primary) 88%,var(--wb-text) 12%); border-color:transparent }
.mov-wb-theme .mov-wb-button[data-primary]:active { background:color-mix(in srgb,var(--wb-primary) 82%,var(--wb-text) 18%) }
.mov-wb-theme .mov-wb-button:disabled { opacity:.45; cursor:default; pointer-events:none }
.mov-wb-theme .mov-wb-button[aria-busy=true] { cursor:progress }
.mov-wb-theme .mov-wb-icon { width:var(--wb-icon-size); height:var(--wb-icon-size); flex:none; vertical-align:middle }
.mov-wb-theme .mov-wb-muted { color:var(--wb-muted) }
.mov-wb-theme .mov-wb-hint { color:var(--wb-muted); font-size:12px }
@media(prefers-reduced-motion:reduce){.mov-wb-theme *{transition-duration:0ms!important;animation-duration:0ms!important;scroll-behavior:auto!important}}
`;

const DARK = `
  --wb-bg:var(--dsw-alias-bg-base,#141416); --wb-surface:var(--dsw-alias-bg-layer-2,#1f1f23);
  --wb-surface-secondary:color-mix(in srgb,var(--wb-bg) 94%,var(--wb-text) 6%);
  --wb-sidebar:var(--dsw-alias-bg-secondary,#19191c);
  --wb-inspector:var(--dsw-alias-bg-secondary,#1b1b1f);
  --wb-hover:var(--dsw-alias-interactive-bg-hover,#27272a); --wb-active:var(--dsw-alias-interactive-bg-active,#303036);
  --wb-text:var(--dsw-alias-label-primary,#f4f4f5); --wb-muted:var(--dsw-alias-label-secondary,#a1a1aa); --wb-faint:var(--dsw-alias-label-caption,#71717a);
  --wb-line:var(--dsw-alias-border-l2,#303036); --wb-line-strong:var(--dsw-alias-border-l4,#3f3f46);
  --wb-primary:var(--dsw-alias-button-primary-fill,#f4f4f5); --wb-on-primary:var(--dsw-alias-label-primary-inverted,#18181b); --wb-accent:var(--dsw-alias-link,#83aaff);
  --wb-success:#4ade80; --wb-warning:#fbbf24; --wb-error:#f87171;
  --wb-card-shadow:var(--dsw-elevation-soft,0 1px 2px rgb(0 0 0 / .2));
  --wb-control-shadow:none;
`;

export const WORKBENCH_THEME = WORKBENCH_TOKENS + `
:where(.dark,[data-theme=dark],[data-color-scheme=dark]) .mov-wb-theme { ${DARK} }
@media(prefers-color-scheme:dark) {
  :root:not([data-theme=light]):not([data-color-scheme=light]) .mov-wb-theme:not(:where(.light,[data-theme=light],[data-color-scheme=light]) *) { ${DARK} }
}
`;

const DARK_WORKSPACE = `
  --home-canvas:#18191f; --home-sidebar:#20212a; --home-surface:#23242e;
  --home-hover:#2b2d39; --home-selected:#343854;
  --home-border:#363844; --home-border-strong:#46495a;
  --home-text:#f0f0f6; --home-secondary:#c3c6d4; --home-muted:#a9adbd;
  --home-brand:#5368e8; --home-brand-hover:#465bd8; --home-brand-soft:#2d3250; --home-brand-text:#b4bfff;
  --home-shadow:none;
`;

export const WORKSPACE_DESIGN = `
.mov-panel[data-layout=workspace] {
  --home-canvas:#f9f9fb; --home-sidebar:#f3f4f7; --home-surface:#fff;
  --home-hover:#f0f1f6; --home-selected:#e4e7f4;
  --home-border:#e1e3e9; --home-border-strong:#dadde8;
  --home-text:#242630; --home-secondary:#515461; --home-muted:#666a78;
  --home-brand:#5368e8; --home-brand-hover:#465bd8; --home-brand-soft:#eef0fc; --home-brand-text:#4354bd;
  --home-on-brand:#fff; --home-shadow:0 1px 2px rgb(36 38 48 / .035);
  --wb-bg:var(--home-canvas); --wb-sidebar:var(--home-sidebar); --wb-surface:var(--home-surface);
  --wb-hover:var(--home-hover); --wb-active:var(--home-selected); --wb-line:var(--home-border); --wb-line-strong:var(--home-border-strong);
  --wb-text:var(--home-text); --wb-muted:var(--home-muted); --wb-accent:var(--home-brand-text);
  --wb-sidebar-width:224px; --wb-toolbar-height:48px; --wb-nav-height:36px; --wb-radius:8px;
  --ws-font-title:28px; --ws-font-heading:16px; --ws-font-body:14px; --ws-font-control:13px; --ws-font-caption:12px;
  --ws-space-1:4px; --ws-space-2:8px; --ws-space-3:12px; --ws-space-4:16px; --ws-space-5:20px; --ws-space-6:24px; --ws-space-8:32px;
  --ws-radius-control:8px; --ws-radius-media:12px; --ws-radius-composer:16px;
  --ws-control:36px; --ws-small-control:32px; --ws-icon:16px; --ws-motion:var(--wb-motion);
  --ws-width:1120px; --ws-inline-padding:clamp(16px,4cqi,32px);
  color:var(--home-text);container:mov-panel-width / inline-size;
}
:where(.dark,[data-theme=dark],[data-color-scheme=dark]) .mov-panel[data-layout=workspace] { ${DARK_WORKSPACE} }
@media(prefers-color-scheme:dark){
  :root:not([data-theme=light]):not([data-color-scheme=light]) .mov-panel[data-layout=workspace]:not(:where(.light,[data-theme=light],[data-color-scheme=light]) *) { ${DARK_WORKSPACE} }
}

.mov-panel[data-layout=workspace] .mov-ws-primary{min-height:var(--ws-control);background:var(--home-brand);border-color:transparent;color:var(--home-on-brand)}
.mov-panel[data-layout=workspace] .mov-ws-primary:hover:not(:disabled){background:var(--home-brand-hover)}
.mov-panel[data-layout=workspace] .mov-ws-secondary{background:var(--home-surface);border-color:var(--home-border-strong)}
.mov-panel[data-layout=workspace] .mov-ws-secondary:hover:not(:disabled){background:var(--home-hover)}
.mov-panel[data-layout=workspace] .mov-ws-icon-button{width:var(--ws-small-control);height:var(--ws-small-control);padding:0;border-color:transparent;color:var(--home-secondary)}
.mov-panel[data-layout=workspace] .mov-ws-icon-button:is([aria-pressed=true],[aria-expanded=true]){background:var(--home-selected);color:var(--home-brand-text)}
.mov-ws-search,.mov-ws-input,.mov-ws-textarea,.mov-ws-select{min-height:var(--ws-control);padding:0 var(--ws-space-3);border:1px solid var(--home-border);border-radius:var(--ws-radius-control);color:var(--home-text);background:var(--home-surface);font:inherit;font-size:var(--ws-font-control)}
.mov-ws-input:disabled,.mov-ws-textarea:disabled,.mov-ws-select:disabled{opacity:.5}
.mov-ws-textarea{padding-block:var(--ws-space-2)}
.mov-ws-search{display:flex;align-items:center;gap:var(--ws-space-2);min-width:0;color:var(--home-muted)}
.mov-ws-search input{min-width:0;width:100%;padding:0;border:0;color:var(--home-text);background:transparent;outline:none}
.mov-ws-search input::placeholder{color:var(--home-muted)}
.mov-ws-search:focus-within{border-color:var(--home-brand)}
.mov-ws-search input:focus-visible{outline:none}
.mov-ws-toggle{display:flex;gap:var(--ws-space-1);padding:2px;border:1px solid var(--home-border);border-radius:var(--ws-radius-control);background:var(--home-surface)}
.mov-ws-toggle .mov-ws-icon-button{border-radius:6px}
.mov-ws-dropdown,.mov-ws-dialog{border:1px solid var(--home-border-strong);border-radius:var(--ws-radius-media);color:var(--home-text);background:var(--home-surface);box-shadow:var(--home-shadow)}
.mov-ws-dropdown{position:absolute;right:0;top:calc(100% + var(--ws-space-1));z-index:3;min-width:max-content;padding:var(--ws-space-1)}
.mov-ws-dropdown-item{display:flex;align-items:center;gap:var(--ws-space-2);width:100%;min-height:var(--ws-small-control);padding:0 var(--ws-space-3);border:0;border-radius:var(--ws-radius-control);background:transparent;color:var(--home-text);font-size:var(--ws-font-control);cursor:pointer}
.mov-ws-dropdown-item:hover{background:var(--home-hover)}
.mov-ws-dialog{padding:var(--ws-space-6)}
.mov-ws-section-header{display:flex;align-items:flex-start;flex-wrap:wrap;justify-content:space-between;gap:var(--ws-space-3)}
.mov-ws-empty{display:grid;justify-items:center;gap:var(--ws-space-2);padding:var(--ws-space-8) var(--ws-space-4);color:var(--home-secondary);text-align:center}
.mov-ws-empty h3{margin:0;font-size:var(--ws-font-heading);color:var(--home-text)}
.mov-ws-empty p{margin:0 0 var(--ws-space-2);font-size:var(--ws-font-body)}
.mov-ws-empty .mov-ws-placeholder{display:grid;place-items:center;width:40px;height:40px;border-radius:var(--ws-radius-media);color:var(--home-brand-text)}
.mov-ws-placeholder{background:var(--home-hover)}
.mov-ws-status{display:inline-flex;align-items:center;gap:var(--ws-space-1);color:var(--home-secondary)}
.mov-ws-status::before{content:'';width:5px;height:5px;border-radius:50%;background:currentColor}
.mov-ws-status[data-status=review],.mov-ws-status[data-status=production]{color:var(--home-brand-text)}
.mov-project-library{color-scheme:light}
:where(.dark,[data-theme=dark],[data-color-scheme=dark]) .mov-project-library{color-scheme:dark}
@media(prefers-color-scheme:dark){
  :root:not([data-theme=light]):not([data-color-scheme=light]) .mov-project-library:not(:where(.light,[data-theme=light],[data-color-scheme=light]) *) {color-scheme:dark}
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
    workflow: 'M2 2h5v4H2zM9 10h5v4H9zM4.5 6v6H9',
    grid: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z',
    list: 'M5 3.5h8M5 8h8M5 12.5h8M2.5 3.5h.1M2.5 8h.1M2.5 12.5h.1',
    more: 'M3 8h.8M7.6 8h.8M12.2 8h.8',
    folder: 'M2 5h4l1.5 1.5H14v6.5H2z',
    bag: 'M3 5.5h10l-.8 8H3.8zM5.5 5.5V4a2.5 2.5 0 0 1 5 0v1.5',
    video: 'M3 3.5h7v9H3zM10 6l3.5-2v8L10 10',
    plus: 'M8 3v10M3 8h10',
    search: 'M10.5 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM9.5 9.5l3.5 3.5',
    book: 'M2.5 3h4l1.5 1 1.5-1h4v9h-4L8 13l-1.5-1h-4zM8 4v9',
    next: 'M6 4l4 4-4 4',
    down: 'M4 6l4 4 4-4',
    up: 'M4 10l4-4 4 4',
    arrow: 'M4 12l8-8M6 4h6v6',
    alert: 'M8 2l6 11H2zM8 6v3m0 2h.01',
    file: 'M4 2h5l3 3v9H4zM9 2v3h3M6 8h4M6 10.5h4',
  };
  return h('svg', { className:'mov-wb-icon', viewBox:'0 0 16 16', fill:'none', stroke:'currentColor', strokeWidth:1.25, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':true }, h('path', { d:paths[name] }));
}
