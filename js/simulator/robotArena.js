/**
 * 2D Differential-Drive Robot Physics & Real-World Environment Simulator.
 *
 * Couples directly to HardwareBus:
 * - Reads leftMotorPower & rightMotorPower (-1..+1) solved from L298N / DC Gearmotors
 * - Computes tire traction/slip inertia, motor asymmetry, battery sag, and floor incline gravity
 * - Samples surface reflectance under 5-channel IR array & single TCRT5000 sensors with sunlight glare & dust noise
 * - Casts multi-ray ultrasonic cone against arena walls & draggable physical obstacles to drive HC-SR04 distanceCm
 * - Feeds yaw, slope pitch/roll, angular velocity, and G-acceleration to MPU6050 & wheel ticks to Encoders
 */

const WORLD_W = 860;
const WORLD_H = 520;
const PX_TO_CM = 0.35; // 1 px = 0.35 cm (Arena ~ 3.0m x 1.8m)

export const TRACK_PRESETS = {
  oval_scurve: {
    id: "oval_scurve",
    name: "1. Proving Ground S-Loop",
    spawn: { x: 220, y: 420, headingDeg: 0 },
    obstacles: [{ id: "obs_1", x: 690, y: 120, r: 28, label: "Crate" }]
  },
  championship_hairpin: {
    id: "championship_hairpin",
    name: "2. Hairpins + Faded & Broken Line",
    spawn: { x: 180, y: 435, headingDeg: 0 },
    obstacles: [{ id: "obs_1", x: 430, y: 255, r: 26, label: "Pillar" }]
  },
  obstacle_course: {
    id: "obstacle_course",
    name: "3. Line + Obstacle Dodge Course",
    spawn: { x: 190, y: 430, headingDeg: 0 },
    obstacles: [
      { id: "obs_1", x: 470, y: 430, r: 26, label: "Box A" },
      { id: "obs_2", x: 640, y: 110, r: 26, label: "Box B" }
    ]
  },
  custom_paint: {
    id: "custom_paint",
    name: "4. Custom Track Painter",
    spawn: { x: 200, y: 410, headingDeg: 0 },
    obstacles: []
  }
};

export const ENV_PRESETS = {
  ideal: {
    friction: 0.90,
    sunGlare: 3,
    motorMismatch: 0,
    slopeDeg: 0,
    batteryV: 8.0
  },
  sunny: {
    friction: 0.72,
    sunGlare: 42,
    motorMismatch: 7,
    slopeDeg: 3,
    batteryV: 7.4
  },
  harsh: {
    friction: 0.38,
    sunGlare: 68,
    motorMismatch: -12,
    slopeDeg: 7,
    batteryV: 6.5
  }
};

export class RobotArena {
  constructor(bus) {
    this.bus = bus;
    this.canvas = document.getElementById("arena-canvas");
    this.hudEl = document.getElementById("arena-hud");

    // Offscreen raster surface for sub-pixel IR reflectance sampling & custom painting
    this.trackCanvas = document.createElement("canvas");
    this.trackCanvas.width = WORLD_W;
    this.trackCanvas.height = WORLD_H;
    this.trackCtx = this.trackCanvas.getContext("2d", { willReadFrequently: true });
    this.trackPixels = null;

    this.activeTrackId = "oval_scurve";
    this.toolMode = "interact"; // 'interact' | 'draw_black' | 'erase_white' | 'add_obstacle'
    this.brushWidth = 22;

    // Real-World Environment Parameters
    this.env = { ...ENV_PRESETS.ideal };

    // Movable Obstacles
    this.obstacles = [];

    // Differential-Drive Robot State
    this.robot = {
      x: 220,
      y: 420,
      heading: 0,      // radians (0 = +X right)
      vx: 0,           // px/s world
      vy: 0,           // px/s world
      forwardSpeed: 0, // cm/s
      omega: 0,        // rad/s
      leftWheelDistCm: 0,
      rightWheelDistCm: 0,
      ultrasonicHit: { distCm: 250, hitX: 400, hitY: 420 },
      sensorPoints: [],
      sensorValues: [0, 0, 1, 0, 0],
      crossTrackErrorMm: 0,
      laps: 0,
      lapStartSimMs: 0,
      lastLapSec: 0,
      bestLapSec: 0,
      passedMidGate: false,
      onLineSamples: 0,
      totalSamples: 0,
      nudgeFlashUntil: 0,
      simClockMs: 0
    };

    this.breadcrumbs = []; // { x, y, speed, onLine }
    this.dragTarget = null; // { kind: 'robot'|'obs'|'paint', obsRef?, lastX, lastY }

    if (this.canvas) {
      this.loadTrack("oval_scurve");
      this.bindArenaEvents();
    }
  }

  hasRobotHardware() {
    return this.bus.components.some(
      (c) => c.type === "dc_motor" || c.type === "l298n" || c.type === "ir_array" || c.type === "ir_single"
    );
  }

  applyEnvironmentPreset(presetKey) {
    const p = ENV_PRESETS[presetKey];
    if (!p) return;
    this.env = { ...p };
    this.syncBatteryToBus();
  }

  syncBatteryToBus() {
    this.bus.robotTelemetry.batteryVoltage = this.env.batteryV;
    for (const c of this.bus.components) {
      if (c.type === "battery_pack") {
        c.state.voltage = this.env.batteryV;
      }
    }
  }

  loadTrack(trackId) {
    const preset = TRACK_PRESETS[trackId] || TRACK_PRESETS.oval_scurve;
    this.activeTrackId = preset.id;
    this.obstacles = JSON.parse(JSON.stringify(preset.obstacles));

    const ctx = this.trackCtx;
    // Matte white competition PVC mat background
    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111827"; // Black electrical tape
    ctx.lineWidth = 22;

    if (trackId === "oval_scurve" || trackId === "custom_paint") {
      ctx.beginPath();
      ctx.moveTo(170, 420);
      ctx.lineTo(640, 420);
      ctx.bezierCurveTo(790, 420, 790, 110, 640, 110);
      ctx.bezierCurveTo(520, 110, 500, 240, 410, 240);
      ctx.bezierCurveTo(310, 240, 290, 110, 180, 110);
      ctx.bezierCurveTo(55, 110, 55, 420, 170, 420);
      ctx.closePath();
      ctx.stroke();
    } else if (trackId === "championship_hairpin") {
      ctx.beginPath();
      ctx.moveTo(140, 435);
      ctx.lineTo(680, 435);
      // Tight right hairpin
      ctx.bezierCurveTo(805, 435, 805, 295, 680, 295);
      ctx.lineTo(260, 295);
      // Tight left hairpin up to top straight
      ctx.bezierCurveTo(135, 295, 135, 110, 265, 110);
      ctx.lineTo(695, 110);
      ctx.bezierCurveTo(800, 110, 780, 30, 620, 55);
      ctx.bezierCurveTo(420, 85, 190, 55, 110, 140);
      ctx.bezierCurveTo(45, 210, 45, 435, 140, 435);
      ctx.stroke();

      // Add real-world worn/faded grey tape patch
      ctx.fillStyle = "rgba(244, 246, 249, 0.48)";
      ctx.fillRect(390, 280, 65, 32);

      // Add real-world 26px broken tape gap on bottom straight!
      ctx.fillStyle = "#f4f6f9";
      ctx.fillRect(455, 420, 26, 32);
    } else if (trackId === "obstacle_course") {
      ctx.beginPath();
      ctx.roundRect(105, 110, 650, 320, 95);
      ctx.stroke();
      // Cross intersection line
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(430, 110);
      ctx.lineTo(430, 430);
      ctx.stroke();
    }

    this.refreshTrackPixelCache();
    this.respawnRobot();
  }

  clearTrackToWhite() {
    this.trackCtx.fillStyle = "#f4f6f9";
    this.trackCtx.fillRect(0, 0, WORLD_W, WORLD_H);
    this.refreshTrackPixelCache();
    this.breadcrumbs = [];
  }

  refreshTrackPixelCache() {
    this.trackPixels = this.trackCtx.getImageData(0, 0, WORLD_W, WORLD_H).data;
  }

  respawnRobot() {
    const preset = TRACK_PRESETS[this.activeTrackId] || TRACK_PRESETS.oval_scurve;
    this.robot.x = preset.spawn.x;
    this.robot.y = preset.spawn.y;
    this.robot.heading = (preset.spawn.headingDeg * Math.PI) / 180;
    this.robot.vx = 0;
    this.robot.vy = 0;
    this.robot.forwardSpeed = 0;
    this.robot.omega = 0;
    this.robot.laps = 0;
    this.robot.lapStartSimMs = 0;
    this.robot.lastLapSec = 0;
    this.robot.bestLapSec = 0;
    this.robot.passedMidGate = false;
    this.robot.onLineSamples = 0;
    this.robot.totalSamples = 0;
    this.robot.simClockMs = 0;
    this.breadcrumbs = [];
    this.sampleAllSensors();
  }

  /**
   * Physical push-test disturbance: nudges robot sideways & rotates slightly to test PID recovery!
   */
  nudgeRobot() {
    const dir = Math.random() >= 0.5 ? 1 : -1;
    const perpX = -Math.sin(this.robot.heading);
    const perpY = Math.cos(this.robot.heading);
    this.robot.x = Math.max(30, Math.min(WORLD_W - 30, this.robot.x + perpX * 15 * dir));
    this.robot.y = Math.max(30, Math.min(WORLD_H - 30, this.robot.y + perpY * 15 * dir));
    this.robot.heading += 0.28 * dir;
    this.robot.omega += 1.8 * dir;
    this.robot.nudgeFlashUntil = performance.now() + 650;
    this.sampleAllSensors();
    this.render();
  }

  canvasEventToWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = WORLD_W / Math.max(1, rect.width);
    const scaleY = WORLD_H / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  paintStroke(x1, y1, x2, y2, isBlack) {
    const ctx = this.trackCtx;
    ctx.save();
    ctx.strokeStyle = isBlack ? "#111827" : "#f4f6f9";
    ctx.lineWidth = isBlack ? this.brushWidth : this.brushWidth * 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    this.refreshTrackPixelCache();
  }

  bindArenaEvents() {
    this.canvas.addEventListener("pointerdown", (e) => {
      const pt = this.canvasEventToWorld(e);

      if (this.toolMode === "draw_black" || this.toolMode === "erase_white") {
        const isBlack = this.toolMode === "draw_black";
        this.paintStroke(pt.x, pt.y, pt.x + 0.1, pt.y + 0.1, isBlack);
        this.dragTarget = { kind: "paint", isBlack, lastX: pt.x, lastY: pt.y };
        this.sampleAllSensors();
        return;
      }

      if (this.toolMode === "add_obstacle") {
        this.obstacles.push({
          id: `obs_${Date.now()}`,
          x: Math.max(30, Math.min(WORLD_W - 30, pt.x)),
          y: Math.max(30, Math.min(WORLD_H - 30, pt.y)),
          r: 25,
          label: "Box"
        });
        this.toolMode = "interact";
        document.querySelectorAll("[data-arena-tool]").forEach((b) => {
          b.classList.toggle("active", b.dataset.arenaTool === "interact");
        });
        this.sampleAllSensors();
        return;
      }

      // Check click on robot to reposition/push test
      if (Math.hypot(pt.x - this.robot.x, pt.y - this.robot.y) < 32) {
        this.dragTarget = { kind: "robot" };
        return;
      }

      // Check click on movable obstacle (Right-click or Alt+Click deletes obstacle)
      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        if (Math.hypot(pt.x - obs.x, pt.y - obs.y) <= obs.r + 6) {
          if (e.altKey || e.button === 2) {
            this.obstacles.splice(i, 1);
            this.sampleAllSensors();
            return;
          }
          this.dragTarget = { kind: "obs", obsRef: obs };
          return;
        }
      }
    });

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("pointermove", (e) => {
      if (!this.dragTarget) return;
      const pt = this.canvasEventToWorld(e);
      if (this.dragTarget.kind === "paint") {
        this.paintStroke(this.dragTarget.lastX, this.dragTarget.lastY, pt.x, pt.y, this.dragTarget.isBlack);
        this.dragTarget.lastX = pt.x;
        this.dragTarget.lastY = pt.y;
        this.sampleAllSensors();
      } else if (this.dragTarget.kind === "robot") {
        this.robot.x = Math.max(28, Math.min(WORLD_W - 28, pt.x));
        this.robot.y = Math.max(28, Math.min(WORLD_H - 28, pt.y));
        this.robot.vx = 0;
        this.robot.vy = 0;
        this.sampleAllSensors();
      } else if (this.dragTarget.kind === "obs" && this.dragTarget.obsRef) {
        this.dragTarget.obsRef.x = Math.max(26, Math.min(WORLD_W - 26, pt.x));
        this.dragTarget.obsRef.y = Math.max(26, Math.min(WORLD_H - 26, pt.y));
        this.sampleAllSensors();
      }
    });

    window.addEventListener("pointerup", () => {
      this.dragTarget = null;
    });

    // Mouse wheel over robot rotates robot heading for testing arbitrary entry angles!
    this.canvas.addEventListener("wheel", (e) => {
      const pt = this.canvasEventToWorld(e);
      if (Math.hypot(pt.x - this.robot.x, pt.y - this.robot.y) < 42) {
        e.preventDefault();
        this.robot.heading += e.deltaY > 0 ? 0.18 : -0.18;
        this.sampleAllSensors();
      }
    }, { passive: false });
  }

  sampleSurfaceDarkness(wx, wy) {
    const ix = Math.max(0, Math.min(WORLD_W - 1, Math.round(wx)));
    const iy = Math.max(0, Math.min(WORLD_H - 1, Math.round(wy)));
    if (!this.trackPixels) return 0;
    const idx = (iy * WORLD_W + ix) * 4;
    const r = this.trackPixels[idx];
    const g = this.trackPixels[idx + 1];
    const b = this.trackPixels[idx + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255; // 1.0 white, ~0.07 black tape
    let darkness = Math.max(0, Math.min(1, (0.96 - lum) / 0.88));

    // Natural mild overhead lighting variance across mat + Real-World Sunlight Glare & Optical Floor Noise
    const overheadGrad = 0.045 + 0.03 * Math.sin(wx * 0.008 + wy * 0.006);
    darkness = Math.max(0, Math.min(1, darkness + (darkness < 0.3 ? overheadGrad : -overheadGrad * 0.4)));

    const glareRatio = (this.env.sunGlare || 0) / 100;
    if (glareRatio > 0.01) {
      // Spatially coherent window-sunbeam washout zone + high-frequency dust speckle noise
      const sunSpot = Math.max(0, Math.sin(wx * 0.012) * Math.cos(wy * 0.014));
      const washout = sunSpot * glareRatio * 0.42;
      const noise = (Math.random() - 0.5) * glareRatio * 0.34;
      darkness = Math.max(0, Math.min(1, darkness - washout + noise));
    }
    return darkness;
  }

  castUltrasonicCone() {
    const startX = this.robot.x + Math.cos(this.robot.heading) * 24;
    const startY = this.robot.y + Math.sin(this.robot.heading) * 24;
    const maxRayPx = 380 / PX_TO_CM;

    let bestDistPx = maxRayPx;
    let bestHitX = startX + Math.cos(this.robot.heading) * maxRayPx;
    let bestHitY = startY + Math.sin(this.robot.heading) * maxRayPx;

    const fanAngles = [-0.14, -0.07, 0, 0.07, 0.14];
    for (const offsetAng of fanAngles) {
      const ang = this.robot.heading + offsetAng;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);

      // 1. Distance to Arena Perimeter Walls
      let wallT = maxRayPx;
      if (dx > 1e-4) wallT = Math.min(wallT, (WORLD_W - 8 - startX) / dx);
      if (dx < -1e-4) wallT = Math.min(wallT, (8 - startX) / dx);
      if (dy > 1e-4) wallT = Math.min(wallT, (WORLD_H - 8 - startY) / dy);
      if (dy < -1e-4) wallT = Math.min(wallT, (8 - startY) / dy);

      let rayMinT = Math.max(6, wallT);

      // 2. Ray-Circle Intersection with Movable Obstacles
      for (const obs of this.obstacles) {
        const ox = startX - obs.x;
        const oy = startY - obs.y;
        const b = 2 * (ox * dx + oy * dy);
        const c = ox * ox + oy * oy - obs.r * obs.r;
        const disc = b * b - 4 * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) / 2;
          if (t > 2 && t < rayMinT) {
            rayMinT = t;
          }
        }
      }

      if (rayMinT < bestDistPx) {
        bestDistPx = rayMinT;
        bestHitX = startX + dx * rayMinT;
        bestHitY = startY + dy * rayMinT;
      }
    }

    const cm = Math.max(2, Math.min(400, Math.round(bestDistPx * PX_TO_CM)));
    this.robot.ultrasonicHit = { distCm: cm, hitX: bestHitX, hitY: bestHitY };
    return cm;
  }

  sampleAllSensors() {
    const cosH = Math.cos(this.robot.heading);
    const sinH = Math.sin(this.robot.heading);
    const perpX = -sinH;
    const perpY = cosH;

    // 5-Channel IR Sensor Bar mounted 22px ahead of axle, 9px lateral spacing (-18..+18 px)
    const offsets = [-18, -9, 0, 9, 18];
    const pts = [];
    const vals = [];
    let weightedSum = 0;
    let weightTotal = 0;

    for (let i = 0; i < 5; i++) {
      const sx = this.robot.x + cosH * 23 + perpX * offsets[i];
      const sy = this.robot.y + sinH * 23 + perpY * offsets[i];
      const d = this.sampleSurfaceDarkness(sx, sy);
      pts.push({ x: sx, y: sy, d });
      vals.push(d);
      weightedSum += d * offsets[i];
      weightTotal += d;
    }

    this.robot.sensorPoints = pts;
    this.robot.sensorValues = vals;
    if (weightTotal > 0.15) {
      this.robot.crossTrackErrorMm = Math.round((weightedSum / weightTotal) * PX_TO_CM * 10);
    }

    // Sync to 5-Channel IR Array & Single IR Sensors on HardwareBus
    for (const c of this.bus.components) {
      if (c.type === "ir_array") {
        c.state.readings = vals;
      } else if (c.type === "ir_single") {
        const role = c.state.positionRole || "left";
        c.state.reading = role === "left" ? vals[1] : role === "right" ? vals[3] : vals[2];
      }
    }

    // Sync Ultrasonic Distance if robot hardware is present on workbench
    const ultraCm = this.castUltrasonicCone();
    if (this.hasRobotHardware()) {
      for (const c of this.bus.components) {
        if (c.type === "ultrasonic") {
          c.state.distanceCm = ultraCm;
        }
      }
    }
  }

  stepPhysics(dtMs, simRunning) {
    if (!this.canvas) return;
    const dt = Math.min(0.05, Math.max(0.001, dtMs / 1000));

    if (!simRunning) {
      this.sampleAllSensors();
      return;
    }

    // Read solved motor commands (-1..+1) from HardwareBus
    let cmdL = this.bus.robotTelemetry.leftMotorPower || 0;
    let cmdR = this.bus.robotTelemetry.rightMotorPower || 0;

    // Apply Real-World Battery Voltage Sag (nominal 7.4V)
    const batV = this.bus.robotTelemetry.batteryVoltage || this.env.batteryV || 7.8;
    const batScale = Math.max(0.45, Math.min(1.25, batV / 7.4));

    // Apply Real-World Motor Mechanical Asymmetry (-25% .. +25%)
    const asym = (this.env.motorMismatch || 0) / 100;
    const effL = asym < 0 ? 1 + asym : 1;
    const effR = asym > 0 ? 1 - asym : 1;

    const maxWheelPxPerSec = 175 * batScale;
    const vLeftTarget = cmdL * maxWheelPxPerSec * effL;
    const vRightTarget = cmdR * maxWheelPxPerSec * effR;

    const wheelBasePx = 38;
    const targetForwardPx = (vLeftTarget + vRightTarget) * 0.5;
    // In +Y-down 2D coordinates, +heading is clockwise (right turn), driven when Left wheel > Right wheel
    const targetOmega = (vLeftTarget - vRightTarget) / wheelBasePx;

    // Floor Incline Gravity Effect (slope along +X axis)
    const slopeRad = ((this.env.slopeDeg || 0) * Math.PI) / 180;
    const gravityPxAcc = -260 * Math.sin(slopeRad);

    // Tire Traction & Slip Inertia (low friction = high drift/skid & slower response)
    const mu = Math.max(0.15, Math.min(1.0, this.env.friction || 0.85));
    const tractionAlpha = Math.min(1, dt * (2.2 + mu * 14.0));

    const desiredVx = Math.cos(this.robot.heading) * targetForwardPx;
    const desiredVy = Math.sin(this.robot.heading) * targetForwardPx;

    const prevVx = this.robot.vx;
    const prevVy = this.robot.vy;

    this.robot.vx += (desiredVx - this.robot.vx) * tractionAlpha + gravityPxAcc * dt * 0.35;
    this.robot.vy += (desiredVy - this.robot.vy) * tractionAlpha;
    this.robot.omega += (targetOmega - this.robot.omega) * Math.min(1, tractionAlpha * 1.25);

    this.robot.x += this.robot.vx * dt;
    this.robot.y += this.robot.vy * dt;
    this.robot.heading += this.robot.omega * dt;

    // Normalize heading (-PI..PI)
    while (this.robot.heading > Math.PI) this.robot.heading -= Math.PI * 2;
    while (this.robot.heading < -Math.PI) this.robot.heading += Math.PI * 2;

    // Arena Boundary & Obstacle Collision Resolution
    const robotRadius = 21;
    this.robot.x = Math.max(robotRadius + 8, Math.min(WORLD_W - robotRadius - 8, this.robot.x));
    this.robot.y = Math.max(robotRadius + 8, Math.min(WORLD_H - robotRadius - 8, this.robot.y));

    for (const obs of this.obstacles) {
      const dx = this.robot.x - obs.x;
      const dy = this.robot.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const minDist = robotRadius + obs.r;
      if (dist < minDist && dist > 0.001) {
        const push = minDist - dist;
        this.robot.x += (dx / dist) * push;
        this.robot.y += (dy / dist) * push;
        this.robot.vx *= 0.25;
        this.robot.vy *= 0.25;
      }
    }

    const speedPx = Math.hypot(this.robot.vx, this.robot.vy);
    this.robot.forwardSpeed = speedPx * PX_TO_CM;

    // Update Wheel Optical Encoders & Visual Spin on HardwareBus
    const leftDeltaCm = vLeftTarget * dt * PX_TO_CM;
    const rightDeltaCm = vRightTarget * dt * PX_TO_CM;
    this.robot.leftWheelDistCm += leftDeltaCm;
    this.robot.rightWheelDistCm += rightDeltaCm;

    for (const m of this.bus.components) {
      if (m.type === "dc_motor") {
        const distCm = m.state.role === "right" ? this.robot.rightWheelDistCm : this.robot.leftWheelDistCm;
        // 6.5 cm diameter wheel -> ~20.4 cm circumference, 20 encoder slots/rev (~1 tick per cm)
        m.state.encoderTicks = Math.round(distCm * 1.0);
        m.state.wheelAngle = ((m.state.wheelAngle || 0) + m.state.power * dt * 520) % 360;
      }
    }

    // Update MPU6050 6-Axis IMU Telemetry
    this.bus.robotTelemetry.yaw = (this.robot.heading * 180) / Math.PI;
    this.bus.robotTelemetry.gyroZ = (this.robot.omega * 180) / Math.PI;
    this.bus.robotTelemetry.pitch = (this.env.slopeDeg || 0) * Math.cos(this.robot.heading);
    this.bus.robotTelemetry.roll = (this.env.slopeDeg || 0) * Math.sin(this.robot.heading);
    this.bus.robotTelemetry.accX = ((this.robot.vx - prevVx) / dt) * PX_TO_CM * 0.01;
    this.bus.robotTelemetry.accY = ((this.robot.vy - prevVy) / dt) * PX_TO_CM * 0.01;

    // Lap Gate Check & Smoothness Tracking Score
    this.robot.simClockMs += dt * 1000;
    if (speedPx > 5) {
      this.robot.totalSamples++;
      if (this.robot.sensorValues.some((v) => v > 0.42)) {
        this.robot.onLineSamples++;
      }
    }

    if (this.robot.y < 180) {
      this.robot.passedMidGate = true;
    }
    if (this.robot.passedMidGate && this.robot.y > 380 && Math.abs(this.robot.x - 220) < 28) {
      const lapSec = (this.robot.simClockMs - this.robot.lapStartSimMs) / 1000;
      if (lapSec > 1.5) {
        this.robot.laps++;
        this.robot.lastLapSec = lapSec;
        if (!this.robot.bestLapSec || lapSec < this.robot.bestLapSec) {
          this.robot.bestLapSec = lapSec;
        }
        this.robot.lapStartSimMs = this.robot.simClockMs;
      }
      this.robot.passedMidGate = false;
    }

    // Record motion trail breadcrumbs
    if (speedPx > 4) {
      const last = this.breadcrumbs[this.breadcrumbs.length - 1];
      if (!last || Math.hypot(this.robot.x - last.x, this.robot.y - last.y) > 7) {
        const onLine = this.robot.sensorValues.some((v) => v > 0.45);
        this.breadcrumbs.push({ x: this.robot.x, y: this.robot.y, onLine });
        if (this.breadcrumbs.length > 220) this.breadcrumbs.shift();
      }
    }

    this.sampleAllSensors();
  }

  render() {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext("2d");
    const W = WORLD_W;
    const H = WORLD_H;

    // 1. Draw Track Surface
    ctx.drawImage(this.trackCanvas, 0, 0);

    // Subtle 50px (~17.5cm) floor engineering grid
    ctx.strokeStyle = "rgba(100, 116, 139, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 50; x < W; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 50; y < H; y += 50) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Start/Finish Checkered Gate
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#0f172a" : "#fbbf24";
        ctx.fillRect(212 + c * 8, 398 + r * 11, 8, 11);
      }
    }

    // 2. Render Real-World Environmental Visual Overlays (Icy Sheen & Sunlight Glare)
    if (this.env.friction < 0.55) {
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.55 - this.env.friction) * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.env.sunGlare > 5) {
      const alpha = (this.env.sunGlare / 100) * 0.42;
      const grad = ctx.createRadialGradient(540, 180, 20, 540, 180, 260);
      grad.addColorStop(0, `rgba(253, 224, 71, ${alpha})`);
      grad.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // Arena Perimeter Bumper Frame
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    // 3. Draw Trajectory Breadcrumb Trail
    if (this.breadcrumbs.length > 1) {
      for (let i = 1; i < this.breadcrumbs.length; i++) {
        const p0 = this.breadcrumbs[i - 1];
        const p1 = this.breadcrumbs[i];
        ctx.strokeStyle = p1.onLine ? "rgba(16, 185, 129, 0.55)" : "rgba(239, 68, 68, 0.6)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }

    // 4. Draw Movable Physical Obstacles
    for (const obs of this.obstacles) {
      ctx.save();
      ctx.fillStyle = "#ea580c";
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Hazard stripes
      ctx.fillStyle = "#ffedd5";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(obs.label || "OBS", obs.x, obs.y);
      ctx.restore();
    }

    // Floor Slope Indicator Badge (when incline != 0°)
    if (this.env.slopeDeg && Math.abs(this.env.slopeDeg) > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.beginPath();
      ctx.roundRect(W - 142, 16, 126, 26, 7);
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.font = "600 11px monospace";
      const arrow = this.env.slopeDeg > 0 ? "↗ Uphill" : "↘ Downhill";
      ctx.fillText(`${arrow} ${Math.abs(this.env.slopeDeg)}°`, W - 132, 33);
      ctx.restore();
    }

    // 5. Draw Ultrasonic Acoustic Fan Cone + Target Ping
    const hit = this.robot.ultrasonicHit;
    if (hit) {
      const sx = this.robot.x + Math.cos(this.robot.heading) * 24;
      const sy = this.robot.y + Math.sin(this.robot.heading) * 24;
      const hitDistPx = Math.hypot(hit.hitX - sx, hit.hitY - sy);
      const danger = hit.distCm < 32;
      ctx.save();
      ctx.fillStyle = danger ? "rgba(239, 68, 68, 0.13)" : "rgba(14, 165, 233, 0.09)";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, Math.min(hitDistPx, 240), this.robot.heading - 0.15, this.robot.heading + 0.15);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = danger ? "rgba(239, 68, 68, 0.75)" : "rgba(14, 165, 233, 0.48)";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(hit.hitX, hit.hitY);
      ctx.stroke();

      ctx.fillStyle = danger ? "#ef4444" : "#0284c7";
      ctx.beginPath();
      ctx.arc(hit.hitX, hit.hitY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Draw Detailed Differential-Drive Robot Chassis
    ctx.save();
    ctx.translate(this.robot.x, this.robot.y);
    ctx.rotate(this.robot.heading);

    // Physical Nudge Disturbance Shock Ring
    if (performance.now() < this.robot.nudgeFlashUntil) {
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft Ground Drop Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
    ctx.beginPath();
    ctx.roundRect(-21, -17, 46, 38, 10);
    ctx.fill();

    // Left & Right Rubber Tires with Animated Tread Ticks
    const drawTire = (yTop, distCm) => {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-14, yTop, 26, 7.5, 2);
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.4;
      const phase = ((distCm * 2.4) % 6 + 6) % 6;
      for (let tx = -12 + phase; tx < 11; tx += 6) {
        ctx.beginPath();
        ctx.moveTo(tx, yTop + 1);
        ctx.lineTo(tx, yTop + 6.5);
        ctx.stroke();
      }
    };
    drawTire(-25, this.robot.leftWheelDistCm);
    drawTire(17.5, this.robot.rightWheelDistCm);

    // Clear Acrylic Base Plate
    ctx.fillStyle = "#e2e8f0";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-23, -18, 46, 36, 10);
    ctx.fill();
    ctx.stroke();

    // Mounted Miniature Microcontroller Board (Arduino Uno Teal or ESP32 Matte Black)
    if (this.bus.boardType === "esp32") {
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.roundRect(-16, -11, 28, 22, 4);
      ctx.fill();
      // Silver ESP-WROOM-32 RF Shield
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(0, -7, 10, 14);
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(-11, 0, 2.2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "#0e7490";
      ctx.beginPath();
      ctx.roundRect(-16, -12, 29, 24, 4);
      ctx.fill();
      // Mini ATmega328P chip & USB connector
      ctx.fillStyle = "#18181b";
      ctx.fillRect(-4, -5, 13, 10);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(-18, -5, 5, 10);
      ctx.fillStyle = "#22c55e";
      ctx.beginPath(); ctx.arc(9, -7, 2, 0, Math.PI * 2); ctx.fill();
    }

    // Front Direction Chevron & IR Sensor Bar Bracket
    ctx.fillStyle = "#0f766e";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(13, -4.5);
    ctx.lineTo(13, 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(19, -21, 7, 42, 2);
    ctx.fill();
    ctx.restore();

    // 7. Draw 5-Channel IR Sensor Spots (Green = White Floor, Bright Red = Over Black Line!)
    for (const sp of this.robot.sensorPoints) {
      ctx.fillStyle = sp.d >= 0.48 ? "#ef4444" : "#22c55e";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 8. Update Live Arena Telemetry HUD
    if (this.hudEl) {
      const lPwr = Math.round((this.bus.robotTelemetry.leftMotorPower || 0) * 100);
      const rPwr = Math.round((this.bus.robotTelemetry.rightMotorPower || 0) * 100);
      const irDots = this.robot.sensorValues
        .map((v) => `<span class="ir-hud-dot ${v >= 0.48 ? "on" : ""}" title="${Math.round(v * 100)}% dark"></span>`)
        .join("");
      const trackScore = this.robot.totalSamples > 10
        ? Math.round((this.robot.onLineSamples / this.robot.totalSamples) * 100)
        : 100;
      const lapInfo = this.robot.bestLapSec > 0
        ? `${this.robot.laps} (Best ${this.robot.bestLapSec.toFixed(1)}s)`
        : `${this.robot.laps}`;

      this.hudEl.innerHTML = `
        <span><strong>Spd:</strong> ${this.robot.forwardSpeed.toFixed(1)} cm/s</span>
        <span><strong>L/R:</strong> ${lPwr}/${rPwr}%</span>
        <span><strong>IR:</strong> <span class="ir-hud-strip">${irDots}</span></span>
        <span><strong>Err:</strong> ${this.robot.crossTrackErrorMm}mm</span>
        <span><strong>Sonar:</strong> ${this.robot.ultrasonicHit.distCm}cm</span>
        <span><strong>Score:</strong> ${trackScore}%</span>
        <span><strong>Laps:</strong> ${lapInfo}</span>
      `;
    }
  }
}
