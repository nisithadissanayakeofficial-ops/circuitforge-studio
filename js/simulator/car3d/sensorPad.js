/**
 * Interactive Top-Down Millimeter CAD Sensor Positioning Pad.
 *
 * Lets the user directly click & drag any individual IR sensor (S0..S15) in real
 * millimeter coordinates relative to the rear drive axle, visualize the chassis
 * silhouette, tires, boom rails, CoM marker, and live IR reflectance hits!
 */

import { computeChassisMassProps } from './config.js';

export class SensorPositionerPad {
  constructor(canvas, getConfig, onSensorsChanged, onSelectSensor) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getConfig = getConfig;
    this.onSensorsChanged = onSensorsChanged;
    this.onSelectSensor = onSelectSensor;

    this.selectedIdx = null;
    this.draggingIdx = null;
    this.hoverIdx = null;

    // CAD viewport mapping: mm -> canvas pixels
    // Rear axle at Y = 0 mm; forward up to +205 mm; rear down to -60 mm; X in [-115, +115] mm
    this.xMin = -115;
    this.xMax = 115;
    this.yMin = -55;
    this.yMax = 205;

    this._bindEvents();
  }

  mmToPx(xMm, yMm) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const px = ((xMm - this.xMin) / (this.xMax - this.xMin)) * w;
    // +Y (forward) points UP on the CAD pad!
    const py = ((this.yMax - yMm) / (this.yMax - this.yMin)) * h;
    return [px, py];
  }

  pxToMm(px, py) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const xMm = this.xMin + (px / w) * (this.xMax - this.xMin);
    const yMm = this.yMax - (py / h) * (this.yMax - this.yMin);
    return [xMm, yMm];
  }

  _eventCanvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * this.canvas.width,
      ((e.clientY - rect.top) / rect.height) * this.canvas.height,
    ];
  }

  _hitTest(px, py) {
    const sensors = this.getConfig().sensors;
    let bestIdx = null;
    let bestD = 14;
    for (let i = 0; i < sensors.length; i++) {
      const [sx, sy] = this.mmToPx(sensors[i].x, sensors[i].y);
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      const [px, py] = this._eventCanvasPos(e);
      const idx = this._hitTest(px, py);
      if (idx !== null) {
        this.selectedIdx = idx;
        this.draggingIdx = idx;
        this.canvas.setPointerCapture(e.pointerId);
        this.onSelectSensor(idx);
      } else {
        this.selectedIdx = null;
        this.onSelectSensor(null);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const [px, py] = this._eventCanvasPos(e);
      if (this.draggingIdx !== null) {
        const cfg = this.getConfig();
        const sensors = cfg.sensors;
        const s = sensors[this.draggingIdx];
        if (!s) return;

        let [xMm, yMm] = this.pxToMm(px, py);
        // Snap to 1 mm grid & clamp safely to robot envelope
        xMm = Math.round(Math.max(-96, Math.min(96, xMm)));
        yMm = Math.round(Math.max(25, Math.min(192, yMm)));

        s.x = xMm;
        s.y = yMm;

        // Symmetry mirror across centerline if Symmetry Lock is enabled!
        if (cfg.sensorConfig.symmetryLock) {
          const mirrorIdx = sensors.length - 1 - this.draggingIdx;
          if (mirrorIdx !== this.draggingIdx && sensors[mirrorIdx] && sensors[mirrorIdx].row === s.row) {
            sensors[mirrorIdx].x = -xMm;
            sensors[mirrorIdx].y = yMm;
          }
        }
        cfg.sensorConfig.formation = 'custom';
        this.onSensorsChanged(this.draggingIdx);
        this.canvas.style.cursor = 'grabbing';
      } else {
        this.hoverIdx = this._hitTest(px, py);
        this.canvas.style.cursor = this.hoverIdx !== null ? 'grab' : 'crosshair';
      }
    });

    const endDrag = () => {
      this.draggingIdx = null;
      this.canvas.style.cursor = this.hoverIdx !== null ? 'grab' : 'crosshair';
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  render(readings = []) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cfg = this.getConfig();
    const { chassis, sensors } = cfg;
    const mass = computeChassisMassProps(chassis, sensors);

    // 1. Blueprint Dark CAD Grid
    ctx.fillStyle = '#070c16';
    ctx.fillRect(0, 0, w, h);

    // 10mm minor grid
    ctx.strokeStyle = 'rgba(30, 48, 78, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -100; x <= 100; x += 10) {
      const [px] = this.mmToPx(x, 0);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = -50; y <= 200; y += 10) {
      const [, py] = this.mmToPx(0, y);
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Primary axes: Centerline (X=0) & Rear Drive Axle (Y=0)
    const [cx, axleY] = this.mmToPx(0, 0);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, axleY);
    ctx.lineTo(w, axleY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Chassis CAD Silhouette (Tires, Core PCB, Twin Extender Booms)
    const scaleX = w / (this.xMax - this.xMin);
    const scaleY = h / (this.yMax - this.yMin);

    // Rear Tires
    const halfTrack = chassis.trackWidthMm * 0.5;
    const tireWpx = chassis.tireWidthMm * scaleX;
    const wheelDpx = chassis.wheelDiameterMm * scaleY;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) {
      const [tx, ty] = this.mmToPx(side * halfTrack, 0);
      ctx.fillRect(tx - tireWpx * 0.5, ty - wheelDpx * 0.5, tireWpx, wheelDpx);
      ctx.strokeRect(tx - tireWpx * 0.5, ty - wheelDpx * 0.5, tireWpx, wheelDpx);
    }

    // Core Main PCB Outline
    const [bx0, byTop] = this.mmToPx(-chassis.bodyWidthMm * 0.5, chassis.bodyLengthMm * 0.52);
    const [bx1, byBot] = this.mmToPx(chassis.bodyWidthMm * 0.5, -chassis.bodyLengthMm * 0.42);
    ctx.fillStyle = 'rgba(7, 82, 133, 0.36)';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx0, byTop, bx1 - bx0, byBot - byTop);
    ctx.strokeRect(bx0, byTop, bx1 - bx0, byBot - byTop);

    // Twin Front Boom Extender Rails
    const railSpread = Math.min(chassis.bodyWidthMm * 0.85, chassis.boomSpreadMm) * 0.5;
    const boomTip = sensors.length ? Math.min(...sensors.map(s => s.y)) : chassis.boomLengthMm;
    ctx.fillStyle = 'rgba(7, 82, 133, 0.45)';
    for (const side of [-1, 1]) {
      const [rx, ryTop] = this.mmToPx(side * railSpread, Math.max(chassis.bodyLengthMm * 0.52, boomTip));
      const [, ryBot] = this.mmToPx(side * railSpread, chassis.bodyLengthMm * 0.44);
      ctx.fillRect(rx - 3.5, ryTop, 7, ryBot - ryTop);
    }

    // Sensor Connecting Curve
    const frontRow = sensors.filter(s => (s.row || 0) === 0).sort((a, b) => a.x - b.x);
    if (frontRow.length >= 2) {
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.55)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      frontRow.forEach((s, i) => {
        const [sx, sy] = this.mmToPx(s.x, s.y);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // Center of Mass (CoM) Target Crosshair
    const [comPx, comPy] = this.mmToPx(0, mass.comForwardMm);
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = '#facc15';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(comPx, comPy, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(comPx - 7, comPy);
    ctx.lineTo(comPx + 7, comPy);
    ctx.moveTo(comPx, comPy - 7);
    ctx.lineTo(comPx, comPy + 7);
    ctx.stroke();

    // 3. Draw Individual Interactive IR Sensor Nodes
    for (let i = 0; i < sensors.length; i++) {
      const s = sensors[i];
      const [sx, sy] = this.mmToPx(s.x, s.y);
      const r = readings[i];
      const active = r ? r.active : false;
      const isSel = i === this.selectedIdx;
      const isHov = i === this.hoverIdx;

      // Optical footprint preview ring (scales with mounting height Z!)
      const beamMm = 1.1 + s.z * 0.49;
      ctx.fillStyle = active ? 'rgba(249, 115, 22, 0.28)' : 'rgba(56, 189, 248, 0.12)';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(5, beamMm * scaleX * 1.4), 0, Math.PI * 2);
      ctx.fill();

      // Sensor body circle
      ctx.beginPath();
      ctx.arc(sx, sy, isSel || isHov ? 6.2 : 5.0, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#f97316' : '#0284c7';
      ctx.fill();
      ctx.lineWidth = isSel ? 2.2 : 1.3;
      ctx.strokeStyle = isSel ? '#ffffff' : (isHov ? '#bae6fd' : '#0f172a');
      ctx.stroke();

      // Index label above node
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 8.5px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(i), sx, sy - 8);
    }

    // CAD Legend Labels
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.font = '600 9px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('▲ FWD (+Y mm)', 6, 12);
    ctx.fillText('AXLE Y=0', 6, axleY - 4);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#facc15';
    ctx.fillText(`CoM +${mass.comForwardMm.toFixed(0)}mm`, w - 6, 12);
  }
}
