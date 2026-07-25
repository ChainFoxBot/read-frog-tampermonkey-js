# Read Frog Userscript

Read Frog full-page immersive translation for Tampermonkey on iOS and macOS Safari. This project is a GPL-3.0 derivative of [Read Frog](https://github.com/mengxi-ream/read-frog).

## Features

- Manual full-page translation with bilingual and translation-only display modes.
- Exact source-node restoration on stop or mode changes.
- Viewport-based sliding translation window capped at twice the visible source-text volume, with main-content prioritization, dynamic-page mutation tracking, and open Shadow Root traversal.
- All 479 upstream Read Frog built-in site compatibility rules, including YouTube-family webpage rules without subtitle translation.
- Multiple Custom Provider instances plus OpenRouter, OpenAI, DeepSeek, xAI, and official DeepL, including model presets/custom IDs, reasoning, temperature, provider options, custom headers, connection tests, and model discovery.
- OpenRouter and Custom Provider extra request-body JSON for reasoning depth and other provider options; core translation fields cannot be overridden.
- Basic local or independently configured LLM page-language detection with bounded retries and local fallback.
- Upstream webpage translation prompts, editable custom prompts, prompt JSON import/export, six webpage-context tokens, and optional intelligent summary generation.
- Defuddle-based page content extraction, bounded context, persistent summary caching, and graceful summary failure fallback.
- Request batching, rate limiting, retries, cancellation, paragraph deduplication, safe full-page background scheduling, and persistent translation cache.
- Draggable Read Frog floating icon that directly toggles translation/restoration, with viewport clamping, edge snapping, active-state feedback, and saved position.
- Eight translation-output presets, editable 6-digit Hex translation color with live preview, validated custom CSS, document-title translation, language skipping, editable shortcuts, performance controls, and cache maintenance.
- Visible 16 px blue translation loading indicators and sanitized common Markdown rendering for bold, italic, strikethrough, inline code, links, line breaks, quotes, and lists.
- Responsive five-section settings in a dedicated browser tab. Existing valid fields autosave; only new Custom Provider, custom prompt, and custom CSS drafts require explicit Save.

Not included: YouTube/subtitle translation, selection translation, input translation, TTS, authentication, cloud sync, Notebase, analytics, auto-translation, or user-authored site rules.

## Install

1. Open [`dist/read-frog-release.user.js`](dist/read-frog-release.user.js) from this repository. This is the ready-to-install release file; do not use other files under `dist`.
2. Let Tampermonkey open the userscript installer and confirm installation.
3. Open any HTTP(S) page, then use Tampermonkey's script menu command `打开 Read Frog 设置`.
4. Choose a target language and configure one provider in the dedicated settings tab:
   - OpenRouter: API Key, API Base URL, model, and optional extra request Body JSON.
   - Custom Provider: create with `新增 Custom Provider`; API Key is optional for local or unauthenticated OpenAI-compatible services.
   - OpenAI, DeepSeek, and xAI: API Key, API Base URL, and model.
   - DeepL: API Key (`:fx` keys automatically use the Free endpoint).
5. Optionally configure language detection, webpage range, output style, filters, shortcuts, performance, a custom prompt, and intelligent context awareness.
6. Tap the Read Frog icon to translate; tap it again to restore the page. On macOS, `Option+Shift+T` toggles translation and `Option+Shift+M` switches the display mode.

The userscript declares `@connect *` because provider endpoints are configurable. It sends no page text until translation is started manually. Non-local endpoints must use HTTPS; localhost may use HTTP.

## Settings Behavior

- Existing language, mode, provider, prompt selection, and context settings autosave after a valid change.
- A new Custom Provider is a local draft until `保存并添加`; deleting the draft has no persistent effect.
- Existing Custom Provider names update the provider list immediately and autosave.
- New or edited custom prompts use an explicit editor Save. Prompt selection and intelligent context awareness autosave.
- The translation color accepts complete `#RRGGBB` values, previews immediately, and autosaves only when valid; incomplete or invalid values never replace the persisted color.
- Custom CSS remains a local validated draft until `保存 CSS`; every selector must target a Read Frog translation node, and external `url()`/`@import` resources are rejected.
- Provider JSON, headers, Body, numeric settings, and imports are validated before persistence.
- If the detected page language is listed under additional skipped languages, translation is blocked; open settings from the Tampermonkey script menu to correct the filter.
- Prompt files use the upstream-compatible JSON array format and receive fresh internal IDs on import.
- The Data page exports a redacted configuration by default. A separate twice-confirmed backup can include plaintext API keys and custom request headers; never share that file.

## Development

The committed release file is generated from the source and build script in this repository:

```bash
pnpm install
pnpm check
pnpm build:watch
```

`pnpm check` runs TypeScript checking, ESLint, Vitest, and the production userscript build.

Browser smoke fixture:

```bash
python3 -m http.server 4173
# open http://127.0.0.1:4173/tests/fixtures/browser.html
```

## Compatibility

- iOS 17+ Safari with Tampermonkey.
- macOS 14+ Safari with Tampermonkey.
- The production bundle targets Safari 17.

## Known Boundaries

- The userscript runs in the top frame only (`@noframes`). Cross-origin iframe content is not translated.
- Only open Shadow Roots are accessible. Closed Shadow Roots cannot be traversed by webpage scripts.
- Built-in site rules are bundled read-only. User rule editing and per-rule enable/disable controls are intentionally omitted.
- Custom Provider uses non-streaming OpenAI-compatible `/chat/completions`. OpenRouter also uses the compatible AI SDK adapter with OpenRouter attribution headers. OpenAI, DeepSeek, and xAI use their upstream Read Frog AI SDK adapters; DeepL uses the official REST API.
- Settings open only through Tampermonkey's `打开 Read Frog 设置` script-menu command and render in a self-contained blank tab because Tampermonkey cannot install an extension-owned `options.html` page.
- API keys are stored in Tampermonkey script storage and are not synchronized with the Read Frog extension.
- Stored schema-v1 through schema-v3 settings migrate automatically to schema v4. Existing models, endpoints, API keys, rate/batch/preload values, mode, selected Provider, Custom Providers, prompts, and context settings are preserved; new fields receive safe defaults.
- Intelligent context awareness can send a bounded extract of the current page and an AI-generated summary to the selected LLM provider after manual translation starts. DeepL does not use LLM prompts or webpage context.

## License

GPL-3.0-only, matching the upstream Read Frog GPLv3 license. This repository is a modified userscript derivative; the corresponding source and build instructions for [`dist/read-frog-release.user.js`](dist/read-frog-release.user.js) are provided in the same repository.

See [LICENSE](LICENSE), [NOTICE](NOTICE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).
