# Decisions

## Product and data
- **No live operator data.** The brief rules out network calls, so timings, fares and delays come from local,
  approximate data. UI copy says "timetable" and "estimate" and never claims an operator feed or partnership. The one
  exception is the diagram label "live timings and fares", which the brief specifies. The README explains the data.
- **Generated history.** 72 days of trips are generated on first launch, so Trips and Insights start with content.
  They come from the same plans and delay model, seeded by date.
- **8-14 stops per line.** Long routes are split into services that really overlap (such as WR Slow and WR Slow N),
  or use principal stops (M2A, M3, Aqua). Splitting M3 would have added a change that doesn't exist. Services that skip
  stops still follow the full track, so their distance and shape are right.
- **Bus routes** use plausible numbers and corridors. Check them against BEST and PMPML before real use.
- **Mumbai also has a "Road congestion" factor.** Without it, a taxi's odds in dry weather had no explanation. Every
  plan also has "Your corridor history", so learning is visible.
- **Weather** follows the season (wet June to September). "Plan for" overrides it, so rain can be tested any month.
- **No deadline date** means the next time that clock time comes round. Shared links always carry the date.

## Engine
- **Arrive-by search:** each profile searches forward and leaves earlier until it reaches its target odds or the
  departure window opens. Nine profiles, one per ride type and one favouring metro give 13; two more ban the most-used
  lines. The latest feasible start is added when it falls below the 60% floor.
- **Queue order is generalised cost, with real clock time on each label.** This is the usual way to make penalties
  work, but a cost-optimal path isn't guaranteed to be the fastest one.
- **Risk uses numerical convolution** in half-minute bins, not random trials, so results are repeatable. Missed
  connections are resolved bin by bin. A factor's impact is the change in odds when the plan is scored without it.
  Factors overlap, so they don't add up.
- **Filtering** also drops plans that another beats on every measure, and plans on the same lines that differ only at
  the ends, as long as enough choice remains.
- **Backups that can't make the deadline** still appear but are labelled "late".
- **Disruption options use the same estimate as the live view,** so accepting one doesn't change its odds. Red marks
  the option with the best odds. If that is staying, "Stay" is red. Low odds are shown as they are.
- **A train held between stops** waits at its next call, which is where the traveller can get off.
- **The trip clock pauses** while a decision is open, so the options can't go out of date.
- **Learning** is a moving average with 25% weight on the newest trip. Its influence grows with trip count, up to 80%.
- **Repeatable trips:** day-to-day variation is seeded by plan, date and number of trips recorded.

## Interface
- **The deadline is the datum:** one shared time axis, a red rule, and arrival curves. The Journey page uses a
  string-line chart, as railway timetables do. The reference site shaped only the mood, not the layout or palette.
- **Mode colours** were checked for colour-blind separation. Six hues failed, so there are four hue families. Taxi,
  auto and bike taxi share one and differ by dash pattern and text code, as does everything else.
- **Opening dive:** plays on every page load, replacing the brief's "remembered after first view" at the user's
  request. It doesn't replay between pages. It lasts about 8 seconds and can be skipped with the button or Esc. It uses
  the main map's canvas, so nothing is loaded twice. Small screens, the 2D map and devices without WebGL get a 2D
  version. Reduced motion skips it. If the 3D city hasn't loaded within 7 seconds, the page opens anyway. The command
  palette can replay it or turn it off. Measured at 60 fps full screen on the same Intel GPU.
- **Stage stays white.** The optional dark panel wasn't used.
- **Map:** one model feeds both the 3D scene and the 2D sheet. A 3D/2D switch is also offered on desktop. Drag pans,
  Shift-drag rotates, and the wheel zooms on the Journey page. Elsewhere the wheel needs Ctrl, so pages still scroll.
- **Breakpoint:** layouts below 900px use the 2D map and bottom navigation. Wide diagrams scroll sideways.
- **"Inject disruption" and clock speeds** are visible because the brief asks for them. 1x is real time.
- **"Open in app" is visual only.** It confirms where booking continues and opens nothing.

## Tooling
- Runtime packages are the ones listed in the brief, plus Geist and Geist Mono so fonts are bundled. Vitest,
  Playwright, types and build plugins are development only. The history in git has fewer commits than milestones
  because M3-M5 share the map stage and were built together, with screenshots reviewed afterwards.
- Screenshots use software WebGL. Frame rate was measured separately on an integrated Intel GPU at 1440x900:
  60 fps on Plan and Results. The Journey page and other devices weren't measured.
- **Known console warning:** three.js reports that `THREE.Clock` is deprecated. The call is inside
  `@react-three/fiber`, so it needs an upstream update. There are no console errors.
- drei's `Html` logged a React error when unmounting, so map labels are plain elements placed by the scene.
