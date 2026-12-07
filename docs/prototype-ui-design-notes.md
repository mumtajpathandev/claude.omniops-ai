# Prototype design notes

Goal: usability is the differentiator. Every page opens with the answer, then the evidence, then the action.

## Principles
- **Answer first.** Each page headline is a sentence computed from the data ("2 decisions need you, 1 expires today").
- **Every number drills somewhere.** Stat tiles, bars and chart marks filter or navigate.
- **Never hide what is unknown.** Hatched fill and "Unknown" labels; unknown is never counted as healthy.
- **Disabled actions explain themselves.** A blocked button shows the reason, and the reason is also printed beside the action.
- **SAMPLE is always visible.** All data is invented.
- **Governance is visible, not buried.** Separation of duties, expiry and "what this does not do" appear in the dialog where the decision is made.

## Tokens
Ground `#eef1f0`, panel `#fff`, ink `#14171a`, accent `#1757ac`; status colors good/warn/serious/crit always with icon and text; series blue `#257de0`. Font: Instrument Sans with system fallback. Minimum text 13px. Sentence-case labels, no all-caps.

## Layout
Left navigation in five groups, a top bar (search, SAMPLE chip, decisions, demo user), page, and an optional right rail "Needs you" (open by default only on wide screens). Breakpoints 1380 / 1100 / 920 / 700 px. Tables become cards on mobile.

## Interaction
Command palette (Ctrl or Cmd K, or `/`), hash routing, dialogs and drawers with focus trap and Escape, keyboard-navigable charts, "View as table" on every chart, drag or Earlier/Later to arrange dashboard widgets, Undo on widget removal. Storage failures are tolerated.

## Deliberately avoided
Identical card grids for everything, color-only status, dual-axis charts, tracked all-caps labels, fake precision, and fake "AI confidence" without evidence.

## Known limits
No dark mode. Fonts load from Google Fonts (falls back offline). Sample data only. Not a production build.

## Build
`node prototype/build.js` inlines `src/*.js` and `src/styles.css` into `prototype/index.html`.
