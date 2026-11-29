# Repository Rules — English Study Hub

All UI, CSS, layout, and interactive component changes in this repository MUST comply with [UX_STANDARDS.md](./UX_STANDARDS.md).

## Non-Negotiable Acceptance Gates

### Desktop (`1440×900`)
- Keep minimalist high-whitespace layout; interactive pages use `aside: false` with centered content (`~720–820px`).
- Preserve full keyboard workflows:
  - `<VocabCard>`: `Space` flip, `ArrowLeft`/`ArrowRight` prev/next, `P`/`S` pronounce, `Enter` submit/advance in dictation.
  - `<TranslationDrill>`: side-by-side comparison on desktop, `Ctrl+Enter` / `Cmd+Enter` submit inside `<textarea>`.
  - `<BilingualSearch>`: `Alt+S` toggle modal, `Esc` close.

### Mobile / iPhone Safari (`390×844`)
- **Zero horizontal overflow**: `document.documentElement.scrollWidth <= window.innerWidth` on every route and expanded interactive state.
- **No iOS auto-zoom**: every `<input>`, `<textarea>`, and `<select>` MUST compute to `font-size >= 16px` on mobile (`max-width: 768px`), even inside `scoped` Vue components.
- **Viewport & safe area**: full-screen modals use `100vh` + `100dvh` with `env(safe-area-inset-top/bottom)`; sticky audio bars include `env(safe-area-inset-bottom)` and add sufficient document bottom padding so content is never covered.
- **Thumb-friendly touch targets**: high-frequency buttons and controls MUST be `>= 44×44px` on mobile with clear spacing (`>= 8px`).
- **iOS Safari runtime & network safety**:
  - Use `fetchJsonWithTimeout` (`AbortController` 10s timeout + `try/catch/finally` + retry UI) for all JSON fetches.
  - Never intercept `.json` requests with `res.clone()` in `docs/public/sw.js`.
  - Never use Safari-incompatible regexes (e.g., lookbehinds `(?<=)`/`(?<!)`) in client code; use `shallowRef` for large vocab/index lists.

## Build & Asset Constraints
- 100% pure static site on Cloudflare Pages: every file under `docs/public/` must stay `< 25 MB`.
- Before committing UI or content changes, verify in both `1440×900` and `390×844` viewports and pass `npm run docs:build` with zero SSR or TypeScript errors.
