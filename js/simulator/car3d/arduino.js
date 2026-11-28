/**
 * Arduino Uno (ATmega328P) Controller Engine, QTR Sensor Calibration,
 * Multi-Mode Line Following (PID Pro / Bang-Bang / Custom JS Sandbox),
 * Lap Timer & Ready-to-Flash `.ino` Sketch Generator.
 */

import { DRIVER_PRESETS } from './config.js';

export const DEFAULT_CUSTOM_SCRIPT = `// Arduino-style live controller script (runs every control loop tick!)
// Available variables:
//   sensors      -> array of { id, x, y, adc (0..1023), norm (0..1, 1=on line) }
//   linePos      -> weighted line position in mm (-left, +right; null if line lost)
//   lastLinePos  -> last valid linePos in mm
//   dt           -> loop timestep in seconds
//   millis       -> simulated Arduino millis()
//   pid          -> { kp, ki, kd, baseSpeed, maxSpeed, minSpeed, curveBrake }
//   state        -> persistent object across ticks (e.g. state.integral, state.prevErr)
// Call setMotors(leftPWM, rightPWM) with values in [-255, +255].

const err = (linePos !== null) ? linePos : (lastLinePos >= 0 ? 45 : -45);
if (state.prevErr === undefined) { state.prevErr = err; state.integral = 0; state.dFilt = 0; }

state.integral = Math.max(-200, Math.min(200, state.integral + err * dt));
const rawD = (err - state.prevErr) / Math.max(0.001, dt);
state.dFilt = state.dFilt * 0.65 + rawD * 0.35;
state.prevErr = err;

// Scale derivative by 0.01 to match mm/ms PID slider units
const turn = pid.kp * err + pid.ki * state.integral + pid.kd * (state.dFilt * 0.01);
const brake = Math.min(pid.baseSpeed * 0.65, Math.abs(err) * pid.curveBrake * 1.4);
const speed = Math.max(40, pid.baseSpeed - brake);

setMotors(speed + turn, speed - turn);
`;

export class ArduinoController {
  constructor() {
    this.reset();
    this.customCode = DEFAULT_CUSTOM_SCRIPT;
    this.compiledFn = null;
    this.compileError = null;
    this.compileCustomCode(DEFAULT_CUSTOM_SCRIPT);
  }

  reset() {
    this.accumTime = 0;
    this.millis = 0;
    this.integral = 0;
    this.prevError = 0;
    this.filteredD = 0;
    this.lastLinePosMm = 0;
    this.lineDetected = true;
    this.lineLostTime = 0;
    this.linePosMm = 0;
    this.pidOutput = 0;
    this.pwmL = 0;
    this.pwmR = 0;
    this.customState = {};

    // Per-sensor telemetry & calibration bounds
    this.sensorReadings = [];
    this.calMin = [];
    this.calMax = [];
    this.isCalibrated = false;
    this.effectiveLoopHz = 400;

    // Lap timer & quality stats
    this.lapStartTime = 0;
    this.currentLapTime = 0;
    this.bestLapTime = null;
    this.lapCount = 0;
    this.lapHistory = [];
    this.passedHalfway = false;
    this.prevTrackFrac = null;
    this.errSqSum = 0;
    this.errCount = 0;
    this.rmsErrorMm = 0;
    this.peakSpeedMs = 0;
    this.peakLatG = 0;
    this.offTrackCount = 0;
    this.wasOffTrack = false;
  }

  calibrate(sensors, env) {
    // Realistic QTR min/max calibration bounds based on current lighting & sensor height
    this.calMin = [];
    this.calMax = [];
    const avgH = sensors.length ? sensors.reduce((a, s) => a + s.z, 0) / sensors.length : 3.5;
    const farRoll = 1.0 / (1.0 + Math.pow(Math.max(0, avgH - 3.2) / 6.8, 1.85));
    const stray = (env.ambientLux / 1500.0) * 0.38 * Math.min(1, avgH / 12.0);

    // Expected ADC range on white vs black under current ambient conditions
    const whiteRefl = Math.min(1, 0.93 * farRoll + stray);
    const blackRefl = Math.min(1, 0.06 * farRoll + stray);
    const lowAdc = Math.round((env.invertedTrack ? blackRefl : 1 - whiteRefl) * 1023);
    const highAdc = Math.round((env.invertedTrack ? whiteRefl : 1 - blackRefl) * 1023);

    for (let i = 0; i < sensors.length; i++) {
      this.calMin[i] = Math.min(lowAdc, highAdc - 60);
      this.calMax[i] = Math.max(highAdc, lowAdc + 60);
    }
    this.isCalibrated = true;
  }

  compileCustomCode(code) {
    this.customCode = code;
    try {
      this.compiledFn = new Function(
        'sensors', 'linePos', 'lastLinePos', 'dt', 'millis', 'pid', 'state', 'setMotors',
        code
      );
      this.compileError = null;
      this.customState = {};
      return { ok: true };
    } catch (err) {
      this.compileError = err.message;
      return { ok: false, error: err.message };
    }
  }

  /**
   * Reads all IR sensors at current robot pose against TrackField.
   */
  sampleSensors(physics, track, config) {
    const { sensors, sensorConfig, env } = config;
    const emitterPower = sensorConfig.emitterPower ?? 1.0;
    const readings = [];

    for (let i = 0; i < sensors.length; i++) {
      const s = sensors[i];
      const worldPt = physics.cadPointToWorld(s.x, s.y, s.z, env.floorBumpinessMm);
      const ir = track.sampleIRSensor(worldPt.wx, worldPt.wz, worldPt.heightMm, env, emitterPower);

      let norm = ir.lineSignal;
      if (this.isCalibrated && this.calMax[i] > this.calMin[i] + 20) {
        norm = (ir.rawAdc - this.calMin[i]) / (this.calMax[i] - this.calMin[i]);
        norm = Math.max(0, Math.min(1, norm));
      }

      readings.push({
        id: s.id,
        x: s.x,
        y: s.y,
        z: s.z,
        wx: worldPt.wx,
        wz: worldPt.wz,
        effHeightMm: worldPt.heightMm,
        adc: ir.rawAdc,
        reflectance: ir.reflectance,
        norm,
        active: norm >= (config.pid.lineThreshold ?? 0.35),
        row: s.row || 0,
      });
    }
    this.sensorReadings = readings;
    return readings;
  }

  /**
   * Computes weighted physical line position in millimeters (-left, +right)
   * using each sensor's true CAD X-coordinate (supports asymmetric, custom layouts,
   * AND automatic real-time inverted white-on-black zone detection!).
   */
  estimateLinePosition(readings, threshold = 0.35) {
    if (!readings || readings.length === 0) return null;

    // Detect inverted white-on-black competition zones: outer sensors high while inner sensors dip low
    let highCount = 0;
    let minVal = 1.0;
    let maxVal = 0.0;
    for (let i = 0; i < readings.length; i++) {
      const v = readings[i].norm;
      if (v > threshold) highCount++;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    const autoInvert =
      readings.length >= 4 &&
      highCount >= Math.ceil(readings.length * 0.65) &&
      (maxVal - minVal) > 0.35;

    let weightedSum = 0;
    let weightTotal = 0;
    let effMax = 0;

    for (let i = 0; i < readings.length; i++) {
      const r = readings[i];
      const val = autoInvert ? (1.0 - r.norm) : r.norm;
      if (val > effMax) effMax = val;
      if (val > threshold * 0.65) {
        const w = Math.pow(val - threshold * 0.45, 1.35);
        const rowBoost = r.row === 0 ? 1.0 : 0.65;
        weightedSum += r.x * w * rowBoost;
        weightTotal += w * rowBoost;
      }
    }

    if (effMax < threshold || weightTotal < 0.02) {
      return null;
    }
    return weightedSum / weightTotal;
  }

  /**
   * Updates the Arduino control loop (honoring realistic ATmega328P ADC conversion overhead:
   * ~112 us per analogRead channel!).
   */
  update(dt, physics, track, config) {
    this.millis += dt * 1000;

    // Realistic ATmega328P loop cap: 112us per analogRead + ~350us PID & PWM overhead
    const adcCycleUs = config.sensors.length * 112 + 350;
    const maxHardwareHz = 1000000 / adcCycleUs;
    this.effectiveLoopHz = Math.min(config.pid.loopHz || 400, maxHardwareHz);
    const loopPeriod = 1.0 / Math.max(30, this.effectiveLoopHz);

    this.accumTime += dt;
    if (this.accumTime < loopPeriod) {
      return { pwmL: this.pwmL, pwmR: this.pwmR, ticked: false };
    }

    const ctrlDt = this.accumTime;
    this.accumTime = 0;

    // 1. Sample all IR sensors
    const readings = this.sampleSensors(physics, track, config);
    const pid = config.pid;
    const pos = this.estimateLinePosition(readings, pid.lineThreshold);

    if (pos !== null) {
      this.lineDetected = true;
      this.linePosMm = pos;
      this.lastLinePosMm = pos;
      this.lineLostTime = 0;
    } else {
      this.lineDetected = false;
      this.lineLostTime += ctrlDt;
      // Keep error pinned in direction of last seen side during gap / sharp corner recovery
      const maxSpan = Math.max(32, (config.sensorConfig.spanMm || 90) * 0.55);
      if (pid.recoverLine) {
        // Brief straight coast on very short dashed gaps (< 85ms) if centered, else pivot sharply!
        if (this.lineLostTime < 0.085 && Math.abs(this.lastLinePosMm) < 12) {
          this.linePosMm = this.lastLinePosMm * 0.5;
        } else {
          this.linePosMm = this.lastLinePosMm >= 0 ? maxSpan : -maxSpan;
        }
      }
    }

    let outL = 0;
    let outR = 0;

    if (pid.mode === 'custom' && this.compiledFn) {
      let capturedL = this.pwmL;
      let capturedR = this.pwmR;
      try {
        this.compiledFn(
          readings,
          pos,
          this.lastLinePosMm,
          ctrlDt,
          this.millis,
          pid,
          this.customState,
          (l, r) => {
            capturedL = Number.isFinite(l) ? l : 0;
            capturedR = Number.isFinite(r) ? r : 0;
          }
        );
        this.compileError = null;
      } catch (err) {
        this.compileError = err.message;
        capturedL = 0;
        capturedR = 0;
      }
      outL = capturedL;
      outR = capturedR;
      this.pidOutput = (outL - outR) * 0.5;
    } else if (pid.mode === 'bangbang') {
      // Classic beginner Arduino if/else threshold steering
      const err = this.linePosMm;
      const deadband = 5.0;
      const turnPwm = Math.min(220, pid.baseSpeed * 0.95);
      if (Math.abs(err) < deadband) {
        outL = pid.baseSpeed;
        outR = pid.baseSpeed;
        this.pidOutput = 0;
      } else if (err > 0) {
        outL = pid.baseSpeed + turnPwm * 0.5;
        outR = pid.baseSpeed - turnPwm;
        this.pidOutput = turnPwm;
      } else {
        outL = pid.baseSpeed - turnPwm;
        outR = pid.baseSpeed + turnPwm * 0.5;
        this.pidOutput = -turnPwm;
      }
    } else {
      // PID Pro Controller with derivative low-pass filter, anti-windup, and dynamic curve braking
      const err = this.linePosMm; // mm (+ right, - left)

      // Anti-windup integral
      if (this.lineDetected) {
        this.integral += err * ctrlDt;
        this.integral = Math.max(-180, Math.min(180, this.integral));
      } else {
        this.integral *= 0.92;
      }

      // Low-pass filtered derivative (scaled by 0.01 to match intuitive mm/10ms gain scale)
      const rawDeriv = (err - this.prevError) / Math.max(0.001, ctrlDt);
      const alpha = Math.max(0.05, Math.min(1.0, pid.dFilterAlpha ?? 0.35));
      this.filteredD = this.filteredD * (1 - alpha) + rawDeriv * alpha;
      this.prevError = err;

      const correction =
        pid.kp * err +
        pid.ki * this.integral +
        pid.kd * (this.filteredD * 0.01);

      this.pidOutput = correction;

      // Dynamic speed reduction on tight curves so tires stay inside the friction circle!
      const speedDrop = Math.min(
        pid.baseSpeed * 0.72,
        Math.abs(err) * (pid.curveBrake ?? 0.35) * 1.6 + Math.abs(this.filteredD * 0.004) * (pid.curveBrake ?? 0.35)
      );
      const dynBase = this.lineDetected
        ? Math.max(38, pid.baseSpeed - speedDrop)
        : Math.max(30, pid.baseSpeed * 0.45);

      outL = dynBase + correction;
      outR = dynBase - correction;
    }

    const minP = pid.minSpeed ?? -140;
    const maxP = pid.maxSpeed ?? 255;
    this.pwmL = Math.max(minP, Math.min(maxP, Math.round(outL)));
    this.pwmR = Math.max(minP, Math.min(maxP, Math.round(outR)));

    // 2. Update Lap Timer & Tracking Metrics
    this._updateTelemetry(ctrlDt, physics, track);

    return { pwmL: this.pwmL, pwmR: this.pwmR, ticked: true };
  }

  _updateTelemetry(dt, physics, track) {
    this.currentLapTime = physics.simTime - this.lapStartTime;

    const speed = Math.hypot(physics.vf, physics.vx);
    if (speed > this.peakSpeedMs) this.peakSpeedMs = speed;
    const latG = Math.abs(physics.latAccel) / 9.81;
    if (latG > this.peakLatG) this.peakLatG = latG;

    // Distance from centerline at front sensor midpoint
    const near = track.findNearestTrackInfo(physics.x, physics.z);
    const errMm = near.distanceM * 1000;
    this.errSqSum += errMm * errMm;
    this.errCount++;
    this.rmsErrorMm = Math.sqrt(this.errSqSum / Math.max(1, this.errCount));

    if (errMm > 75) {
      if (!this.wasOffTrack) {
        this.offTrackCount++;
        this.wasOffTrack = true;
      }
    } else if (errMm < 40) {
      this.wasOffTrack = false;
    }

    // Lap progress tracking (robust against jitter around start/finish)
    const startFrac = track.def.startPose.frac;
    let relFrac = near.frac - startFrac;
    if (relFrac < 0) relFrac += 1.0;

    if (relFrac > 0.35 && relFrac < 0.72) {
      this.passedHalfway = true;
    }

    if (this.prevTrackFrac !== null && this.passedHalfway && this.prevTrackFrac > 0.80 && relFrac < 0.18) {
      // Completed a full valid lap!
      const lapTime = physics.simTime - this.lapStartTime;
      if (lapTime > 1.5) {
        this.lapCount++;
        const rms = this.rmsErrorMm;
        const avgSpd = track.def.totalLen / lapTime;
        this.lapHistory.unshift({
          lap: this.lapCount,
          time: lapTime,
          avgSpeed: avgSpd,
          rmsMm: rms,
        });
        if (this.lapHistory.length > 8) this.lapHistory.pop();
        if (this.bestLapTime === null || lapTime < this.bestLapTime) {
          this.bestLapTime = lapTime;
        }
        this.lapStartTime = physics.simTime;
        this.passedHalfway = false;
        this.errSqSum = 0;
        this.errCount = 0;
      }
    }
    this.prevTrackFrac = relFrac;
  }

  /**
   * Generates a 100% CircuitForge-interpreter-ready C++ sketch for Arduino Uno R3
   * OR ESP32 DevKit V1 matching the user's 3D chassis, sensor span, and PID tuning!
   */
  generateCircuitForgeSketch(config, boardType = 'uno') {
    const { chassis, sensorConfig, pid, env } = config;
    const driver = DRIVER_PRESETS[chassis.driverId] || DRIVER_PRESETS.tb6612;
    const isEsp32 = boardType === 'esp32';
    // Convert mm-based 3D PID gains to damped 5-channel centroid [-2.0..+2.0] scale
    const halfSpanMm = Math.max(20, (sensorConfig.spanMm || 92) * 0.5);
    const kpNorm = (pid.kp * halfSpanMm * 0.34).toFixed(1);
    const kiNorm = (pid.ki * halfSpanMm * 0.16).toFixed(2);
    const kdNorm = (pid.kd * 2.45).toFixed(1);
    const baseSpd = Math.min(180, Math.round(pid.baseSpeed));
    const maxSpd = Math.round(pid.maxSpeed);
    const minSpd = Math.round(pid.minSpeed);
    const brakeScale = ((pid.curveBrake ?? 0.38) * 95.0).toFixed(1);

    if (isEsp32) {
      return `// CircuitForge 3D Car Lab — ESP32 DevKit V1 PID Line Follower Sketch
// Chassis: Track ${chassis.trackWidthMm}mm | Boom ${chassis.boomLengthMm}mm | Wheel Ø${chassis.wheelDiameterMm}mm | ${driver.name}
// Sensors: ${config.sensors.length}x ${sensorConfig.formation.toUpperCase()} (Span ${sensorConfig.spanMm}mm, Z=${sensorConfig.heightMm}mm)

const int ENA = 14, IN1 = 27, IN2 = 26;
const int ENB = 25, IN3 = 12, IN4 = 13;
const int IR_PINS[5] = {34, 35, 32, 33, 15};

float Kp = ${kpNorm};
float Ki = ${kiNorm};
float Kd = ${kdNorm};
int baseSpeed = ${baseSpd};

float lastError = 0.0;
float integral = 0.0;

void driveMotors(int leftSpd, int rightSpd) {
  digitalWrite(IN1, leftSpd >= 0 ? HIGH : LOW);
  digitalWrite(IN2, leftSpd >= 0 ? LOW : HIGH);
  ledcWrite(0, constrain(abs(leftSpd), 0, 255));

  digitalWrite(IN3, rightSpd >= 0 ? HIGH : LOW);
  digitalWrite(IN4, rightSpd >= 0 ? LOW : HIGH);
  ledcWrite(1, constrain(abs(rightSpd), 0, 255));
}

void setup() {
  Serial.begin(115200);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  ledcSetup(0, 5000, 8); ledcAttachPin(ENA, 0);
  ledcSetup(1, 5000, 8); ledcAttachPin(ENB, 1);
  Serial.println("ESP32 3D Line Follower Ready!");
}

void loop() {
  float s1 = analogRead(IR_PINS[0]) / 4.0;
  float s2 = analogRead(IR_PINS[1]) / 4.0;
  float s3 = analogRead(IR_PINS[2]) / 4.0;
  float s4 = analogRead(IR_PINS[3]) / 4.0;
  float s5 = analogRead(IR_PINS[4]) / 4.0;
${env.invertedTrack ? '  s1 = 1023.0 - s1; s2 = 1023.0 - s2; s3 = 1023.0 - s3; s4 = 1023.0 - s4; s5 = 1023.0 - s5;\n' : ''}
  float total = s1 + s2 + s3 + s4 + s5;
  float error = lastError;

  if (total > 220.0) {
    error = (-2.0 * s1 - 1.0 * s2 + 1.0 * s4 + 2.0 * s5) / total;
    integral = constrain(integral + error, -40.0, 40.0);
  } else {
    error = (lastError >= 0) ? 1.75 : -1.75;
  }

  float derivative = error - lastError;
  float turn = Kp * error + Ki * integral + Kd * derivative;
  lastError = error;

  int dynamicBase = baseSpeed - (int)(abs(error) * ${brakeScale});
  int leftPWM = constrain(dynamicBase + (int)turn, ${minSpd}, ${maxSpd});
  int rightPWM = constrain(dynamicBase - (int)turn, ${minSpd}, ${maxSpd});
  driveMotors(leftPWM, rightPWM);

  Serial.print("Error:"); Serial.print(error * 100.0);
  Serial.print(",L:"); Serial.print(leftPWM);
  Serial.print(",R:"); Serial.println(rightPWM);
  delay(12);
}
`;
    }

    return `// CircuitForge 3D Car Lab — Arduino Uno R3 PID Line Follower Sketch
// Chassis: Track ${chassis.trackWidthMm}mm | Boom ${chassis.boomLengthMm}mm | Wheel Ø${chassis.wheelDiameterMm}mm | ${driver.name}
// Sensors: ${config.sensors.length}x ${sensorConfig.formation.toUpperCase()} (Span ${sensorConfig.spanMm}mm, Z=${sensorConfig.heightMm}mm)

const int ENA = 5, IN1 = 7, IN2 = 8;
const int ENB = 6, IN3 = 12, IN4 = 4;

float Kp = ${kpNorm};
float Ki = ${kiNorm};
float Kd = ${kdNorm};
int baseSpeed = ${baseSpd};

float lastError = 0.0;
float integral = 0.0;

void driveMotors(int leftSpd, int rightSpd) {
  digitalWrite(IN1, leftSpd >= 0 ? HIGH : LOW);
  digitalWrite(IN2, leftSpd >= 0 ? LOW : HIGH);
  analogWrite(ENA, constrain(abs(leftSpd), 0, 255));

  digitalWrite(IN3, rightSpd >= 0 ? HIGH : LOW);
  digitalWrite(IN4, rightSpd >= 0 ? LOW : HIGH);
  analogWrite(ENB, constrain(abs(rightSpd), 0, 255));
}

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  Serial.println("Arduino UNO 3D Line Follower Active!");
}

void loop() {
  float s1 = analogRead(A0);
  float s2 = analogRead(A1);
  float s3 = analogRead(A2);
  float s4 = analogRead(A3);
  float s5 = analogRead(A4);
${env.invertedTrack ? '  s1 = 1023.0 - s1; s2 = 1023.0 - s2; s3 = 1023.0 - s3; s4 = 1023.0 - s4; s5 = 1023.0 - s5;\n' : ''}
  float total = s1 + s2 + s3 + s4 + s5;
  float error = lastError;

  if (total > 220.0) {
    error = (-2.0 * s1 - 1.0 * s2 + 1.0 * s4 + 2.0 * s5) / total;
    integral = constrain(integral + error, -40.0, 40.0);
  } else {
    error = (lastError >= 0) ? 1.75 : -1.75;
  }

  float derivative = error - lastError;
  float turn = Kp * error + Ki * integral + Kd * derivative;
  lastError = error;

  int dynamicBase = baseSpeed - (int)(abs(error) * ${brakeScale});
  int leftPWM = constrain(dynamicBase + (int)turn, ${minSpd}, ${maxSpd});
  int rightPWM = constrain(dynamicBase - (int)turn, ${minSpd}, ${maxSpd});
  driveMotors(leftPWM, rightPWM);

  Serial.print("Error:"); Serial.print(error * 100.0);
  Serial.print(",L:"); Serial.print(leftPWM);
  Serial.print(",R:"); Serial.println(rightPWM);
  delay(12);
}
`;
  }

  /**
   * Generates a complete, clean, ready-to-flash Arduino Uno `.ino` C++ sketch
   * matching the user's exact chassis, sensor count, sensor positions, motor driver & PID constants!
   */
  generateArduinoSketch(config) {
    const { chassis, sensors, pid, env } = config;
    const driver = DRIVER_PRESETS[chassis.driverId] || DRIVER_PRESETS.tb6612;
    const n = sensors.length;
    const isL298 = chassis.driverId === 'l298n';
    const analogPins = Array.from({ length: n }, (_, i) => (i < 6 ? `A${i}` : `${i + 2}`));
    const weights = sensors.map(s => s.x.toFixed(1));

    return `/*
 * ============================================================================
 * Arduino UNO Line Follower — Auto-Generated from 3D Line Follower Simulator
 * ============================================================================
 * Chassis:  Track ${chassis.trackWidthMm}mm | Boom ${chassis.boomLengthMm}mm | Wheel Ø${chassis.wheelDiameterMm}mm
 * Driver:   ${driver.name}
 * Sensors:  ${n}x IR Reflectance (${config.sensorConfig.formation.toUpperCase()}, height ${config.sensorConfig.heightMm}mm)
 * Track:    ${env.invertedTrack ? 'White Line on Black' : 'Black Line on White'} (${env.lineWidthMm}mm tape)
 * ============================================================================
 */

// --- Motor Driver Pinout (${driver.name}) ---
const int PIN_PWMA = 5;    // Left Motor PWM
const int PIN_AIN1 = 7;
const int PIN_AIN2 = 8;
const int PIN_PWMB = 6;    // Right Motor PWM
const int PIN_BIN1 = 9;
const int PIN_BIN2 = 10;
${isL298 ? '// L298N requires no STBY pin (remove ENA/ENB jumpers for PWM)' : 'const int PIN_STBY = 4;    // TB6612FNG / DRV8833 Standby HIGH'}

// --- IR Sensor Array (${n} channels, physical X offsets in mm) ---
const int NUM_SENSORS = ${n};
${n > 6 ? '// Note: Arduino UNO has 6 analog pins (A0-A5); use an analog mux (CD74HC4067) or Arduino Nano/Mega for >6 analog channels.' : ''}
const int SENSOR_PINS[NUM_SENSORS] = { ${analogPins.join(', ')} };
const float SENSOR_X_MM[NUM_SENSORS] = { ${weights.join(', ')} };

int calMin[NUM_SENSORS];
int calMax[NUM_SENSORS];

// --- Tuned PID & Motion Parameters ---
const float KP = ${pid.kp.toFixed(3)}f;
const float KI = ${pid.ki.toFixed(4)}f;
const float KD = ${pid.kd.toFixed(2)}f;
const float CURVE_BRAKE = ${(pid.curveBrake ?? 0.35).toFixed(2)}f;
const float D_ALPHA = ${(pid.dFilterAlpha ?? 0.35).toFixed(2)}f;
const int BASE_SPEED = ${Math.round(pid.baseSpeed)};
const int MAX_SPEED  = ${Math.round(pid.maxSpeed)};
const int MIN_SPEED  = ${Math.round(pid.minSpeed)};
const float LINE_THRESH = ${(pid.lineThreshold ?? 0.35).toFixed(2)}f;
const bool INVERTED_LINE = ${env.invertedTrack ? 'true' : 'false'};

float integral = 0.0f;
float prevError = 0.0f;
float filteredD = 0.0f;
float lastLinePos = 0.0f;
unsigned long prevMicros = 0;

void setMotor(int pwmPin, int in1, int in2, int pwm) {
  pwm = constrain(pwm, -255, 255);
  if (pwm >= 0) {
    digitalWrite(in1, HIGH);
    digitalWrite(in2, LOW);
    analogWrite(pwmPin, pwm);
  } else {
    digitalWrite(in1, LOW);
    digitalWrite(in2, HIGH);
    analogWrite(pwmPin, -pwm);
  }
}

void setMotors(int leftPWM, int rightPWM) {
  setMotor(PIN_PWMA, PIN_AIN1, PIN_AIN2, constrain(leftPWM, MIN_SPEED, MAX_SPEED));
  setMotor(PIN_PWMB, PIN_BIN1, PIN_BIN2, constrain(rightPWM, MIN_SPEED, MAX_SPEED));
}

void calibrateSensors(unsigned int durationMs) {
  for (int i = 0; i < NUM_SENSORS; i++) {
    calMin[i] = 1023;
    calMax[i] = 0;
  }
  unsigned long start = millis();
  while (millis() - start < durationMs) {
    for (int i = 0; i < NUM_SENSORS; i++) {
      int v = analogRead(SENSOR_PINS[i]);
      if (v < calMin[i]) calMin[i] = v;
      if (v > calMax[i]) calMax[i] = v;
    }
    delay(2);
  }
}

bool readLinePosition(float &outPosMm) {
  float wSum = 0.0f, wTot = 0.0f, maxN = 0.0f;
  for (int i = 0; i < NUM_SENSORS; i++) {
    int raw = analogRead(SENSOR_PINS[i]);
    int span = max(25, calMax[i] - calMin[i]);
    float norm = constrain((float)(raw - calMin[i]) / (float)span, 0.0f, 1.0f);
    if (INVERTED_LINE) norm = 1.0f - norm;
    if (norm > maxN) maxN = norm;
    if (norm > LINE_THRESH * 0.65f) {
      float w = norm - LINE_THRESH * 0.45f;
      wSum += SENSOR_X_MM[i] * w;
      wTot += w;
    }
  }
  if (maxN < LINE_THRESH || wTot < 0.02f) return false;
  outPosMm = wSum / wTot;
  return true;
}

void setup() {
  pinMode(PIN_PWMA, OUTPUT); pinMode(PIN_AIN1, OUTPUT); pinMode(PIN_AIN2, OUTPUT);
  pinMode(PIN_PWMB, OUTPUT); pinMode(PIN_BIN1, OUTPUT); pinMode(PIN_BIN2, OUTPUT);
${isL298 ? '' : '  pinMode(PIN_STBY, OUTPUT); digitalWrite(PIN_STBY, HIGH);'}
  pinMode(LED_BUILTIN, OUTPUT);

  // Sweep robot across line for 3 seconds to calibrate IR min/max
  digitalWrite(LED_BUILTIN, HIGH);
  calibrateSensors(3000);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
  prevMicros = micros();
}

void loop() {
  unsigned long now = micros();
  float dt = (now - prevMicros) * 1e-6f;
  if (dt < ${(1.0 / (pid.loopHz || 400)).toFixed(4)}f) return;
  prevMicros = now;

  float posMm = 0.0f;
  bool seen = readLinePosition(posMm);
  if (seen) {
    lastLinePos = posMm;
  } else {
    posMm = (lastLinePos >= 0.0f) ? ${(config.sensorConfig.spanMm * 0.55).toFixed(1)}f : -${(config.sensorConfig.spanMm * 0.55).toFixed(1)}f;
  }

  integral = seen ? constrain(integral + posMm * dt, -180.0f, 180.0f) : integral * 0.92f;
  float rawD = (posMm - prevError) / max(0.001f, dt);
  filteredD = filteredD * (1.0f - D_ALPHA) + rawD * D_ALPHA;
  prevError = posMm;

  float turn = KP * posMm + KI * integral + KD * (filteredD * 0.01f);
  float brake = min(BASE_SPEED * 0.72f, fabs(posMm) * CURVE_BRAKE * 1.6f);
  float dynSpeed = seen ? max(38.0f, BASE_SPEED - brake) : max(30.0f, BASE_SPEED * 0.45f);

  setMotors((int)(dynSpeed + turn), (int)(dynSpeed - turn));
}
`;
  }
}
