# ⚛ Automated Physics

**End-to-end pipeline: HTML Canvas physics simulations → automated recording → YouTube Shorts upload.**

> 15 mesmerizing physics simulations, each running at 1080×1920 (vertical shorts format), recorded in-browser with synchronized audio, and batch-uploaded to YouTube on a weekly schedule.

---

## 🏗 Architecture

```
┌──────────────┐     ┌────────────────┐     ┌──────────────────┐
│  Simulations │────▶│  record_auto   │────▶│  uploader_auto   │
│  (HTML+JS)   │     │  (Selenium)    │     │  (Selenium)      │
│              │     │                │     │                  │
│  15 × Canvas │     │  VP9 @ 16Mbps  │     │  YouTube Studio  │
│  + Web Audio │     │  + Opus Audio  │     │  Direct/Scheduled│
└──────────────┘     │  → .webm       │     └──────────────────┘
                     └────────────────┘
                            │
                     ┌──────┴───────┐
                     │  status.json │ ← tracks recorded/uploaded state
                     └──────────────┘
```

## 📁 Project Structure

```
Automated Physics/
├── simulations/                 # 15 physics simulation HTML files
│   ├── 01_ball_shrinking_circle_v1.html
│   ├── 02_ball_multiplying_v1.html
│   ├── ...
│   ├── 15_color_mixing_v1.html
│   ├── ambient.js               # Shared: music engine, recording, physics helpers
│   └── bg.js                    # Shared: 9 animated background renderers
├── exports/                     # Recorded .webm video files
│   ├── v1.1/                    # Version 1.1 exports (15 videos)
│   └── v1.2/                    # Version 1.2 exports
├── downloads/                   # Temporary browser download directory
├── image/                       # Branding assets (banner, logo)
├── automation_profile/          # Chrome profile for YouTube login persistence
├── record_auto.py               # Selenium: batch-record all simulations
├── uploader_auto.py             # Selenium: batch-upload to YouTube Shorts
├── create_log.py                # Generate recording_log.xlsx spreadsheet
├── index.html                   # Dashboard — visual overview of all simulations
├── status.json                  # State tracker (recorded/uploaded per sim)
└── schedule.json                # YouTube upload schedule (weekly time slots)
```

## 🎬 Simulations

| # | Title | Background | Key Physics |
|---|-------|-----------|-------------|
| 01 | Ball in Shrinking Circle | Synthwave | Bouncing ball trapped in a shrinking boundary |
| 02 | Ball Multiplying Inside Circle | Aurora | Ball splits on wall hits until explosion |
| 03 | Ball Breaking Layered Walls | Deep Space | Ball gains speed, smashes through walls |
| 04 | Balls in a Spinning Hexagon | Cosmic Dust | Multi-ball chaos in a rotating container |
| 05 | Galton Board Chaos | Blueprint | Balls cascade through pegs into bins |
| 06 | Neon Vortex | Neon Rhythm | Particle spiral with gravitational pull |
| 07 | Spring Galaxy | Chaos Cloud | Spring-connected particles forming a galaxy |
| 08 | Rainbow Cascade | Lava | Color-cycling waterfall of bouncing spheres |
| 09 | Bouncing Ball Playing a Song | Deep Space | Ball plays musical notes on each bounce |
| 10 | Double Pendulum Chaos | Blueprint | Two pendulums demonstrating chaotic motion |
| 11 | Fluid Abyss | Underwater Abyss | SPH fluid simulation with ambient wash |
| 12 | Polygon Matrix | Cosmic Dust | Spinning polygons colliding and bouncing |
| 13 | Marble Race | Synthwave | Marbles racing through an obstacle course |
| 14 | Gravity Dance | Aurora | Orbital gravity choreography |
| 15 | Color Mixer | Neon Rhythm | Color-blending particles on collision |

Each simulation includes:
- **Web Audio music** — Electronic beats at 128 BPM (kick, snare, hi-hat, bass, arp synth)
- **Dynamic sound effects** — Bounce notes, collision sounds, completion jingles
- **Animated backgrounds** — 9 unique styles from `bg.js`
- **Auto-completion signal** — `signalSimComplete()` stops recording automatically

## 🚀 Quick Start

### Prerequisites

- Python 3.10+
- Google Chrome
- A Python virtual environment with `selenium` installed

Recommended quick setup (creates a project-local venv and installs requirements):

```bash
# from the project root
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 1. Preview Simulations Locally

```bash
# Start a local server
cd "Automated Physics"
python -m http.server 8765

# Open in browser
# → http://localhost:8765/index.html        (dashboard)
# → http://localhost:8765/simulations/01_ball_shrinking_circle_v1.html
```

### 2. Record All Simulations

```bash
python record_auto.py
```

This will:
- Spin up a local HTTP server on port 8765
- Launch Chrome in 1080×1920 resolution
- Open each unrecorded simulation with `?record=true&rotate=true`
- Wait for `simCompleted` signal or timeout
- Save `.webm` files to `exports/v1.1/`
- Update `status.json` with recording status

### 3. Upload to YouTube

```bash
python uploader_auto.py
```

Options:
- **Direct upload** — Publishes immediately as YouTube Shorts
- **Scheduled upload** — Uses `schedule.json` weekly time slots

The script uses a persistent Chrome profile (`automation_profile/`) to maintain your YouTube login.

## ⚙ Recording Engine

The recording is handled entirely in-browser via `ambient.js`:

| Setting | Value |
|---------|-------|
| **Codec** | VP9 (fallback: VP8) |
| **Audio** | Opus — embedded in same `.webm` |
| **Bitrate** | 16 Mbps |
| **Frame rate** | 30 fps via `captureStream(30)` |
| **Resolution** | 1080 × 1920 (vertical) |
| **Data collection** | 100ms chunks |
| **Audio source** | `createMediaStreamDestination()` — captures full mix |

## 📊 Status Tracking

`status.json` tracks each simulation:

```json
{
  "01": {
    "title": "Ball in Shrinking Circle",
    "recorded": true,
    "uploaded": false,
    "file": "01_ball_shrinking_circle_v1_export_123.webm",
    "export_path": "exports/v1.1/...",
    "date": "2026-02-23"
  }
}
```

Both `record_auto.py` and `uploader_auto.py` read/write this file to track progress and skip already-completed items.

## 📅 Upload Schedule

`schedule.json` defines weekly time slots for scheduled uploads:

```json
{
  "weekly_schedule": {
    "Monday":    ["10:00", "18:00"],
    "Wednesday": ["12:00", "20:00"],
    "Friday":    ["09:00", "17:00"],
    "Sunday":    ["11:00", "19:00"]
  }
}
```

## 🔮 Future Roadmap

Here are ideas to make this pipeline more professional and scalable:

### Content & Quality
- [ ] **Add more simulations** — Target 30+ for a deeper content library
- [ ] **Custom thumbnails** — Auto-generate eye-catching thumbnails from simulation keyframes
- [ ] **Intro/outro overlays** — Add branded watermarks and end screens
- [ ] **A/B test titles** — Track which titles get more views and iterate

### Automation & Scale
- [ ] **CI/CD pipeline** — GitHub Actions to auto-record on push
- [ ] **FFmpeg post-processing** — Convert `.webm` → `.mp4`, add compression, normalize audio
- [ ] **Headless recording** — Use `--headless=new` Chrome flag for server-side recording
- [ ] **Parallel recording** — Record multiple simulations simultaneously
- [ ] **Analytics dashboard** — Pull YouTube Analytics API data into the dashboard

### Distribution
- [ ] **Multi-platform upload** — TikTok, Instagram Reels, Twitter/X
- [ ] **Auto-captioning** — Generate subtitle files from simulation events
- [ ] **SEO optimization** — Auto-generate descriptions with trending hashtags
- [ ] **Engagement tracking** — Monitor views/likes and auto-adjust upload schedule

### Technical
- [ ] **WebGPU rendering** — Upgrade from Canvas 2D to WebGPU for more complex simulations
- [ ] **Physics engine upgrade** — Integrate Matter.js or Rapier for advanced physics
- [ ] **Sound design** — Per-simulation custom soundtracks instead of shared ambient
- [ ] **Version management** — Track simulation versions and re-record only changed ones

---

**Built with** HTML Canvas · Web Audio API · Python · Selenium · VP9/Opus
# Automated-Physics
