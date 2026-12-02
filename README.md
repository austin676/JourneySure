# JourneySure

**Deadline-first, risk-aware multi-modal commute planning for Pune and Mumbai.**

Enter where you need to be and by when. JourneySure constructs journeys across suburban rail, metro, buses, rides, and walking, calculates the probability of each option arriving before your hard deadline, ranks them, tracks the live trip on a time-distance diagram, and recommends fallback routes when a leg slips. It hands off to provider apps and never books or takes payment.

> Everything in the current prototype runs **100% client-side** in the browser—no backend, API keys, or runtime network calls required.

---

## The Problem

Traditional transit apps optimize for **average travel time**, not the probability of arriving **by a hard deadline**. In dense, multi-modal corridors like Pune and Mumbai:
- Two routes with the same "45-minute" ETA can have vastly different tail risks when tight rail-to-bus transfers or monsoon delays compound.
- When a train or metro line slips mid-trip, commuters have no pre-computed fallback options and must re-plan under stress.

## The Solution

JourneySure treats **the deadline as the datum**:
1. **Visible Arrival Risk:** All candidate plans share one horizontal time axis against a red deadline rule (`#D63027`), with arrival probability curves overhanging the rule so slack is immediately visible.
2. **Semantic Risk & Mode Encoding:** On-time probability maps to a consistent semantic scale (`>= 90%` green, `70–90%` amber, `< 70%` red), while transit modes (`RAIL`, `METRO`, `BUS`, `TAXI`/`AUTO`/`BIKE`, `WALK`) carry distinct colors and dash patterns across both the 3D/2D map and UI chrome.
3. **Live Monitoring & One-Click Fallbacks:** Follow your trip on a railway-style string-line (time-distance) diagram, inject disruptions mid-journey, watch live odds recalculate, and swap to a prepared backup route or single-leg alternative.
4. **Corridor Learning:** Recorded trips update a per-corridor moving average in `localStorage`, shifting future risk estimates automatically.
5. **Day & Night Blueprint Sheets:** Switch between warm drafting paper (`#F4F1EA`) and a navy-black blueprint **Night Sheet** (`#0E1A2B` with cyan linework) from the header or `Ctrl/Cmd+K`.

---

## Planned Gemini Integration

JourneySure's 10-layer deterministic engine (`src/engine/`) handles all timetable math, numerical convolution, and fallback scoring. Layering **Gemini** on top bridges unstructured human context with deterministic reliability:
- **Natural-Language Commute & Constraint Parsing:** Convert free-form requests (e.g., *"Reach Hinjawadi by 9:30 AM, avoid crowded buses if it's raining"*) into structured origin/destination, deadline, weather, and preference parameters.
- **Unstructured Transit Alert Ingestion:** Parse live operator advisories, service notices, and user-reported delays into structured disruption events (`src/engine/simulate.ts` / `providers.ts`) to re-score live odds.
- **Actionable Risk & Fallback Explanations:** Translate arrival distributions (`risk.ts`) and backup trade-offs (`fallback.ts`) into concise, plain-language commuter guidance.

---

## System Architecture

Every search and live trip flows through **10 decoupled layers**, inspectable live on the `/architecture` page (*"Run with my last search"*):

| Layer | Module | Responsibility & UI Surface |
|---|---|---|
| **1. User Interface** | `src/features/*` | Plan, Results, Live Journey, Insights, Trips, Architecture |
| **2. Application / API Layer** | `engine/validate.ts`, `engine/pipeline.ts` | Typed input validation, inline errors, end-to-end search pipeline |
| **3. Transport Provider Integration** | `engine/providers.ts` | Unified adapter interface for timings, fares, alerts, and app handoffs |
| **4. Journey Construction Engine** | `engine/construct.ts` | Time-dependent arrive-by multi-modal route search |
| **5. Risk & Decision Engine** | `engine/risk.ts` | Numerical convolution delay model, arrival distribution, score factors |
| **6. Decision Ranking Module** | `engine/rank.ts` | Pareto/duplicate filtering and preference-weighted scoring |
| **7. Fallback Intelligence Engine** | `engine/fallback.ts` | Pre-computed backup routes, mid-trip re-planning, single-leg swaps |
| **8. Real-Time Monitoring Layer** | `engine/simulate.ts` | Live trip clock, disruption injection, real-time odds recalculation |
| **9. Data & Learning Layer** | `engine/learn.ts`, `src/store/index.ts` | Per-corridor moving average persisted to `localStorage` |
| **10. Planner Insight Layer** | `engine/insights.ts` | Weekly reliability, sequential delay heatmap, corridor & mode metrics |

---

## Key Design & Engineering Decisions

See [DECISIONS.md](DECISIONS.md) for the full log. Highlights:
- **Numerical convolution over Monte Carlo:** `risk.ts` convolves leg delay distributions in 0.5-minute bins rather than random sampling, ensuring 100% repeatable results and exact per-factor impact attribution.
- **Arrive-by profile search:** `construct.ts` searches across 13+ profiles (varying walk/transfer penalties, ride modes, metro preference, and line exclusions) and steps departure times earlier until target odds are reached.
- **Provider adapter boundary:** All operator timings, fares, and deep-link handoffs sit behind `src/engine/providers.ts`, allowing live GTFS or operator feeds to replace local approximations without touching the planner.
- **Shared 3D/2D map view model:** One view model (`src/three/view.ts`) drives both the Three.js 3D city stage (`Scene.tsx`) and the 2D SVG fallback (`FlatMap.tsx`), with automatic fallback on narrow viewports or software/missing WebGL.
- **Zero-dependency deterministic engine:** `src/engine/` has zero React or browser dependencies and uses seeded PRNG (`rng.ts`) instead of `Math.random()`.

---

## Tech Stack

- **Core:** React 19, TypeScript, Vite 8, React Router 7
- **State & Search:** Zustand 5 (`localStorage` persistence), Fuse.js (`Ctrl/Cmd+K` command palette)
- **Visualization & 3D:** Three.js, `@react-three/fiber`, `@react-three/drei`, `d3-scale`, `d3-shape`
- **Styling & Motion:** Tailwind CSS v4 (custom drafting-paper & Night Sheet CSS theme tokens), Framer Motion, Lenis, Geist & Geist Mono
- **Testing & QA:** Vitest (engine & dive unit tests), Playwright (end-to-end acceptance & screenshot suite)

---

## Codebase Structure

```text
src/
├── data/            # Pune and Mumbai transit networks, stops, lines, and places
├── engine/          # Pure TypeScript planning & risk engine (no React)
│   ├── __tests__/   # Vitest unit tests
│   ├── construct.ts # Multi-modal arrive-by route search
│   ├── providers.ts # Provider adapter interface (timings, fares, alerts, handoffs)
│   ├── risk.ts      # Delay model, numerical convolution, factor attribution
│   ├── rank.ts      # Filtering and preference scoring
│   ├── fallback.ts  # Prepared backups, re-planning, single-leg swaps
│   ├── simulate.ts  # Trip clock, disruptions, live odds, monitoring
│   ├── learn.ts     # Per-corridor moving-average learning
│   ├── insights.ts  # Aggregates and seeded 72-day starting history
│   └── validate.ts  # Typed validation errors & pipeline runner
├── store/           # Zustand store slices, localStorage persistence, URL helpers
├── three/           # 3D Three.js stage, 2D SVG map, opening dive, shared view model
├── components/ui/   # Shared UI kit, mode tags, PlanCard, LegStrip, InsightChart, ArchitectureDiagram
└── features/        # Route pages: plan, results, journey, insights, trips, architecture, intro, palette
```

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm

### Run Locally
```bash
npm install
npm run dev        # Start Vite dev server at http://localhost:5173
```

### Test & Build
```bash
npm test           # Run Vitest unit tests (28 tests)
npm run typecheck  # TypeScript check (tsc --noEmit)
npm run build      # Typecheck + production build into dist/
npm run preview    # Preview production build at http://localhost:4173
```

### Browser Acceptance & Screenshots (Playwright)
Install Chromium once (`npx playwright install chromium`), then with the dev or preview server running:
```bash
npm run accept     # Run end-to-end acceptance checklist
npm run shots      # Capture screenshots of every page to /shots
```

### Deploying to Vercel
`vercel.json` is configured with SPA fallback rewrites (`/(.*)` -> `/index.html`) for `createBrowserRouter`. Import the repository in Vercel with Framework Preset **Vite**, Build Command `npm run build`, and Output Directory `dist`.

---

## 3-Minute Interactive Walkthrough

1. **Plan (`/plan`):** Starts on **Pune** by default (switch to **Mumbai** in the header). Pick a destination and arrival deadline, and scrub the time bar under the map to watch services fill up.
2. **Results (`/results`):** Compare candidate plans along one shared time axis against the red deadline rule. Switch ranking preferences and open **"Explain this score"** to inspect delay factors.
3. **Journey (`/journey`):** Start a plan, open the live trip, scrub forward, and inject a disruption (e.g., **Train delayed**) to watch live odds drop and accept a fallback route.
4. **Insights (`/insights`):** View the sequential delay heatmap, corridor reliability bars, mode filters, and fallback save rate.
5. **Architecture (`/architecture`):** Click **"Run with my last search"** to trace your query step-by-step through all 10 layers.

---

## About the Data

Place coordinates, line shapes, headways, speeds, fares, and delay patterns are local approximations created for this project—they are not live operator feeds. The initial 72-day trip history is deterministically seeded on first launch. All provider data sits behind `src/engine/providers.ts` so real feeds can be integrated cleanly.
