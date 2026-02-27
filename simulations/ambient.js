// VERSION v1.2
/**
 * ambient.js  — Shared ambient background music + physics helpers
 * Include this script in every simulation HTML file.
 *
 * Usage (after DOMContentLoaded):
 *   window.startAmbient();   // Start looping ambient music
 *   window.stopAmbient();    // Stop it
 *
 * Physics helpers:
 *   window.enforceMinSpeed(ball, minSpeed);  // Prevent ball from stopping
 */

(function () {
    // ── Ambient Music ─────────────────────────────────────────────
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let actx = null;
    let ambientNodes = [];
    let masterGain = null;
    let mediaDest = null;

    function getCtx() {
        if (!actx) {
            actx = new AudioCtx();
            masterGain = actx.createGain();
            masterGain.connect(actx.destination);

            // For recording
            mediaDest = actx.createMediaStreamDestination();
            masterGain.connect(mediaDest);
        }
        if (actx.state === 'suspended') {
            actx.resume();
        }
        return actx;
    }

    // ── Multi-Track Music System ────────────────────────────────────
    // 3 distinct procedural music styles — randomly selected per sim
    let schedulerTimer = null;
    let nextStepTime = 0;
    let stepIdx = 0;
    let activeTrack = null;

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    //  TRACK 1 — Electronic (128 BPM, energetic, classic EDM)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    const TRACK_ELECTRONIC = {
        name: 'Electronic',
        bpm: 128,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
        openHat: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        bass: [110, 0, 110, 0, 0, 73.4, 0, 82.4, 110, 0, 110, 0, 73.4, 0, 82.4, 0],
        arp: [440, 0, 0, 330, 0, 440, 0, 0, 523, 0, 0, 392, 0, 0, 523, 0],
        scheduleStep(t, s, STEP) {
            if (this.kick[s]) synthKick(t, 180, 0.9);
            if (this.snare[s]) synthSnare(t, 250, 0.45);
            if (this.hihat[s]) synthHihat(t, false, 0.22);
            if (this.openHat[s]) synthHihat(t, true, 0.35);
            if (this.bass[s]) synthBass(t, this.bass[s], STEP, 'sawtooth', 400, 0.55);
            if (this.arp[s]) synthLead(t, this.arp[s], STEP, 'square', 0.12, -5);
        }
    };

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    //  TRACK 2 — Lo-fi Chill (90 BPM, relaxed, warm pads)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    const TRACK_LOFI = {
        name: 'Lo-fi Chill',
        bpm: 90,
        kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat: [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
        openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        // D minor pentatonic bass
        bass: [73.4, 0, 0, 0, 0, 0, 65.4, 0, 82.4, 0, 0, 0, 0, 87.3, 0, 0],
        // Warm detuned chord tones
        arp: [293.7, 0, 0, 0, 349.2, 0, 0, 261.6, 0, 0, 293.7, 0, 0, 0, 0, 261.6],
        scheduleStep(t, s, STEP) {
            if (this.kick[s]) synthKick(t, 120, 0.7);  // softer, lower kick
            if (this.snare[s]) synthSnare(t, 200, 0.3);  // gentler snap
            if (this.hihat[s]) synthHihat(t, false, 0.15);
            if (this.openHat[s]) synthHihat(t, true, 0.2);
            if (this.bass[s]) synthBass(t, this.bass[s], STEP, 'triangle', 300, 0.45);
            if (this.arp[s]) synthPad(t, this.arp[s], STEP);  // warm pad instead of lead
        }
    };

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    //  TRACK 3 — Dark Synthwave (100 BPM, moody, cinematic)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    const TRACK_SYNTHWAVE = {
        name: 'Dark Synthwave',
        bpm: 100,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
        openHat: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
        // Deep E minor bass
        bass: [82.4, 0, 82.4, 0, 0, 0, 73.4, 0, 82.4, 0, 0, 98, 0, 73.4, 0, 0],
        // Dark minor arpeggio
        arp: [329.6, 0, 0, 392, 0, 0, 493.9, 0, 0, 329.6, 0, 0, 392, 0, 0, 0],
        scheduleStep(t, s, STEP) {
            if (this.kick[s]) synthKick(t, 200, 1.0);  // heavy, punchy
            if (this.snare[s]) synthSnare(t, 280, 0.5);  // aggressive
            if (this.hihat[s]) synthHihat(t, false, 0.18);
            if (this.openHat[s]) synthHihat(t, true, 0.28);
            if (this.bass[s]) synthBass(t, this.bass[s], STEP, 'sawtooth', 250, 0.65);
            if (this.arp[s]) synthLead(t, this.arp[s], STEP, 'sawtooth', 0.08, 7);
        }
    };

    const ALL_TRACKS = [TRACK_ELECTRONIC, TRACK_LOFI, TRACK_SYNTHWAVE];

    // ── Shared synth instruments ──────────────────────────────────

    function synthKick(t, startFreq, vol) {
        const osc = actx.createOscillator();
        const g = actx.createGain();
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(0.01, t + 0.25);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(g); g.connect(masterGain);
        osc.start(t); osc.stop(t + 0.3);
    }

    function synthSnare(t, freq, vol) {
        // Tonal snap
        const osc = actx.createOscillator();
        const og = actx.createGain();
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(100, t + 0.06);
        og.gain.setValueAtTime(vol, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.connect(og); og.connect(masterGain);
        osc.start(t); osc.stop(t + 0.14);

        // Noise layer
        const bufSize = actx.sampleRate * 0.18;
        const buf = actx.createBuffer(1, bufSize, actx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++)
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 3);
        const src = actx.createBufferSource(); src.buffer = buf;
        const flt = actx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 2500; flt.Q.value = 0.8;
        const ng = actx.createGain(); ng.gain.value = vol * 1.2;
        src.connect(flt); flt.connect(ng); ng.connect(masterGain);
        src.start(t);
    }

    function synthHihat(t, open, vol) {
        const len = actx.sampleRate * (open ? 0.12 : 0.022);
        const buf = actx.createBuffer(1, len, actx.sampleRate);
        const data = buf.getChannelData(0);
        const decay = open ? len * 0.6 : len * 0.4;
        for (let i = 0; i < len; i++)
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / decay);
        const src = actx.createBufferSource(); src.buffer = buf;
        const flt = actx.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 9000;
        const g = actx.createGain(); g.gain.value = vol;
        src.connect(flt); flt.connect(g); g.connect(masterGain);
        src.start(t);
    }

    function synthBass(t, freq, STEP, waveform, cutoff, vol) {
        const osc = actx.createOscillator();
        const flt = actx.createBiquadFilter();
        const g = actx.createGain();
        osc.type = waveform; osc.frequency.value = freq;
        flt.type = 'lowpass'; flt.frequency.value = cutoff; flt.Q.value = 4;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 2.2);
        osc.connect(flt); flt.connect(g); g.connect(masterGain);
        osc.start(t); osc.stop(t + STEP * 2.5);
    }

    function synthLead(t, freq, STEP, waveform, vol, detune) {
        const osc = actx.createOscillator();
        const g = actx.createGain();
        osc.type = waveform; osc.frequency.value = freq;
        osc.detune.value = detune || 0;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.8);
        osc.connect(g); g.connect(masterGain);
        osc.start(t); osc.stop(t + STEP * 2);
    }

    // Lo-fi warm pad — two detuned oscillators + lowpass
    function synthPad(t, freq, STEP) {
        for (const detune of [-8, 8]) {
            const osc = actx.createOscillator();
            const flt = actx.createBiquadFilter();
            const g = actx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            osc.detune.value = detune;
            flt.type = 'lowpass'; flt.frequency.value = 600; flt.Q.value = 1;
            g.gain.setValueAtTime(0.08, t);
            g.gain.linearRampToValueAtTime(0.06, t + STEP * 2);
            g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 3.5);
            osc.connect(flt); flt.connect(g); g.connect(masterGain);
            osc.start(t); osc.stop(t + STEP * 4);
        }
    }

    // ── Scheduler (works with any track) ──────────────────────────

    function runScheduler() {
        if (!actx) return;
        if (actx.state !== 'running') {
            actx.resume().then(() => { schedulerTimer = setTimeout(runScheduler, 25); });
            return;
        }
        const LOOK_AHEAD = 0.12;
        const STEP = 60 / activeTrack.bpm / 4;   // 16th note duration
        while (nextStepTime < actx.currentTime + LOOK_AHEAD) {
            const s = stepIdx % 16;
            activeTrack.scheduleStep(nextStepTime, s, STEP);
            nextStepTime += STEP;
            stepIdx++;
        }
        schedulerTimer = setTimeout(runScheduler, 25);
    }

    /** Start looping music — randomly picks one of 3 tracks */
    function startAmbient() {
        const ctx = getCtx();
        if (ambientNodes.length > 0) {
            if (ctx.state === 'suspended') ctx.resume();
            return;
        }

        // Pick a random track
        activeTrack = ALL_TRACKS[Math.floor(Math.random() * ALL_TRACKS.length)];
        console.log(`[Music] ♫ Playing: ${activeTrack.name} (${activeTrack.bpm} BPM)`);

        // Fade in master
        masterGain.gain.setValueAtTime(0, ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 1.0);

        // Kick off the scheduler
        nextStepTime = ctx.currentTime + 0.05;
        stepIdx = 0;
        runScheduler();

        // Push a sentinel so we know music is running
        ambientNodes.push({ stop: () => { clearTimeout(schedulerTimer); schedulerTimer = null; }, disconnect: () => { } });
    }

    function stopAmbient() {
        if (schedulerTimer) { clearTimeout(schedulerTimer); schedulerTimer = null; }
        ambientNodes.forEach(n => {
            try { if (n.stop) n.stop(); if (n.disconnect) n.disconnect(); } catch (e) { }
        });
        ambientNodes = [];
    }


    window.startAmbient = startAmbient;
    window.stopAmbient = stopAmbient;
    window.getAudioCtx = () => {
        const ctx = getCtx();
        return {
            ctx: ctx,
            destination: masterGain
        };
    };

    /** Create a filtered noise sound — useful for wind or water */
    window.createAmbientWash = function (freq = 400) {
        const { ctx, destination } = window.getAudioCtx();
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(freq, ctx.currentTime);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0, ctx.currentTime);

        source.connect(filter);
        filter.connect(g);
        g.connect(destination);

        return {
            start: (vol = 0.05) => {
                source.start();
                g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 2);
            },
            stop: () => {
                g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
                setTimeout(() => source.stop(), 1100);
            },
            filter: filter
        };
    };

    // ── Physics helpers ───────────────────────────────────────────
    /**
     * Ensure the ball never drops below minSpeed.
     * If speed is below threshold, boost it along current direction.
     */
    window.enforceMinSpeed = function (ball, minSpeed = 5) {
        const spd = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        if (spd < minSpeed && spd > 0.001) {
            const scale = minSpeed / spd;
            ball.vx *= scale;
            ball.vy *= scale;
        } else if (spd <= 0.001) {
            // Dead stop — give a random kick
            const angle = Math.random() * Math.PI * 2;
            ball.vx = Math.cos(angle) * minSpeed;
            ball.vy = Math.sin(angle) * minSpeed;
        }
    };

    // ── Simulation Completion Signal ─────────────────────────────────────────
    // Call window.signalSimComplete() from any simulation when the first
    // playthrough ends (e.g., all walls broken, ball escaped, etc.)
    // Python's record_auto.py polls window.simCompleted and stops the capture.
    window.simCompleted = false;
    window.signalSimComplete = function (label) {
        if (window.simCompleted) return;   // only fire once
        window.simCompleted = true;

        // Stop recording automatically if it's active
        if (isRecording) {
            stopRecording();
        }

        // Show a brief "Simulation Complete" toast
        const toast = Object.assign(document.createElement('div'), {
            textContent: label || '✅ Simulation Complete',
        });
        Object.assign(toast.style, {
            position: 'fixed', bottom: '32px', left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(0,255,136,0.15)', border: '1px solid #00ff88', color: '#00ff88',
            fontFamily: "'Space Mono',monospace", fontSize: '14px', padding: '10px 24px',
            borderRadius: '8px', zIndex: '99999', letterSpacing: '0.08em', backdropFilter: 'blur(6px)',
            transition: 'opacity 0.6s ease',
        });
        document.body.appendChild(toast);
        setTimeout(() => { toast.style.opacity = '0'; }, 3000);
        setTimeout(() => toast.remove(), 4000);
        console.log('[SimComplete]', label || 'done');
    };

    // ── Recording Studio (Rotation + MediaRecorder) ─────────────
    window.initRecordingStudio = function (canvas) {
        if (!canvas) return;

        // 1. Inject CSS
        const style = document.createElement('style');
        style.textContent = `
            #rec-ui {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 10px;
                font-family: 'Space Mono', monospace;
            }
            .rec-btn {
                background: rgba(0, 0, 0, 0.7);
                border: 1px solid #00e8ff;
                color: #00e8ff;
                padding: 10px 16px;
                border-radius: 6px;
                cursor: pointer;
                font-size: 14px;
                font-weight: bold;
                transition: all 0.2s;
                display: flex;
                align-items: center;
                gap: 8px;
                user-select: none;
            }
            .rec-btn:hover { background: #00e8ff; color: #000; }
            .rec-btn.active { border-color: #ff2d78; color: #ff2d78; }
            .rec-btn.active:hover { background: #ff2d78; color: #fff; }
            body.rotated canvas {
                transform: rotate(90deg);
                max-width: 100vh;
                max-height: 100vw;
            }
            canvas { transition: transform 0.4s ease; }

            /* ── Always-on FPS Badge ── */
            #fps-badge {
                position: fixed;
                bottom: 16px;
                right: 16px;
                z-index: 99997;
                background: rgba(0, 0, 0, 0.75);
                border: 1px solid rgba(0, 232, 255, 0.3);
                border-radius: 6px;
                padding: 6px 14px;
                font-family: 'Space Mono', monospace;
                font-size: 14px;
                font-weight: 700;
                color: #00e8ff;
                display: none;
                cursor: default;
                user-select: none;
            }
            #fps-badge.visible { display: block; }
            #fps-badge .fps-num { font-size: 18px; }
            #fps-badge .fps-label { color: #5a6080; font-size: 11px; margin-left: 4px; }

            /* ── Recording Stats HUD ── */
            #rec-stats {
                position: fixed;
                bottom: 20px;
                left: 20px;
                z-index: 99998;
                background: rgba(0, 0, 0, 0.85);
                border: 1px solid rgba(255, 45, 120, 0.4);
                border-radius: 8px;
                padding: 12px 18px;
                font-family: 'Space Mono', monospace;
                font-size: 13px;
                color: #d0e8ff;
                display: none;
                min-width: 200px;
            }
            #rec-stats.visible { display: block; }
            #rec-stats .stat-row {
                display: flex;
                justify-content: space-between;
                padding: 2px 0;
            }
            #rec-stats .stat-label { color: #5a6080; }
            #rec-stats .stat-value { color: #00e8ff; font-weight: 700; }
            #rec-stats .rec-dot {
                display: inline-block;
                width: 8px; height: 8px;
                background: #ff2d78;
                border-radius: 50%;
                margin-right: 6px;
                animation: pulse-dot 1s ease infinite;
            }
            @keyframes pulse-dot {
                0%, 100% { opacity: 1; }
                50% { opacity: 0.3; }
            }
            #rec-stats .rec-header {
                color: #ff2d78;
                font-weight: 700;
                font-size: 12px;
                letter-spacing: 0.1em;
                margin-bottom: 8px;
                text-transform: uppercase;
            }

        `;
        document.head.appendChild(style);

        // 2. Inject recording UI
        const ui = document.createElement('div');
        ui.id = 'rec-ui';
        ui.innerHTML = `
            <button id="btn-rotate" class="rec-btn">🔄 Rotate 90°</button>
            <button id="btn-record" class="rec-btn">🔴 Start Recording</button>
        `;
        document.body.appendChild(ui);

        // Stats HUD
        const statsEl = document.createElement('div');
        statsEl.id = 'rec-stats';
        statsEl.innerHTML = `
            <div class="rec-header"><span class="rec-dot"></span>RECORDING</div>
            <div class="stat-row"><span class="stat-label">⏱ Time</span><span class="stat-value" id="stat-time">00:00</span></div>
            <div class="stat-row"><span class="stat-label">🎥 Codec</span><span class="stat-value" id="stat-codec">—</span></div>
            <div class="stat-row"><span class="stat-label">📊 Size</span><span class="stat-value" id="stat-size">0 MB</span></div>
            <div class="stat-row"><span class="stat-label">🎞 FPS</span><span class="stat-value" id="stat-fps">—</span></div>
        `;
        document.body.appendChild(statsEl);

        // Always-on FPS badge (bottom-right)
        const fpsBadge = document.createElement('div');
        fpsBadge.id = 'fps-badge';
        fpsBadge.innerHTML = `<span class="fps-num" id="fps-num">—</span><span class="fps-label">FPS</span>`;
        document.body.appendChild(fpsBadge);

        // Global FPS measurement — runs all the time after first click
        let globalFrameCount = 0;
        let globalLastFpsTime = performance.now();
        let globalFps = 0;
        let fpsLoopRunning = false;

        function fpsLoop() {
            globalFrameCount++;
            const now = performance.now();
            if (now - globalLastFpsTime >= 1000) {
                globalFps = Math.round(globalFrameCount * 1000 / (now - globalLastFpsTime));
                globalFrameCount = 0;
                globalLastFpsTime = now;
                document.getElementById('fps-num').textContent = globalFps;
            }
            requestAnimationFrame(fpsLoop);
        }

        // Show FPS badge on first click anywhere
        document.addEventListener('click', () => {
            if (!fpsLoopRunning) {
                fpsLoopRunning = true;
                fpsBadge.classList.add('visible');
                requestAnimationFrame(fpsLoop);
            }
        }, { once: true });

        // 4. Logic
        let isRecording = false;
        let statsTimer = null;
        let recStartTime = 0;

        const btnRotate = ui.querySelector('#btn-rotate');
        const btnRecord = ui.querySelector('#btn-record');

        btnRotate.onclick = () => document.body.classList.toggle('rotated');
        btnRecord.onclick = () => isRecording ? stopRecording() : startRecording();

        // --- URL PARAMS ---
        const urlParams = new URLSearchParams(window.location.search);
        const autoRecord = urlParams.get('record') === 'true';
        const duration = parseInt(urlParams.get('duration')) || 0;
        const forceRotate = urlParams.get('rotate') === 'true';

        if (forceRotate) document.body.classList.add('rotated');

        if (autoRecord) {
            setTimeout(() => {
                window.startAmbient();
                startRecording();
                if (duration > 0) setTimeout(() => stopRecording(), duration * 1000);
            }, 800);
        }

        // ═══════════════════════════════════════════════════════════════════════
        //  WEBCODECS RECORDING ENGINE  —  VP9 (HW) + Opus, zero JS-thread cost
        //  Automatically falls back to VP8 MediaRecorder if unavailable.
        // ═══════════════════════════════════════════════════════════════════════
        const _WC_OK = typeof VideoEncoder !== 'undefined'
            && typeof AudioEncoder !== 'undefined'
            && typeof AudioData !== 'undefined'
            && typeof VideoFrame !== 'undefined';

        // Lazily load webm-muxer from CDN (cached after first load)
        let _muxerReady = false, _muxerProm = null;
        function _loadMuxer() {
            if (_muxerReady) return Promise.resolve(true);
            if (_muxerProm) return _muxerProm;
            _muxerProm = new Promise(res => {
                const s = document.createElement('script');
                s.src = 'https://cdn.jsdelivr.net/npm/webm-muxer@4.0.3/build/webm-muxer.js';
                s.onload = () => { _muxerReady = true; res(true); };
                s.onerror = () => { console.warn('[Muxer] CDN unavailable'); res(false); };
                document.head.appendChild(s);
            });
            return _muxerProm;
        }

        // Inline AudioWorklet processor — captures raw PCM from master bus
        const _PROC_SRC = `
class PCMCapture extends AudioWorkletProcessor {
    constructor() { super(); this._n = 0; }
    process(inputs) {
        const i = inputs[0]; if (!i || !i[0]) return true;
        const c0 = i[0]; const c1 = i[1] || i[0];
        const b0 = c0.slice(0); const b1 = c1.slice(0);
        const ts = this._n / sampleRate; this._n += c0.length;
        this.port.postMessage({ b0: b0.buffer, b1: b1.buffer, n: c0.length, ts }, [b0.buffer, b1.buffer]);
        return true;
    }
}
registerProcessor('pcm-cap', PCMCapture);`;

        // WebCodecs state
        let _ve = null, _ae = null, _mx = null, _rafId = null, _awNode = null, _fi = 0;

        // MediaRecorder fallback state
        let _mr = null, _mrChunks = [];

        // ── Entry points ────────────────────────────────────────────────────────
        async function startRecording() {
            if (isRecording) return;
            if (_WC_OK) {
                const ok = await _loadMuxer();
                if (ok && typeof WebMMuxer !== 'undefined') { await _wcStart(); return; }
            }
            console.warn('[Recorder] ⚠ WebCodecs unavailable — using MediaRecorder VP8');
            _mrStart();
        }

        async function stopRecording() {
            if (!isRecording) return;
            if (_ve) await _wcStop(); else _mrStop();
        }

        // ── Shared helpers ───────────────────────────────────────────────────────
        function _uiRecStart(codec) {
            isRecording = true; recStartTime = Date.now();
            btnRecord.textContent = '⏹ Stop Recording'; btnRecord.classList.add('active');
            statsEl.classList.add('visible');
            document.getElementById('stat-codec').textContent = codec;
            statsTimer = setInterval(() => {
                const e = Math.floor((Date.now() - recStartTime) / 1000);
                document.getElementById('stat-time').textContent =
                    String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0');
                document.getElementById('stat-fps').textContent = globalFps;
                document.getElementById('stat-size').textContent = typeof _fi === 'number'
                    ? _fi + ' frames' : _fi + ' MB';
            }, 500);
            window.startAmbient();
        }
        function _uiRecStop() {
            isRecording = false;
            if (statsTimer) { clearInterval(statsTimer); statsTimer = null; }
            btnRecord.textContent = '🔴 Start Recording'; btnRecord.classList.remove('active');
            statsEl.classList.remove('visible');
        }
        function _triggerDownload(blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const name = window.location.pathname.split('/').pop().replace('.html', '');
            a.href = url; a.download = `${name}_export_${Date.now()}.webm`; a.click();
            window.recorded = true;
            console.log(`[Recorder] ✓ Saved ${(blob.size / 1e6).toFixed(2)} MB`);
        }

        // ── WebCodecs path ───────────────────────────────────────────────────────
        async function _wcStart() {
            getCtx();
            const W = canvas.width, H = canvas.height, SR = actx.sampleRate;
            const { Muxer, ArrayBufferTarget } = WebMMuxer;

            _mx = new Muxer({
                target: new ArrayBufferTarget(),
                video: { codec: 'V_VP9', width: W, height: H, frameRate: 60 },
                audio: { codec: 'A_OPUS', numberOfChannels: 2, sampleRate: SR },
                firstTimestampBehavior: 'offset'
            });

            _ve = new VideoEncoder({
                output: (c, m) => _mx.addVideoChunk(c, m),
                error: (e) => console.error('[WC] VideoEncoder:', e)
            });
            _ve.configure({
                codec: 'vp09.00.10.08', width: W, height: H,
                bitrate: 8_000_000, framerate: 60,
                latencyMode: 'realtime', hardwareAcceleration: 'prefer-hardware'
            });

            _ae = new AudioEncoder({
                output: (c, m) => _mx.addAudioChunk(c, m),
                error: (e) => console.error('[WC] AudioEncoder:', e)
            });
            _ae.configure({ codec: 'opus', numberOfChannels: 2, sampleRate: SR, bitrate: 128_000 });

            // AudioWorklet — intercept master bus PCM
            try {
                const burl = URL.createObjectURL(new Blob([_PROC_SRC], { type: 'application/javascript' }));
                await actx.audioWorklet.addModule(burl);
                URL.revokeObjectURL(burl);
                _awNode = new AudioWorkletNode(actx, 'pcm-cap');
                masterGain.connect(_awNode);
                _awNode.port.onmessage = ({ data: d }) => {
                    if (!isRecording) return;
                    const buf = new Float32Array(d.n * 2);
                    buf.set(new Float32Array(d.b0), 0);
                    buf.set(new Float32Array(d.b1), d.n);
                    const ad = new AudioData({
                        format: 'f32-planar', sampleRate: SR,
                        numberOfFrames: d.n, numberOfChannels: 2,
                        timestamp: Math.round(d.ts * 1_000_000), data: buf
                    });
                    _ae.encode(ad); ad.close();
                };
            } catch (e) { console.warn('[WC] AudioWorklet failed:', e.message); }

            // RAF video capture — VideoFrame is GPU-backed, zero CPU readback
            _fi = 0;
            const t0 = performance.now();
            const grab = () => {
                if (!isRecording) return;
                const ts = Math.round((performance.now() - t0) * 1000);
                const vf = new VideoFrame(canvas, { timestamp: ts, duration: Math.round(1_000_000 / 60) });
                _ve.encode(vf, { keyFrame: _fi % 120 === 0 });
                vf.close(); _fi++;
                _rafId = requestAnimationFrame(grab);
            };
            _rafId = requestAnimationFrame(grab);
            _uiRecStart('VP9 + Opus 🚀 (WebCodecs)');
            console.log(`[Recorder] ▶ WebCodecs VP9(HW)+Opus  ${W}×${H}  60fps`);
        }

        async function _wcStop() {
            _uiRecStop();
            if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
            if (_awNode) { try { masterGain.disconnect(_awNode); } catch (e) { } _awNode = null; }
            try { await _ve.flush(); await _ae.flush(); } catch (e) { console.error('[WC] flush:', e); }
            _mx.finalize();
            _triggerDownload(new Blob([_mx.target.buffer], { type: 'video/webm' }));
            _ve.close(); _ae.close();
            _ve = null; _ae = null; _mx = null;
        }

        // ── MediaRecorder VP8 fallback ───────────────────────────────────────────
        function _mrStart() {
            getCtx();
            _mrChunks = [];
            const cs = canvas.captureStream(60);
            const combined = new MediaStream([
                ...cs.getTracks(),
                ...(mediaDest ? mediaDest.stream.getTracks() : [])
            ]);
            const mime = ['video/webm; codecs=vp8,opus', 'video/webm; codecs=vp9,opus', 'video/webm']
                .find(m => MediaRecorder.isTypeSupported(m)) || '';
            _mr = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
            _mr.ondataavailable = e => { if (e.data.size > 0) { _mrChunks.push(e.data); _fi = (_mrChunks.reduce((s, c) => s + c.size, 0) / 1e6).toFixed(1); } };
            _mr.onstop = () => _triggerDownload(new Blob(_mrChunks, { type: 'video/webm' }));
            _mr.start(100); _fi = '0.0';
            const codec = mime.includes('vp8') ? 'VP8 + Opus' : mime.includes('vp9') ? 'VP9 + Opus' : 'WebM';
            _uiRecStart(codec);
            console.log(`[Recorder] ▶ MediaRecorder ${codec}  8Mbps  60fps`);
        }
        function _mrStop() {
            _uiRecStop();
            _mr.stop(); _mr = null;
        }

        // Expose for Python automation
        window.forceStopRecording = stopRecording;
    };

    // Auto-start ambient — try immediately, fall back to first interaction
    // Browsers may block autoplay, so we attempt it and set up a fallback.
    startAmbient();

    function tryResume() {
        if (actx && actx.state === 'suspended') actx.resume();
        startAmbient();
        document.removeEventListener('pointerdown', tryResume);
        document.removeEventListener('keydown', tryResume);
    }

    // If AudioContext is blocked, these fire on first interaction
    document.addEventListener('pointerdown', tryResume, { once: true });
    document.addEventListener('keydown', tryResume, { once: true });
})();
