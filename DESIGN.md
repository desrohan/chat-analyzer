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
- Family: **Outfit Variable** (bundled via @fontsource), one family carries everything.
- **Exception — "The Report" (AI narrative):** headings and the headline use **Newsreader Variable** (serif, optical sizing) for an editorial, literary feel; body stays Outfit. Serif is scoped to the report section via `.serif-display` and never leaks into the analytics UI. In the PDF, narrative pages use the built-in `times` serif with helvetica body.
- Numbers: `font-variant-numeric: tabular-nums` everywhere data appears.
- Scale (fixed rem): 11px labels / 12px secondary / 14px body / 16px card titles / 20px section heads / 28px stat values / 40px landing display.
- Tracking: negative on display (-0.02em), positive on 11px uppercase labels (+0.12em).

## Surfaces & Shape
- Radius rule (documented): cards 16px, buttons & inputs 10px, nav items & chips 8px, dropzone 20px.
- Cards only when elevation communicates hierarchy. Hairline `1px rgba(255,255,255,0.07)` borders, tinted shadows `rgba(5,5,10,0.5)`.
- No glassmorphism, no backdrop-blur on content, no gradient text, no mesh blobs. One subtle fixed grain layer at 3% opacity for texture.

## Motion
- 150–250ms, ease-out cubic-bezier(0.16, 1, 0.3, 1). Transform + opacity only.
- Motion conveys state: hover lift, press scale(0.98), parse progress, section reveal. No decorative loops.

## Components
- Buttons: pill vocabulary locked. Primary = iris fill, white text. Secondary = raised surface + hairline. Every state: hover, focus-visible ring, active press, disabled.
- Charts: zinc grid lines at 6% white, 11px ticks, categorical person colors, white-bg variants for PDF export.
- Empty states: composed, teaching, never blank boxes.
