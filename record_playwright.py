"""
record_playwright.py - Automated Physics - Playwright Recorder (Final)

Recording strategy (zero lag, perfect audio sync):
  1. DPR forced to 1 via init-script -> canvas stays at 1080x1920 (not 2160x3840)
     This reduces encoding work by 4x and eliminates the startup lag.
  2. Page loads WITHOUT ?record=true -> simulation warms up freely for 3 seconds.
  3. Audio pre-started 1.5 s before recording so the 1s fade-in completes
     before the MediaRecorder's first frame - no audible "silence at start".
  4. Recording triggered via #btn-record click for exactly 60 seconds.
  5. forceStopRecording() fires -> onstop -> blob -> a.click() -> download captured.
  6. File saved to exports/v1.2/ and status.v1.2.json updated.

Requirements  (.venv):
    pip install playwright
    playwright install chromium        <- first time only
"""

import asyncio
import datetime
import http.server
import json
import os
import signal
import socketserver
import threading
import sys
import codecs
import argparse
import re
from pathlib import Path

# Force UTF-8 encoding for Windows terminals
if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
        sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')
    except Exception:
        pass

# async_playwright will be imported lazily inside main_async()

# ------------------------------------------------------------------------------
#  CONFIG
# ------------------------------------------------------------------------------
PROJECT_DIR  = Path(__file__).parent.resolve()
SERVER_PORT  = 8767          # separate port to avoid conflicts
BASE_URL     = f"http://localhost:{SERVER_PORT}"
REC_DURATION = 30            # seconds per video
WARMUP_SECS  = 3             # simulation warmup
AUDIO_PRE    = 1.5           # audio pre-warm (covers fade-in)
DL_TIMEOUT   = 300_000       # 5-min timeout

# Command-line overrides: --sim-file, --exports-dir, --status-file
parser = argparse.ArgumentParser(add_help=False)
parser.add_argument('--sim-file', default=None, help='Path to simulations JSON (data/simulations_vX.json)')
parser.add_argument('--version', default=None, choices=['v1', 'v2', 'v3', 'all'], help='Choose simulation version (v1/v2/v3) or all')
parser.add_argument('--exports-dir', default=None, help='Override exports directory (path)')
parser.add_argument('--status-file', default=None, help='Override status JSON file (path)')
args, _unknown = parser.parse_known_args()

# Find available simulation JSON files
data_dir = PROJECT_DIR / 'data'
available = sorted(data_dir.glob('simulations_v*.json')) if data_dir.exists() else []
SELECTED_VERSION = None

def _choose_sim_files():
    global SELECTED_VERSION
    # Priority: explicit --sim-file, then --version, then interactive choice (if multiple available)
    if args.sim_file:
        return [Path(args.sim_file)]
    if args.version and args.version != 'all':
        candidate = data_dir / f'simulations_{args.version}.json'
        return [candidate] if candidate.exists() else []
    if args.version == 'all':
        return available

    # No explicit choice: if only one available, return it; if multiple and interactive, ask user
    if len(available) == 1:
        return [available[0]]
    if len(available) > 1 and sys.stdin.isatty():
        print('Available simulation files:')
        for i, p in enumerate(available, start=1):
            print(f"  {i}. {p.name}")
        print("  a. all versions")
        choice = input('Select version to run (number or a): ').strip()
        if choice.lower() == 'a':
            return available
        try:
            idx = int(choice) - 1
            if 0 <= idx < len(available):
                return [available[idx]]
        except Exception:
            pass

    # fallback: prefer v3, then v2, then v1 if present
    for v in ('v3', 'v2', 'v1'):
        f = data_dir / f'simulations_{v}.json'
        if f.exists():
            return [f]

    # If no JSON files are present and we're interactive, ask user which version to record
    if sys.stdin.isatty():
        raw = input('No simulation JSON files found. Which version would you like to record? (v1/v2/v3/all/none): ').strip().lower()
        # normalize common inputs: allow '1','2','3', 'v1','v2','v3', 'a' or 'all'
        choice = raw
        if choice in ('1', '2', '3'):
            choice = 'v' + choice
        if choice.startswith('v') and choice[1:].isdigit():
            # accept v1, v2, v3
            if choice in ('v1', 'v2', 'v3'):
                SELECTED_VERSION = choice
                return []
        if choice in ('a', 'all'):
            SELECTED_VERSION = 'all'
            return []
        # 'none' or other -> fall through to empty
    return []

SIM_FILES = _choose_sim_files()

# When JSON metadata is not present we may allow scanning the simulations/<version>/ folder


def build_simulations_from_dir(version: str):
    """Scan simulations/<version>/ for html files and build SIMULATIONS entries.
    Returns list of dicts {num, file, title} or [] if none found.
    """
    sims_dir = PROJECT_DIR / 'simulations' / version
    if not sims_dir.exists() or not sims_dir.is_dir():
        return []
    entries = []
    for p in sorted(sims_dir.glob('*.html')):
        name = p.name
        # try to extract a leading number (01, 1, etc.)
        m = re.match(r'^(\d{1,2})[_\- ]?(.*)\.html$', name)
        if m:
            num = m.group(1).zfill(2)
            rest = m.group(2)
        else:
            # fallback: use index-based numbering
            num = None
            rest = name.replace('.html', '')

        # turn filename fragment into a readable title
        title = re.sub(r'_v\d+$', '', rest)  # strip trailing _v2/_v3 if present
        title = title.replace('_', ' ').strip()
        if not title:
            title = name

        if not num:
            # assign number by current length + 1
            num = str(len(entries) + 1).zfill(2)

        entries.append({ 'num': num, 'file': str(Path('simulations') / version / p.name), 'title': title })
    return entries


def _extract_version_from_simfile(p: Path) -> str:
    name = p.stem  # e.g. 'simulations_v3'
    m = re.search(r'v[0-9]+(?:\.[0-9]+)?', name)
    return m.group(0) if m else 'vX'


def load_simulations_from_json(p: Path):
    """Return list of dicts: {num, file, title} from the JSON file."""
    if not p or not p.exists():
        return None
    with open(p, 'r', encoding='utf-8') as f:
        data = json.load(f)
    sims = []
    for entry in data:
        num = entry.get('id') or (str(entry.get('number')).zfill(2) if entry.get('number') is not None else None)
        # prefer explicit path, then filename, then filename from 'filename'
        file = entry.get('path') or entry.get('file') or entry.get('filename') or ''
        # title preference order
        title = entry.get('title') or entry.get('readme_title') or entry.get('filename_title') or entry.get('filename')
        if num and file:
            sims.append({ 'num': num, 'file': file, 'title': title or file })
    return sims


def validate_simulation_paths():
    """Return list of (num, file) tuples that are missing on disk."""
    missing = []
    for s in SIMULATIONS:
        try:
            fp = PROJECT_DIR / s.get('file', '')
            if not fp.exists():
                missing.append((s.get('num'), s.get('file')))
        except Exception:
            missing.append((s.get('num'), s.get('file')))
    return missing


# Load SIMULATIONS from chosen JSON files (SIM_FILES) if available, otherwise fallback to built-in list below
loaded = []
for sf in SIM_FILES:
    try:
        loaded.extend(load_simulations_from_json(sf) or [])
    except Exception:
        pass

# If we didn't load JSON metadata but the user selected a version interactively or via --version,
# try to build SIMULATIONS from the simulations/<version>/ directory.
built = []
if not loaded:
    # prefer explicit args.version first
    chosen = None
    if args.version and args.version != 'all':
        chosen = args.version
    elif 'SELECTED_VERSION' in globals() and SELECTED_VERSION:
        chosen = SELECTED_VERSION

    if chosen:
        if chosen == 'all':
            # build from all subfolders v1/v2/v3 if present
            for v in ('v1', 'v2', 'v3'):
                built.extend(build_simulations_from_dir(v) or [])
        else:
            built = build_simulations_from_dir(chosen) or []

SIMULATIONS = loaded or built or [
    {"num": "01", "file": "simulations/v2/01_ball_shrinking_circle_v2.html", "title": "Brutalist Chrome Ball"},
    {"num": "02", "file": "simulations/v2/02_ball_multiplying_v2.html",      "title": "Retro CRT Pixel Ball"},
    {"num": "03", "file": "simulations/v2/03_layered_walls_v2.html",         "title": "Molten Iron Ball"},
    {"num": "04", "file": "simulations/v2/04_spinning_hexagon_v2.html",      "title": "Holographic Prism Ball"},
    {"num": "05", "file": "simulations/v2/05_galton_board_v2.html",          "title": "Blueprint Probability"},
    {"num": "06", "file": "simulations/v2/06_neon_vortex_v2.html",           "title": "Bioluminescent Jelly"},
    {"num": "07", "file": "simulations/v2/07_spring_galaxy_v2.html",         "title": "Plasma Starfield"},
    {"num": "08", "file": "simulations/v2/08_rainbow_cascade_v2.html",       "title": "Watercolor Wash"},
    {"num": "09", "file": "simulations/v2/09_bouncing_ball_song_v2.html",    "title": "Vinyl Record Song"},
    {"num": "10", "file": "simulations/v2/10_double_pendulum_v2.html",       "title": "Ink Splatter Chaos"},
    {"num": "11", "file": "simulations/v2/11_fluid_simulation_v2.html",      "title": "Lava Lamp Fluid"},
    {"num": "12", "file": "simulations/v2/12_polygon_collisions_v2.html",    "title": "Origami Paper Matrix"},
    {"num": "13", "file": "simulations/v2/13_marble_race_v2.html",           "title": "Industrial Copper Race"},
    {"num": "14", "file": "simulations/v2/14_wrecking_ball_v2.html",         "title": "Stone Temple Wrecking Ball"},
    {"num": "15", "file": "simulations/v2/15_color_mixing_v2.html",          "title": "Neon Liquid Mixer"},
]

# Compute exports and status paths (allow CLI override)
def _derive_version_tag():
    # 1) If JSON files specified, use them
    if SIM_FILES:
        if len(SIM_FILES) == 1:
            return _extract_version_from_simfile(SIM_FILES[0])
        versions = [_extract_version_from_simfile(p) for p in SIM_FILES]
        return '_'.join(versions)

    # 2) If user supplied --version explicitly (v1/v2/v3/all)
    if args.version and args.version != 'all':
        return args.version
    if args.version == 'all':
        return 'v1_v2_v3'

    # 3) If interactive SELECTED_VERSION was set
    if 'SELECTED_VERSION' in globals() and SELECTED_VERSION:
        if SELECTED_VERSION == 'all':
            return 'v1_v2_v3'
        return SELECTED_VERSION

    # 4) If we built simulations from directories, inspect their file paths
    versions = set()
    for s in (loaded or built):
        fp = s.get('file', '')
        m = re.search(r'/v(\d+)(?:/|$)', fp)
        if m:
            versions.add(f"v{m.group(1)}")
    if versions:
        # return joined sorted versions e.g. v1_v3
        return '_'.join(sorted(versions))

    # fallback
    return 'vX'

version_tag = _derive_version_tag()

EXPORTS_DIR = Path(args.exports_dir) if args.exports_dir else (PROJECT_DIR / 'exports' / version_tag)
STATUS_FILE = Path(args.status_file) if args.status_file else (PROJECT_DIR / f'status.{version_tag}.json')

EXPORTS_DIR.mkdir(parents=True, exist_ok=True)

# ------------------------------------------------------------------------------
#  STATUS.JSON HELPERS
# ------------------------------------------------------------------------------
def load_status() -> dict:
    if STATUS_FILE.exists():
        with open(STATUS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    data = {}
    for s in SIMULATIONS:
        data[s["num"]] = {
            "title": s["title"], "recorded": False, "uploaded": False,
            "file": "", "date": "", "export_path": str(EXPORTS_DIR) + os.sep,
            "recorded_at": "", "uploaded_at": ""
        }
    save_status(data)
    return data

def save_status(data: dict):
    with open(STATUS_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=4, ensure_ascii=False)

def mark_recorded(data: dict, num: str, filename: str, path: str):
    now = datetime.datetime.now()
    data[num].update({
        "recorded":    True,
        "file":        filename,
        "export_path": path,
        "date":        now.strftime("%Y-%m-%d"),
        "recorded_at": now.strftime("%Y-%m-%d %H:%M:%S"),
    })
    save_status(data)
    print(f"  [JSON] {num} -> recorded OK | {filename}")

def mark_failed(data: dict, num: str):
    data[num].update({
        "recorded": False,
        "failed":   True,
        "date":     datetime.datetime.now().strftime("%Y-%m-%d"),
    })
    save_status(data)
    print(f"  [JSON] {num} -> FAILED")

# ------------------------------------------------------------------------------
#  LOCAL HTTP SERVER
# ------------------------------------------------------------------------------
def _start_server():
    os.chdir(PROJECT_DIR)
    class _Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    try:
        with socketserver.TCPServer(("", SERVER_PORT), _Q) as h:
            print(f"[Server] http://localhost:{SERVER_PORT}")
            h.serve_forever()
    except Exception as e:
        print(f"[Server Error] {e}")

threading.Thread(target=_start_server, daemon=True).start()
import time; time.sleep(3)

# ------------------------------------------------------------------------------
#  SIGNAL HANDLER
# ------------------------------------------------------------------------------
_stop = False
def _on_sigint(sig, frame):
    global _stop
    print("\n  [!] Ctrl+C - stopping after current sim.")
    _stop = True
signal.signal(signal.SIGINT, _on_sigint)

# ------------------------------------------------------------------------------
#  RECORD ONE SIMULATION
# ------------------------------------------------------------------------------
async def record_one(page, sim: dict, status: dict) -> bool:
    num  = sim["num"]
    stem = sim["file"].split("/")[-1].replace(".html", "")
    url  = f"{BASE_URL}/{sim['file']}?rotate=true"

    print(f"\n{'='*58}")
    print(f"  [{num}/15]  {sim['title']}")
    print(f"{'='*58}")

    def _on_console(msg):
        txt = msg.text
        if any(t in txt for t in ("[Recorder]", "[WC]", "[SimComplete]")):
            print(f"  [Browser] {txt.encode('ascii','replace').decode()}")
    page.on("console", _on_console)

    try:
        async with page.expect_download(timeout=DL_TIMEOUT) as dl_info:
            await page.goto(url, wait_until="domcontentloaded", timeout=20_000)
            await page.wait_for_selector("#btn-record", timeout=15_000)
            print("  [OK] Page loaded")

            print(f"  [WARMUP] {WARMUP_SECS}s...")
            await asyncio.sleep(WARMUP_SECS)

            await page.evaluate("window.startAmbient ? window.startAmbient() : null")
            print(f"  [AUDIO] Pre-warming {AUDIO_PRE}s...")
            await asyncio.sleep(AUDIO_PRE)

            print(f"  [REC] Starting {REC_DURATION}s...")
            await page.click("#btn-record")
            await asyncio.sleep(REC_DURATION)

            print("  [STOP] Stopping recorder...")
            await page.evaluate("if(window.forceStopRecording) window.forceStopRecording()")
            await asyncio.sleep(6)

        download = await dl_info.value
        ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        final_name = f"{stem}_{ts}.webm"
        final_path = EXPORTS_DIR / final_name

        await download.save_as(str(final_path))
        mb = final_path.stat().st_size / 1e6
        print(f"  [OK] Saved -> {final_path} ({mb:.1f} MB)")

        mark_recorded(status, num, final_name, str(final_path))
        page.remove_listener("console", _on_console)
        return True

    except Exception as e:
        print(f"  [ERR] {str(e).encode('ascii','replace').decode()}")
        try:
            await page.evaluate("if(window.forceStopRecording) window.forceStopRecording()")
        except Exception:
            pass
        mark_failed(status, num)
        page.remove_listener("console", _on_console)
        return False

# ------------------------------------------------------------------------------
#  MAIN
# ------------------------------------------------------------------------------
async def main_async():
    print("------------------------------------------------------------")
    print("   AUTOMATED PHYSICS - Playwright Recorder (Final)")
    print(f"   {REC_DURATION}s per video - {EXPORTS_DIR} - {STATUS_FILE}")
    print("------------------------------------------------------------\n")

    # Startup log: show which simulation metadata file(s) were loaded (or fallback)
    if SIM_FILES:
        loaded_names = ", ".join(p.name for p in SIM_FILES)
        print(f"   Loaded simulation metadata from: {loaded_names}\n")
    else:
        print("   No data/simulations_v*.json found - using built-in fallback list\n")

    status = load_status()

    # Pre-run validation: ensure every referenced simulation file exists on disk
    missing = validate_simulation_paths()
    if missing:
        print("\n[ERROR] The following simulation files referenced by the metadata are missing:")
        for num, fp in missing:
            print(f"  - {num}: {fp}")
        print("\nPlease verify the paths in the data/simulations_*.json files or place the missing HTML files in the repository. Aborting.")
        raise SystemExit(1)
    pending = [s for s in SIMULATIONS if not status.get(s["num"], {}).get("recorded")]
    done    = len(SIMULATIONS) - len(pending)
    print(f"  {done} already recorded - {len(pending)} remaining\n")

    try:
        # import lazily; silence static-analysis unresolved-import errors in editors
        from playwright.async_api import async_playwright  # type: ignore
    except Exception:
        print("Playwright is not available; install with: pip install playwright && playwright install chromium")
        raise

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--autoplay-policy=no-user-gesture-required",
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
                "--enable-gpu",
                "--enable-gpu-rasterization",
                "--enable-zero-copy",
                "--ignore-gpu-blocklist",
                "--enable-accelerated-2d-canvas",
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
                "--disable-backgrounding-occluded-windows",
                "--disable-features=CalculateNativeWinOcclusion",
                "--allow-running-insecure-content",
                "--disable-web-security",
            ]
        )

        context = await browser.new_context(
            viewport={"width": 1080, "height": 1920},
            accept_downloads=True,
        )

        await context.add_init_script(
            "Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 });"
        )

        page = await context.new_page()

        for sim in SIMULATIONS:
            if _stop:
                print("  [!] Stop requested.")
                break

            num = sim["num"]
            if status.get(num, {}).get("recorded"):
                print(f"  [SKIP] {num} - {sim['title']}")
                continue

            ok = await record_one(page, sim, status)
            if not ok:
                print(f"  [ERR] Sim {num} failed.")

            await asyncio.sleep(2)

        await browser.close()

    print("\n  [DONE] All simulations processed.")


def main():
    asyncio.run(main_async())


if __name__ == "__main__":
    main()
