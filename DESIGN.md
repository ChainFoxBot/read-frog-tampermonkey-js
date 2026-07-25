# Design System

## Overview
Read Frog userscript uses a light-only, restrained product interface adapted from the existing Read Frog extension. Floating controls live in a Shadow Root so host styles cannot alter them. Settings render in a dedicated blank browser tab with a self-contained stylesheet.

## Theme
Light only. The control surface is a subtly warm near-white tool layer that remains readable over arbitrary webpages. No theme switch and no host-page theme inheritance.

## Colors
- Background: `oklch(0.992 0.002 90)`
- Surface: `oklch(0.985 0.003 90)`
- Foreground: `oklch(0.141 0.005 285.823)`
- Secondary foreground: `oklch(0.47 0.006 285.885)`
- Muted foreground: `oklch(0.552 0.016 285.938)`
- Border/input: `oklch(0.92 0.004 286.32)`
- Accent/brand: `oklch(0.76 0.124 82.191)`
- Accent foreground: `oklch(0.205 0.01 82.191)`
- Destructive: `oklch(0.577 0.245 27.325)`
- Success: `oklch(0.63 0.17 150)`
- Focus ring: `oklch(0.63 0.12 82.191)`

Use brand color only for primary actions, active selections, progress, and focus. Inactive controls use neutral surfaces.

## Typography
Use `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Source Han Sans SC", "Noto Sans SC", sans-serif`. UI labels use fixed 13-14 px sizes, section headings 16-18 px, and page headings 24 px or less. Use normal letter spacing and 1.4-1.5 line height.

## Shape And Elevation
- Inputs and buttons: 6 px radius.
- Floating brand button: circular/edge pill geometry inherited from Read Frog.
- Editor surfaces: 8 px radius.
- Floating shadow: `0 8px 40px rgb(0 0 0 / 0.08), 0 0 1px rgb(0 0 0 / 0.08)`.
- Use borders and spacing for sections; do not nest decorative cards.

## Components

### Floating Control
A 44 px edge-attached brand button, initially on the right at 66vh. Tap directly starts page translation; tap again restores the page. It never opens an intermediate panel. Drag starts after 6 px movement or a 350 ms long press, remains viewport-clamped, snaps to the nearest horizontal edge on release, and persists the normalized vertical position. Active translation uses a small success status marker. Configuration is intentionally absent from the floating control.

### Settings
Open settings only from Tampermonkey's `打开 Read Frog 设置` script-menu command, in a dedicated browser tab following the upstream options-page information architecture. Navigation has five sections: General, Translation Providers, Webpage Translation, Prompts, and Data. On desktop, use a 220 px navigation sidebar and place the provider/prompt list beside its editor. Below 760 px, use sticky top navigation and stack list/editor content. Existing valid settings autosave; new Custom Provider, prompt, and custom CSS editors expose explicit draft actions.

### Provider Editor
The Provider list shows name and provider type. Existing name edits update the list immediately. `新增 Custom Provider` opens a local-only draft that is absent from the list until saved. Common fields stay visible; reasoning, temperature, provider options, headers, and extra Body are grouped under collapsed advanced options. Connection testing and model discovery are explicit actions. API keys remain masked and are never rendered outside their field.

### Webpage Translation
Behavior, range, title translation, two shortcuts, target/additional language skipping, and output style are directly visible. Eight preset styles, a validated 6-digit Hex translation color, and custom CSS use a real translated-node preview with selectable language and LTR/RTL direction. Valid Hex colors autosave; incomplete values remain local. Custom CSS is limited to 8 KB, validated before explicit Save, and injected only into Read Frog translation nodes. Performance and filtering values remain collapsed by default; cache clearing requires confirmation.

### Prompt Editor
Show the upstream default System/User prompts read-only. Custom prompts have name, System Prompt, User Prompt, six token insertion controls, and explicit Save/Delete actions. All six token descriptions plus System/User roles and context fallback are directly visible on mobile. Import and export operate on prompt JSON independently from full configuration import/export. The intelligent context switch autosaves.

### Form Controls
Use native select/input/file/checkbox behavior with consistent sizing. API keys are masked. Provider-specific fields appear conditionally without changing the desktop editor width. Errors are shown near the page heading and remain until the next render or valid action.

### Translation Content
Bilingual translations use the configured text color and spacing inherited from the source layout. Common Provider-returned Markdown renders as sanitized bold, italic, strikethrough, inline code, links, line breaks, quotes, and lists; arbitrary HTML still passes through the translated-HTML allowlist. Viewport and preload-range paragraphs receive priority, while up to four bounded background workers complete the remaining page through the existing batch/rate queue. Loading indicators are visible 16 px blue rings; reduced motion uses a static ring. Errors provide a compact retry button adjacent to the affected translation unit.

## Layout
Respect `env(safe-area-inset-*)`. Maintain 44 px floating touch targets and prevent controls or labels from overflowing at 320 px viewport width. The settings document scrolls normally; navigation remains sticky while provider and prompt forms use stable responsive columns.

## Motion
Use 150-200 ms opacity/transform transitions with ease-out-quart. Motion communicates control expansion, dragging, or state change only. Respect `prefers-reduced-motion`; avoid decorative or continuous control animation.

## Iconography
Use familiar line icons for translate, stop, display mode, settings, close, import, export, delete, and retry. Reuse the Read Frog logo for the main floating control. Every unfamiliar icon has an accessible label and desktop tooltip.
