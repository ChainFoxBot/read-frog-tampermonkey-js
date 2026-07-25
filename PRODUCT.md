# Product

## Register

product

## Users
People who install the Read Frog userscript in Tampermonkey on iOS or macOS Safari and need Read Frog page translation where the browser extension is unavailable. The migration serves the translation task only; it does not introduce new personas, workflows, or marketing surfaces.

## Product Purpose
Bring Read Frog's full-page immersive translation to Safari as a maintainable TypeScript userscript. Success means users can tap the floating Frog icon to translate dynamic webpages in bilingual or translation-only mode and tap again to restore them safely; use the Tampermonkey script menu to open settings; configure the target language, multiple Custom Provider instances or OpenRouter/OpenAI/DeepSeek/xAI/DeepL, page-language detection and skipping, translation range/style/performance/title/shortcuts, upstream-compatible prompts, and optional intelligent webpage context without the extension runtime.

## Brand Personality
Familiar, restrained, and reliable. The userscript should look like a compact continuation of Read Frog's current light interface, remain subordinate to host-page content, and communicate state through standard controls.

## Anti-references
Do not redesign Read Frog or turn the userscript into a dashboard, landing page, onboarding flow, decorative overlay, or card collection. Avoid gradients, glass effects, oversized text, theme switching, verbose feature explanations, and interaction patterns that require hover.

## Design Principles
1. Preserve Read Frog translation behavior and upstream prompt contracts before adding product surface.
2. Make the floating Frog icon a direct translation/restoration toggle without opening an intermediate panel.
3. Keep all configuration in a dedicated settings tab opened only from the Tampermonkey script menu, and autosave existing valid values.
4. Treat new Custom Provider, prompt, and custom CSS creation as explicit local draft transactions.
5. Keep advanced Provider and webpage performance controls progressively disclosed while language, behavior, filtering, and style remain directly reachable.
6. Isolate the floating control from host-page styles and keep settings out of the host-page document.
7. Bound webpage context and LLM language detection, share cancellation/rate limits, and fall back locally when AI work fails.
8. Prefer familiar Safari and Read Frog interaction patterns over novelty.

## Accessibility & Inclusion
Provide semantic controls, visible keyboard focus, labeled form fields and errors, 44 px minimum touch targets, safe-area-aware mobile layout, sufficient light-theme contrast, and reduced-motion behavior. The current settings UI is Simplified Chinese only.
