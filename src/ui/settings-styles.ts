export const SETTINGS_PAGE_STYLES = `
:root {
  color: oklch(0.141 0.005 285.823);
  background: oklch(0.992 0.002 90);
  font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Source Han Sans SC", "Noto Sans SC", sans-serif;
  letter-spacing: 0;
}
* { box-sizing: border-box; }
body { margin: 0; min-width: 320px; background: oklch(0.992 0.002 90); }
button, input, select, textarea { color: inherit; font: inherit; letter-spacing: 0; }
button { cursor: pointer; }
.rf-settings-app { min-height: 100dvh; display: grid; grid-template-columns: 220px minmax(0, 1fr); }
.rf-sidebar {
  position: sticky; top: 0; height: 100dvh; padding: max(24px, env(safe-area-inset-top)) 16px 24px max(16px, env(safe-area-inset-left));
  border-right: 1px solid oklch(0.92 0.004 286.32); background: oklch(0.985 0.003 90);
}
.rf-brand { padding: 0 10px 24px; font-size: 18px; font-weight: 700; }
.rf-sidebar nav { display: grid; gap: 4px; }
.rf-nav-button {
  min-height: 40px; padding: 9px 10px; text-align: left; border: 0; border-radius: 6px;
  background: transparent; color: oklch(0.47 0.006 285.885); font-weight: 550;
}
.rf-nav-button:hover { background: oklch(0.967 0.001 286.375); }
.rf-nav-button[data-active="true"] { background: oklch(0.95 0.02 82.191); color: oklch(0.205 0.01 82.191); }
.rf-page { min-width: 0; padding: max(32px, env(safe-area-inset-top)) max(28px, env(safe-area-inset-right)) 56px 32px; }
.rf-page-header { width: min(920px, 100%); margin: 0 auto 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.rf-page-header h1 { margin: 0; font-size: 24px; line-height: 1.25; font-weight: 700; }
.rf-page-header .rf-message { text-align: right; }
.rf-form-page { width: min(720px, 100%); margin: 0 auto; }
.rf-settings-section { display: grid; gap: 16px; padding: 24px 0; border-bottom: 1px solid oklch(0.92 0.004 286.32); }
.rf-settings-section:first-child { padding-top: 0; }
.rf-settings-section:last-child { border-bottom: 0; }
.rf-settings-section h2 { margin: 0; font-size: 16px; line-height: 1.3; font-weight: 650; }
.rf-field { display: grid; gap: 6px; }
.rf-field > span { font-size: 13px; font-weight: 550; }
.rf-field > small { color: oklch(0.552 0.016 285.938); font-size: 12px; }
.rf-field input, .rf-field select, .rf-field textarea {
  width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid oklch(0.92 0.004 286.32);
  border-radius: 6px; background: oklch(0.995 0.002 90); outline: none;
}
.rf-field textarea { min-height: 180px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.rf-compact-textarea textarea { min-height: 84px; }
.rf-skip-language-controls { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.rf-skip-language-controls select { min-width: 0; }
.rf-skip-language-controls button { min-width: 72px; }
.rf-skip-language-list { overflow: hidden; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px; background: oklch(0.995 0.002 90); }
.rf-skip-language-item { display: grid; grid-template-columns: minmax(0, 1fr) max-content auto; align-items: center; gap: 10px; min-height: 48px; padding: 6px 8px 6px 10px; border-bottom: 1px solid oklch(0.92 0.004 286.32); }
.rf-skip-language-item:last-child { border-bottom: 0; }
.rf-skip-language-item > span { min-width: 0; overflow-wrap: anywhere; font-weight: 550; }
.rf-skip-language-item code { color: oklch(0.552 0.016 285.938); font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; }
.rf-skip-language-item button { min-height: 36px; padding: 6px 10px; }
.rf-skip-language-empty { margin: 0; padding: 12px 10px; color: oklch(0.552 0.016 285.938); font-size: 13px; }
.rf-field input[aria-invalid="true"] { border-color: oklch(0.64 0.2 27); }
.rf-color-validation[data-error="true"] { color: oklch(0.52 0.2 27); }
.rf-field input:focus, .rf-field select:focus, .rf-field textarea:focus,
.rf-nav-button:focus-visible, .rf-provider-item:focus-visible, .rf-primary-button:focus-visible, .rf-secondary-button:focus-visible {
  outline: 2px solid oklch(0.63 0.12 82.191); outline-offset: 2px;
}
.rf-message { flex: 1; margin: 0; color: oklch(0.46 0.12 150); font-size: 13px; }
.rf-message[data-error="true"] { color: oklch(0.52 0.2 27); }
.rf-primary-button, .rf-secondary-button {
  min-height: 40px; padding: 8px 14px; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px;
  background: oklch(0.995 0.002 90); font-weight: 600;
}
.rf-secondary-button[data-danger="true"] { color: oklch(0.52 0.2 27); }
.rf-primary-button { border-color: oklch(0.76 0.124 82.191); background: oklch(0.76 0.124 82.191); color: oklch(0.205 0.01 82.191); }
.rf-primary-button:hover { background: oklch(0.72 0.13 82.191); }
.rf-secondary-button:hover { background: oklch(0.967 0.001 286.375); }
.rf-provider-page, .rf-prompt-page { width: min(920px, 100%); margin: 0 auto; display: grid; gap: 16px; }
.rf-page-toolbar { display: flex; justify-content: flex-end; }
.rf-provider-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 20px; align-items: start; }
.rf-provider-list { display: grid; gap: 8px; }
.rf-provider-item {
  display: grid; gap: 2px; min-height: 58px; padding: 10px 12px; text-align: left;
  border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px; background: oklch(0.995 0.002 90);
}
.rf-provider-item:hover { background: oklch(0.967 0.001 286.375); }
.rf-provider-item[data-active="true"] { border-color: oklch(0.76 0.124 82.191); }
.rf-provider-item span { overflow-wrap: anywhere; font-weight: 600; }
.rf-provider-item small { color: oklch(0.552 0.016 285.938); }
.rf-provider-form { display: grid; gap: 16px; min-width: 0; padding: 20px; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 8px; background: oklch(0.995 0.002 90); }
.rf-provider-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 4px; }
.rf-provider-heading h2 { min-width: 0; margin: 0; overflow-wrap: anywhere; font-size: 18px; line-height: 1.3; }
.rf-provider-select { display: flex; flex: none; align-items: center; gap: 7px; font-size: 13px; }
.rf-provider-select input { width: 18px; height: 18px; accent-color: oklch(0.63 0.12 82.191); }
.rf-advanced-options { border-top: 1px solid oklch(0.92 0.004 286.32); }
.rf-advanced-options summary { padding: 14px 0 0; cursor: pointer; font-weight: 650; }
.rf-advanced-body { display: grid; gap: 16px; padding-top: 16px; }
.rf-inline-command { width: fit-content; min-height: 32px; margin-top: 4px; padding: 5px 9px; }
.rf-editor-actions { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; }
.rf-toggle-field { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
.rf-toggle-field input { width: 20px; height: 20px; margin: 1px 0 0; accent-color: oklch(0.63 0.12 82.191); }
.rf-toggle-field span { display: grid; gap: 3px; }
.rf-toggle-field strong { font-size: 14px; }
.rf-toggle-field small { color: oklch(0.552 0.016 285.938); }
.rf-prompt-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 20px; align-items: start; }
.rf-prompt-list { display: grid; gap: 8px; }
.rf-prompt-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; padding: 6px; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px; background: oklch(0.995 0.002 90); }
.rf-prompt-item[data-active="true"] { border-color: oklch(0.76 0.124 82.191); }
.rf-prompt-item > button:first-child { min-height: 36px; overflow-wrap: anywhere; text-align: left; border: 0; background: transparent; font-weight: 600; }
.rf-prompt-editor { display: grid; gap: 16px; min-width: 0; padding: 20px; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 8px; background: oklch(0.995 0.002 90); }
.rf-prompt-editor h2 { margin: 0; font-size: 18px; }
.rf-token-list { display: flex; flex-wrap: wrap; gap: 6px; }
.rf-token-list .rf-secondary-button { min-height: 32px; padding: 5px 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
.rf-token-reference { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 14px; align-items: start; }
.rf-token-reference code { padding: 2px 5px; border-radius: 4px; background: oklch(0.967 0.001 286.375); font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; }
.rf-token-reference span { color: oklch(0.47 0.006 285.885); }
.rf-prompt-guide { color: oklch(0.47 0.006 285.885); font-size: 13px; }
.rf-prompt-guide p { margin: 0 0 6px; }
.rf-data-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.rf-detection-status { min-height: 40px; display: flex; align-items: center; padding: 8px 10px; border-left: 3px solid oklch(0.76 0.124 82.191); background: oklch(0.985 0.003 90); font-weight: 600; }
.rf-detection-status[data-warning="true"] { color: oklch(0.45 0.13 55); border-left-color: oklch(0.68 0.14 70); background: oklch(0.97 0.035 80); }
.rf-shortcut-field { min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.rf-shortcut-field > div:first-child { display: grid; gap: 2px; }
.rf-shortcut-field > div:first-child span { color: oklch(0.552 0.016 285.938); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.rf-shortcut-controls { display: flex; align-items: center; gap: 10px; }
.rf-shortcut-controls input { width: 20px; height: 20px; accent-color: oklch(0.63 0.12 82.191); }
.rf-settings-disclosure { border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px; }
.rf-settings-disclosure summary { min-height: 44px; padding: 11px 12px; cursor: pointer; font-weight: 650; }
.rf-disclosure-body { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; padding: 4px 12px 14px; }
.rf-css-editor { min-height: 220px !important; }
.rf-css-editor-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.rf-css-validation { margin: 0; color: oklch(0.46 0.12 150); font-size: 12px; }
.rf-css-validation[data-error="true"] { color: oklch(0.52 0.2 27); }
.rf-style-preview { min-height: 112px; display: flex; align-items: center; padding: 18px; overflow: hidden; border: 1px solid oklch(0.92 0.004 286.32); border-radius: 6px; background: oklch(0.995 0.002 90); }
.rf-style-preview > span { max-width: 100%; }
@media (max-width: 760px) {
  .rf-settings-app { display: block; }
  .rf-sidebar {
    position: sticky; z-index: 2; width: 100%; height: auto; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 10px max(12px, env(safe-area-inset-left));
    border-right: 0; border-bottom: 1px solid oklch(0.92 0.004 286.32);
  }
  .rf-brand { padding: 0 4px 10px; font-size: 16px; }
  .rf-sidebar nav { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .rf-nav-button { min-width: 0; padding-inline: 4px; text-align: center; font-size: 12px; overflow-wrap: anywhere; }
  .rf-page { padding: 22px max(16px, env(safe-area-inset-right)) max(36px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  .rf-page-header { margin-bottom: 20px; }
  .rf-page-header h1 { font-size: 21px; }
  .rf-provider-layout, .rf-prompt-layout { grid-template-columns: minmax(0, 1fr); }
  .rf-provider-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rf-provider-form { padding: 16px; }
}
@media (max-width: 440px) {
  .rf-provider-list { grid-template-columns: minmax(0, 1fr); }
  .rf-provider-heading { align-items: flex-start; flex-direction: column; }
  .rf-page-header { align-items: flex-start; flex-direction: column; }
  .rf-page-header .rf-message { text-align: left; }
  .rf-editor-actions { align-items: stretch; flex-direction: column-reverse; }
  .rf-editor-actions button, .rf-primary-button { width: 100%; }
  .rf-provider-actions { flex-direction: column-reverse; }
  .rf-css-editor-actions { align-items: stretch; flex-direction: column; }
  .rf-disclosure-body { grid-template-columns: minmax(0, 1fr); }
  .rf-shortcut-field { align-items: flex-start; flex-direction: column; }
  .rf-token-reference { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .rf-token-reference span { margin-bottom: 6px; }
  .rf-skip-language-controls { grid-template-columns: minmax(0, 1fr) 72px; }
  .rf-skip-language-item { grid-template-columns: minmax(0, 1fr) auto; }
  .rf-skip-language-item code { grid-column: 1; }
  .rf-skip-language-item button { grid-column: 2; grid-row: 1 / span 2; }
}
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; } }
`
