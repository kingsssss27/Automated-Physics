/**
 * bg.js - Shared background renderers for physics simulations
 */

window.Backgrounds = {
    deep_space: {
        draw(ctx, w, h, t) {
            const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.5, h * 0.7);
            g.addColorStop(0, '#0a0520'); g.addColorStop(0.5, '#060312'); g.addColorStop(1, '#020108');
            ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

            this._stars = this._stars || Array.from({ length: 200 }, () => ({
                x: Math.random() * w, y: Math.random() * h,
                r: Math.random() * 1.5 + 0.2, phase: Math.random() * Math.PI * 2,
            }));
            this._stars.forEach(s => {
                const a = 0.3 + 0.7 * Math.sin(s.phase + t * 0.001);
                ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(200, 220, 255, ${a})`; ctx.fill();
            });
        }
    },
    blueprint: {
        draw(ctx, w, h, t) {
            ctx.fillStyle = '#050c18'; ctx.fillRect(0, 0, w, h);
            const majorSize = 80, minorSize = 20;
            ctx.save();
            ctx.strokeStyle = 'rgba(0,120,200,0.1)'; ctx.lineWidth = 0.5;
            for (let x = 0; x < w; x += minorSize) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
            for (let y = 0; y < h; y += minorSize) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
            ctx.strokeStyle = 'rgba(0,160,255,0.15)'; ctx.lineWidth = 1;
            for (let x = 0; x < w; x += majorSize) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
            for (let y = 0; y < h; y += majorSize) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
            ctx.restore();
        }
    },
    aurora: {
        draw(ctx, w, h, t) {
            ctx.fillStyle = '#020d0f'; ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 4; i++) {
                const yBase = h * (0.2 + i * 0.2);
                const amp = h * 0.04 + i * 5;
                const freq = 0.006 + i * 0.002;
                const speed = 0.0003 + i * 0.0001;
                const hue = 160 + i * 25;
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(0, h);
                for (let x = 0; x <= w; x += 5) {
                    const y = yBase + Math.sin(x * freq + t * speed + i) * amp;
                    ctx.lineTo(x, y);
                }
                ctx.lineTo(w, 0); ctx.lineTo(0, 0); ctx.closePath();
                const ag = ctx.createLinearGradient(0, yBase - amp, 0, yBase + amp);
                const a = 0.06 - i * 0.01;
                ag.addColorStop(0, `hsla(${hue}, 90%, 60%, 0)`);
                ag.addColorStop(0.5, `hsla(${hue}, 90%, 60%, ${a})`);
                ag.addColorStop(1, `hsla(${hue}, 90%, 60%, 0)`);
                ctx.fillStyle = ag; ctx.fill(); ctx.restore();
            }
        }
    },
    synthwave: {
        draw(ctx, w, h, t) {
            const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
            sky.addColorStop(0, '#0d0015'); sky.addColorStop(1, '#3d0060');
            ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.6);
            const gnd = ctx.createLinearGradient(0, h * 0.6, 0, h);
            gnd.addColorStop(0, '#0d001f'); gnd.addColorStop(1, '#060010');
            ctx.fillStyle = gnd; ctx.fillRect(0, h * 0.6, w, h * 0.4);

            const VPX = w / 2, VPY = h * 0.6;
            const scrollOffset = (t * 0.04) % 40;
            ctx.save();
            ctx.strokeStyle = 'rgba(255,0,200,0.2)';
            for (let i = -10; i <= 10; i++) {
                const startX = VPX + i * 40;
                ctx.beginPath(); ctx.moveTo(VPX, VPY); ctx.lineTo(startX * 3 - VPX * 2, h); ctx.stroke();
            }
            for (let i = 0; i < 12; i++) {
                const yy = VPY + (i * i * 3 + scrollOffset);
                if (yy > h) break;
                ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
            }
            ctx.restore();
        }
    },
    lava: {
        draw(ctx, w, h, t) {
            ctx.fillStyle = '#100500'; ctx.fillRect(0, 0, w, h);
            [
                { x: w * 0.3, y: h * 0.4, r: w * 0.5, hue: 20 },
                { x: w * 0.7, y: h * 0.7, r: w * 0.4, hue: 10 },
            ].forEach((b, i) => {
                const wobble = Math.sin(t * 0.0005 + i) * 20;
                const lg = ctx.createRadialGradient(b.x + wobble, b.y, 0, b.x, b.y, b.r + wobble);
                lg.addColorStop(0, `hsla(${b.hue}, 100%, 50%, 0.1)`);
                lg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
            });
            this._cracks = this._cracks || Array.from({ length: 50 }, () => ({
                x1: Math.random() * w, y1: Math.random() * h,
                a: Math.random() * Math.PI * 2, l: 30 + Math.random() * 50
            }));
            ctx.strokeStyle = 'rgba(255,60,0,0.15)'; ctx.lineWidth = 1;
            this._cracks.forEach(c => {
                ctx.beginPath(); ctx.moveTo(c.x1, c.y1); ctx.lineTo(c.x1 + Math.cos(c.a) * c.l, c.y1 + Math.sin(c.a) * c.l); ctx.stroke();
            });
        }
    },
    cosmic_dust: {
        draw(ctx, w, h, t) {
            const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, h * 0.8);
            g.addColorStop(0, '#050a15'); g.addColorStop(1, '#02040a');
            ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

            this._dust = this._dust || Array.from({ length: 15 }, () => ({
                x: Math.random() * w, y: Math.random() * h,
                r: Math.random() * w * 0.4 + w * 0.2, hue: Math.random() * 60 + 200,
                vx: (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.2
            }));

            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            this._dust.forEach(d => {
                d.x += d.vx; d.y += d.vy;
                if (d.x < -d.r) d.x = w + d.r; if (d.x > w + d.r) d.x = -d.r;
                if (d.y < -d.r) d.y = h + d.r; if (d.y > h + d.r) d.y = -d.r;

                const rg = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
                rg.addColorStop(0, `hsla(${d.hue}, 100%, 50%, 0.03)`);
                rg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
            });
            ctx.restore();
        }
    },
    neon_rhythm: {
        draw(ctx, w, h, t) {
            ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, w, h);

            // Background pulse grid
            const pulse = Math.sin(t * 0.002) * 0.5 + 0.5;
            ctx.strokeStyle = `rgba(130, 0, 255, ${0.1 + pulse * 0.05})`;
            ctx.lineWidth = 2;
            const size = 100;
            const offset = (t * 0.02) % size;

            ctx.beginPath();
            for (let x = offset; x < w; x += size) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
            for (let y = offset; y < h; y += size) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
            ctx.stroke();

            // Center glow
            const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.6);
            g.addColorStop(0, `rgba(100, 0, 255, ${0.1 * pulse})`);
            g.addColorStop(1, 'transparent');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
        }
    },
    chaos_cloud: {
        draw(ctx, w, h, t) {
            ctx.fillStyle = '#020005'; ctx.fillRect(0, 0, w, h);

            this._blobs = this._blobs || Array.from({ length: 8 }, () => ({
                x: Math.random() * w, y: Math.random() * h,
                r: Math.random() * w * 0.5 + w * 0.3,
                hue: Math.random() * 40 + 260, // Purples/Blues
                vx: (Math.random() - 0.5) * 0.15,
                vy: (Math.random() - 0.5) * 0.15
            }));

            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            this._blobs.forEach(b => {
                b.x += b.vx; b.y += b.vy;
                if (b.x < -b.r) b.x = w + b.r; if (b.x > w + b.r) b.x = -b.r;
                if (b.y < -b.r) b.y = h + b.r; if (b.y > h + b.r) b.y = -b.r;

                const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
                rg.addColorStop(0, `hsla(${b.hue}, 100%, 40%, 0.04)`);
                rg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
            });
            ctx.restore();
        }
    },
    underwater_abyss: {
        draw(ctx, w, h, t) {
            // Deep blue gradient
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#001a33');
            g.addColorStop(1, '#000810');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);

            this._dust = this._dust || Array.from({ length: 40 }, () => ({
                x: Math.random() * w, y: Math.random() * h,
                s: 1 + Math.random() * 2,
                o: Math.random(),
                v: 0.2 + Math.random() * 0.3
            }));

            // Drifting marine snow
            ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
            this._dust.forEach(d => {
                d.y -= d.v;
                if (d.y < 0) d.y = h;
                ctx.beginPath();
                ctx.arc(d.x + Math.sin(t * 0.001 + d.o) * 10, d.y, d.s, 0, Math.PI * 2);
                ctx.fill();
            });

            // Sunbeams (god rays)
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const rays = ctx.createRadialGradient(w * 0.5, -h * 0.2, 0, w * 0.5, -h * 0.2, h * 1.2);
            rays.addColorStop(0, `rgba(100, 200, 255, ${0.1 + Math.sin(t * 0.0005) * 0.05})`);
            rays.addColorStop(1, 'transparent');
            ctx.fillStyle = rays;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }
    }
};
