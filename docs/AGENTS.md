# Repository Guidelines

## Project Structure & Module Organization
- `src/app`: App Router routes and layouts (`login`, `catalog`, `videos`, `course-catalog`, `meixueke`) plus `layout.tsx` and `globals.css`.
- `src/components`: Reusable UI (auth widgets, catalog links, video helpers).
- `src/lib`: Supabase client (`supabase.ts`), Tencent VOD helpers (`tencent.ts`), auth/session utilities, and service wrappers under `services/`.
- `src/types`: Shared types/interfaces.
- `public/`: Static assets and uploads.
- `doc/`: Tencent VOD/player notes; Python helpers (`test.py`, `test_upload.py`, `video_uploader.py`) and scripts (`run_test.sh`, `setup_test_env.sh`) live at repo root for VOD testing.

## Build, Test, and Development Commands
- `npm install` (Node 18+), then `npm run dev` at http://localhost:3000.
- `npm run build` for prod check; `npm run start` to preview the built app.
- `npm run lint` enforces Next.js + TypeScript ESLint rules; treat warnings as blockers.
- VOD pipeline check: `./run_test.sh` bootstraps `venv` and runs `test.py` after exporting `TENCENT_*` secrets.

## Coding Style & Naming Conventions
- TypeScript-first, strict mode; server components by default, add `'use client'` only when browser APIs/hooks are needed.
- App Router naming: `page.tsx`/`layout.tsx` inside route segments; components PascalCase, functions camelCase.
- Imports: prefer `@/` alias for anything under `src/`; keep local relative imports shallow.
- Styling: Tailwind v4 plus tokens in `globals.css`; reuse existing CSS variables before adding new colors/spacing.

## Testing Guidelines
- JS/TS unit tests are absent; at minimum run `npm run lint` and `npm run build` before PRs.
- New tests can live alongside code as `*.test.tsx`/`*.test.ts` until a runner is chosen.
- For Tencent VOD flows, use throwaway media and set `TENCENT_SECRET_ID`, `TENCENT_SECRET_KEY`, `TENCENT_REGION`, optional `TENCENT_PROCEDURE_NAME/SUB_APP_ID`; do not commit keys.

## Commit & Pull Request Guidelines
- Commit messages: short, imperative, scoped (e.g., `Add video upload helper`, `Fix catalog routing`); keep diffs focused.
- PRs: include a summary, commands run (`npm run lint`, `npm run build`, optional VOD test script), env/config changes, and UI screenshots/gifs for touched pages.
- Link related issues/docs (`doc/`), and note rollback considerations for production routes.

## Security & Configuration Tips
- Keep secrets in `.env.local` or your shell. Supabase needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`; `SUPABASE_SERVICE_ROLE_KEY` stays server-side.
- Tencent VOD client envs (`NEXT_PUBLIC_TENCENT_REGION`, `NEXT_PUBLIC_TENCENT_SUB_APP_ID`) are non-sensitive; signature generation and secret keys belong on the server (`src/lib/tencent.ts`).
- Remove placeholder secrets from local scripts before pushing; share new config samples in `doc/` or README instead of hardcoding.
