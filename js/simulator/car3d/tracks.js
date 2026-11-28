/**
 * Parametric Competition Track Generator & High-Resolution IR Reflectance Field.
 *
 * Board coordinate space:
 *   X in [-BOARD_W/2, +BOARD_W/2]  (2.40 m wide)
 *   Z in [-BOARD_H/2, +BOARD_H/2]  (1.80 m deep)
 *
 * Both the visual 3D canvas texture AND the 1200x900 (2 mm/px) bilinear-interpolated
 * albedo sampler are rasterized from the exact same path geometry, guaranteeing 100%
 * pixel-accurate fidelity between what the user sees in 3D and what the IR sensors read.
 */

export const BOARD_W = 2.40; // meters
export const BOARD_H = 1.80; // meters
const FIELD_W = 1200;        // 2 mm per texel
const FIELD_H = 900;
const TEX_W = 2048;
const TEX_H = 1536;

export const TRACK_PRESETS = {
  grand_prix: {
    id: 'grand_prix',
    name: 'Competition Grand Prix',
    description: 'Sweeping fast arcs, double S-chicane, tight 100mm hairpin & high-speed main straight.',
    difficulty: 'Medium',
  },
  classic_oval: {
    id: 'classic_oval',
    name: 'PID Tuning Oval + S-Bend',
    description: 'Smooth continuous curves ideal for calibrating sensors and tuning Kp/Ki/Kd baseline.',
    difficulty: 'Easy',
  },
  technical_arena: {
    id: 'technical_arena',
    name: 'Technical Arena (90° + Gap + Invert)',
    description: 'Sharp 90° L-corners, 32mm line break gap, inverted white-on-black zone & acute switchback.',
    difficulty: 'Hard',
  },
  figure_eight: {
    id: 'figure_eight',
    name: 'Figure-8 Crossroad',
    description: 'Symmetric left/right figure-8 with perpendicular 90° intersection at center.',
    difficulty: 'Medium',
  },
};

/** Overhead fluorescent glare hotspots on the competition table (world X, Z, radius, strength) */
export const GLARE_SPOTS = [
  { x: -0.58, z: -0.32, r: 0.28, strength: 1.0 },
  { x: 0.56, z: -0.30, r: 0.28, strength: 0.95 },
  { x: 0.02, z: 0.36, r: 0.32, strength: 0.9 },
];

/** Catmull-Rom closed spline sampler */
function sampleClosedSpline(controlPts, stepsPerSeg = 28) {
  const n = controlPts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = controlPts[(i - 1 + n) % n];
    const p1 = controlPts[i];
    const p2 = controlPts[(i + 1) % n];
    const p3 = controlPts[(i + 2) % n];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0]) +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const z = 0.5 * (
        (2 * p1[1]) +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      out.push({ x, z });
    }
  }
  return out;
}

/** Polyline with optional fillet radius at vertices */
function sampleRoundedPolyline(vertices, stepLen = 0.012) {
  // vertices: [x, z, radius]
  const n = vertices.length;
  const dense = [];
  const corners = [];

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const r = curr[2] || 0;

    const v1x = prev[0] - curr[0], v1z = prev[1] - curr[1];
    const v2x = next[0] - curr[0], v2z = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1z);
    const l2 = Math.hypot(v2x, v2z);
    const u1x = v1x / l1, u1z = v1z / l1;
    const u2x = v2x / l2, u2z = v2z / l2;

    if (r <= 0.002) {
      corners.push({ type: 'sharp', x: curr[0], z: curr[1] });
    } else {
      const dot = Math.max(-0.999, Math.min(0.999, u1x * u2x + u1z * u2z));
      const angle = Math.acos(dot);
      const tanHalf = Math.tan(angle / 2);
      const dist = Math.min(r / Math.max(0.05, tanHalf), l1 * 0.45, l2 * 0.45);
      const pStart = { x: curr[0] + u1x * dist, z: curr[1] + u1z * dist };
      const pEnd = { x: curr[0] + u2x * dist, z: curr[1] + u2z * dist };
      corners.push({ type: 'quad', pStart, ctrl: { x: curr[0], z: curr[1] }, pEnd });
    }
  }

  const pushSegment = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(d / stepLen));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  };

  for (let i = 0; i < n; i++) {
    const c = corners[i];
    const nextC = corners[(i + 1) % n];
    const endOfThis = c.type === 'sharp' ? c : c.pEnd;
    const startOfNext = nextC.type === 'sharp' ? nextC : nextC.pStart;

    if (c.type === 'quad') {
      const arcSteps = 16;
      for (let s = 0; s < arcSteps; s++) {
        const t = s / arcSteps;
        const mt = 1 - t;
        dense.push({
          x: mt * mt * c.pStart.x + 2 * mt * t * c.ctrl.x + t * t * c.pEnd.x,
          z: mt * mt * c.pStart.z + 2 * mt * t * c.ctrl.z + t * t * c.pEnd.z,
        });
      }
    }
    pushSegment(endOfThis, startOfNext);
  }
  return dense;
}

function buildTrackDefinition(trackId) {
  let points = [];
  let gaps = [];         // [{ startFrac, endFrac }]
  let invertZones = [];  // [{ x, z, w, h, rot }]

  if (trackId === 'classic_oval') {
    const ctrl = [
      [-0.55, 0.58],
      [0.05, 0.58],
      [0.68, 0.58],
      [0.95, 0.34],
      [0.95, -0.25],
      [0.70, -0.58],
      [0.24, -0.56],
      [-0.02, -0.28],
      [-0.32, -0.56],
      [-0.78, -0.54],
      [-0.96, -0.18],
      [-0.92, 0.34],
    ];
    points = sampleClosedSpline(ctrl, 30);
  } else if (trackId === 'technical_arena') {
    // Crisp technical layout with 90-deg turns, chicane, gap, and inverted zone
    const verts = [
      [-0.86, 0.62, 0.08],
      [0.86, 0.62, 0.05],    // Fast straight -> sharp corner
      [0.94, 0.22, 0.001],   // True 90-ish crisp bend
      [0.42, 0.22, 0.001],   // True 90-deg left-right chicane
      [0.42, -0.18, 0.08],
      [0.90, -0.18, 0.09],
      [0.90, -0.62, 0.06],
      [0.06, -0.62, 0.06],
      [-0.14, -0.14, 0.08],  // Acute switchback apex
      [-0.44, -0.60, 0.08],
      [-0.92, -0.60, 0.06],
      [-0.92, 0.14, 0.09],
    ];
    points = sampleRoundedPolyline(verts, 0.010);
    // 32mm gap along bottom-left straight & inverted white-on-black box on top straight
    gaps = [{ startFrac: 0.725, endFrac: 0.732 }];
    invertZones = [{ x: 0.02, z: 0.62, w: 0.44, h: 0.18, rot: 0 }];
  } else if (trackId === 'figure_eight') {
    const n = 260;
    for (let i = 0; i < n; i++) {
      // Lemniscate-like smooth figure-8 with generous turning radius
      const t = (i / n) * Math.PI * 2;
      const x = 0.94 * Math.sin(t);
      const z = 0.60 * Math.sin(t) * Math.cos(t) * 1.95;
      points.push({ x, z });
    }
  } else {
    // Default: 'grand_prix' — rich competition circuit
    const ctrl = [
      [-0.50, 0.62],
      [0.18, 0.62],
      [0.78, 0.62],
      [0.98, 0.36],
      [0.94, -0.04],
      [0.54, -0.02],
      [0.36, 0.24],
      [0.02, 0.20],
      [-0.10, -0.14],
      [0.24, -0.34],
      [0.78, -0.36],
      [0.88, -0.64],
      [0.26, -0.66],
      [-0.36, -0.62],
      [-0.86, -0.58],
      [-0.96, -0.18],
      [-0.64, 0.08],
      [-0.92, 0.36],
    ];
    points = sampleClosedSpline(ctrl, 26);
  }

  // Compute cumulative arc length & tangents
  const cumLen = [0];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    cumLen.push(totalLen);
  }
  const closeSeg = Math.hypot(points[0].x - points[points.length - 1].x, points[0].z - points[points.length - 1].z);
  totalLen += closeSeg;

  // Choose start pose on a clean straight segment
  let startIdx = 0;
  if (trackId === 'figure_eight') {
    startIdx = Math.floor(points.length * 0.08);
  } else if (trackId === 'technical_arena') {
    startIdx = Math.floor(points.length * 0.03);
  } else {
    startIdx = Math.floor(points.length * 0.02);
  }
  const pA = points[startIdx];
  const pB = points[(startIdx + 3) % points.length];
  const dx = pB.x - pA.x;
  const dz = pB.z - pA.z;
  // Recall robot forward at yaw is (-sin(yaw), -cos(yaw)) -> yaw = atan2(-dx, -dz)
  const startYaw = Math.atan2(-dx, -dz);

  return {
    id: trackId,
    points,
    cumLen,
    totalLen,
    gaps,
    invertZones,
    startPose: {
      x: pA.x,
      z: pA.z,
      yaw: startYaw,
      index: startIdx,
      frac: cumLen[startIdx] / totalLen,
    },
  };
}

export class TrackField {
  constructor(trackId = 'grand_prix', lineWidthMm = 19, inverted = false) {
    this.trackId = trackId;
    this.lineWidthMm = lineWidthMm;
    this.inverted = inverted;
    this.def = null;

    // 1200x900 single-channel reflectance field (0..255 => 0.0..1.0 surface albedo)
    this.albedoData = new Uint8Array(FIELD_W * FIELD_H);

    // Offscreen visual canvas (2048x1536) uploaded to Three.js CanvasTexture
    this.visualCanvas = document.createElement('canvas');
    this.visualCanvas.width = TEX_W;
    this.visualCanvas.height = TEX_H;

    // Offscreen field canvas (1200x900) for exact rasterization
    this.fieldCanvas = document.createElement('canvas');
    this.fieldCanvas.width = FIELD_W;
    this.fieldCanvas.height = FIELD_H;

    // Spatial hash / coarse lookup for fast closest-centerline distance
    this.rebuild(trackId, lineWidthMm, inverted);
  }

  worldToCanvas(wx, wz, cw, ch) {
    const u = (wx + BOARD_W * 0.5) / BOARD_W;
    const v = (wz + BOARD_H * 0.5) / BOARD_H;
    return [u * cw, v * ch];
  }

  rebuild(trackId, lineWidthMm, inverted) {
    this.trackId = trackId;
    this.lineWidthMm = lineWidthMm;
    this.inverted = inverted;
    this.def = buildTrackDefinition(trackId);

    this._rasterizeAlbedoField();
    this._renderVisualTexture();
  }

  _drawTrackPath(ctx, cw, ch, linePx, color) {
    const { points, cumLen, totalLen, gaps } = this.def;
    const inGap = (frac) => gaps.some(g => frac >= g.startFrac && frac <= g.endFrac);

    ctx.strokeStyle = color;
    ctx.lineWidth = linePx;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    let drawing = false;
    ctx.beginPath();
    for (let i = 0; i <= points.length; i++) {
      const idx = i % points.length;
      const frac = i === points.length ? 1.0 : cumLen[idx] / totalLen;
      const [px, py] = this.worldToCanvas(points[idx].x, points[idx].z, cw, ch);
      if (inGap(frac)) {
        if (drawing) {
          ctx.stroke();
          ctx.beginPath();
          drawing = false;
        }
      } else {
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
    }
    if (drawing) ctx.stroke();
  }

  _rasterizeAlbedoField() {
    const ctx = this.fieldCanvas.getContext('2d', { willReadFrequently: true });
    const bgVal = this.inverted ? 18 : 238;   // 0.07 black matte vs 0.93 white PVC
    const lnVal = this.inverted ? 238 : 14;

    ctx.fillStyle = `rgb(${bgVal},${bgVal},${bgVal})`;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);

    // Inverted zones (e.g., black pad with white line inside!)
    for (const z of this.def.invertZones) {
      const [cx, cy] = this.worldToCanvas(z.x, z.z, FIELD_W, FIELD_H);
      const pw = (z.w / BOARD_W) * FIELD_W;
      const ph = (z.h / BOARD_H) * FIELD_H;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(z.rot || 0);
      ctx.fillStyle = `rgb(${lnVal},${lnVal},${lnVal})`;
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();
    }

    const linePx = (this.lineWidthMm * 0.001 / BOARD_W) * FIELD_W;
    this._drawTrackPath(ctx, FIELD_W, FIELD_H, linePx, `rgb(${lnVal},${lnVal},${lnVal})`);

    // Re-draw line in inverted color inside invertZones
    if (this.def.invertZones.length > 0) {
      ctx.save();
      ctx.beginPath();
      for (const z of this.def.invertZones) {
        const [cx, cy] = this.worldToCanvas(z.x, z.z, FIELD_W, FIELD_H);
        const pw = (z.w / BOARD_W) * FIELD_W;
        const ph = (z.h / BOARD_H) * FIELD_H;
        ctx.rect(cx - pw * 0.5, cy - ph * 0.5, pw, ph);
      }
      ctx.clip();
      this._drawTrackPath(ctx, FIELD_W, FIELD_H, linePx, `rgb(${bgVal},${bgVal},${bgVal})`);
      ctx.restore();
    }

    const img = ctx.getImageData(0, 0, FIELD_W, FIELD_H).data;
    for (let i = 0; i < FIELD_W * FIELD_H; i++) {
      this.albedoData[i] = img[i * 4];
    }
  }

  _renderVisualTexture() {
    const ctx = this.visualCanvas.getContext('2d');
    const isInv = this.inverted;

    // 1. Matte PVC / Vinyl Competition Board Background
    ctx.fillStyle = isInv ? '#171b24' : '#f1f3f6';
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    // Subtle 10 cm engineering grid lines (very faint so they don't confuse visuals)
    ctx.strokeStyle = isInv ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.045)';
    ctx.lineWidth = 1.2;
    const stepX = (0.10 / BOARD_W) * TEX_W;
    const stepY = (0.10 / BOARD_H) * TEX_H;
    ctx.beginPath();
    for (let x = stepX; x < TEX_W; x += stepX) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, TEX_H);
    }
    for (let y = stepY; y < TEX_H; y += stepY) {
      ctx.moveTo(0, y);
      ctx.lineTo(TEX_W, y);
    }
    ctx.stroke();

    // Subtle competition board border & corner registration marks
    ctx.strokeStyle = isInv ? 'rgba(56,189,248,0.22)' : 'rgba(7,82,133,0.18)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, TEX_W - 36, TEX_H - 36);

    // Board dimension ruler ticks along bottom edge
    ctx.fillStyle = isInv ? 'rgba(148,163,184,0.45)' : 'rgba(71,85,105,0.45)';
    ctx.font = '600 18px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`ROBORACE ARENA  •  2400 × 1800 mm  •  TAPE ${this.lineWidthMm} mm`, 36, TEX_H - 32);
    const presetMeta = TRACK_PRESETS[this.trackId];
    if (presetMeta) {
      ctx.textAlign = 'right';
      ctx.fillText(presetMeta.name.toUpperCase(), TEX_W - 36, TEX_H - 32);
      ctx.textAlign = 'left';
    }

    // 2. Inverted Zones (if present)
    for (const z of this.def.invertZones) {
      const [cx, cy] = this.worldToCanvas(z.x, z.z, TEX_W, TEX_H);
      const pw = (z.w / BOARD_W) * TEX_W;
      const ph = (z.h / BOARD_H) * TEX_H;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(z.rot || 0);
      ctx.fillStyle = isInv ? '#eef2f6' : '#15181f';
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();
    }

    // 3. Electrical Tape Track Line
    const linePx = (this.lineWidthMm * 0.001 / BOARD_W) * TEX_W;
    const tapeColor = isInv ? '#f4f7fa' : '#14171e';
    const invTapeColor = isInv ? '#14171e' : '#f4f7fa';
    this._drawTrackPath(ctx, TEX_W, TEX_H, linePx, tapeColor);

    if (this.def.invertZones.length > 0) {
      ctx.save();
      ctx.beginPath();
      for (const z of this.def.invertZones) {
        const [cx, cy] = this.worldToCanvas(z.x, z.z, TEX_W, TEX_H);
        const pw = (z.w / BOARD_W) * TEX_W;
        const ph = (z.h / BOARD_H) * TEX_H;
        ctx.rect(cx - pw * 0.5, cy - ph * 0.5, pw, ph);
      }
      ctx.clip();
      this._drawTrackPath(ctx, TEX_W, TEX_H, linePx, invTapeColor);
      ctx.restore();
    }

    // 4. Start/Finish Gate Checker Markers (placed beside the line so IR sensors don't false-trigger!)
    const sp = this.def.startPose;
    const [sx, sy] = this.worldToCanvas(sp.x, sp.z, TEX_W, TEX_H);
    // Tangent along track in canvas space
    const pNext = this.def.points[(sp.index + 3) % this.def.points.length];
    const [nx, ny] = this.worldToCanvas(pNext.x, pNext.z, TEX_W, TEX_H);
    const angle = Math.atan2(ny - sy, nx - sx);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    const sideOffset = linePx * 1.45;
    const sq = 10;
    for (const dir of [-1, 1]) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#0284c7' : (isInv ? '#cbd5e1' : '#ffffff');
          ctx.fillRect(-sq + r * sq, dir * (sideOffset + c * sq) - (dir < 0 ? sq : 0), sq, sq);
        }
      }
    }
    // Direction chevron arrow beside start line
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(34, -sideOffset - 20);
    ctx.lineTo(54, -sideOffset - 12);
    ctx.lineTo(34, -sideOffset - 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * Fast bilinear interpolation of raw surface albedo (0.0 = black, 1.0 = white).
   */
  sampleAlbedo(wx, wz) {
    const fx = ((wx + BOARD_W * 0.5) / BOARD_W) * FIELD_W - 0.5;
    const fy = ((wz + BOARD_H * 0.5) / BOARD_H) * FIELD_H - 0.5;
    if (fx < 0 || fx >= FIELD_W - 1 || fy < 0 || fy >= FIELD_H - 1) {
      return this.inverted ? 0.08 : 0.90;
    }
    const x0 = fx | 0;
    const y0 = fy | 0;
    const dx = fx - x0;
    const dy = fy - y0;
    const idx = y0 * FIELD_W + x0;
    const d = this.albedoData;
    const v00 = d[idx];
    const v10 = d[idx + 1];
    const v01 = d[idx + FIELD_W];
    const v11 = d[idx + FIELD_W + 1];
    const top = v00 + (v10 - v00) * dx;
    const bot = v01 + (v11 - v01) * dx;
    return (top + (bot - top) * dy) / 255.0;
  }

  /**
   * Physically modeled IR Reflectance Sensor (QTR-8A / TCRT5000) reading:
   * - Integrates a 5-point Gaussian beam cone whose radius grows with mounting height.
   * - Applies real-world IR emitter-detector height response curve (optimal 2.5..4.5 mm).
   * - Adds overhead fluorescent glare spots, ambient lux bleed (worse at higher Z),
   *   and electrical ADC noise.
   *
   * Returns { rawAdc (0..1023, high = line), reflectance (0..1), normalizedLine (0..1) }.
   */
  sampleIRSensor(wx, wz, heightMm, env, emitterPower = 1.0) {
    const h = Math.max(0.8, heightMm);
    // Beam footprint radius on track grows with height (half-angle ~26 deg)
    const beamR = 0.0011 + (h * 0.001) * 0.49;

    // 5-point Gaussian disk integration over sensor footprint
    const c = this.sampleAlbedo(wx, wz);
    const s1 = this.sampleAlbedo(wx + beamR, wz);
    const s2 = this.sampleAlbedo(wx - beamR, wz);
    const s3 = this.sampleAlbedo(wx, wz + beamR);
    const s4 = this.sampleAlbedo(wx, wz - beamR);
    let albedo = c * 0.40 + (s1 + s2 + s3 + s4) * 0.15;

    // Overhead fluorescent specular glare spots (washes out contrast on tape!)
    if (env.glareIntensity > 0.001) {
      let glare = 0;
      for (let i = 0; i < GLARE_SPOTS.length; i++) {
        const g = GLARE_SPOTS[i];
        const d2 = (wx - g.x) * (wx - g.x) + (wz - g.z) * (wz - g.z);
        const r2 = g.r * g.r;
        if (d2 < r2 * 2.2) {
          glare += g.strength * Math.exp(-d2 / (r2 * 0.55));
        }
      }
      if (glare > 0) {
        const specularAdd = glare * env.glareIntensity * 0.42;
        albedo = Math.min(1.0, albedo + specularAdd);
      }
    }

    // Emitter-phototransistor optical coupling vs height (peaks ~3.2mm, drops if too close or too high)
    const closeRoll = h < 1.8 ? 0.65 + 0.35 * (h / 1.8) : 1.0;
    const farRoll = 1.0 / (1.0 + Math.pow(Math.max(0, h - 3.2) / 6.8, 1.85));
    const opticalGain = closeRoll * farRoll * emitterPower;

    // Ambient room light leaks under the PCB proportional to sensor mounting height
    const strayFactor = Math.min(1.0, (h / 12.0));
    const ambientOffset = (env.ambientLux / 1500.0) * 0.38 * strayFactor;

    // Phototransistor reflected IR signal (0..1; high = bright white surface, low = black tape)
    let reflected = albedo * opticalGain + ambientOffset;

    // Electrical / thermal ADC noise
    if (env.sensorNoise > 0) {
      const rnd = (Math.random() + Math.random() - 1.0) * env.sensorNoise;
      reflected += rnd;
    }
    reflected = Math.max(0.0, Math.min(1.0, reflected));

    // Convert to standard Pololu QTR convention:
    //   On normal black-line track: dark line = HIGH ADC (up to 1023), white floor = LOW ADC
    //   On inverted track: white line = HIGH ADC when tracking white line
    const lineSignal = this.inverted ? reflected : (1.0 - reflected);
    const rawAdc = Math.round(Math.max(0, Math.min(1023, lineSignal * 1023)));

    return {
      rawAdc,
      reflectance: reflected,
      lineSignal,
    };
  }

  /**
   * Computes closest point on track centerline (for RMS error telemetry & lap progress).
   */
  findNearestTrackInfo(wx, wz) {
    const pts = this.def.points;
    let bestD2 = Infinity;
    let bestIdx = 0;
    for (let i = 0; i < pts.length; i++) {
      const dx = wx - pts[i].x;
      const dz = wz - pts[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const frac = this.def.cumLen[bestIdx] / this.def.totalLen;
    return {
      index: bestIdx,
      distanceM: Math.sqrt(bestD2),
      frac,
      point: pts[bestIdx],
    };
  }
}
