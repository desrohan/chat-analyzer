# DESIGN.md — Chat Analyzer design system

## Direction
Refined dark. Precise, quiet, data-first, in the family of Linear, Raycast and Vercel. Scene: someone reading their own messages at night on a laptop. The interface stays out of the way; the data and the person's own words carry the colour and the emotion.

## Structure
The dashboard is an app with four destinations, not one long page. Each page has one job.
- **Summary**: the chat at a glance. Cover (platform, date span, title, people, one plain summary sentence), then the Ask card (the headline feature: big input with rotating example questions, starter chips, and the live reading map), key numbers, "What stands out" findings, a way into Ask and the Report, then Compatibility.
- **Ask**: a chat screen. Thread in the main column, composer pinned to the bottom. The Gift finder and Trip planner are ordinary starter questions: in the empty state's list and as chips above the composer, never a separate tool panel. A rail shows reading status on large screens; phones get a slim progress card. Stays mounted when hidden so reading continues and the thread survives page switches.
- **Report**: the AI-written story, a calm reading page.
- **Stats**: every chart, one topic at a time (Activity, Replies & effort, Words & emoji, Mood) behind a sticky topic switcher.
- Every screen is a real route: `/`, `/chats`, `/chats/type`, `/summary`, `/ask`, `/report`, `/stats/:topic`, `/privacy`. Browser Back and the phone's back gesture always go to the previous screen. The session lives in memory only, so a refresh of an app route returns to `/`.
- App bar: new-analysis mark, chat menu (switch chat, New analysis, Export guide), page tabs, the time range (only on pages it affects), ⌘K, Export. On phones the tabs move to a bottom bar and the time range sits in the page header.
- Findings are doors: every finding card opens the Stats topic that explains it.

## Color
- Neutral near-blacks, no tint: page `#09090b`, surface `#111113`, raised `#18181b`, inset `#0d0d0f`.
- Text: primary `#fafafa`, secondary `#a1a1aa`, body-muted `#8b8b94`, faint `#71717a`, ghost `#52525b`.
- Hairlines `rgba(255,255,255,0.07–0.08)`; hover raises to `0.14`.
- Accent (single, locked): **iris** `#8b7cf5`, soft text variant `#c7bdfc`. Only for primary actions, focus, the reading state and key indicators. Under 10% of any screen.
- Semantic: success `#4ade80`, warning `#fbbf24`, danger `#f87171`.
- Person palette (data only): `#8b7cf5` `#e8b44f` `#4ec9a0` `#ec7fa8` `#56b8d6` `#ed8f5f`.
- **No gradients of any kind.** No glassmorphism, no blur, no glow, no texture overlays.

## Typography
- **Geist Variable** for the whole UI, **Geist Mono** available for code-like detail. One family, set tight.
- Page titles 32px / 600 / -0.035em (`.display`). Section titles 22px. Card titles 17px / 600 / -0.02em. Body 13–15px. Labels 12–12.5px sentence case.
- Numbers: semibold, tabular (`.tnum`), near-white. Never colour a big number; a person or status colour goes in a small dot beside its label.
- Headlines are upright and one colour. No italic or coloured accent words.
- **Exception, The Report**: the generated story keeps Newsreader (serif) for its headline, section titles and quotes, so it reads like an article. It never appears elsewhere. The PDF uses the built-in `times` serif for narrative pages.

## Surfaces & Shape
- Grouped panels, not floating cards: related tiles share one container split by 1px hairlines (`.panel-grid`).
- Clickable cards (`.finding`) look like panels and reveal an arrow on hover.
- Radius: panels and cards 16px, buttons and inputs 8–10px, chips full pill.
- Lists inside panels are divided rows (`.row-list`). Selectable options are `.select-tile` cells with an inset ring plus a radio or check.
- Shadows only on things that float: the composer, the command menu, the landing hero's Ask card.

## Motion
- 150–250ms for controls, 500–700ms for content arriving; ease-out cubic-bezier(0.16, 1, 0.3, 1). Transform and opacity only.
- Motion shows a change of state: sections fade up once as they scroll in, numbers count up once when first seen, the chat being read (the memory map), an answer being written. No decorative loops. The landing hero scene plays once and replays only on request.
- Every animation has a `prefers-reduced-motion` fallback that shows the final state.

## Signature pieces
- **Landing hero scene**: real demo messages arrive, become a heatmap and counted numbers, then an Ask answer floats in. Live data, never a screenshot.
- **Feature bento**: every tile shows a small real visual computed from the demo chat.
- **Findings**: plain sentences from computed numbers ("You start 57% of conversations"), each with a small visual.
- **Memory map**: reading starts as soon as the Summary loads (Ask runs in the background). While it reads the chat, each square is a stretch of time tinted by who talked most, lighting up as it is read.
- **Command menu (⌘K)**: go to any page or Stats topic, switch chats, export, or type a question for Ask.
- **Avatars**: an initial on a 15%-tint disc of the person's colour, overlapped in stacks.

## Asking while reading
- Questions are never blocked. Until reading finishes, answers use exact-word search and say so ("Keyword search only"). Once reading is done, those answers offer "Ask again with full search".

## App icon
- `public/icon.svg` (option B4: indigo squircle, white "you" bubble with three stat bars, amber "them" bubble, AI sparkle). PNG sizes come from `node scripts/render-icons.mjs`; the share card from `node scripts/capture-og.mjs`.
- The icon is a brand mark and the one place gradients are allowed. The UI itself stays gradient-free.

## Emoji
- Emoji appear as user data (names, messages, emoji stats) and in one place of UI: the chat-type picker, where they label the relationship types.

## Components
- Buttons: primary = iris fill, white text. Secondary = surface + hairline. Every state: hover, focus-visible ring, active press, disabled.
- Charts: grid lines at 6% white, 11px ticks, categorical person colours.
- Empty states: composed and teaching, never blank boxes.
