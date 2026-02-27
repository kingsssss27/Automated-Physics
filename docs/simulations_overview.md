# Simulations — Overview, Architecture, and How They Work

This document summarizes how the v1 / v2 / v3 simulation HTML files work, what libraries and helper scripts they use, and how to run/automate them. It also points to the metadata files in the repo that you can use for tooling.

## High level

- All simulations are single-page HTML files that render to an HTML5 <canvas> element at 1080×1920 (portrait). They use the Canvas 2D API and requestAnimationFrame for the render loop.
- No heavy external game engine is used; physics and behavior are implemented with small custom routines per-simulation (simple gravity, collisions, springs, particle emitters, etc.).
- Each version (v1, v2, v3) contains 15 related simulation files under `/simulations/v1`, `/simulations/v2`, `/simulations/v3`.
- There are small shared helper files at the repo root referenced from the simulations: `ambient.js`, `bg.js`, and (in many v2/v3 pages) `hud.js`. These provide background drawing, ambient audio context helper, HUD drawing, and hooks used by recorder tooling.
- Recording and automation hooks are intentionally exposed on `window` so the external recorder/playwright scripts can control and capture output consistently (see "Recorder hooks" below).

## Most-common technologies used

- Canvas 2D API (ctx.*) — primary drawing surface.
- requestAnimationFrame — game/render loop.
- Web Audio API — light audio synthesis (oscillators/gain envelopes) via a repo helper (`window.getAudioCtx()` wrappers found in `ambient.js`).
- Small DOM/CSS layout for fullscreen canvas and optional rotated mode (`body.rotated`).
- Minimal external dependency found in the repo: `anime.js` (used in at least v3 files for smooth timed animations). Most other code is plain vanilla JS.

Files referencing external libs:
- `simulations/v3/*` (some) include anime.js from CDN: `https://cdnjs.cloudflare.com/ajax/libs/animejs/3.2.1/anime.min.js`.
- The rest rely on local helpers only (`ambient.js`, `bg.js`, `hud.js`).

## Common file structure and runtime contract

Typical structure inside each HTML simulation file:

1. Head + minimal CSS to make the canvas fill 1080×1920 area.
2. `<canvas id="c"></canvas>` in the body.
3. `<script src="../ambient.js"></script>` and `<script src="../bg.js"></script>` (and sometimes `../hud.js`) for shared behavior.
4. Inline script that:
   - sets constants W=1080, H=1920, DPR = min(devicePixelRatio, 2)
   - gets canvas context and sets canvas.width/height and CSS width/height
   - defines simulation constants and state
   - defines `update()` and `render()` functions
   - starts the animation loop with `requestAnimationFrame(loop)`
   - optionally calls `window.HUD.init(...)` or `window.hudDraw` if HUD exists
   - optionally calls `window.initRecordingStudio(canvas)` to expose the canvas to the recorder helper

Because scripts expose controlled hooks, automation code can:
- Call `window.forceStopRecording()` from the page to end a recording (some simulations rely on an external recorder to do finalization).
- Call `window.signalSimComplete(message)` (present in some sims) to send a friendly message to the recorder.
- Use the provided `window.getAudioCtx()` to play short oscillators for collisions or events.
- Use `window.enforceMinSpeed(obj, min)` helper to keep simulated balls moving if the code expects a minimum speed (a helper many sims call).

## Recorder hooks and helpers (what the automation looks for)

The recorder scripts (`record_playwright.py`) interact with these pages using small `window.*` helpers. Key hooks and expectations seen in the codebase:

- `window.initRecordingStudio(canvas)` — called by a simulation to register the canvas with the repo's recording helper (this helper sets up media capture in the browser page so the Playwright record logic can trigger downloads).
- `window.forceStopRecording()` — simulations may expose this to stop their internal recording logic; the recorder also evaluates this to ensure a clean stop.
- `window.signalSimComplete(message)` — optional: signals the sim has reached a notable state (used for logging/console messages).
- `window.getAudioCtx()` — returns an object with an audio `ctx` and helpers to safely create/play oscillators and gain nodes (used for clanks/notes).
- `window.enforceMinSpeed(obj, min)` — keeps velocity above a threshold (used in physics sims where a floor speed is desired).
- `window.Backgrounds` and `window.Backgrounds.*` — shared background drawing utilities referenced from `bg.js`.
- `window.HUD` / `window.hudDraw` — optional HUD utilities (draw a banner or on-screen text; provided in `hud.js`).

If you add new simulations, implementing these hooks consistently will make automation and recording robust.

## Per-version differences (short)

- v1
  - Earliest style, often colorful/glowy canvas visuals.
  - Light use of audio oscillators for musical notes.
  - Design format: playful, soft-glow, particle trails.
  - Uses `ambient.js` and `bg.js` helpers.

- v2
  - More developed visuals and HUD; sometimes includes a hard stop at a configured `SIM_DURATION` (e.g., 60s) and stronger theme-specific rendering (e.g., brutalist chrome look).
  - `hud.js` is commonly included to support a drawing overlay and titles.
  - Slightly more polished background art and particle cracking effects.

- v3
  - The most recent set with some files importing `anime.js` for smooth timed animations.
  - Clean, often minimal or retro UI styles (pixel/flat look) and more variety in motion patterns (sine waves, orbital motion, algorithmic visuals).
  - Still uses the same canvas + helper pattern, so automation sees the same hooks.

## Where themes and metadata are stored

- I added `data/themes_by_version.json` that lists theme names and a short `design_format` description for each of the 15 files in v1/v2/v3. Use this file to populate UI labels or to tweak recording metadata.
- There are also `data/simulations_v1.json`, `data/simulations_v2.json`, `data/simulations_v3.json` (used by the `index.html` and by `record_playwright.py`) which list file paths and titles.

## How to run a simulation locally (manual)

1. Start a simple HTTP server from the project root (so the pages can load the helper scripts via relative paths):

```bash
# from project root
python -m http.server 8767
```

2. Open a simulation in a browser (Chrome/Chromium recommended), e.g.:

```
http://localhost:8767/simulations/v3/01_sync_pendulum_v3.html
```

3. If you want to record automatically, use the provided recorder:

```bash
# in the project venv
python record_playwright.py --version v3
```

The recorder will create an `exports/<version_tag>/` directory and write `.webm` files there.

## How automation records them (summary)

- `record_playwright.py` starts a local http server (if not already running), opens a headless browser via Playwright, navigates to each simulation URL, waits for the `#btn-record` button (or relies on `window.initRecordingStudio`) and triggers recording, then waits for a download to complete and moves the file into `exports/<version>/`.
- The scripts rely on the hooks above (`initRecordingStudio`, `forceStopRecording`, `signalSimComplete`) and on `accept_downloads=True` inside Playwright's browser context.

## Common pitfalls and troubleshooting

- If `exports/vX` appears instead of `exports/v3` it usually means the recorder could not determine which version you intended; run `python record_playwright.py --version v3` or choose the interactive prompt and enter `3` or `v3`.
- If the page does not produce a download, open the page manually and confirm the `#btn-record` exists and that `window.initRecordingStudio` has been called. Look for console messages such as `[Recorder]` or `[SimComplete]` (the recorder listens for those console logs).
- If audio is silent, ensure the `ambient.js` helper is loaded and that your browser allows autoplay or use the `--use-fake-ui-for-media-stream` flags the recorder uses for headless playback.

## Suggested improvements (small, low-risk)

- Ensure every simulation file calls `window.initRecordingStudio(canvas)` early (this standardizes recording initialization).
- Add a small `data/validate_simulations.py` script that verifies all referenced files in `data/*.json` and `data/themes_by_version.json` actually exist. This helps before running a long batch record.
- Add `--dry-run` to `record_playwright.py` so it prints discovered simulation files and computed `EXPORTS_DIR` and `STATUS_FILE` without launching Playwright.

## Appendix: quick mapping of helpers

- `ambient.js` — audio context helper and ambient background triggers.
- `bg.js` — shared background drawing functions (synthwave, etc.).
- `hud.js` — optional HUD helper for titles/labels.
- `themes_by_version.json` — (new) per-version theme labels and short design-format descriptions.

---

If you want, I can:
- Integrate `themes_by_version.json` into the `index.html` UI so the theme and `design_format` are visible for each card.
- Create `data/validate_simulations.py` to check for missing files and print a summary; I can then run it and report results.
- Add a `--dry-run` flag to `record_playwright.py` to show the planned run without launching the browser.

Which would you like next? (I can do one of these now.)