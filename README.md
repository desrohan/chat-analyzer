# Chat Analyzer

Privacy-first, client-side web app that turns Instagram and WhatsApp exports into 50+ relationship analytics — plus an optional AI-written narrative report ("The Report").

## Develop

```bash
npm install
npm run dev        # Vite dev server on :3000
npm run build      # type-check + production build
npm run lint
```

## The AI narrative report

Most of the app is 100% client-side. The single exception is **The Report**: on explicit user consent, the browser sends computed metrics + sampled message excerpts (never the full chat) to `POST /api/report`, a serverless function (`api/report.ts`) that holds the LLM provider key, calls the model, validates the JSON with zod, and returns it. Nothing is stored or logged server-side.

### Setup

- Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (optionally `GEMINI_MODEL`, default `gemini-2.5-flash`). In production, set the same names in your Vercel project environment.
- Deploy on Vercel with this directory as the project root — `api/report.ts` is picked up automatically.
- Local dev: plain `npm run dev` is enough — `vite.config.ts` mounts `api/report.ts` into the dev server and loads `.env` for it (`vercel dev` also works if you prefer).
- Without a key configured, the endpoint returns 503 and the app hides the feature; everything else works fully offline.

## Stack

React 19 + Vite + Tailwind, shadcn/ui, recharts, jsPDF. Fonts: Outfit Variable (UI) + Newsreader Variable (narrative display). See `DESIGN.md` for the design system and `../PRD.md` / `../PLAN-llm-narrative-report.md` for product docs.
