// Painterly storybook & matte figurine Canvas 2D renderer for "第一天 · Day One"

const INK = '#3b3530';

export class StorybookRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    this.grainPattern = this._createPaperGrain();
    this.boulderShape = this._createBoulderPoly(14);
    this.grassTufts = this._createGrassTufts(46);
    this.pebbles = this._createPebbles(68);
    this.mistBands = this._createMistBands(6);
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
    this.dpr = Math.min(dpr || 1, 2);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _createPaperGrain() {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const g = c.getContext('2d');
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 115 + Math.floor(Math.random() * 48);
      img.data[i] = v + 4;
      img.data[i + 1] = v + 1;
      img.data[i + 2] = v - 4;
      img.data[i + 3] = Math.floor(Math.random() * 19);
    }
    g.putImageData(img, 0, 0);
    return this.ctx.createPattern(c, 'repeat');
  }

  _createBoulderPoly(count) {
    const pts = [];
    // Deterministic hand-carved silhouette
    const offsets = [0.95, 1.04, 0.98, 1.07, 1.01, 0.93, 1.03, 0.96, 1.06, 0.99, 0.92, 1.02, 0.97, 1.03];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = offsets[i % offsets.length];
      pts.push({ a, r });
    }
    return pts;
  }

  _createGrassTufts(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        u: -0.25 + (i / n) * 1.5 + (Math.sin(i * 12.7) * 0.015),
        h: 7 + (i * 7 % 11),
        blades: 2 + (i % 3),
        depth: (i * 19 % 50) * 0.8,
        phase: i * 1.7,
      });
    }
    return arr;
  }

  _createPebbles(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      const s = Math.sin(i * 43.17) * 10000;
      const frac = s - Math.floor(s);
      const s2 = Math.sin(i * 91.31) * 10000;
      const frac2 = s2 - Math.floor(s2);
      arr.push({
        u: -0.22 + frac * 1.44,
        depth: 6 + frac2 * 145,
        rx: 2 + (i % 7) * 1.5,
        ry: 1.4 + (i % 5) * 0.95,
        rot: frac * Math.PI,
        tone: i % 3,
      });
    }
    return arr;
  }

  _createMistBands(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        x: i / n,
        y: 0.24 + (i % 3) * 0.21,
        w: 0.42 + (i % 2) * 0.24,
        h: 0.14 + (i % 3) * 0.05,
        speed: 0.008 + (i % 3) * 0.005,
        alpha: 0.14 + (i % 2) * 0.08,
      });
    }
    return arr;
  }

  // Compute screen coordinates for a point along the slope u in [-0.3, 1.3]
  getSlopePoint(state, u) {
    const w = this.width;
    const h = this.height;
    const pivotX = w * 0.50;
    const pivotY = h * 0.64;
    const slopeLen = Math.min(w * 0.78, h * 1.45);
    const angle = state.slopeAngle; // radians, positive = uphill left-to-right

    // Local distance from center of slope (u=0.45 is center-ish)
    const dist = (u - 0.45) * slopeLen;
    let x = pivotX + Math.cos(angle) * dist;
    let y = pivotY - Math.sin(angle) * dist;

    // Chapter 6 undulating terrain wave
    if (state.waveAmp > 0.001) {
      const wave =
        Math.sin(u * 7.2 - state.wavePhase) * state.waveAmp * 26 +
        Math.cos(u * 4.1 + state.wavePhase * 0.6) * state.waveAmp * 14;
      y += wave;
    }

    return { x, y };
  }

  // Local tangent angle at point u (in radians, positive = uphill)
  getLocalAngle(state, u) {
    const p1 = this.getSlopePoint(state, u - 0.01);
    const p2 = this.getSlopePoint(state, u + 0.01);
    return Math.atan2(p1.y - p2.y, p2.x - p1.x);
  }

  render(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const scale = Math.max(0.68, Math.min(1.18, Math.min(w / 1100, h / 620)));

    ctx.save();

    // Subtle micro screen shake
    if (state.shake > 0.1) {
      const sx = (Math.random() - 0.5) * state.shake * 4;
      const sy = (Math.random() - 0.5) * state.shake * 3;
      ctx.translate(sx, sy);
    }

    this._drawSky(ctx, w, h, state);
    this._drawDistantHills(ctx, w, h, state);
    this._drawMist(ctx, w, h, state, 0.55);

    // Subtle sky whisper text
    if (state.whisperAlpha > 0.01 && state.whisperText) {
      this._drawWhisper(ctx, w, h, state.whisperText, state.whisperAlpha);
    }

    // Slope + surface details
    this._drawSlope(ctx, w, h, state, scale);

    // Flag at flagU
    this._drawFlag(ctx, state, scale);

    // Chapter 5 polite hands from mist
    if (state.handProgress > 0.001) {
      this._drawSplitHands(ctx, state, scale);
    }

    // Boulder + crow / cat / clutter
    this._drawBoulder(ctx, state, scale);

    // Protagonist
    this._drawBoy(ctx, state, scale);

    // Resting keepsakes softly glowing on the ground in true ending
    if (state.restingGlow > 0.02) {
      this._drawRestingKeepsakes(ctx, state, scale);
    }

    // Boy's quiet thought bubble
    if (state.thoughtAlpha > 0.02 && state.thoughtText) {
      this._drawThoughtBubble(ctx, state, scale);
    }

    // Particles (dust, breath, wind, notes, rain)
    this._drawParticles(ctx, state, scale);
    if (state.rainLevel > 0.02) {
      this._drawRain(ctx, w, h, state);
    }

    // Foreground soft mist drift
    this._drawMist(ctx, w, h, state, 0.32);

    // Watercolor paper grain + gentle vignette
    this._drawPaperFinish(ctx, w, h, state);

    ctx.restore();
  }

  _drawSky(ctx, w, h, state) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    const warm = state.endingWarmth || 0;
    const rain = state.rainLevel || 0;

    // Interpolate overcast ash grey -> rain slate -> warm resting mist
    const topR = Math.round(220 - rain * 22 + warm * 14);
    const topG = Math.round(217 - rain * 16 + warm * 8);
    const topB = Math.round(211 - rain * 8 - warm * 6);

    const botR = Math.round(191 - rain * 20 + warm * 18);
    const botG = Math.round(186 - rain * 14 + warm * 10);
    const botB = Math.round(177 - rain * 6 - warm * 10);

    grad.addColorStop(0, `rgb(${topR},${topG},${topB})`);
    grad.addColorStop(0.65, `rgb(${Math.round((topR + botR) / 2)},${Math.round((topG + botG) / 2)},${Math.round((topB + botB) / 2)})`);
    grad.addColorStop(1, `rgb(${botR},${botG},${botB})`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft diffused overcast sun glow in ending warmth
    if (warm > 0.02) {
      const sunGrad = ctx.createRadialGradient(w * 0.72, h * 0.24, 10, w * 0.72, h * 0.24, w * 0.45);
      sunGrad.addColorStop(0, `rgba(248, 232, 200, ${0.32 * warm})`);
      sunGrad.addColorStop(1, 'rgba(248, 232, 200, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  _drawDistantHills(ctx, w, h, state) {
    const t = state.time;
    ctx.save();
    // Far ridge
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 40) {
      const nx = x / w;
      const y = h * 0.54 - nx * h * 0.14 + Math.sin(nx * 5.2 + 0.8) * 22 + Math.cos(nx * 2.3) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(155, 149, 140, 0.26)';
    ctx.fill();

    // Mid misty ridge
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 36) {
      const nx = x / w;
      const y = h * 0.65 - nx * h * 0.19 + Math.sin(nx * 4.4 + 2.2 + t * 0.015) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(136, 127, 117, 0.28)';
    ctx.fill();
    ctx.restore();
  }

  _drawMist(ctx, w, h, state, mult) {
    ctx.save();
    const drift = state.time * (1 + state.windStrength * 3.5);
    for (const band of this.mistBands) {
      const cx = (((band.x + drift * band.speed) % 1.45) - 0.22) * w;
      const cy = band.y * h;
      const rx = band.w * w * 0.5;
      const ry = band.h * h * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      g.addColorStop(0, `rgba(236, 233, 227, ${band.alpha * mult})`);
      g.addColorStop(1, 'rgba(236, 233, 227, 0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawWhisper(ctx, w, h, text, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.78;
    ctx.font = '400 15px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
    ctx.fillStyle = '#4c443e';
    ctx.textAlign = 'center';
    ctx.fillText(text, w * 0.5, h * 0.22);
    ctx.restore();
  }

  _drawSlope(ctx, w, h, state, scale) {
    const steps = 48;
    const startU = -0.35;
    const endU = 1.45;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = startU + (i / steps) * (endU - startU);
      pts.push({ u, ...this.getSlopePoint(state, u) });
    }

    // Main hillside body gradient
    const g = ctx.createLinearGradient(0, h * 0.35, 0, h);
    g.addColorStop(0, '#968674');
    g.addColorStop(0.35, '#7e6f5f');
    g.addColorStop(1, '#584d42');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x - 120, h + 180);
    ctx.lineTo(pts[0].x - 120, pts[0].y);
    for (const p of pts) {
      ctx.lineTo(p.x, p.y);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x + 120, last.y);
    ctx.lineTo(last.x + 120, h + 180);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Subtle sunlit ridge highlight along top crust
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y + 1);
      else ctx.lineTo(pts[i].x, pts[i].y + 1);
    }
    ctx.strokeStyle = 'rgba(218, 208, 194, 0.45)';
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    // Charcoal storybook top line
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.strokeStyle = 'rgba(66, 57, 49, 0.58)';
    ctx.lineWidth = 1.5 * scale;
    ctx.stroke();

    // Clip to hill interior for pebbles & texture strokes
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x - 120, h + 180);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(last.x + 120, h + 180);
    ctx.closePath();
    ctx.clip();

    // Scattered earthy pebbles
    const tones = ['rgba(68, 60, 52, 0.48)', 'rgba(176, 165, 149, 0.38)', 'rgba(92, 81, 70, 0.45)'];
    for (const pb of this.pebbles) {
      const sp = this.getSlopePoint(state, pb.u);
      ctx.save();
      ctx.translate(sp.x, sp.y + pb.depth * scale);
      ctx.rotate(pb.rot - state.slopeAngle);
      ctx.fillStyle = tones[pb.tone];
      ctx.beginPath();
      ctx.ellipse(0, 0, pb.rx * scale, pb.ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Dry grass tufts along the ridge
    const windSway = Math.sin(state.time * (2.2 + state.windStrength * 5));
    ctx.strokeStyle = 'rgba(84, 74, 59, 0.62)';
    ctx.lineWidth = 1.2 * scale;
    ctx.lineCap = 'round';
    for (const gt of this.grassTufts) {
      const sp = this.getSlopePoint(state, gt.u);
      const baseY = sp.y + gt.depth * 0.12 * scale;
      for (let b = 0; b < gt.blades; b++) {
        const lean = (b - (gt.blades - 1) / 2) * 4.5 + windSway * (2.5 + state.windStrength * 10);
        const bh = gt.h * scale * (0.8 + (b % 2) * 0.25);
        ctx.beginPath();
        ctx.moveTo(sp.x + (b - 1) * 2.2 * scale, baseY);
        ctx.quadraticCurveTo(sp.x + lean * 0.5, baseY - bh * 0.6, sp.x + lean, baseY - bh);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _drawFlag(ctx, state, scale) {
    const p = this.getSlopePoint(state, state.flagU);
    const poleH = 68 * scale;
    const flutter = Math.sin(state.time * (4.2 + state.windStrength * 7)) * (4 + state.windStrength * 6) * scale;

    ctx.save();
    ctx.translate(p.x, p.y);
    // Slightly crooked pole like our concept art
    ctx.rotate(0.05);

    // Pole shadow
    ctx.strokeStyle = 'rgba(54, 46, 39, 0.22)';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-16 * scale, 5 * scale);
    ctx.stroke();

    // Crooked iron flagpole
    ctx.strokeStyle = '#524942';
    ctx.lineWidth = 2.4 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-2 * scale, -poleH * 0.5, 1.5 * scale, -poleH);
    ctx.stroke();

    // Tiny finial knob
    ctx.fillStyle = '#524942';
    ctx.beginPath();
    ctx.arc(1.5 * scale, -poleH, 2.4 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Muted rust-red cloth pennant (#a95a4c)
    const fx = 2 * scale;
    const fy = -poleH + 4 * scale;
    ctx.fillStyle = '#a95a4c';
    ctx.strokeStyle = '#6f3a31';
    ctx.lineWidth = 1.1 * scale;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 18 * scale, fy + 2 * scale + flutter * 0.4, fx + 34 * scale, fy + 10 * scale + flutter);
    ctx.quadraticCurveTo(fx + 18 * scale, fy + 18 * scale + flutter * 0.5, fx, fy + 24 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle DAY 2 label on flag
    if (state.chapter && state.chapter.flagText) {
      ctx.fillStyle = 'rgba(246, 239, 230, 0.85)';
      ctx.font = `600 ${Math.round(7.5 * scale)}px -apple-system, sans-serif`;
      ctx.fillText('D2', fx + 5 * scale, fy + 15 * scale + flutter * 0.25);
    }

    ctx.restore();
  }

  _drawBoulder(ctx, state, scale) {
    const u = state.boulderU;
    const p = this.getSlopePoint(state, u);
    const localAngle = this.getLocalAngle(state, u);
    const r = state.boulderRadius * scale;

    // Normal vector perpendicular to slope (upward)
    const nx = -Math.sin(localAngle);
    const ny = -Math.cos(localAngle);

    // Slight lumpy wobble in Chapter 5 when clutter is attached
    const wobble = state.clutter.length > 0 ? Math.sin(state.boulderRot * 2) * Math.min(3.5, state.clutter.length * 0.9) * scale : 0;

    const cx = p.x + nx * (r * 0.92 + wobble);
    const cy = p.y + ny * (r * 0.92 + wobble);

    // Save screen center for other elements (crow, hands, particles)
    state.boulderScreen = { x: cx, y: cy, r, groundX: p.x, groundY: p.y };

    ctx.save();

    // Contact shadow on slope
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-localAngle);
    ctx.fillStyle = 'rgba(42, 36, 31, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale, r * 0.92, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Main rotating boulder
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.boulderRot);

    const isSplit = state.boulderSplit > 0.02;

    const drawStoneBody = (clipMode) => {
      ctx.save();
      if (clipMode === 'bottom') {
        ctx.beginPath();
        ctx.rect(-r * 1.4, 0, r * 2.8, r * 1.5);
        ctx.clip();
      } else if (clipMode === 'top') {
        ctx.beginPath();
        ctx.rect(-r * 1.4, -r * 1.5, r * 2.8, r * 1.5);
        ctx.clip();
      }

      // Organic polygon path
      ctx.beginPath();
      this.boulderShape.forEach((pt, idx) => {
        const px = Math.cos(pt.a) * pt.r * r;
        const py = Math.sin(pt.a) * pt.r * r;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();

      // Matte weathered stone shading
      const sg = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
      sg.addColorStop(0, '#aba297');
      sg.addColorStop(0.55, '#867d73');
      sg.addColorStop(1, '#58514a');
      ctx.fillStyle = sg;
      ctx.fill();

      // Facet cracks & hand-drawn ink lines
      ctx.strokeStyle = 'rgba(54, 48, 43, 0.35)';
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.25);
      ctx.lineTo(-r * 0.12, 0.05 * r);
      ctx.lineTo(r * 0.22, -r * 0.18);
      ctx.moveTo(-r * 0.12, 0.05 * r);
      ctx.lineTo(r * 0.08, r * 0.52);
      ctx.stroke();

      // Mossy/weathered patches
      ctx.fillStyle = 'rgba(115, 118, 98, 0.24)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, r * 0.32, r * 0.24, r * 0.14, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Outer storybook ink stroke
      ctx.beginPath();
      this.boulderShape.forEach((pt, idx) => {
        const px = Math.cos(pt.a) * pt.r * r;
        const py = Math.sin(pt.a) * pt.r * r;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(56, 49, 44, 0.78)';
      ctx.lineWidth = 2 * scale;
      ctx.stroke();

      // Iconic details from our key art: Band-aid + Sticky Notes!
      // Beige band-aid
      ctx.save();
      ctx.translate(-r * 0.14, r * 0.12);
      ctx.rotate(-0.52);
      ctx.fillStyle = '#cbb396';
      ctx.strokeStyle = 'rgba(72, 58, 46, 0.65)';
      ctx.lineWidth = 1.1 * scale;
      this._roundRect(ctx, -14 * scale, -5 * scale, 28 * scale, 10 * scale, 4 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dccab3';
      ctx.fillRect(-4.5 * scale, -4 * scale, 9 * scale, 8 * scale);
      ctx.restore();

      // Pale yellow sticky note
      ctx.save();
      ctx.translate(-r * 0.48, -r * 0.16);
      ctx.rotate(0.18);
      ctx.fillStyle = '#e5dba6';
      ctx.strokeStyle = 'rgba(80, 72, 54, 0.45)';
      ctx.lineWidth = 1 * scale;
      ctx.fillRect(-8 * scale, -8 * scale, 16 * scale, 16 * scale);
      ctx.strokeRect(-8 * scale, -8 * scale, 16 * scale, 16 * scale);
      ctx.restore();

      // Dusty rose sticky note
      ctx.save();
      ctx.translate(r * 0.46, -r * 0.08);
      ctx.rotate(-0.22);
      ctx.fillStyle = '#d9b5ae';
      ctx.strokeStyle = 'rgba(85, 62, 58, 0.45)';
      ctx.lineWidth = 1 * scale;
      ctx.fillRect(-7.5 * scale, -7.5 * scale, 15 * scale, 15 * scale);
      ctx.strokeRect(-7.5 * scale, -7.5 * scale, 15 * scale, 15 * scale);
      ctx.restore();

      // Chapter 4 stuck polite notes on stone
      for (const note of state.stuckNotes) {
        ctx.save();
        ctx.rotate(note.angle);
        ctx.translate(0, -r * 0.72);
        ctx.fillStyle = '#ece8df';
        ctx.strokeStyle = 'rgba(65, 58, 52, 0.5)';
        ctx.lineWidth = 1 * scale;
        ctx.fillRect(-13 * scale, -7 * scale, 26 * scale, 14 * scale);
        ctx.strokeRect(-13 * scale, -7 * scale, 26 * scale, 14 * scale);
        ctx.strokeStyle = 'rgba(80, 74, 68, 0.35)';
        ctx.beginPath();
        ctx.moveTo(-9 * scale, -2 * scale);
        ctx.lineTo(9 * scale, -2 * scale);
        ctx.moveTo(-9 * scale, 2.5 * scale);
        ctx.lineTo(4 * scale, 2.5 * scale);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    if (!isSplit) {
      drawStoneBody('full');
    } else {
      // Lower lumpy half stays on slope
      drawStoneBody('bottom');
      // Clean upper half lifted gently away by the polite hands!
      ctx.save();
      ctx.rotate(-state.boulderRot);
      ctx.translate(0, -state.boulderSplit * 220 * scale);
      ctx.rotate(state.boulderRot * 0.25);
      drawStoneBody('top');
      ctx.restore();
    }

    // Chapter 5 attached stray clutter items around boulder perimeter
    for (const item of state.clutter) {
      ctx.save();
      ctx.rotate(item.angle);
      ctx.translate(0, -r * 1.02);
      this._drawClutterItem(ctx, item.kind, scale);
      ctx.restore();
    }

    ctx.restore(); // end boulder rotation

    // Chapter 2 subtle dangling paper tag ("投入 / 产出")
    if (state.chapter && state.chapter.showTag && !state.isResting) {
      this._drawEffortTag(ctx, cx + r * 0.85, cy + r * 0.1, state, scale);
    }

    // Crow perched calmly on top of the boulder!
    if (state.crow.visible && !isSplit) {
      this._drawCrow(ctx, state, scale);
    }

    // Little stray black cat curled up on boulder during True Ending!
    if (state.catAlpha > 0.02) {
      this._drawCat(ctx, cx - r * 0.15, cy - r * 0.94, state, scale);
    }

    ctx.restore();
  }

  _drawClutterItem(ctx, kind, scale) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * scale;
    if (kind === 'mug') {
      ctx.fillStyle = '#ddd6ca';
      ctx.fillRect(-7 * scale, -14 * scale, 14 * scale, 14 * scale);
      ctx.strokeRect(-7 * scale, -14 * scale, 14 * scale, 14 * scale);
      ctx.beginPath();
      ctx.arc(7 * scale, -7 * scale, 4 * scale, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    } else if (kind === 'tube') {
      ctx.fillStyle = '#e5dfd2';
      ctx.save();
      ctx.rotate(0.35);
      ctx.fillRect(-16 * scale, -7 * scale, 32 * scale, 8 * scale);
      ctx.strokeRect(-16 * scale, -7 * scale, 32 * scale, 8 * scale);
      ctx.restore();
    } else if (kind === 'stack') {
      ctx.fillStyle = '#ede8de';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect((-12 + i) * scale, (-5 - i * 4) * scale, 24 * scale, 4 * scale);
        ctx.strokeRect((-12 + i) * scale, (-5 - i * 4) * scale, 24 * scale, 4 * scale);
      }
    } else if (kind === 'stool') {
      ctx.fillStyle = '#9d8771';
      ctx.fillRect(-11 * scale, -15 * scale, 22 * scale, 5 * scale);
      ctx.strokeRect(-11 * scale, -15 * scale, 22 * scale, 5 * scale);
      ctx.beginPath();
      ctx.moveTo(-8 * scale, -10 * scale);
      ctx.lineTo(-10 * scale, 0);
      ctx.moveTo(8 * scale, -10 * scale);
      ctx.lineTo(10 * scale, 0);
      ctx.stroke();
    }
  }

  _drawEffortTag(ctx, x, y, state, scale) {
    const sway = Math.sin(state.time * 2.5) * 0.08 + state.boulderVel * 0.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sway);
    ctx.strokeStyle = 'rgba(72, 64, 56, 0.55)';
    ctx.lineWidth = 1 * scale;
    ctx.beginPath();
    ctx.moveTo(-6 * scale, 0);
    ctx.lineTo(8 * scale, 10 * scale);
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 240, 232, 0.9)';
    ctx.strokeStyle = 'rgba(72, 64, 56, 0.45)';
    ctx.fillRect(6 * scale, 8 * scale, 56 * scale, 24 * scale);
    ctx.strokeRect(6 * scale, 8 * scale, 56 * scale, 24 * scale);

    const ratio = Math.max(0.08, 0.85 - state.effortSpent * 0.032).toFixed(2);
    ctx.fillStyle = ratio < 0.35 ? '#a95a4c' : '#6c6259';
    ctx.font = `500 ${Math.round(9.5 * scale)}px -apple-system, sans-serif`;
    ctx.fillText(`产出 ${ratio}`, 11 * scale, 23.5 * scale);
    ctx.restore();
  }

  _drawSplitHands(ctx, state, scale) {
    const b = state.boulderScreen;
    if (!b) return;
    const p = state.handProgress;
    const liftY = b.y - b.r * 0.55 - state.boulderSplit * 220 * scale - (1 - p) * 260 * scale;

    ctx.save();
    ctx.globalAlpha = Math.min(0.88, p * 1.4);
    ctx.fillStyle = '#ece8e0';
    ctx.strokeStyle = 'rgba(65, 58, 52, 0.48)';
    ctx.lineWidth = 1.6 * scale;

    // Left & right polite pale gloved hands descending from sky
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(b.x + dir * (b.r * 0.78), liftY);
      ctx.beginPath();
      ctx.moveTo(dir * 14 * scale, -260 * scale);
      ctx.lineTo(dir * 18 * scale, -12 * scale);
      ctx.quadraticCurveTo(dir * 20 * scale, 16 * scale, -dir * 4 * scale, 20 * scale);
      ctx.quadraticCurveTo(-dir * 16 * scale, 16 * scale, -dir * 10 * scale, -8 * scale);
      ctx.lineTo(-dir * 8 * scale, -260 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCrow(ctx, state, scale) {
    const c = state.crow;
    const b = state.boulderScreen;
    let x = c.x;
    let y = c.y;
    if (c.perched && b) {
      x = b.x + b.r * 0.08;
      y = b.y - b.r * 0.97;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(c.facing * scale, scale);

    // Tiny legs
    ctx.strokeStyle = '#2d2926';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(-4, -8);
    ctx.moveTo(3, 0);
    ctx.lineTo(2, -8);
    ctx.stroke();

    // Body
    ctx.fillStyle = '#2c2927';
    ctx.beginPath();
    ctx.ellipse(0, -13, 12, 7.5, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Tail feathers
    ctx.beginPath();
    ctx.moveTo(9, -11);
    ctx.lineTo(20, -6);
    ctx.lineTo(17, -13);
    ctx.closePath();
    ctx.fill();

    // Flapping wing if airborne
    if (!c.perched) {
      const flap = Math.sin(state.time * 22) * 14;
      ctx.beginPath();
      ctx.moveTo(-2, -15);
      ctx.quadraticCurveTo(6, -26 + flap, 16, -18 + flap);
      ctx.lineTo(4, -12);
      ctx.closePath();
      ctx.fill();
    }

    // Head (with occasional subtle bob)
    const bob = c.perched ? Math.sin(state.time * 2.1) * 0.8 : 0;
    ctx.beginPath();
    ctx.arc(-9, -20 + bob, 5.8, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.beginPath();
    ctx.moveTo(-14, -21 + bob);
    ctx.lineTo(-21, -18.5 + bob);
    ctx.lineTo(-13.5, -17.5 + bob);
    ctx.closePath();
    ctx.fillStyle = '#47413c';
    ctx.fill();

    // Calm blank eye dot
    ctx.fillStyle = '#ddd7cc';
    ctx.beginPath();
    ctx.arc(-10.8, -21 + bob, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawCat(ctx, x, y, state, scale) {
    ctx.save();
    ctx.globalAlpha = state.catAlpha;
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Curled-up warm little black cat
    ctx.fillStyle = '#2d2825';
    ctx.beginPath();
    ctx.ellipse(0, -6, 15, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head resting on paws
    ctx.beginPath();
    ctx.arc(-10, -11, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Two pointed ears
    ctx.beginPath();
    ctx.moveTo(-15, -16);
    ctx.lineTo(-16, -23);
    ctx.lineTo(-10, -18);
    ctx.moveTo(-8, -17);
    ctx.lineTo(-5, -23);
    ctx.lineTo(-3, -15);
    ctx.fill();

    // Peaceful closed eyes
    ctx.strokeStyle = '#d6cfc3';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(-12, -10.5, 2, 0.1, Math.PI - 0.1);
    ctx.stroke();

    // Gently swaying tail
    const sway = Math.sin(state.time * 1.6) * 4;
    ctx.strokeStyle = '#2d2825';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13, -5);
    ctx.quadraticCurveTo(22, -8 + sway * 0.5, 20, -16 + sway);
    ctx.stroke();

    ctx.restore();
  }

  // Hand-illustrated melancholic protagonist matching our concept sheet
  _drawBoy(ctx, state, scale) {
    const u = state.boyU;
    const p = this.getSlopePoint(state, u);
    const localAngle = this.getLocalAngle(state, u);
    const s = scale * 1.06;

    state.boyScreen = { x: p.x, y: p.y };

    ctx.save();
    ctx.translate(p.x, p.y);

    // Ground shadow
    ctx.save();
    ctx.rotate(-localAngle);
    ctx.fillStyle = 'rgba(42, 36, 31, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 18 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (state.boyPose === 'resting') {
      this._drawBoyResting(ctx, state, s);
      ctx.restore();
      return;
    }

    if (state.boyPose === 'sitting') {
      this._drawBoySitting(ctx, state, s);
      ctx.restore();
      return;
    }

    const pushing = state.boyPose === 'pushing';
    const walkPhase = state.walkPhase;
    const strainTremble = pushing && state.stamina < 0.38 ? Math.sin(state.time * 42) * 1.15 * (1 - state.stamina) : 0;
    const breathe = Math.sin(state.time * (pushing ? 6.2 : 2.1)) * 1.35 * s;
    const lean = pushing ? 0.38 + Math.min(0.28, Math.max(0, localAngle) * 0.42) + (state.strain || 0) * 0.08 : 0.05;

    ctx.scale(s, s);
    ctx.translate(strainTremble, 0);

    const stride = pushing ? Math.sin(walkPhase) * 11 : 0;
    const strideY = pushing ? Math.max(0, -Math.cos(walkPhase)) * 3.5 : 0;
    const strideY2 = pushing ? Math.max(0, Math.cos(walkPhase)) * 3.5 : 0;

    // Back leg
    this._drawLeg(ctx, -3 - stride * 0.65, -24, -8 - stride, -strideY2, true, false);
    // Front leg (with tiny untied shoelace!)
    this._drawLeg(ctx, 3 + stride * 0.65, -24, 6 + stride, -strideY, false, true);

    // Torso (tilts forward when pushing)
    ctx.save();
    ctx.translate(0, -24 + breathe * 0.4);
    ctx.rotate(lean);

    // Back arm (reaching forward when pushing)
    if (pushing) {
      this._drawArm(ctx, 5, -22, 34, -22, '#b0a695');
    }

    // Oversized oatmeal ribbed knit sweater (#c4bba9)
    ctx.fillStyle = '#c4bba9';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.quadraticCurveTo(-13, -15, -9, -28);
    ctx.lineTo(10, -28);
    ctx.quadraticCurveTo(14, -14, 11, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle knit vertical rib lines on sweater
    ctx.strokeStyle = 'rgba(84, 75, 65, 0.22)';
    ctx.lineWidth = 1;
    for (let rx = -6; rx <= 6; rx += 4) {
      ctx.beginPath();
      ctx.moveTo(rx, -25);
      ctx.lineTo(rx, 0);
      ctx.stroke();
    }

    // Sweater bottom hem ribbing
    ctx.fillStyle = '#b5ab98';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(-11, -2, 22, 5);
    ctx.strokeRect(-11, -2, 22, 5);

    // Crooked blank pale-grey lanyard with tiny muted rust clip (#a95a4c)!
    const lanyardSwing = -lean * 0.72 + Math.sin(state.time * 3.4 + walkPhase * 0.5) * 0.08;
    ctx.save();
    ctx.translate(3, -26);
    ctx.rotate(lanyardSwing);
    ctx.strokeStyle = '#999289';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0, 15);
    ctx.lineTo(3, 0);
    ctx.stroke();
    // Muted rust metal clip
    ctx.fillStyle = '#a95a4c';
    ctx.fillRect(-2, 13.5, 4, 3.6);
    // Blank matte card
    ctx.fillStyle = '#e5e0d7';
    ctx.strokeStyle = 'rgba(65, 58, 52, 0.75)';
    ctx.lineWidth = 1.1;
    this._roundRect(ctx, -4.5, 17, 9, 12.5, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Head (slightly oversized vinyl figurine / picture-book charm)
    ctx.save();
    ctx.translate(2, -31);
    ctx.rotate(pushing ? -lean * 0.35 : 0.04);
    this._drawHead(ctx, state, pushing);
    ctx.restore();

    // Front arm
    if (pushing) {
      this._drawArm(ctx, 2, -21, 35, -18, '#c4bba9');
    } else {
      this._drawArm(ctx, 1, -22, 0, 2, '#c4bba9');
    }

    ctx.restore(); // end torso

    // Subtle hairline breath/stamina indicator & sweat drop when exerting hard
    if (pushing && state.stamina < 0.94) {
      const barW = 32;
      ctx.fillStyle = 'rgba(60, 54, 49, 0.18)';
      ctx.fillRect(-barW / 2, -90, barW, 3);
      ctx.fillStyle = state.stamina < 0.3 ? '#a95a4c' : 'rgba(92, 82, 74, 0.62)';
      ctx.fillRect(-barW / 2, -90, barW * Math.max(0, state.stamina), 3);

      // Tiny cartoon-storybook sweat drop when low stamina
      if (state.stamina < 0.36) {
        const dropY = -72 + ((state.time * 28) % 10);
        ctx.fillStyle = 'rgba(176, 198, 208, 0.85)';
        ctx.beginPath();
        ctx.moveTo(14, dropY - 4);
        ctx.quadraticCurveTo(17, dropY + 1, 14, dropY + 3);
        ctx.quadraticCurveTo(11, dropY + 1, 14, dropY - 4);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _drawLeg(ctx, hipX, hipY, footX, footY, isBack, hasUntiedLace) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;

    // Baggy charcoal trousers
    ctx.fillStyle = isBack ? '#47433f' : '#58534d';
    ctx.beginPath();
    ctx.moveTo(hipX - 4.5, hipY);
    ctx.lineTo(footX - 4, footY - 5);
    ctx.lineTo(footX + 4.5, footY - 5);
    ctx.lineTo(hipX + 5, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scuffed canvas sneaker
    ctx.fillStyle = '#47423e';
    ctx.beginPath();
    ctx.ellipse(footX + 2.5, footY - 2.8, 7.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pale rubber toe cap & sole
    ctx.fillStyle = '#dcd5c9';
    ctx.beginPath();
    ctx.ellipse(footX + 6.8, footY - 2.5, 3, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Untied shoelace trailing softly
    if (hasUntiedLace) {
      ctx.strokeStyle = '#d5cec2';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(footX + 2, footY - 4);
      ctx.quadraticCurveTo(footX - 4, footY - 1, footX - 8, footY - 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawArm(ctx, sx, sy, ex, ey, sleeveColor) {
    ctx.save();
    // Sleeve
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex - 4, ey);
    ctx.stroke();

    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = 6.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex - 4, ey);
    ctx.stroke();

    // Hand
    ctx.fillStyle = '#e5d4c2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(ex, ey, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawHead(ctx, state, pushing, eyesClosed = false) {
    const blinkCycle = state.time % 4.6;
    const isBlinking = eyesClosed || (blinkCycle > 4.42 && blinkCycle < 4.56);

    // Face
    ctx.fillStyle = '#e6d6c5';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.ellipse(0, -13, 13.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft blush / pale weary dark circles
    ctx.fillStyle = 'rgba(130, 102, 92, 0.22)';
    ctx.beginPath();
    ctx.ellipse(7.5, -10.5, 3.6, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Half-lidded weary eye (side-3/4 facing right)
    if (isBlinking) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4.5, -13);
      ctx.lineTo(10.5, -13);
      ctx.stroke();
    } else {
      // Eye white + tired dark pupil
      ctx.fillStyle = '#f2ede6';
      ctx.beginPath();
      ctx.ellipse(7.5, -13, 3.1, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#332d28';
      ctx.beginPath();
      ctx.arc(8.2, -12.7, 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Heavy half-closed eyelid line (Hirono signature tired gaze!)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(4.2, -14.3);
      ctx.lineTo(10.8, -13.6);
      ctx.stroke();
    }

    // Slight weary eyebrow
    ctx.strokeStyle = '#473e37';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (pushing) {
      ctx.moveTo(4.2, -17.5);
      ctx.lineTo(10.4, -16.4);
    } else {
      ctx.moveTo(4.4, -16.8);
      ctx.lineTo(10.2, -17.5);
    }
    ctx.stroke();

    // Tiny neutral/resigned mouth
    ctx.strokeStyle = 'rgba(72, 60, 52, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(7.5, -6.5);
    ctx.lineTo(10.8, -6.2);
    ctx.stroke();

    // Cheek band-aid (from concept sheet!)
    ctx.save();
    ctx.translate(2.5, -8.5);
    ctx.rotate(0.24);
    ctx.fillStyle = '#ceb69a';
    ctx.strokeStyle = 'rgba(72, 58, 46, 0.65)';
    ctx.lineWidth = 0.9;
    this._roundRect(ctx, -4.2, -1.9, 8.4, 3.8, 1.4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Messy charcoal-brown hair (#453d37)
    ctx.fillStyle = '#453d37';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-13.5, -10);
    ctx.quadraticCurveTo(-18, -19, -11, -25);
    ctx.lineTo(-13, -27);
    ctx.quadraticCurveTo(-5, -31, 3, -29);
    ctx.lineTo(7, -30.5);
    ctx.quadraticCurveTo(15, -26, 15, -18);
    // Messy bangs falling near eyes
    ctx.lineTo(11, -20);
    ctx.lineTo(9.5, -15.5);
    ctx.lineTo(5.5, -20.5);
    ctx.lineTo(2, -16);
    ctx.lineTo(-2, -19.5);
    // Ear sideburn & back tufts
    ctx.quadraticCurveTo(-7, -13, -7, -7);
    ctx.lineTo(-13.5, -5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  _drawBoySitting(ctx, state, s) {
    ctx.save();
    ctx.scale(s, s);
    // Legs stretched flat on ground
    ctx.fillStyle = '#54504b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    this._roundRect(ctx, 2, -9, 22, 8.5, 4);
    ctx.fill();
    ctx.stroke();

    // Sneaker
    ctx.fillStyle = '#47423e';
    ctx.beginPath();
    ctx.ellipse(25, -4.5, 5.5, 4.2, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Slightly hunched sweater torso
    ctx.fillStyle = '#c4bba9';
    ctx.beginPath();
    ctx.moveTo(-11, -1);
    ctx.quadraticCurveTo(-12, -18, -7, -27);
    ctx.lineTo(9, -27);
    ctx.quadraticCurveTo(12, -14, 9, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Limp arm resting on knee
    this._drawArm(ctx, 2, -21, 13, -7, '#c4bba9');

    // Blank lanyard resting on lap
    ctx.fillStyle = '#e5e0d7';
    ctx.strokeStyle = 'rgba(65, 58, 52, 0.7)';
    ctx.lineWidth = 1.1;
    this._roundRect(ctx, 2, -12, 8, 10, 1.5);
    ctx.fill();
    ctx.stroke();

    // Head looking blankly forward
    ctx.save();
    ctx.translate(1, -29);
    this._drawHead(ctx, state, false, false);
    ctx.restore();

    ctx.restore();
  }

  _drawBoyResting(ctx, state, s) {
    ctx.save();
    ctx.scale(s, s);
    // Sitting back peacefully against the boulder (facing left/relaxed)
    ctx.scale(-1, 1);

    // Relaxed legs
    ctx.fillStyle = '#54504b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    this._roundRect(ctx, 3, -9, 23, 8.5, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#47423e';
    ctx.beginPath();
    ctx.ellipse(27, -4.5, 5.5, 4.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Torso leaned slightly back against stone
    ctx.save();
    ctx.rotate(-0.14);
    ctx.fillStyle = '#c4bba9';
    ctx.beginPath();
    ctx.moveTo(-11, -1);
    ctx.quadraticCurveTo(-12, -18, -7, -27);
    ctx.lineTo(9, -27);
    ctx.quadraticCurveTo(12, -14, 9, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hands tucked comfortably in lap
    this._drawArm(ctx, 0, -20, 11, -6, '#c4bba9');

    // Peaceful head with closed eyes
    ctx.save();
    ctx.translate(1, -29);
    ctx.rotate(-0.08);
    this._drawHead(ctx, state, false, true);
    ctx.restore();
    ctx.restore();

    ctx.restore();
  }

  _drawRestingKeepsakes(ctx, state, scale) {
    const b = state.boyScreen;
    if (!b) return;
    const items = ['🪨', '📎', '🩹', '✉️', '🍂'];
    ctx.save();
    ctx.globalAlpha = state.restingGlow;
    items.forEach((icon, i) => {
      const ix = b.x - (34 + i * 24) * scale;
      const iy = b.y + (6 + (i % 2) * 5) * scale;
      // Soft warm halo
      const g = ctx.createRadialGradient(ix, iy, 1, ix, iy, 16 * scale);
      g.addColorStop(0, 'rgba(244, 212, 152, 0.55)');
      g.addColorStop(1, 'rgba(244, 212, 152, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ix, iy, 16 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `${Math.round(14 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, ix, iy);
    });
    ctx.restore();
  }

  _drawThoughtBubble(ctx, state, scale) {
    const b = state.boyScreen;
    if (!b) return;
    const x = b.x + 8 * scale;
    const y = b.y - 102 * scale;
    const text = state.thoughtText;

    ctx.save();
    ctx.globalAlpha = state.thoughtAlpha;
    ctx.font = `400 ${Math.round(13 * scale)}px "Songti SC", "STSong", "PingFang SC", serif`;
    const tw = ctx.measureText(text).width;
    const pw = Math.max(38 * scale, tw + 24 * scale);
    const ph = 30 * scale;

    ctx.fillStyle = 'rgba(247, 244, 237, 0.94)';
    ctx.strokeStyle = 'rgba(65, 58, 52, 0.28)';
    ctx.lineWidth = 1.2;
    this._roundRect(ctx, x - pw / 2, y - ph / 2, pw, ph, 14 * scale);
    ctx.fill();
    ctx.stroke();

    // Small trailing bubble dots
    ctx.beginPath();
    ctx.arc(x - 6 * scale, y + ph / 2 + 6 * scale, 3 * scale, 0, Math.PI * 2);
    ctx.arc(x - 10 * scale, y + ph / 2 + 13 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3c3631';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  _drawParticles(ctx, state, scale) {
    ctx.save();
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.alpha);
      if (pt.kind === 'dust') {
        ctx.fillStyle = pt.color || '#cfc7ba';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'wind') {
        ctx.strokeStyle = 'rgba(244, 240, 233, 0.55)';
        ctx.lineWidth = 1.4 * scale;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.len * scale, pt.y + pt.len * 0.12 * scale);
        ctx.stroke();
      } else if (pt.kind === 'breath') {
        ctx.fillStyle = 'rgba(245, 243, 239, 0.72)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'falling_note') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = 'rgba(246, 242, 235, 0.94)';
        ctx.strokeStyle = 'rgba(72, 64, 56, 0.35)';
        ctx.lineWidth = 1;
        ctx.font = `400 ${Math.round(12 * scale)}px "Songti SC", "PingFang SC", serif`;
        const w = ctx.measureText(pt.text).width + 20 * scale;
        const h = 26 * scale;
        this._roundRect(ctx, -w / 2, -h / 2, w, h, 4 * scale);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4c443d';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pt.text, 0, 1);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  _drawRain(ctx, w, h, state) {
    ctx.save();
    ctx.strokeStyle = `rgba(235, 236, 238, ${0.38 * state.rainLevel})`;
    ctx.lineWidth = 1.1;
    const t = state.time * 520;
    const count = 75;
    for (let i = 0; i < count; i++) {
      const rx = ((i * 97.3 - t * 0.32) % (w + 160) + (w + 160)) % (w + 160) - 80;
      const ry = ((i * 53.7 + t * (0.85 + (i % 3) * 0.15)) % (h + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawPaperFinish(ctx, w, h, state) {
    // Paper grain texture overlay
    if (this.grainPattern) {
      ctx.save();
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Soft poetic vignette
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(42, 36, 30, 0)');
    vg.addColorStop(1, `rgba(42, 36, 30, ${0.22 - (state.endingWarmth || 0) * 0.06})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
