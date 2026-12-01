# JourneySure

Deadline-first commute planning for Mumbai and Pune. Enter where you need to be and by when. JourneySure builds
journeys across trains, metro, buses, rides and walking, works out the odds of each arriving on time, ranks them,
follows the trip, and offers another route when something slips. It hands off to provider apps and never books or
takes payment.

Everything runs in the browser: no backend, API keys, or network calls at runtime.

## Run it
```
npm install
npm run dev        # http://localhost:5173
npm test           # engine unit tests
npm run build      # typecheck + production build
npm run preview    # serve the build on http://localhost:4173
```
Browser checks need `npx playwright install chromium` once. With the dev server running:
```
npm run accept     # walks the acceptance checklist
npm run shots      # screenshots of every page, saved to /shots
```
Set `BASE` to test another address, for example `BASE=http://localhost:4173 npm run accept`
(PowerShell: `$env:BASE='http://localhost:4173'; npm run accept`).

## Three-minute walkthrough
1. **Plan:** Mumbai, Andheri to CSMT, arrive by 09:30. Drag the time scale under the map to see services fill up.
2. **Results:** every plan shares one time axis. The red rule is the deadline. Each curve shows when you are likely
   to arrive, so slack is the gap between the two. Change the preference, then open "Explain this score".
3. **Journey:** choose **WR Fast + Taxi**, then Start journey and Begin live journey. Scrub to about 08:51 while on
   the train, and inject **Train delayed**. Staying drops below 1%. Switching to **M3** is about 99%. Accept it and
   watch the route, legs and odds change. Scrub to the end to see the summary and what was learned.
4. **Insights:** the trip is already counted. Search again and the score for that corridor has moved.
5. **Architecture:** "Run with my last search" sends that search through all ten parts and shows their real output.

Odds shift a little as trips are recorded. Clear site data to start again.

The opening flight plays on every page load. Skip it with the button or Esc. To replay it or turn it off, press
Ctrl/Cmd+K and type "opening".

## About the data
Place coordinates, line shapes, headways, speeds, fares and delay patterns are approximations written for this
project. They are not operator feeds. The past trips present on first launch are generated. Providers sit behind one
adapter interface (`src/engine/providers.ts`), so real feeds can replace the local data without changing the planner.
Confirm feed access, fares and usage terms with each operator before real use. See `DECISIONS.md`.

## Structure
```
src/data         city networks and places
src/engine       planning logic, no React (tests in __tests__)
  construct      time-dependent route search and candidate building
  providers      one adapter per provider: timings, fares, alerts, app links
  risk           delay model, arrival distribution, explanations
  rank           filtering and preference scoring
  fallback       prepared backups, re-planning, single-leg swaps
  simulate       trip clock, disruptions, live odds, monitoring
  learn          per-corridor moving average
  insights       aggregates; history generates the starting trips
  validate       typed input errors; pipeline runs a whole search
src/store        one zustand store with slices, saved to localStorage; URL helpers
src/three        map stage: 3D scene, 2D sheet, shared camera and view model
src/components   shared UI
src/features     pages
```
