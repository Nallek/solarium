import { CONJUNCTION_DEFS, FLORA_DEFS, LENS_DEFS, RING_DEFS } from '../game/data';
import { ComputedSnapshot, GameState, RingId } from '../game/types';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

interface Whisper {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

export interface SceneCallbacks {
  onFocusStart: () => void;
  onFocusEnd: () => void;
  onSunstoneTap: () => void;
  onVisitorTap: () => void;
}

export class ConservatoryCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 360;
  private height = 240;
  private dpr = 1;
  private motes: Mote[] = [];
  private ripples: Ripple[] = [];
  private whispers: Whisper[] = [];
  private focusIntensity = 0;
  private isPointerHolding = false;
  private pointerDownAt = 0;
  private lastVisitorHit = { x: -100, y: -100, r: 28 };
  private time = 0;
  private callbacks: SceneCallbacks;

  constructor(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unsupported');
    this.ctx = ctx;
    this.callbacks = callbacks;

    for (let i = 0; i < 22; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.008,
        vy: -0.004 - Math.random() * 0.009,
        r: 1 + Math.random() * 1.9,
        alpha: 0.14 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.bindPointer();
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  addRipple(color = '#C4913E', maxR = 95, cxRatio = 0.5, cyRatio = 0.66): void {
    this.ripples.push({
      x: this.width * cxRatio,
      y: this.height * cyRatio,
      r: 10,
      maxR,
      alpha: 0.55,
      color,
    });
  }

  addWhisper(text: string, color = '#9E7534', cxRatio = 0.5, cyRatio = 0.54): void {
    if (this.whispers.length > 5) this.whispers.shift();
    this.whispers.push({
      x: this.width * cxRatio + (Math.random() - 0.5) * 32,
      y: this.height * cyRatio,
      text,
      color,
      age: 0,
      life: 1.5,
    });
  }

  private bindPointer(): void {
    const getPos = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      const pos = getPos(e);
      const dx = pos.x - this.lastVisitorHit.x;
      const dy = pos.y - this.lastVisitorHit.y;
      if (Math.hypot(dx, dy) <= this.lastVisitorHit.r) {
        this.callbacks.onVisitorTap();
        return;
      }

      this.isPointerHolding = true;
      this.pointerDownAt = performance.now();
      this.callbacks.onFocusStart();
      this.canvas.setPointerCapture?.(e.pointerId);
    });

    const endHold = () => {
      if (!this.isPointerHolding) return;
      const heldMs = performance.now() - this.pointerDownAt;
      this.isPointerHolding = false;
      this.callbacks.onFocusEnd();
      if (heldMs < 260) {
        this.callbacks.onSunstoneTap();
        this.addRipple('#C7923E', 76, 0.5, 0.68);
      }
    };

    this.canvas.addEventListener('pointerup', endHold);
    this.canvas.addEventListener('pointercancel', endHold);
    this.canvas.addEventListener('pointerleave', () => {
      if (this.isPointerHolding) endHold();
    });
  }

  render(state: GameState, snap: ComputedSnapshot, dt: number, isFocusing: boolean): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const dark = state.settings.theme === 'nocturne';
    const motion = state.settings.reducedMotion ? 0.15 : 1;

    this.time += dt * motion;
    const targetFocus = isFocusing || state.socketedLenses.includes('solar_condenser') ? 1 : 0;
    this.focusIntensity += (targetFocus - this.focusIntensity) * Math.min(1, dt * 6);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Seasonal Sky Wash
    const season = snap.activeSeason;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, dark ? season.darkSkyTop : season.skyTop);
    grad.addColorStop(1, dark ? season.darkSkyBottom : season.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft zenith radial glow
    const sunGlow = ctx.createRadialGradient(w * 0.5, h * 0.12, 6, w * 0.5, h * 0.25, w * 0.72);
    const glowAlpha = (dark ? 0.12 : 0.28) + this.focusIntensity * 0.12;
    sunGlow.addColorStop(0, dark ? `rgba(218, 178, 108, ${glowAlpha})` : `rgba(255, 246, 224, ${glowAlpha + 0.18})`);
    sunGlow.addColorStop(1, 'rgba(255, 245, 225, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // 2. Soft Sunbeams (very gentle)
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(this.time * 0.28 + i * 1.9) * 14;
      const bx = w * (0.28 + i * 0.22) + sway;
      const beamGrad = ctx.createLinearGradient(bx, 0, bx + 24, h * 0.85);
      const a = (dark ? 0.035 : 0.075) * (0.7 + 0.3 * Math.sin(this.time * 0.4 + i));
      beamGrad.addColorStop(0, `rgba(235, 206, 148, ${a})`);
      beamGrad.addColorStop(1, 'rgba(235, 206, 148, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(bx - 16, 0);
      ctx.lineTo(bx + 22, 0);
      ctx.lineTo(bx + 62, h);
      ctx.lineTo(bx - 12, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2b. Quiet hillside horizon & subtle solar meridian arc
    ctx.save();
    // Distant misty hills
    ctx.fillStyle = dark ? 'rgba(30, 42, 48, 0.55)' : 'rgba(196, 186, 166, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.24, h * 0.58, w * 0.52, h * 0.69);
    ctx.quadraticCurveTo(w * 0.78, h * 0.78, w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = dark ? 'rgba(24, 33, 40, 0.72)' : 'rgba(182, 170, 148, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.79);
    ctx.quadraticCurveTo(w * 0.36, h * 0.68, w * 0.68, h * 0.77);
    ctx.quadraticCurveTo(w * 0.88, h * 0.82, w, h * 0.74);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Faint engraved meridian arc in upper sky
    ctx.strokeStyle = dark ? 'rgba(206, 174, 118, 0.10)' : 'rgba(154, 120, 66, 0.12)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.84, Math.min(w * 0.42, h * 0.7), Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 3. Glass Conservatory Dome Architecture (Chapter 2+)
    const domeCx = w * 0.5;
    const domeBottom = h * 0.88;
    const domeRx = Math.min(w * 0.45, 195);
    const domeRy = h * 0.78;

    if (state.chapter >= 2) {
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(196, 157, 94, 0.24)' : 'rgba(148, 114, 62, 0.25)';
      ctx.lineWidth = 1.25;

      // Outer arch
      ctx.beginPath();
      ctx.ellipse(domeCx, domeBottom, domeRx, domeRy, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Inner mullion ribs
      const ribScales = [0.68, 0.36];
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = dark ? 'rgba(196, 157, 94, 0.14)' : 'rgba(148, 114, 62, 0.16)';
      for (const s of ribScales) {
        ctx.beginPath();
        ctx.ellipse(domeCx, domeBottom, domeRx * s, domeRy, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }

      // Horizontal transom band
      ctx.beginPath();
      ctx.moveTo(domeCx - domeRx * 0.94, domeBottom - domeRy * 0.34);
      ctx.quadraticCurveTo(domeCx, domeBottom - domeRy * 0.41, domeCx + domeRx * 0.94, domeBottom - domeRy * 0.34);
      ctx.stroke();

      // Zenith Oculus (opens brightly in Chapter 5)
      ctx.beginPath();
      ctx.arc(domeCx, domeBottom - domeRy, state.chapter >= 5 ? 16 : 9, 0, Math.PI * 2);
      ctx.fillStyle = state.chapter >= 5
        ? (dark ? 'rgba(165, 148, 212, 0.26)' : 'rgba(247, 232, 192, 0.65)')
        : (dark ? 'rgba(196, 157, 94, 0.12)' : 'rgba(196, 157, 94, 0.18)');
      ctx.fill();
      ctx.stroke();

      // Socketed Lenses as luminous jewels along the dome arch (Chapter 4+)
      if (state.chapter >= 4 && state.socketedLenses.length > 0) {
        const count = state.socketedLenses.length;
        state.socketedLenses.forEach((lensId, idx) => {
          const def = LENS_DEFS.find((l) => l.id === lensId);
          const t = count === 1 ? 0.5 : idx / (count - 1);
          const ang = Math.PI * (1.2 + t * 0.6);
          const lx = domeCx + Math.cos(ang) * domeRx;
          const ly = domeBottom + Math.sin(ang) * domeRy;

          ctx.beginPath();
          ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = dark ? '#20262E' : '#F8F4EC';
          ctx.fill();
          ctx.strokeStyle = def?.accent ?? '#C4913E';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(lx, ly, 2.7, 0, Math.PI * 2);
          ctx.fillStyle = def?.accent ?? '#C4913E';
          ctx.fill();
        });
      }
      ctx.restore();
    }

    // 4. Brass Orrery (Chapter 3+)
    const orreryCy = h * 0.37;
    const orreryMaxR = Math.min(w * 0.26, h * 0.31);
    if (state.chapter >= 3) {
      this.drawOrrery(ctx, state, snap, domeCx, orreryCy, orreryMaxR, dark);
    }

    // 5. Focus Light Beam (when holding Sunstone or Solar Condenser active)
    const basinCy = h * 0.72;
    if (this.focusIntensity > 0.02) {
      ctx.save();
      const beamG = ctx.createLinearGradient(domeCx, 0, domeCx, basinCy);
      beamG.addColorStop(0, `rgba(232, 190, 108, ${0.04 * this.focusIntensity})`);
      beamG.addColorStop(0.7, `rgba(222, 175, 86, ${0.22 * this.focusIntensity})`);
      beamG.addColorStop(1, `rgba(222, 175, 86, ${0.02 * this.focusIntensity})`);
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(domeCx - 12, 0);
      ctx.lineTo(domeCx + 12, 0);
      ctx.lineTo(domeCx + 34, basinCy + 6);
      ctx.lineTo(domeCx - 34, basinCy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 6. Stone Basin & Miniature Living Terrace
    this.drawBasinAndTerrace(ctx, state, snap, domeCx, basinCy, dark);

    // 7. Drifting Motes
    ctx.save();
    for (const m of this.motes) {
      m.x += m.vx * dt * motion;
      m.y += m.vy * dt * motion;
      if (m.y < -0.04) {
        m.y = 1.04;
        m.x = Math.random();
      }
      if (m.x < -0.04) m.x = 1.04;
      if (m.x > 1.04) m.x = -0.04;

      const pulse = 0.65 + 0.35 * Math.sin(this.time * 1.1 + m.phase);
      ctx.fillStyle = dark
        ? `rgba(232, 206, 152, ${m.alpha * pulse})`
        : `rgba(184, 142, 72, ${m.alpha * pulse})`;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 8. Quiet Visitor Mote (interactive!)
    if (state.visitor) {
      const vx = state.visitor.x * w + Math.sin(this.time * 1.4) * 7;
      const vy = state.visitor.y * h + Math.cos(this.time * 1.1) * 5;
      this.lastVisitorHit = { x: vx, y: vy, r: 28 };

      ctx.save();
      const haloR = 17 + Math.sin(this.time * 2.2) * 3;
      const vGrad = ctx.createRadialGradient(vx, vy, 2, vx, vy, haloR);
      vGrad.addColorStop(0, dark ? 'rgba(246, 224, 174, 0.92)' : 'rgba(204, 152, 72, 0.85)');
      vGrad.addColorStop(0.55, dark ? 'rgba(246, 224, 174, 0.22)' : 'rgba(204, 152, 72, 0.22)');
      vGrad.addColorStop(1, 'rgba(204, 152, 72, 0)');
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(vx, vy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Tiny stylized moth/star icon
      ctx.fillStyle = dark ? '#FFF5DC' : '#FFFDF8';
      ctx.beginPath();
      ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = dark ? 'rgba(246, 224, 174, 0.7)' : 'rgba(164, 118, 46, 0.7)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(vx, vy, 10 + Math.sin(this.time * 2.2) * 1.5, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle label underneath
      ctx.font = '500 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dark ? 'rgba(240, 232, 214, 0.88)' : 'rgba(66, 54, 38, 0.86)';
      ctx.fillText(state.visitor.title, vx, vy + 24);
      ctx.restore();
    } else {
      this.lastVisitorHit = { x: -100, y: -100, r: 0 };
    }

    // 9. Ripples & Gentle Whispers
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 3.2) + dt * 16;
      rp.alpha -= dt * 0.45;
      if (rp.alpha <= 0.01) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = this.whispers.length - 1; i >= 0; i--) {
      const wh = this.whispers[i];
      wh.age += dt;
      wh.y -= dt * 15;
      if (wh.age >= wh.life) {
        this.whispers.splice(i, 1);
        continue;
      }
      const p = wh.age / wh.life;
      const alpha = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha * 0.9);
      ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dark ? '#F2E5C8' : wh.color;
      ctx.fillText(wh.text, wh.x, wh.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawOrrery(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    snap: ComputedSnapshot,
    cx: number,
    cy: number,
    maxR: number,
    dark: boolean
  ): void {
    ctx.save();
    const ringIds: RingId[] = snap.aureliaUnlocked ? ['sol', 'luna', 'vesper', 'aurelia'] : ['sol', 'luna', 'vesper'];

    // Soft conjunction aura behind orrery
    if (state.conjunctions.length > 0) {
      const topConj = state.conjunctions[0];
      const cDef = CONJUNCTION_DEFS[topConj.id];
      const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 1.15);
      aura.addColorStop(0, `${cDef.color}33`);
      aura.addColorStop(1, `${cDef.color}00`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zenith hairline
    ctx.strokeStyle = dark ? 'rgba(202, 168, 108, 0.16)' : 'rgba(154, 118, 60, 0.18)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy - maxR * 1.06);
    ctx.lineTo(cx, cy + maxR * 1.06);
    ctx.stroke();

    const orbPos: Partial<Record<RingId, { x: number; y: number }>> = {};

    for (const rId of ringIds) {
      const def = RING_DEFS[rId];
      const r = maxR * def.radiusRatio;
      const rad = ((state.rings[rId].angle - 90) * Math.PI) / 180;
      const ox = cx + Math.cos(rad) * r;
      const oy = cy + Math.sin(rad) * r;
      orbPos[rId] = { x: ox, y: oy };

      // Engraved brass ring
      ctx.strokeStyle = dark ? 'rgba(206, 174, 118, 0.28)' : 'rgba(154, 120, 66, 0.3)';
      ctx.lineWidth = rId === 'sol' ? 1.3 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Delicate cardinal ticks
      for (let t = 0; t < 4; t++) {
        const ta = (t * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ta) * (r - 2.5), cy + Math.sin(ta) * (r - 2.5));
        ctx.lineTo(cx + Math.cos(ta) * (r + 2.5), cy + Math.sin(ta) * (r + 2.5));
        ctx.stroke();
      }
    }

    // Conjunction harmonic threads connecting aligned orbs
    for (const c of state.conjunctions) {
      const cDef = CONJUNCTION_DEFS[c.id];
      ctx.strokeStyle = cDef.color;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.72;
      const pairs: [RingId, RingId][] =
        c.id === 'syzygy'
          ? [
              ['sol', 'luna'],
              ['luna', 'vesper'],
              ['sol', 'vesper'],
            ]
          : c.id === 'eclipse'
          ? [['sol', 'luna']]
          : c.id === 'goldenHour'
          ? [['sol', 'vesper']]
          : [['luna', 'vesper']];
      for (const [a, b] of pairs) {
        const pa = orbPos[a];
        const pb = orbPos[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Draw the celestial bodies
    for (const rId of ringIds) {
      const def = RING_DEFS[rId];
      const pos = orbPos[rId];
      if (!pos) continue;
      const size = rId === 'sol' ? 5.6 : rId === 'luna' ? 4.8 : 4.2;

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, size + 3.2, 0, Math.PI * 2);
      ctx.fillStyle = `${def.color}30`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, size, 0, Math.PI * 2);
      ctx.fillStyle = def.color;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pos.x - 1.2, pos.y - 1.2, size * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.65)';
      ctx.fill();
    }

    // Center pivot
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = dark ? '#D4B06E' : '#A67D3F';
    ctx.fill();

    ctx.restore();
  }

  private drawBasinAndTerrace(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    snap: ComputedSnapshot,
    cx: number,
    cy: number,
    dark: boolean
  ): void {
    ctx.save();

    // Limestone terrace pedestal
    const basinRx = state.chapter >= 2 ? 124 : 74;
    const basinRy = state.chapter >= 2 ? 32 : 22;

    // Soft shadow under basin
    ctx.fillStyle = dark ? 'rgba(6, 10, 15, 0.34)' : 'rgba(92, 76, 54, 0.10)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 10, basinRx * 1.06, basinRy * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone rim
    ctx.fillStyle = dark ? '#2A333E' : '#EAE1D2';
    ctx.strokeStyle = dark ? 'rgba(196, 162, 104, 0.36)' : 'rgba(154, 126, 82, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, basinRx, basinRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Water basin interior
    const waterRx = state.chapter >= 2 ? 36 : 56;
    const waterRy = state.chapter >= 2 ? 12 : 15;
    const waterG = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy, waterRx);
    waterG.addColorStop(0, dark ? '#385866' : '#8EB1BC');
    waterG.addColorStop(1, dark ? '#233640' : '#5D8492');
    ctx.fillStyle = waterG;
    ctx.beginPath();
    ctx.ellipse(cx, cy, waterRx, waterRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mirror shards orbiting rim (Chapter 1+)
    const shardVis = Math.min(state.mirrorShards, 8);
    for (let i = 0; i < shardVis; i++) {
      const ang = (i / Math.max(1, shardVis)) * Math.PI * 2 + this.time * 0.14;
      const sx = cx + Math.cos(ang) * (waterRx + 7);
      const sy = cy + Math.sin(ang) * (waterRy + 3);
      ctx.fillStyle = dark ? '#DFC186' : '#C99A4E';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4);
      ctx.lineTo(sx + 2.5, sy);
      ctx.lineTo(sx, sy + 3);
      ctx.lineTo(sx - 2.5, sy);
      ctx.closePath();
      ctx.fill();
    }

    // Miniature Living Flora on the Terrace (Chapter 2+)
    if (state.chapter >= 2) {
      const planted = Object.values(state.hexes)
        .filter((t) => t.flora !== null && (snap.outerRingUnlocked || t.ring <= 1))
        .sort((a, b) => a.r - b.r);

      for (const tile of planted) {
        if (!tile.flora) continue;
        // Isometric-ish projection of hex (q,r) onto the stone terrace ellipse
        const isoX = (tile.q + tile.r * 0.5) * 32;
        const isoY = tile.r * 9.5;
        const px = cx + isoX;
        const py = cy + isoY - 2;
        const sway = Math.sin(this.time * 1.4 + tile.q * 1.3 + tile.r) * 1.6;
        const def = FLORA_DEFS[tile.flora];

        ctx.save();
        if (tile.flora === 'sunmoss') {
          ctx.fillStyle = def.accent;
          ctx.beginPath();
          ctx.ellipse(px, py, 7.5, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 240, 200, 0.45)';
          ctx.beginPath();
          ctx.ellipse(px - 1.5, py - 1.2, 3.2, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile.flora === 'dewcup') {
          ctx.strokeStyle = def.accent;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(px, py + 2);
          ctx.quadraticCurveTo(px + sway * 0.5, py - 5, px + sway, py - 9);
          ctx.stroke();
          ctx.fillStyle = def.accent;
          ctx.beginPath();
          ctx.arc(px + sway, py - 9.5, 4.2, 0, Math.PI);
          ctx.fill();
          ctx.fillStyle = dark ? '#B8DFE8' : '#EBF7FA';
          ctx.beginPath();
          ctx.arc(px + sway, py - 11.2, 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile.flora === 'amberbell') {
          ctx.strokeStyle = '#6C7D6B';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px, py + 2);
          ctx.quadraticCurveTo(px + sway, py - 12, px + sway + 4, py - 13);
          ctx.stroke();
          const ripe = tile.bloomProgress >= 1;
          ctx.fillStyle = ripe ? '#E5A446' : def.accent;
          ctx.beginPath();
          ctx.arc(px + sway + 4, py - 10, ripe ? 4.3 : 3.1, 0, Math.PI * 2);
          ctx.fill();
          if (ripe) {
            ctx.strokeStyle = 'rgba(235, 178, 76, 0.7)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(px + sway + 4, py - 10, 6.8 + Math.sin(this.time * 3) * 1.2, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (tile.flora === 'moonlily') {
          ctx.strokeStyle = '#6B7E7D';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(px, py + 2);
          ctx.lineTo(px + sway * 0.7, py - 10);
          ctx.stroke();
          ctx.fillStyle = dark ? '#B6ACDE' : def.accent;
          ctx.beginPath();
          ctx.ellipse(px + sway * 0.7 - 2.6, py - 11, 3.6, 2.1, -0.45, 0, Math.PI * 2);
          ctx.ellipse(px + sway * 0.7 + 2.6, py - 11, 3.6, 2.1, 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile.flora === 'glassreed') {
          ctx.strokeStyle = dark ? '#98CBB4' : def.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px - 2, py + 2);
          ctx.lineTo(px - 2 + sway * 0.4, py - 15);
          ctx.moveTo(px + 2.5, py + 2);
          ctx.lineTo(px + 2.5 + sway * 0.5, py - 11);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Central Sunstone (interactive heart of the conservatory)
    const stoneY = cy - 4;
    const pulseR = 13 + Math.sin(this.time * 1.7) * 0.9 + this.focusIntensity * 2.4;

    const stoneHalo = ctx.createRadialGradient(cx, stoneY, 3, cx, stoneY, pulseR * 2.1);
    stoneHalo.addColorStop(0, `rgba(230, 184, 96, ${0.38 + this.focusIntensity * 0.35})`);
    stoneHalo.addColorStop(1, 'rgba(230, 184, 96, 0)');
    ctx.fillStyle = stoneHalo;
    ctx.beginPath();
    ctx.arc(cx, stoneY, pulseR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    const stoneGrad = ctx.createRadialGradient(cx - 3, stoneY - 4, 2, cx, stoneY, pulseR);
    stoneGrad.addColorStop(0, '#FFF2CE');
    stoneGrad.addColorStop(0.6, '#CE9B4B');
    stoneGrad.addColorStop(1, '#986C2D');
    ctx.fillStyle = stoneGrad;
    ctx.beginPath();
    ctx.arc(cx, stoneY, pulseR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // Subtle hint text only in very early Chapter 1
    if (state.chapter === 1 && state.lifetimeEarned.light < 35) {
      ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dark ? 'rgba(235, 224, 200, 0.68)' : 'rgba(84, 68, 46, 0.65)';
      ctx.fillText('Hold or touch the Sunstone to gather light', cx, cy + basinRy + 18);
    }

    ctx.restore();
  }
}
