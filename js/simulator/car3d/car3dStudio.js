/**
 * CircuitForge Studio — Native 3D Car & Chassis Lab Controller (`Car3DLab`).
 *
 * Bridges the full 500 Hz 3D Arduino Line Follower Physics & CAD Engine seamlessly
 * with CircuitForge Studio's Arduino Uno / ESP32 HardwareBus, C++ Runtime, and UI:
 * - Dual Drive Modes:
 *     1) `builtin`: Instant 500 Hz 2..16-ch PID / Bang-Bang autopilot (great for CAD & sensor layout experiments)
 *     2) `mcu`:     Live coupled directly to CircuitForge's running Arduino Uno / ESP32 C++ sketch via HardwareBus!
 * - Bi-directional HardwareBus Sync:
 *     * 3D IR sensors (with height Z, beam Gaussian cone, glare, ambient lux & floor bump ripple) -> `ir_array` & `ir_single`
 *     * 3D wheel motion, battery sag & chassis tilt -> `dc_motor` encoders/RPM, `battery_pack` voltage & `mpu6050` IMU
 * - One-click "Push .ino to CircuitForge Editor" tailored to Arduino Uno or ESP32!
 */

import {
  MOTOR_PRESETS,
  DRIVER_PRESETS,
  BATTERY_PRESETS,
  TIRE_PRESETS,
  PCB_COLORS,
  ROBOT_PRESETS,
  generateSensorLayout,
  createInitialConfig,
  computeChassisMassProps,
} from "./config.js";
import { TrackField, TRACK_PRESETS } from "./tracks.js";
import { RobotPhysics } from "./physics.js";
import { ArduinoController } from "./arduino.js";
import { RobotMesh } from "./robotMesh.js";
import { SimScene } from "./scene.js";
import { SensorPositionerPad } from "./sensorPad.js";

const PHYS_DT = 0.002; // 500 Hz fixed rigid-body physics timestep

export class Car3DLab {
  constructor({ bus, onLoadCodeToEditor, onToast }) {
    this.bus = bus;
    this.onLoadCodeToEditor = onLoadCodeToEditor;
    this.onToast = onToast;

    this.config = createInitialConfig("uno_pcb_racer");
    this.initialized = false;
    this.active = false;
    this.controlSource = "builtin"; // 'builtin' | 'mcu'
    this.builtinRunning = true;
    this.accumulator = 0;
    this.uiTick = 0;
    this.lastBoardType = bus.boardType || "uno";

    this.track = null;
    this.physics = new RobotPhysics();
    this.controller = new ArduinoController();
    this.robotMesh = null;
    this.scene = null;
    this.sensorPad = null;
    this.sliderDefs = {};
  }

  /**
   * Lazy-mounts Three.js WebGL scene & CAD popover controls the first time 3D Car Lab is opened.
   */
  ensureInitialized() {
    if (this.initialized) return;
    const viewportEl = document.getElementById("car3d-viewport");
    if (!viewportEl) return;

    this.initialized = true;
    this.track = new TrackField(
      this.config.env.trackId,
      this.config.env.lineWidthMm,
      this.config.env.invertedTrack
    );
    this.robotMesh = new RobotMesh();
    this.scene = new SimScene(viewportEl, this.track, this.robotMesh);
    this.scene.followOrbit = true;
    this.scene.onTrackPlace = (wx, wz) => this.placeRobotAt(wx, wz);

    const padCanvas = document.getElementById("car3d-sensor-pad");
    if (padCanvas) {
      this.sensorPad = new SensorPositionerPad(
        padCanvas,
        () => this.config,
        (idx) => this._handleSensorDrag(idx),
        (idx) => this._updateSelectedSensorUI(idx)
      );
    }

    this._bindControls();
    this._rebuildTrack();
    this._rebuildRobotGeometry();
    this.resetRobot(true);
    this._updateOpticsMeter();
    this._syncControlSourceUI();
  }

  setActive(isActive, mcuRunning = false) {
    this.active = isActive;
    if (!isActive) return;
    this.ensureInitialized();

    // Sync MCU board visual (Arduino Uno vs ESP32) if board changed while inactive
    if (this.lastBoardType !== this.bus.boardType) {
      this.onBoardChanged(this.bus.boardType);
    }

    // If user already started their C++ sketch on a robotics circuit, couple automatically!
    if (mcuRunning && this._hasMotorHardware()) {
      this.setControlSource("mcu", false);
    }

    requestAnimationFrame(() => {
      if (this.scene && this.scene.container) {
        const w = Math.max(1, this.scene.container.clientWidth);
        const h = Math.max(1, this.scene.container.clientHeight);
        this.scene.camera.aspect = w / h;
        this.scene.camera.updateProjectionMatrix();
        this.scene.renderer.setSize(w, h);
        this.scene.render();
      }
    });
  }

  onBoardChanged(boardType) {
    this.lastBoardType = boardType;
    if (!this.initialized) return;
    this._rebuildRobotGeometry();
  }

  onMcuRunStateChanged(isRunning) {
    if (!this.initialized || !this.active) return;
    if (isRunning && this._hasMotorHardware() && this.controlSource !== "mcu") {
      this.setControlSource("mcu", true);
      this.onToast?.("3D Car Lab coupled live to your running C++ sketch!");
    }
    this._syncControlSourceUI();
  }

  _hasMotorHardware() {
    return this.bus.components.some(
      (c) => c.type === "dc_motor" || c.type === "l298n" || c.type === "ir_array" || c.type === "ir_single"
    );
  }

  setControlSource(src, silent = false) {
    this.controlSource = src === "mcu" ? "mcu" : "builtin";
    this._syncControlSourceUI();
    if (!silent) {
      this.onToast?.(
        this.controlSource === "mcu"
          ? "3D Car driven by CircuitForge C++ Sketch (press ▶ Run)"
          : "3D Car running Built-In 500 Hz Multi-Sensor PID"
      );
    }
  }

  _syncControlSourceUI() {
    document.querySelectorAll("[data-car3d-src]").forEach((b) => {
      b.classList.toggle("active", b.dataset.car3dSrc === this.controlSource);
    });
    const playBtn = document.getElementById("btn-car3d-play");
    if (playBtn) {
      playBtn.classList.toggle("hidden", this.controlSource === "mcu");
      playBtn.textContent = this.builtinRunning ? "⏸ Pause" : "▶ Drive";
    }
    const hint = document.getElementById("car3d-mcu-hint");
    if (hint) {
      const needRun = this.controlSource === "mcu" && !this._lastMcuRunning;
      hint.classList.toggle("hidden", !needRun);
    }
  }

  resetRobot(focusCam = false) {
    if (!this.initialized) return;
    const sp = this.track.def.startPose;
    this.physics.reset(sp, this.config.env.batteryChargePct);
    this.controller.reset();
    this.controller.calibrate(this.config.sensors, this.config.env);
    this.scene.clearTrail();

    const readings = this.controller.sampleSensors(this.physics, this.track, this.config);
    this._pushSensorsToHardwareBus(readings);
    this.robotMesh.updateFromSim(this.physics, this.controller);
    if (focusCam) {
      this.scene.focusHeroOnRobot(this.physics);
    }
  }

  nudgeRobot() {
    if (!this.initialized) return;
    const dir = Math.random() >= 0.5 ? 1 : -1;
    const rightX = Math.cos(this.physics.yaw);
    const rightZ = -Math.sin(this.physics.yaw);
    this.physics.x += rightX * 0.022 * dir;
    this.physics.z += rightZ * 0.022 * dir;
    this.physics.yaw += 0.24 * dir;
    this.physics.omega += 2.2 * dir;
    this.physics.vx += 0.16 * dir;
    this.onToast?.("Injected sideways nudge to 3D car — observe PID & traction recovery!");
  }

  placeRobotAt(wx, wz) {
    const near = this.track.findNearestTrackInfo(wx, wz);
    const pts = this.track.def.points;
    const pA = pts[near.index];
    const pB = pts[(near.index + 3) % pts.length];
    const yaw = Math.atan2(-(pB.x - pA.x), -(pB.z - pA.z));
    const x = near.distanceM < 0.07 ? pA.x : wx;
    const z = near.distanceM < 0.07 ? pA.z : wz;
    this.physics.reset({ x, z, yaw }, this.config.env.batteryChargePct);
    this.controller.reset();
    this.controller.calibrate(this.config.sensors, this.config.env);
    this.scene.clearTrail();
    const readings = this.controller.sampleSensors(this.physics, this.track, this.config);
    this._pushSensorsToHardwareBus(readings);
    this.robotMesh.updateFromSim(this.physics, this.controller);
  }

  /**
   * Maps the 3D car's N physical IR sensors smoothly into CircuitForge's 5-ch `ir_array`
   * and `ir_single` sensors on HardwareBus so real C++ sketches read exact 3D track optics!
   */
  _pushSensorsToHardwareBus(readings) {
    if (!readings || readings.length === 0) return;

    // Sort front-row sensors left-to-right by physical X coordinate
    const front = readings
      .filter((r) => (r.row || 0) === 0)
      .sort((a, b) => a.x - b.x);
    const src = front.length > 0 ? front : readings;

    // Resample cleanly into 5 channels (S1..S5) for HardwareBus ir_array
    const vals5 = [0, 0, 0, 0, 0];
    if (src.length === 5) {
      for (let i = 0; i < 5; i++) vals5[i] = src[i].norm;
    } else if (src.length === 1) {
      vals5.fill(src[0].norm);
    } else {
      for (let k = 0; k < 5; k++) {
        const f = (k / 4) * (src.length - 1);
        const i0 = Math.floor(f);
        const i1 = Math.min(src.length - 1, i0 + 1);
        const t = f - i0;
        vals5[k] = src[i0].norm * (1 - t) + src[i1].norm * t;
      }
    }

    for (const c of this.bus.components) {
      if (c.type === "ir_array") {
        c.state.readings = vals5;
      } else if (c.type === "ir_single") {
        const role = c.state.positionRole || "left";
        c.state.reading = role === "left" ? vals5[1] : role === "right" ? vals5[3] : vals5[2];
      } else if (c.type === "battery_pack") {
        c.state.voltage = Number(this.physics.batteryVoltage.toFixed(2));
      } else if (c.type === "dc_motor") {
        const isRight = c.state.role === "right";
        const omega = isRight ? this.physics.omegaR : this.physics.omegaL;
        const angle = isRight ? this.physics.wheelAngleR : this.physics.wheelAngleL;
        c.state.wheelAngle = ((angle * 180) / Math.PI) % 360;
        c.state.rpm = Math.round((omega * 60) / (2 * Math.PI));
        c.state.encoderTicks = Math.round(Math.abs(angle / (2 * Math.PI)) * 20);
        if (this.controlSource === "builtin") {
          c.state.power = (isRight ? this.controller.pwmR : this.controller.pwmL) / 255;
        }
      }
    }

    // Sync IMU & Battery telemetry to HardwareBus
    const t = this.bus.robotTelemetry;
    t.batteryVoltage = this.physics.batteryVoltage;
    t.yaw = (this.physics.yaw * 180) / Math.PI;
    t.gyroZ = (this.physics.omega * 180) / Math.PI;
    t.pitch = (this.physics.pitchRad * 180) / Math.PI;
    t.roll = (this.physics.rollRad * 180) / Math.PI;
    t.accX = this.physics.longAccel / 9.81;
    t.accY = this.physics.latAccel / 9.81;
  }

  /**
   * Called every animation frame from CircuitForgeStudio's main loop when 3D Car Lab is active.
   */
  stepAndRender(dtMs, mcuRunning, speedMultiplier = 1.0) {
    if (!this.active || !this.initialized) return;
    this._lastMcuRunning = mcuRunning;

    const realDt = Math.min(0.05, Math.max(0.001, dtMs / 1000));
    const shouldStep = this.controlSource === "mcu" ? mcuRunning : this.builtinRunning;

    if (shouldStep) {
      this.accumulator += realDt * speedMultiplier;
      let steps = 0;
      const maxSteps = 25;
      while (this.accumulator >= PHYS_DT && steps < maxSteps) {
        let pwmL = 0;
        let pwmR = 0;

        if (this.controlSource === "mcu") {
          // Sample 3D IR optics -> push to HardwareBus so running C++ code reads exact values!
          const readings = this.controller.sampleSensors(this.physics, this.track, this.config);
          this._pushSensorsToHardwareBus(readings);

          // Update centroid & lap telemetry even in MCU mode
          const pos = this.controller.estimateLinePosition(readings, this.config.pid.lineThreshold);
          if (pos !== null) {
            this.controller.lineDetected = true;
            this.controller.linePosMm = pos;
            this.controller.lastLinePosMm = pos;
          } else {
            this.controller.lineDetected = false;
          }
          this.controller._updateTelemetry(PHYS_DT, this.physics, this.track);

          // Read solved motor PWM from HardwareBus (L298N + Arduino/ESP32 pins!)
          pwmL = Math.round((this.bus.robotTelemetry.leftMotorPower || 0) * 255);
          pwmR = Math.round((this.bus.robotTelemetry.rightMotorPower || 0) * 255);
          this.controller.pwmL = pwmL;
          this.controller.pwmR = pwmR;
        } else {
          const out = this.controller.update(PHYS_DT, this.physics, this.track, this.config);
          pwmL = out.pwmL;
          pwmR = out.pwmR;
        }

        this.physics.step(PHYS_DT, this.config, pwmL, pwmR);
        this.accumulator -= PHYS_DT;
        steps++;
      }
      if (steps >= maxSteps) this.accumulator = 0;

      if (this.controlSource === "builtin") {
        this._pushSensorsToHardwareBus(this.controller.sensorReadings);
      }

      const trailStatus =
        !this.controller.lineDetected || this.physics.isSlipping
          ? "slip"
          : Math.abs(this.controller.linePosMm) > 14
            ? "warn"
            : "good";
      this.scene.appendTrailPoint(this.physics.x, this.physics.z, trailStatus);
    } else {
      const readings = this.controller.sampleSensors(this.physics, this.track, this.config);
      this._pushSensorsToHardwareBus(readings);
    }

    this.robotMesh.updateFromSim(this.physics, this.controller);
    this.scene.updateCamera(realDt, this.physics);
    this.scene.render();

    this.uiTick++;
    if (this.uiTick % 2 === 0) {
      this._updateLiveHUD();
      if (this.sensorPad) {
        const pop = document.getElementById("car3d-sensors-popover");
        if (pop && !pop.classList.contains("hidden")) {
          this.sensorPad.render(this.controller.sensorReadings);
        }
      }
    }
  }

  // =========================================================================
  // UI BINDING & CAD POPOVER BUILDERS
  // =========================================================================
  _bindControls() {
    // Close buttons on floating CAD drawers
    document.querySelectorAll("[data-close-c3d-drawer]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        btn.closest(".popover-menu")?.classList.add("hidden");
      });
    });

    // Control source switch (Built-In PID vs MCU C++ Sketch)
    document.querySelectorAll("[data-car3d-src]").forEach((btn) => {
      btn.addEventListener("click", () => this.setControlSource(btn.dataset.car3dSrc));
    });

    document.getElementById("btn-car3d-play")?.addEventListener("click", () => {
      this.builtinRunning = !this.builtinRunning;
      this._syncControlSourceUI();
    });

    // Track selector
    const trackSel = document.getElementById("car3d-track-select");
    if (trackSel) {
      trackSel.innerHTML = Object.values(TRACK_PRESETS)
        .map((t) => `<option value="${t.id}" ${t.id === this.config.env.trackId ? "selected" : ""}>${t.name}</option>`)
        .join("");
      trackSel.addEventListener("change", (e) => {
        this.config.env.trackId = e.target.value;
        this._rebuildTrack();
        this.resetRobot(false);
        this.onToast?.(`3D Track: ${e.target.options[e.target.selectedIndex].text}`);
      });
    }

    document.getElementById("btn-car3d-reset")?.addEventListener("click", () => this.resetRobot(false));
    document.getElementById("btn-car3d-nudge")?.addEventListener("click", () => this.nudgeRobot());

    const placeBtn = document.getElementById("btn-car3d-place");
    placeBtn?.addEventListener("click", () => {
      this.scene.placeMode = !this.scene.placeMode;
      placeBtn.classList.toggle("active", this.scene.placeMode);
      const vp = document.getElementById("car3d-viewport");
      if (vp) vp.style.cursor = this.scene.placeMode ? "crosshair" : "default";
    });

    // Camera switcher
    document.querySelectorAll("[data-car3d-cam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.car3dCam;
        this.scene.setCameraMode(mode, this.physics);
        document.querySelectorAll("[data-car3d-cam]").forEach((b) =>
          b.classList.toggle("active", b.dataset.car3dCam === mode)
        );
      });
    });

    // Overlay toggles
    document.querySelectorAll("[data-car3d-overlay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.car3dOverlay;
        btn.classList.toggle("active");
        const on = btn.classList.contains("active");
        if (key === "trail") this.scene.setTrailVisible(on);
        else this.robotMesh.setOverlays({ [key]: on });
      });
    });

    const followBtn = document.getElementById("btn-car3d-follow");
    followBtn?.addEventListener("click", () => {
      this.scene.followOrbit = !this.scene.followOrbit;
      followBtn.classList.toggle("active", this.scene.followOrbit);
    });

    document.getElementById("btn-car3d-focus")?.addEventListener("click", () => {
      this.scene.setCameraMode("orbit", this.physics);
      document.querySelectorAll("[data-car3d-cam]").forEach((b) =>
        b.classList.toggle("active", b.dataset.car3dCam === "orbit")
      );
      this.scene.focusHeroOnRobot(this.physics);
    });

    // Chassis hardware dropdowns & preset
    this._fillSelect("car3d-preset-select", Object.values(ROBOT_PRESETS), this.config.presetId);
    this._fillSelect("car3d-sel-motor", Object.values(MOTOR_PRESETS), this.config.chassis.motorId);
    this._fillSelect("car3d-sel-driver", Object.values(DRIVER_PRESETS), this.config.chassis.driverId);
    this._fillSelect("car3d-sel-battery", Object.values(BATTERY_PRESETS), this.config.chassis.batteryId);
    this._fillSelect("car3d-sel-tire", Object.values(TIRE_PRESETS), this.config.chassis.tireId);

    document.getElementById("car3d-preset-select")?.addEventListener("change", (e) => {
      const keepTrack = this.config.env.trackId;
      this.config = createInitialConfig(e.target.value);
      this.config.env.trackId = keepTrack;
      this._syncAllInputs();
      this._rebuildRobotGeometry();
      this.resetRobot(false);
    });

    const bindHw = (id, key) => {
      document.getElementById(id)?.addEventListener("change", (e) => {
        this.config.chassis[key] = e.target.value;
        this._rebuildRobotGeometry();
      });
    };
    bindHw("car3d-sel-motor", "motorId");
    bindHw("car3d-sel-driver", "driverId");
    bindHw("car3d-sel-battery", "batteryId");
    bindHw("car3d-sel-tire", "tireId");

    // PCB color swatches
    const swatchRow = document.getElementById("car3d-pcb-swatches");
    if (swatchRow) {
      swatchRow.innerHTML = "";
      for (const c of Object.values(PCB_COLORS)) {
        const b = document.createElement("button");
        b.className = "c3d-swatch" + (c.id === this.config.chassis.pcbColor ? " active" : "");
        b.style.background = c.hex;
        b.title = c.name;
        b.dataset.pcb = c.id;
        b.addEventListener("click", () => {
          this.config.chassis.pcbColor = c.id;
          swatchRow.querySelectorAll(".c3d-swatch").forEach((s) => s.classList.toggle("active", s.dataset.pcb === c.id));
          this._rebuildRobotGeometry();
        });
        swatchRow.appendChild(b);
      }
    }

    // Sensor formation pills & buttons
    document.querySelectorAll("[data-car3d-form]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.config.sensorConfig.formation = btn.dataset.car3dForm;
        this._regenerateSensors();
      });
    });

    document.getElementById("car3d-chk-sym")?.addEventListener("change", (e) => {
      this.config.sensorConfig.symmetryLock = e.target.checked;
    });

    document.getElementById("btn-car3d-add-sensor")?.addEventListener("click", () => {
      if (this.config.sensors.length >= 16) return;
      this.config.sensorConfig.count = this.config.sensors.length + 1;
      if (this.config.sensorConfig.formation === "custom") {
        this.config.sensors.push({
          id: this.config.sensors.length,
          x: 0,
          y: this.config.sensorConfig.forwardMm,
          z: this.config.sensorConfig.heightMm,
          row: 0,
        });
        this._syncSlider("c3d_s_count", this.config.sensors.length);
        this._rebuildRobotGeometry();
      } else {
        this._regenerateSensors();
      }
    });

    document.getElementById("btn-car3d-rem-sensor")?.addEventListener("click", () => {
      if (this.config.sensors.length <= 2) return;
      if (this.sensorPad?.selectedIdx !== null && this.config.sensorConfig.formation === "custom") {
        this.config.sensors.splice(this.sensorPad.selectedIdx, 1);
        this.config.sensors.forEach((s, i) => (s.id = i));
        this.config.sensorConfig.count = this.config.sensors.length;
        this.sensorPad.selectedIdx = null;
        this._updateSelectedSensorUI(null);
        this._syncSlider("c3d_s_count", this.config.sensors.length);
        this._rebuildRobotGeometry();
      } else {
        this.config.sensorConfig.count = this.config.sensors.length - 1;
        this._regenerateSensors();
      }
    });

    document.getElementById("car3d-sel-sensor-z")?.addEventListener("input", (e) => {
      const idx = this.sensorPad?.selectedIdx;
      if (idx === null || !this.config.sensors[idx]) return;
      const z = parseFloat(e.target.value);
      this.config.sensors[idx].z = z;
      if (this.config.sensorConfig.symmetryLock) {
        const m = this.config.sensors.length - 1 - idx;
        if (this.config.sensors[m]) this.config.sensors[m].z = z;
      }
      this._updateSelectedSensorUI(idx);
      this._rebuildRobotGeometry();
    });

    // Environment toggles & presets
    document.getElementById("car3d-chk-invert")?.addEventListener("change", (e) => {
      this.config.env.invertedTrack = e.target.checked;
      this._rebuildTrack();
      this.controller.calibrate(this.config.sensors, this.config.env);
    });
    document.getElementById("car3d-chk-sag")?.addEventListener("change", (e) => {
      this.config.env.enableBatterySag = e.target.checked;
    });
    document.querySelectorAll("[data-car3d-env]").forEach((btn) => {
      btn.addEventListener("click", () => this._applyEnvScenario(btn.dataset.car3dEnv));
    });

    // PID mode, presets, calibrate & Sketch Push/Download
    document.querySelectorAll("[data-car3d-pidmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.config.pid.mode = btn.dataset.car3dPidmode;
        document.querySelectorAll("[data-car3d-pidmode]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
      });
    });

    document.querySelectorAll("[data-car3d-pidpreset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.car3dPidpreset;
        if (p === "smooth") Object.assign(this.config.pid, { baseSpeed: 115, maxSpeed: 195, kp: 3.8, ki: 0.03, kd: 22.0, curveBrake: 0.42 });
        else if (p === "balanced") Object.assign(this.config.pid, { baseSpeed: 155, maxSpeed: 235, kp: 4.9, ki: 0.04, kd: 29.0, curveBrake: 0.38 });
        else if (p === "race") Object.assign(this.config.pid, { baseSpeed: 205, maxSpeed: 255, kp: 6.2, ki: 0.02, kd: 42.0, curveBrake: 0.52 });
        this._syncAllInputs();
      });
    });

    document.getElementById("btn-car3d-calibrate")?.addEventListener("click", () => {
      this.controller.calibrate(this.config.sensors, this.config.env);
      this.onToast?.("Calibrated 3D QTR IR sensor min/max bounds!");
    });

    document.getElementById("btn-car3d-push-editor")?.addEventListener("click", () => {
      const code = this.controller.generateCircuitForgeSketch(this.config, this.bus.boardType);
      this.onLoadCodeToEditor?.(code);
      this.onToast?.(`Loaded tuned ${this.bus.boardType === "esp32" ? "ESP32" : "Arduino Uno"} C++ sketch into Editor!`);
    });

    document.getElementById("btn-car3d-download-ino")?.addEventListener("click", () => {
      const sketch = this.controller.generateArduinoSketch(this.config);
      const blob = new Blob([sketch], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `circuitforge_3d_${this.config.sensors.length}ch.ino`;
      a.click();
      URL.revokeObjectURL(url);
      this.onToast?.(`Downloaded full ${this.config.sensors.length}-channel .ino Arduino sketch`);
    });

    // Build all dynamic sliders
    this._buildSliders();
  }

  _buildSliders() {
    this.sliderDefs = {};
    const mount = (containerId, specs) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = "";
      for (const spec of specs) {
        this.sliderDefs[spec.id] = spec;
        const val = spec.get();
        const item = document.createElement("label");
        item.className = "cond-item";
        item.innerHTML = `
          <div class="cond-label-row">
            <span>${spec.label}</span>
            <strong id="lbl_${spec.id}">${spec.fmt(val)}</strong>
          </div>
          <input type="range" id="${spec.id}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${val}" />
        `;
        const inp = item.querySelector("input");
        inp.addEventListener("input", () => {
          const v = parseFloat(inp.value);
          spec.set(v);
          const lbl = document.getElementById(`lbl_${spec.id}`);
          if (lbl) lbl.textContent = spec.fmt(v);
          spec.onChange?.(v);
        });
        el.appendChild(item);
      }
    };

    mount("car3d-chassis-sliders", [
      { id: "c3d_trackW", label: "Wheel Track Width", min: 82, max: 168, step: 2, get: () => this.config.chassis.trackWidthMm, set: (v) => (this.config.chassis.trackWidthMm = v), fmt: (v) => `${v} mm`, onChange: () => this._rebuildRobotGeometry() },
      {
        id: "c3d_boomL", label: "Front Boom Length", min: 76, max: 185, step: 2,
        get: () => this.config.chassis.boomLengthMm,
        set: (v) => {
          const d = v - this.config.chassis.boomLengthMm;
          this.config.chassis.boomLengthMm = v;
          this.config.chassis.frontSkidOffsetMm = Math.max(55, v - 14);
          this.config.sensorConfig.forwardMm = v;
          this.config.sensors.forEach((s) => (s.y = Math.round((s.y + d) * 10) / 10));
          this._syncSlider("c3d_s_fwd", v);
        },
        fmt: (v) => `${v} mm`,
        onChange: () => this._rebuildRobotGeometry(),
      },
      { id: "c3d_wheelD", label: "Wheel Diameter", min: 22, max: 70, step: 1, get: () => this.config.chassis.wheelDiameterMm, set: (v) => (this.config.chassis.wheelDiameterMm = v), fmt: (v) => `Ø${v} mm`, onChange: () => this._rebuildRobotGeometry() },
      { id: "c3d_tireW", label: "Tire Width", min: 8, max: 32, step: 1, get: () => this.config.chassis.tireWidthMm, set: (v) => (this.config.chassis.tireWidthMm = v), fmt: (v) => `${v} mm`, onChange: () => this._rebuildRobotGeometry() },
      { id: "c3d_bodyW", label: "Main PCB Width", min: 56, max: 118, step: 2, get: () => this.config.chassis.bodyWidthMm, set: (v) => (this.config.chassis.bodyWidthMm = v), fmt: (v) => `${v} mm`, onChange: () => this._rebuildRobotGeometry() },
      { id: "c3d_batOff", label: "Battery CoM Offset", min: -28, max: 76, step: 2, get: () => this.config.chassis.batteryOffsetMm, set: (v) => (this.config.chassis.batteryOffsetMm = v), fmt: (v) => `${v >= 0 ? "+" : ""}${v} mm`, onChange: () => this._rebuildRobotGeometry() },
    ]);

    mount("car3d-sensor-sliders", [
      { id: "c3d_s_count", label: "Sensor Count", min: 2, max: 16, step: 1, get: () => this.config.sensorConfig.count, set: (v) => (this.config.sensorConfig.count = v), fmt: (v) => `${v} ch`, onChange: () => this._regenerateSensors() },
      { id: "c3d_s_span", label: "Array Span Width", min: 30, max: 150, step: 2, get: () => this.config.sensorConfig.spanMm, set: (v) => (this.config.sensorConfig.spanMm = v), fmt: (v) => `${v} mm`, onChange: () => this._regenerateSensors() },
      {
        id: "c3d_s_fwd", label: "Forward Overhang (Y)", min: 65, max: 185, step: 2,
        get: () => this.config.sensorConfig.forwardMm,
        set: (v) => {
          this.config.sensorConfig.forwardMm = v;
          this.config.chassis.boomLengthMm = v;
          this.config.chassis.frontSkidOffsetMm = Math.max(55, v - 14);
          this._syncSlider("c3d_boomL", v);
        },
        fmt: (v) => `${v} mm`,
        onChange: () => this._regenerateSensors(),
      },
      { id: "c3d_s_arc", label: "Arc / Chevron Depth", min: 0, max: 40, step: 1, get: () => this.config.sensorConfig.arcDepthMm, set: (v) => (this.config.sensorConfig.arcDepthMm = v), fmt: (v) => `${v} mm`, onChange: () => this._regenerateSensors() },
      {
        id: "c3d_s_z", label: "Mounting Height (Z)", min: 1.5, max: 18.0, step: 0.5,
        get: () => this.config.sensorConfig.heightMm,
        set: (v) => {
          this.config.sensorConfig.heightMm = v;
          this.config.sensors.forEach((s) => (s.z = v));
        },
        fmt: (v) => `${v.toFixed(1)} mm`,
        onChange: () => {
          this._updateOpticsMeter();
          this._rebuildRobotGeometry();
        },
      },
    ]);

    mount("car3d-env-sliders", [
      { id: "c3d_e_lineW", label: "Tape Width", min: 12, max: 30, step: 1, get: () => this.config.env.lineWidthMm, set: (v) => (this.config.env.lineWidthMm = v), fmt: (v) => `${v} mm`, onChange: () => this._rebuildTrack() },
      { id: "c3d_e_grip", label: "Floor Grip / Dust", min: 0.35, max: 1.30, step: 0.05, get: () => this.config.env.floorGrip, set: (v) => (this.config.env.floorGrip = v), fmt: (v) => `${Math.round(v * 100)}%` },
      { id: "c3d_e_bump", label: "Surface Unevenness", min: 0, max: 3.0, step: 0.1, get: () => this.config.env.floorBumpinessMm, set: (v) => (this.config.env.floorBumpinessMm = v), fmt: (v) => `${v.toFixed(1)} mm` },
      { id: "c3d_e_tilt", label: "Table Slope", min: -6.0, max: 6.0, step: 0.5, get: () => this.config.env.trackTiltDeg, set: (v) => (this.config.env.trackTiltDeg = v), fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}°`, onChange: () => this.scene.updateEnvironmentVisuals(this.config.env) },
      { id: "c3d_e_lux", label: "Ambient Room Light", min: 0, max: 1500, step: 25, get: () => this.config.env.ambientLux, set: (v) => (this.config.env.ambientLux = v), fmt: (v) => `${v} lux`, onChange: () => { this.scene.updateEnvironmentVisuals(this.config.env); this._updateOpticsMeter(); } },
      { id: "c3d_e_glare", label: "Overhead Lamp Glare", min: 0, max: 1.0, step: 0.05, get: () => this.config.env.glareIntensity, set: (v) => (this.config.env.glareIntensity = v), fmt: (v) => `${Math.round(v * 100)}%`, onChange: () => this.scene.updateEnvironmentVisuals(this.config.env) },
      { id: "c3d_e_noise", label: "ADC Noise", min: 0, max: 0.10, step: 0.005, get: () => this.config.env.sensorNoise, set: (v) => (this.config.env.sensorNoise = v), fmt: (v) => `±${Math.round(v * 1023)}` },
      { id: "c3d_e_mismatch", label: "L/R Motor Mismatch", min: -12, max: 12, step: 0.5, get: () => this.config.env.motorMismatchPct, set: (v) => (this.config.env.motorMismatchPct = v), fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` },
      { id: "c3d_e_batt", label: "Battery Charge", min: 15, max: 100, step: 1, get: () => this.config.env.batteryChargePct, set: (v) => { this.config.env.batteryChargePct = v; this.physics.batteryChargePct = v; }, fmt: (v) => `${Math.round(v)}%` },
    ]);

    mount("car3d-pid-sliders", [
      { id: "c3d_p_base", label: "Base Cruise PWM", min: 45, max: 255, step: 5, get: () => this.config.pid.baseSpeed, set: (v) => (this.config.pid.baseSpeed = v), fmt: (v) => `${v}` },
      { id: "c3d_p_kp", label: "Proportional (Kp)", min: 0.2, max: 16.0, step: 0.1, get: () => this.config.pid.kp, set: (v) => (this.config.pid.kp = v), fmt: (v) => v.toFixed(1) },
      { id: "c3d_p_ki", label: "Integral (Ki)", min: 0.0, max: 1.5, step: 0.01, get: () => this.config.pid.ki, set: (v) => (this.config.pid.ki = v), fmt: (v) => v.toFixed(2) },
      { id: "c3d_p_kd", label: "Derivative (Kd)", min: 0.0, max: 90.0, step: 0.5, get: () => this.config.pid.kd, set: (v) => (this.config.pid.kd = v), fmt: (v) => v.toFixed(1) },
      { id: "c3d_p_brake", label: "Curve Braking", min: 0.0, max: 1.0, step: 0.02, get: () => this.config.pid.curveBrake, set: (v) => (this.config.pid.curveBrake = v), fmt: (v) => `${Math.round(v * 100)}%` },
    ]);
  }

  _fillSelect(id, items, selected) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = items
      .map((i) => `<option value="${i.id}" ${i.id === selected ? "selected" : ""}>${i.name}</option>`)
      .join("");
  }

  _syncSlider(id, val) {
    const el = document.getElementById(id);
    const lbl = document.getElementById(`lbl_${id}`);
    const spec = this.sliderDefs[id];
    if (el && spec) {
      el.value = String(val);
      if (lbl) lbl.textContent = spec.fmt(val);
    }
  }

  _syncAllInputs() {
    for (const [id, spec] of Object.entries(this.sliderDefs)) {
      this._syncSlider(id, spec.get());
    }
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("car3d-sel-motor", this.config.chassis.motorId);
    setVal("car3d-sel-driver", this.config.chassis.driverId);
    setVal("car3d-sel-battery", this.config.chassis.batteryId);
    setVal("car3d-sel-tire", this.config.chassis.tireId);
    document.querySelectorAll("#car3d-pcb-swatches .c3d-swatch").forEach((s) =>
      s.classList.toggle("active", s.dataset.pcb === this.config.chassis.pcbColor)
    );
    document.querySelectorAll("[data-car3d-form]").forEach((b) =>
      b.classList.toggle("active", b.dataset.car3dForm === this.config.sensorConfig.formation)
    );
    this._updateOpticsMeter();
  }

  _rebuildTrack() {
    this.track.rebuild(
      this.config.env.trackId,
      this.config.env.lineWidthMm,
      this.config.env.invertedTrack
    );
    this.scene.refreshTrackTexture();
    this.scene.updateEnvironmentVisuals(this.config.env);
  }

  _rebuildRobotGeometry() {
    this.robotMesh.rebuild(this.config, this.bus.boardType || "uno");
    this.controller.calibrate(this.config.sensors, this.config.env);
    this._updateMassStats();
    this._rebuildHudIrBars();
  }

  _regenerateSensors() {
    if (this.config.sensorConfig.formation === "custom") {
      this.config.sensorConfig.formation = "arc";
    }
    this.config.sensors = generateSensorLayout(this.config.sensorConfig);
    document.querySelectorAll("[data-car3d-form]").forEach((b) =>
      b.classList.toggle("active", b.dataset.car3dForm === this.config.sensorConfig.formation)
    );
    this._syncSlider("c3d_s_count", this.config.sensors.length);
    if (this.sensorPad) this.sensorPad.selectedIdx = null;
    this._updateSelectedSensorUI(null);
    this._rebuildRobotGeometry();
  }

  _handleSensorDrag(idx) {
    document.querySelectorAll("[data-car3d-form]").forEach((b) => b.classList.remove("active"));
    this._updateSelectedSensorUI(idx);
    this._rebuildRobotGeometry();
  }

  _updateSelectedSensorUI(idx) {
    const box = document.getElementById("car3d-sel-sensor-box");
    const cap = document.getElementById("car3d-pad-caption");
    if (!box || !cap) return;
    if (idx === null || !this.config.sensors[idx]) {
      box.classList.add("hidden");
      cap.textContent = `Drag any sensor node (S0–S${this.config.sensors.length - 1}) in mm`;
      return;
    }
    const s = this.config.sensors[idx];
    box.classList.remove("hidden");
    document.getElementById("car3d-sel-sensor-label").textContent =
      `S${idx}: X=${s.x >= 0 ? "+" : ""}${s.x.toFixed(0)} Y=${s.y.toFixed(0)} Z=${s.z.toFixed(1)}mm`;
    const zInp = document.getElementById("car3d-sel-sensor-z");
    if (zInp) zInp.value = String(s.z);
    cap.textContent = `Editing S${idx} (${s.x >= 0 ? "+" : ""}${s.x.toFixed(0)}, ${s.y.toFixed(0)} mm)`;
  }

  _applyEnvScenario(id) {
    if (id === "lab") {
      Object.assign(this.config.env, { floorGrip: 1.05, floorBumpinessMm: 0.3, trackTiltDeg: 0, ambientLux: 250, glareIntensity: 0.15, sensorNoise: 0.01, motorMismatchPct: 1.0, batteryChargePct: 98 });
    } else if (id === "glare") {
      Object.assign(this.config.env, { floorGrip: 0.95, floorBumpinessMm: 0.5, trackTiltDeg: 0, ambientLux: 1150, glareIntensity: 0.90, sensorNoise: 0.035, motorMismatchPct: 2.0, batteryChargePct: 90 });
    } else if (id === "dusty") {
      Object.assign(this.config.env, { floorGrip: 0.48, floorBumpinessMm: 0.8, trackTiltDeg: 1.5, ambientLux: 350, glareIntensity: 0.30, sensorNoise: 0.02, motorMismatchPct: 3.5, batteryChargePct: 92 });
    } else if (id === "rough") {
      Object.assign(this.config.env, { floorGrip: 0.78, floorBumpinessMm: 2.4, trackTiltDeg: -2.0, ambientLux: 500, glareIntensity: 0.45, sensorNoise: 0.045, motorMismatchPct: 6.0, batteryChargePct: 32 });
    }
    this.physics.batteryChargePct = this.config.env.batteryChargePct;
    this._syncAllInputs();
    this.scene.updateEnvironmentVisuals(this.config.env);
    this.onToast?.(`3D Conditions preset applied`);
  }

  _updateMassStats() {
    const m = computeChassisMassProps(this.config.chassis, this.config.sensors);
    const el = document.getElementById("car3d-mass-summary");
    if (el) {
      el.innerHTML = `
        <span>Mass <strong>${Math.round(m.totalMassG)}g</strong></span>
        <span>CoM <strong>+${m.comForwardMm.toFixed(0)}mm</strong></span>
        <span>Grip <strong>${Math.round(m.rearWeightPct)}/${Math.round(m.frontWeightPct)}%</strong></span>
        <span>Max <strong>${m.topSpeedMs.toFixed(2)}m/s</strong></span>
      `;
    }
  }

  _updateOpticsMeter() {
    const h = this.config.sensorConfig.heightMm;
    const lux = this.config.env.ambientLux;
    const closeRoll = h < 1.8 ? 0.65 + 0.35 * (h / 1.8) : 1.0;
    const farRoll = 1.0 / (1.0 + Math.pow(Math.max(0, h - 3.2) / 6.8, 1.85));
    const stray = (lux / 1500.0) * 0.38 * Math.min(1, h / 12.0);
    const pct = Math.round(Math.max(5, Math.min(100, ((0.87 * closeRoll * farRoll) / Math.max(0.25, 0.87 * closeRoll * farRoll + stray)) * 100)));
    const lbl = document.getElementById("car3d-optics-pct");
    const bar = document.getElementById("car3d-optics-bar");
    if (lbl) lbl.textContent = `${pct}% (${pct >= 80 ? "Optimal" : pct >= 55 ? "Fair" : "Washed Out"})`;
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.style.background = pct >= 80 ? "#22c55e" : pct >= 55 ? "#f59e0b" : "#ef4444";
    }
  }

  _rebuildHudIrBars() {
    const box = document.getElementById("car3d-ir-bars");
    if (!box) return;
    box.innerHTML = this.config.sensors
      .map(() => `<div class="c3d-ir-col"><div class="c3d-ir-fill" style="height:6%"></div></div>`)
      .join("");
  }

  _updateLiveHUD() {
    const p = this.physics;
    const c = this.controller;
    const speed = Math.hypot(p.vf, p.vx);

    const set = (id, html) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };
    set("c3d-hud-speed", `${speed.toFixed(2)} <small>m/s</small>`);
    set("c3d-hud-lap", `${c.currentLapTime.toFixed(2)} <small>s</small>`);
    set("c3d-hud-best", c.bestLapTime ? `${c.bestLapTime.toFixed(2)}s` : "--");
    set("c3d-hud-err", `${c.linePosMm >= 0 ? "+" : ""}${c.linePosMm.toFixed(1)} <small>mm</small>`);
    set("c3d-hud-batt", `${p.batteryVoltage.toFixed(1)}V · ${p.totalCurrentA.toFixed(1)}A`);

    const badge = document.getElementById("c3d-hud-status");
    if (badge) {
      if (!c.lineDetected) {
        badge.textContent = "LOST";
        badge.className = "c3d-hud-badge status-lost";
      } else if (p.isSlipping) {
        badge.textContent = "SLIP";
        badge.className = "c3d-hud-badge status-slip";
      } else {
        badge.textContent = "LOCKED";
        badge.className = "c3d-hud-badge status-ok";
      }
    }

    const posLbl = document.getElementById("car3d-ir-pos");
    if (posLbl) posLbl.textContent = `${c.linePosMm >= 0 ? "+" : ""}${c.linePosMm.toFixed(1)} mm`;

    const fills = document.querySelectorAll("#car3d-ir-bars .c3d-ir-fill");
    for (let i = 0; i < fills.length; i++) {
      const r = c.sensorReadings[i];
      if (!r) continue;
      fills[i].style.height = `${Math.max(6, Math.round(r.norm * 100))}%`;
      fills[i].classList.toggle("hot", r.active);
    }

    const footer = document.getElementById("car3d-hud-footer");
    if (footer) {
      const srcTag = this.controlSource === "mcu" ? "MCU C++ Live" : "Built-In 500Hz PID";
      footer.innerHTML = `
        <span>Source: <strong>${srcTag}</strong></span>
        <span>PWM L/R: <strong>${c.pwmL}/${c.pwmR}</strong></span>
        <span>RMS Err: <strong>${c.rmsErrorMm.toFixed(1)} mm</strong></span>
        <span>Peak: <strong>${c.peakSpeedMs.toFixed(2)} m/s · ${c.peakLatG.toFixed(2)}G</strong></span>
        <span>Laps: <strong>${c.lapCount}</strong></span>
      `;
    }

    const hint = document.getElementById("car3d-mcu-hint");
    if (hint) {
      hint.classList.toggle("hidden", !(this.controlSource === "mcu" && !this._lastMcuRunning));
    }
  }
}
