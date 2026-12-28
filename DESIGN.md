# DESIGN.md — Chat Analyzer design system

## Theme
Dark, committed once. Scene: someone reading their own messages at night, in a dim room, on a laptop. Dark reduces the feeling of surveillance and lets the data colors carry meaning.

## Color
- Strategy: **Restrained** for UI chrome. Tinted zinc neutrals + one accent ≤10%.
- **Full palette permission**: charts use a categorical person palette (data viz).
- Base: zinc tinted slightly cool. `#0b0b0f` page, `#121218` raised surface, `#17171f` inset.
- Accent (single, locked): **iris** `#8b7cf5`. Used only for primary actions, current selection, links, key indicators. Saturation kept moderate.
- Semantic: success `#4ade80`, warning `#fbbf24`, danger `#f87171`, all desaturated.
- Person palette (charts only): `#8b7cf5` `#e8b44f` `#4ec9a0` `#ec7fa8` `#56b8d6` `#ed8f5f`.
- Never `#000` or `#fff` pure; text is `#f2f2f5`, secondary `#a1a1ab`, faint `#63636e`.

## Typography
- Two families, two jobs. **Newsreader Variable** (serif, optical sizing) is the *voice*: page headlines, section titles, the chat cover title, big quotes, the Report. **Outfit Variable** is the *instrument*: every label, number, control and body paragraph.
- Display class: `.display` (Newsreader 500, -0.015em), always upright and one color. No italic or colored accent words in headlines: emphasis comes from what the page shows, not from type tricks. Italic is reserved for The Report's own narrative styling.
- Section titles are 28px display; page headlines 40 to 64px; the chat cover title 52px.
- Numbers stay Outfit, semibold, tabular, near-white. Never color a big number: a person or status color goes in a 6px dot beside its label.
- Card labels are sentence case, 12.5px, `#a1a1ab` (`.card-label`). Uppercase tracked labels are only for sidebar group names.
- The PDF keeps the built-in `times` serif for narrative pages with helvetica body.
- Numbers: `font-variant-numeric: tabular-nums` everywhere data appears.
- Scale (fixed rem): 11px labels / 12px secondary / 14px body / 16px card titles / 20px section heads / 28px stat values / 40px landing display.
- Tracking: negative on display (-0.02em), positive on 11px uppercase labels (+0.12em).

## Surfaces & Shape
- **Grouped panels, not floating cards.** Related tiles share one container split by 1px hairlines (`.panel-grid`: the gap is the hairline). A section is usually one or two panels, never a scatter of boxes.
- Radius: panels 16px, the final landing CTA 24px, buttons & inputs 10px, nav items & chips 8px. Chips that suggest a question are full pills (`.ask-chip`).
- Lists inside panels are divided rows (`.row-list`), not stacks of tinted pills.
- Selectable options are `.select-tile` cells inside a panel: selection is an iris inset ring plus a radio or check, never a thicker border.
- Hairline `1px rgba(255,255,255,0.07)` borders; deep tinted shadows only on things that float (the hero's Ask card, the command menu).
- **No gradients of any kind** (fills, text, borders, backgrounds), no glassmorphism, no backdrop-blur, no mesh blobs. One fixed grain layer at 3% opacity for texture.

## Motion
- 150–250ms for controls, 500–700ms for content arriving; ease-out cubic-bezier(0.16, 1, 0.3, 1). Transform + opacity only.
- Motion conveys state: content arriving (sections fade up once as they scroll in, `.reveal`), numbers counting up once when first seen (`CountUp`), the chat being read (the memory map), an answer being written. No decorative loops; anything that plays on load plays once and can be replayed on request (the landing hero scene).
- Every animation has a `prefers-reduced-motion` fallback that shows the final state.

## Signature pieces
- **Landing hero scene**: real demo messages arrive as bubbles, become a heatmap and counted numbers, then an Ask answer floats in. Built from live data, never a screenshot.
- **Feature bento**: every tile shows a small real visual computed from the demo chat.
- **Chat cover**: the dashboard opens like an article: platform and date span, serif title, avatars, one plain sentence summing the chat up, then the key numbers.
- **Command menu (⌘K)**: jump to any section, switch chats, export, or type a question for Ask.
- **Avatars**: an initial on a 15%-tint disc of the person's color, overlapped in stacks.

## Components
- Buttons: pill vocabulary locked. Primary = iris fill, white text. Secondary = raised surface + hairline. Every state: hover, focus-visible ring, active press, disabled.
- Charts: zinc grid lines at 6% white, 11px ticks, categorical person colors, white-bg variants for PDF export.
- Empty states: composed, teaching, never blank boxes.
