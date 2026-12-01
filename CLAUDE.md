# JourneySure: working notes

Multi-modal, deadline-first commute planner for Mumbai and Pune. Everything runs in the browser:
no backend, no API keys, no runtime network calls, no external images.
Re-read this file before each milestone.

## Commands
- `npm install`
- `npm run dev`: dev server on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit`
- `npm test`: engine unit tests (vitest)
- `npm run build`: typecheck + production build
- `npm run shots`: Playwright screenshots into `/shots` (dev server must be running)
- `npm run accept`: Playwright acceptance run (dev server must be running)

## Signature idea
**The deadline is the datum.** Plans are drawn on one shared time axis against a red deadline rule. The
arrival distribution overhangs that rule, so slack is something you see, not something you read. The
Journey page carries the same idea as a string-line (time-distance) diagram: planned in grey, actual in black.
Reference site gives only a feel (drawing-sheet, mono coordinates, scrubber). Never copy its layout, its
dark hero, its orange/teal palette, or its stat-card grid.

## Opening dive
Plays on every load. `features/intro/Intro.tsx` owns timing and readouts; `three/DiveScene.tsx` flies the main canvas;
`three/dive.ts` is the path; `FlatDive.tsx` is the 2D version. `diveState` and `diveTiming` must stay free of three.js.
Browser scripts turn it off with `localStorage['journeysure.opening'] = 'off'`.

## Design rules (section 3 of the brief)
- White #FFFFFF, faint hairline grid (1px black at 6-8%). Strong 1px black rules divide sections.
- Ink #0E1317, secondary #5B6670. The 3D stage may use a dark #131C23 panel.
- One red, #D6342C, sparingly: now-dot, active route, primary button, one accent per screen. No large fills.
- Mode colours are muted: thin strokes and small tags only, always paired with a text code.
- Geist for UI, Geist Mono for times, fares, coordinates, IDs. Both bundled. Tabular numerals everywhere.
- Radius 0-2px, 1px borders, no shadows, glass, gradients, emoji, icon-in-circle grids or stock art.
- Title block on the map ("Sheet BOM-01 / Scale 1:n / Datum"), live cursor coordinates, crosshair edge ticks.
- Asymmetric layouts, specific numbers, 8px spacing, plain microcopy, no marketing filler.
- Motion: Lenis, damped easing, nothing snaps, 60fps target, honour prefers-reduced-motion.
- Focus ring: 2px black outline plus a small red offset. WCAG AA contrast. 1440px is the primary width.
- The words mock / sample / demo / placeholder / lorem never appear in the UI.
- No claim of a named operator feed or partnership in UI copy. Say "timetable", "estimate", "reported".

## Architecture-to-UI map (section 6; every row must stay visible)
| Layer | Code | Where it shows |
|---|---|---|
| User Interface | `src/features/*` | all pages |
| Application / API Layer | `engine/validate.ts`, `engine/pipeline.ts` | inline validation errors |
| Journey Construction Engine | `engine/construct.ts` | plan list and legs |
| Transport Provider Integration Layer | `engine/providers.ts` | leg data, fares, timings, handoff sheet |
| Risk & Decision Engine | `engine/risk.ts` | on-time probability, "Explain this score" |
| Decision Ranking Module | `engine/rank.ts` | preference order, "Filtered out" |
| Fallback Intelligence Engine | `engine/fallback.ts` | backups on plans, disruption options |
| Real-Time Monitoring Layer | `engine/simulate.ts` | Journey page, delay detection |
| Data & Learning Layer | `engine/learn.ts`, `store` | learning note, shifting risk values |
| Planner Insight Layer | `engine/insights.ts` | Insights page |

## Structure
`src/data` networks and gazetteers; `src/engine` pure logic (no React); `src/store` one zustand store, slices
city/search/plans/journey/clock/trips; `src/components/ui` shared pieces; `src/three` 3D scene;
`src/features/*` pages. Engine time is minutes after midnight IST (float). Everything in the engine is deterministic:
seed randomness from ids and dates, never `Math.random`.
