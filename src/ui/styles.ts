export const UI_STYLES = `
:host { all: initial; }
* { box-sizing: border-box; }
button { font: inherit; letter-spacing: 0; border: 0; }
.rf-root {
  color: oklch(0.141 0.005 285.823);
  font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Source Han Sans SC", "Noto Sans SC", sans-serif;
  letter-spacing: 0;
}
.rf-float {
  position: fixed; z-index: 2147483647; top: 66vh; right: env(safe-area-inset-right, 0px);
}
.rf-float[data-side="left"] { right: auto; left: env(safe-area-inset-left, 0px); }
.rf-main-button {
  position: relative; width: 44px; height: 44px; padding: 0;
  cursor: pointer; touch-action: none; color: oklch(0.141 0.005 285.823); background: transparent;
}
.rf-main-visual {
  position: absolute; inset: 0 6px; display: grid; place-items: center;
  overflow: visible; opacity: 0.45; background: oklch(0.995 0.002 90);
  border: 1px solid oklch(0.92 0.004 286.32); border-radius: 13px;
  box-shadow: 0 8px 40px rgb(0 0 0 / 0.08), 0 0 1px rgb(0 0 0 / 0.08);
  transform: translateX(14px);
  transition: opacity 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.rf-float[data-side="left"] .rf-main-visual { transform: translateX(-14px); }
.rf-main-button:hover .rf-main-visual,
.rf-main-button:focus-visible .rf-main-visual,
.rf-main-button:active .rf-main-visual,
.rf-float[data-dragging="true"] .rf-main-visual {
  opacity: 1; transform: translateX(0);
}
.rf-main-button:hover .rf-main-visual { background: oklch(0.967 0.001 286.375); }
.rf-main-button:active .rf-main-visual { transform: translateX(0) scale(0.96); }
.rf-main-button:focus-visible { outline: 2px solid oklch(0.63 0.12 82.191); outline-offset: -2px; border-radius: 13px; }
.rf-main-button:disabled { cursor: wait; }
.rf-main-button:disabled .rf-main-visual { opacity: 0.7; }
.rf-main-button img { width: 28px; height: 28px; border-radius: 9px; }
.rf-main-button[data-active="true"] .rf-main-visual { border-color: oklch(0.76 0.124 82.191); }
.rf-float[data-dragging="true"] .rf-main-button { cursor: grabbing; }
.rf-status {
  position: absolute; right: -4px; bottom: 2px; width: 11px; height: 11px; border: 2px solid oklch(0.995 0.002 90);
  border-radius: 50%; background: oklch(0.63 0.17 150);
}
@media (prefers-reduced-motion: reduce) {
  .rf-main-visual { transition: none; }
}
`
