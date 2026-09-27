// Scoped stylesheet injected once per document. Every rule lives under `.awz-sw`
// so the widget never leaks into (or inherits from) the host app's CSS.

export const CSS = `
.awz-sw{--awz-accent:#6d5efc;--awz-accent-fg:#fff;--awz-radius:20px;
  --awz-bg:#ffffff;--awz-surface:#f4f5f8;--awz-surface-2:#eceef3;--awz-border:#e3e6ec;
  --awz-fg:#10131a;--awz-muted:#6b7280;--awz-success:#16a34a;--awz-danger:#dc2626;--awz-warn:#b45309;
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.4;
  color:var(--awz-fg);background:var(--awz-bg);border:1px solid var(--awz-border);border-radius:var(--awz-radius);
  width:100%;max-width:440px;padding:12px;box-sizing:border-box;position:relative;overflow:hidden;
  box-shadow:0 1px 2px rgba(16,19,26,.04),0 12px 32px -12px rgba(16,19,26,.12)}
.awz-sw[data-theme=dark]{--awz-bg:#12141a;--awz-surface:#1b1e26;--awz-surface-2:#242833;--awz-border:#2a2e39;
  --awz-fg:#f3f4f6;--awz-muted:#9aa1ad;--awz-warn:#f59e0b;box-shadow:0 12px 32px -12px rgba(0,0,0,.6)}
@media (prefers-color-scheme:dark){.awz-sw[data-theme=auto]{--awz-bg:#12141a;--awz-surface:#1b1e26;--awz-surface-2:#242833;
  --awz-border:#2a2e39;--awz-fg:#f3f4f6;--awz-muted:#9aa1ad;--awz-warn:#f59e0b}}
.awz-sw *,.awz-sw *::before,.awz-sw *::after{box-sizing:border-box}
/* :where() keeps the reset at zero specificity so component classes always win */
:where(.awz-sw) button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}
:where(.awz-sw) button:disabled{cursor:not-allowed}
/* Beat host-page input rules (e.g. global input:focus glows) without !important */
.awz-sw input,.awz-sw input:focus{box-shadow:none;font-family:inherit;transition:border-color .15s;outline:none}
.awz-sw :focus-visible{outline:2px solid var(--awz-accent);outline-offset:2px}

.awz-sw-head{display:flex;align-items:center;justify-content:space-between;padding:4px 6px 10px}
.awz-sw-title{font-weight:600;font-size:16px}
.awz-sw-icon-btn{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;color:var(--awz-muted)}
.awz-sw-icon-btn:hover{background:var(--awz-surface);color:var(--awz-fg)}

.awz-sw-panel{background:var(--awz-surface);border-radius:calc(var(--awz-radius) - 6px);padding:14px;border:1px solid transparent;transition:border-color .15s}
.awz-sw-panel:focus-within{border-color:var(--awz-border)}
.awz-sw-panel-top,.awz-sw-panel-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--awz-muted);font-size:13px}
.awz-sw-panel-row{display:flex;align-items:center;gap:10px;margin:8px 0}
.awz-sw .awz-sw-amount{flex:1;min-width:0;font-size:30px;font-weight:500;background:none;border:0;outline:none;color:var(--awz-fg);padding:0;
  font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.awz-sw .awz-sw-amount:focus,.awz-sw .awz-sw-amount:focus-visible{outline:none;border:0}
.awz-sw-amount::placeholder{color:var(--awz-muted);opacity:.6}
.awz-sw-amount[readonly]{cursor:default}
.awz-sw-amount.is-loading{opacity:.45}

.awz-sw-token-btn{display:inline-flex;align-items:center;gap:8px;padding:6px 10px 6px 6px;border-radius:999px;background:var(--awz-bg);
  border:1px solid var(--awz-border);font-weight:600;white-space:nowrap;flex-shrink:0;transition:background .15s}
.awz-sw-token-btn:hover{background:var(--awz-surface-2)}
.awz-sw-token-btn.is-empty{background:var(--awz-accent);color:var(--awz-accent-fg);border-color:transparent;padding:8px 12px}
.awz-sw-chain-btn{display:inline-flex;align-items:center;gap:6px;padding:3px 8px 3px 4px;border-radius:999px;font-size:12px;font-weight:500;color:var(--awz-fg)}
.awz-sw-chain-btn:hover{background:var(--awz-surface-2)}

.awz-sw-logo{position:relative;flex-shrink:0;border-radius:999px;background:var(--awz-surface-2);display:grid;place-items:center;
  font-size:11px;font-weight:700;color:var(--awz-muted);overflow:visible}
.awz-sw-logo img{width:100%;height:100%;border-radius:999px;object-fit:cover}
.awz-sw-logo-chain{position:absolute;right:-3px;bottom:-3px;width:45%;height:45%;border-radius:6px;border:2px solid var(--awz-bg);background:var(--awz-bg)}
.awz-sw-logo-chain img{border-radius:4px}

.awz-sw-max{font-size:12px;font-weight:600;color:var(--awz-accent);padding:2px 6px;border-radius:6px}
.awz-sw-max:hover{background:var(--awz-surface-2)}

.awz-sw-flip-wrap{display:flex;justify-content:center;height:6px;position:relative;z-index:1}
.awz-sw-flip{position:absolute;top:-17px;width:40px;height:40px;border-radius:12px;background:var(--awz-surface);border:4px solid var(--awz-bg);
  display:grid;place-items:center;color:var(--awz-muted);transition:transform .2s,color .15s}
.awz-sw-flip:hover{color:var(--awz-fg);transform:rotate(180deg)}

.awz-sw-details{margin-top:10px;border:1px solid var(--awz-border);border-radius:14px;padding:10px 12px;font-size:13px}
.awz-sw-details-summary{display:flex;justify-content:space-between;align-items:center;width:100%;gap:8px;text-align:left}
.awz-sw-row{display:flex;justify-content:space-between;gap:12px;padding:3px 0;color:var(--awz-muted)}
.awz-sw-row>span:last-child{color:var(--awz-fg);text-align:right;font-variant-numeric:tabular-nums}
.awz-sw-route{display:flex;flex-wrap:wrap;align-items:center;gap:4px;justify-content:flex-end}
.awz-sw-pill{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;background:var(--awz-surface);font-size:12px;color:var(--awz-fg)}
.awz-sw-alts{display:flex;flex-direction:column;gap:6px;margin-top:8px}
.awz-sw-alt{display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:10px;border:1px solid var(--awz-border);text-align:left}
.awz-sw-alt.is-active{border-color:var(--awz-accent);box-shadow:0 0 0 1px var(--awz-accent) inset}
.awz-sw-badge{font-size:11px;font-weight:600;padding:1px 6px;border-radius:6px;background:color-mix(in srgb,var(--awz-accent) 14%,transparent);color:var(--awz-accent)}
.awz-sw-warn{color:var(--awz-warn)}
.awz-sw-danger{color:var(--awz-danger)}

.awz-sw-cta{margin-top:10px;width:100%;height:54px;border-radius:calc(var(--awz-radius) - 6px);background:var(--awz-accent);
  color:var(--awz-accent-fg);font-size:16px;font-weight:600;transition:filter .15s,opacity .15s;display:flex;align-items:center;justify-content:center;gap:8px}
.awz-sw-cta:hover:not(:disabled){filter:brightness(1.08)}
.awz-sw-cta:disabled{opacity:.5}
.awz-sw-cta.is-muted{background:var(--awz-surface);color:var(--awz-muted);opacity:1}
.awz-sw-cta.is-danger{background:color-mix(in srgb,var(--awz-danger) 14%,var(--awz-surface));color:var(--awz-danger);opacity:1}

.awz-sw-spinner{width:16px;height:16px;border-radius:999px;border:2px solid currentColor;border-right-color:transparent;animation:awz-spin .7s linear infinite;flex-shrink:0}
@keyframes awz-spin{to{transform:rotate(360deg)}}
.awz-sw-skel{display:inline-block;height:12px;width:80px;border-radius:6px;background:linear-gradient(90deg,var(--awz-surface) 0%,var(--awz-surface-2) 50%,var(--awz-surface) 100%);
  background-size:200% 100%;animation:awz-shimmer 1.2s ease-in-out infinite}
@keyframes awz-shimmer{to{background-position:-200% 0}}

/* Overlay sheets (token picker, settings, status) */
.awz-sw-sheet{position:absolute;inset:0;background:var(--awz-bg);z-index:10;display:flex;flex-direction:column;padding:12px;animation:awz-in .18s ease-out}
@keyframes awz-in{from{opacity:0;transform:translateY(8px)}}
.awz-sw .awz-sw-search{width:100%;height:44px;border-radius:12px;border:1px solid var(--awz-border);background:var(--awz-surface);color:var(--awz-fg);
  padding:0 14px;font:inherit;outline:none}
.awz-sw .awz-sw-search:focus{border-color:var(--awz-accent)}
.awz-sw-chains{display:flex;gap:6px;overflow-x:auto;padding:10px 0 8px;scrollbar-width:thin}
.awz-sw-chain-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 10px 6px 6px;border-radius:999px;border:1px solid var(--awz-border);
  white-space:nowrap;font-size:13px;font-weight:500;flex-shrink:0}
.awz-sw-chain-chip.is-active{border-color:var(--awz-accent);background:color-mix(in srgb,var(--awz-accent) 10%,transparent)}
.awz-sw-list{flex:1;overflow-y:auto;margin:0 -12px;padding:0 6px}
.awz-sw-item{display:flex;align-items:center;gap:12px;width:100%;padding:9px 8px;border-radius:12px;text-align:left}
.awz-sw-item:hover{background:var(--awz-surface)}
.awz-sw-item-name{font-size:12px;color:var(--awz-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.awz-sw-empty{padding:32px 12px;text-align:center;color:var(--awz-muted)}
.awz-sw-import{border:1px solid color-mix(in srgb,var(--awz-warn) 40%,transparent);background:color-mix(in srgb,var(--awz-warn) 8%,transparent);
  border-radius:14px;padding:14px;margin:8px 0}
.awz-sw-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;word-break:break-all}

.awz-sw-seg{display:flex;gap:6px}
.awz-sw-seg button{flex:1;height:38px;border-radius:10px;border:1px solid var(--awz-border);font-weight:500}
.awz-sw-seg button.is-active{border-color:var(--awz-accent);color:var(--awz-accent)}
.awz-sw .awz-sw-seg input{flex:1.2;min-width:0;height:38px;border-radius:10px;border:1px solid var(--awz-border);background:none;color:var(--awz-fg);padding:0 10px;font:inherit;text-align:right}

.awz-sw-status{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:16px}
.awz-sw-status-icon{width:64px;height:64px;border-radius:999px;display:grid;place-items:center;background:var(--awz-surface)}
.awz-sw-status-icon .awz-sw-spinner{width:32px;height:32px;border-width:3px;color:var(--awz-accent)}
.awz-sw-steps{width:100%;display:flex;flex-direction:column;gap:6px;margin:6px 0;text-align:left}
.awz-sw-step{display:flex;align-items:center;gap:10px;color:var(--awz-muted);font-size:13px}
.awz-sw-step.is-done{color:var(--awz-success)}
.awz-sw-step.is-active{color:var(--awz-fg);font-weight:500}
.awz-sw-link{color:var(--awz-accent);text-decoration:none;font-weight:500}
.awz-sw-link:hover{text-decoration:underline}
.awz-sw-foot{display:flex;justify-content:center;gap:4px;margin-top:10px;font-size:11px;color:var(--awz-muted)}
`;

let injected = false;
export function injectStyles() {
  if (injected || typeof document === 'undefined') return;
  if (document.getElementById('awz-swap-widget-css')) { injected = true; return; }
  const el = document.createElement('style');
  el.id = 'awz-swap-widget-css';
  el.textContent = CSS;
  document.head.appendChild(el);
  injected = true;
}
