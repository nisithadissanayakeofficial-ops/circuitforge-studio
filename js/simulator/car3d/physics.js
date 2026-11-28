/**
 * 500 Hz Rigid-Body Differential-Drive Dynamics Engine for Arduino Line Followers.
 *
 * Models real-world physical phenomena:
 * - Dynamic Center of Mass (CoM) & yaw moment of inertia (Iz) from chassis geometry & battery position
 * - Electromechanical DC brushed motors (back-EMF, armature resistance, stall torque, motor mismatch)
 * - Battery internal resistance voltage sag & motor driver drop (TB6612FNG vs L298N!)
 * - Longitudinal & lateral weight transfer onto Left/Right tires and Front PTFE skid
 * - Friction-circle tire grip (silicone slick vs hard plastic, dusty floor, understeer/drift/spin-out)
 * - Track slope/tilt gravity & floor bumpiness micro-pitch/roll affecting IR sensor height
 */

import {
  MM,
  MOTOR_PRESETS,
  DRIVER_PRESETS,
  BATTERY_PRESETS,
  TIRE_PRESETS,
  computeChassisMassProps,
} from './config.js';
import { BOARD_W, BOARD_H } from './tracks.js';

const G = 9.81;

export class RobotPhysics {
  constructor() {
    this.reset({ x: 0, z: 0, yaw: 0 });
  }

  reset(pose = { x: 0, z: 0, yaw: 0 }, batteryChargePct = 95) {
    // World pose of rear drive axle midpoint (meters, radians)
    this.x = pose.x || 0;
    this.z = pose.z || 0;
    this.yaw = pose.yaw || 0;

    // Body-frame velocity at CoM
    this.vf = 0;       // forward speed (m/s, along local -Z)
    this.vx = 0;       // lateral slip speed (m/s, along local +X = right)
    this.omega = 0;    // yaw rate (rad/s, + = CCW / left turn)

    // Wheel states
    this.omegaL = 0;
    this.omegaR = 0;
    this.wheelAngleL = 0;
    this.wheelAngleR = 0;

    // Chassis dynamic tilt & bump heave (for visual realism & real IR height jitter!)
    this.pitchRad = 0;
    this.rollRad = 0;
    this.heaveMm = 0;

    // Applied PWM commands (-255..+255)
    this.pwmL = 0;
    this.pwmR = 0;

    // Electrical state
    this.batteryChargePct = batteryChargePct;
    this.batteryVoltage = 7.8;
    this.currentL = 0;
    this.currentR = 0;
    this.totalCurrentA = 0.09; // Arduino Uno + IR LEDs idle draw ~90 mA
    this.powerW = 0.7;

    // Forces & telemetry
    this.longAccel = 0;
    this.latAccel = 0;
    this.normalL = 0;
    this.normalR = 0;
    this.normalFront = 0;
    this.forceLongL = 0;
    this.forceLongR = 0;
    this.forceLatRear = 0;
    this.slipRatioL = 0;
    this.slipRatioR = 0;
    this.slipIntensity = 0; // 0..1 combined traction saturation
    this.isSlipping = false;
    this.simTime = 0;
  }

  /**
   * Computes world (X, Z) and effective height (mm) of any CAD-coordinate point (xMm, yMm, zMm)
   * on the robot, including chassis pitch/roll and floor unevenness bumps!
   */
  cadPointToWorld(xMm, yMm, zMm, floorBumpMm = 0) {
    const lx = xMm * MM;
    const lz = -yMm * MM;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const wx = this.x + lx * c + lz * s;
    const wz = this.z - lx * s + lz * c;

    // Height perturbation from pitch (nose up/down), roll (left/right), heave, and local floor seam wave
    const pitchDeltaMm = -yMm * Math.sin(this.pitchRad);
    const rollDeltaMm = -xMm * Math.sin(this.rollRad);
    const floorWave = floorBumpMm > 0
      ? floorBumpMm * 0.5 * (
          Math.sin(wx * 21.0 + wz * 13.0) * 0.6 +
          Math.cos(wx * 43.0 - wz * 31.0) * 0.4
        )
      : 0;
    const effHeightMm = Math.max(0.8, zMm + pitchDeltaMm + rollDeltaMm + this.heaveMm - floorWave);
    return { wx, wz, heightMm: effHeightMm };
  }

  /**
   * Advances physics by one fixed timestep `dt` (recommended dt = 0.002 s = 500 Hz).
   */
  step(dt, config, pwmL, pwmR) {
    this.simTime += dt;
    this.pwmL = Math.max(-255, Math.min(255, pwmL));
    this.pwmR = Math.max(-255, Math.min(255, pwmR));

    const { chassis, sensors, env } = config;
    const motor = MOTOR_PRESETS[chassis.motorId] || MOTOR_PRESETS.n20_30;
    const driver = DRIVER_PRESETS[chassis.driverId] || DRIVER_PRESETS.tb6612;
    const battery = BATTERY_PRESETS[chassis.batteryId] || BATTERY_PRESETS.lipo_2s;
    const tire = TIRE_PRESETS[chassis.tireId] || TIRE_PRESETS.silicone_pro;
    const massProps = computeChassisMassProps(chassis, sensors);

    const m = massProps.totalMassKg;
    const Iz = massProps.iz;
    const R = massProps.wheelRadiusM;
    const W = massProps.trackWidthM;
    const halfW = W * 0.5;
    const comF = massProps.comForwardM;
    const comH = massProps.comHeightM;
    const frontSkidM = massProps.frontSkidM;

    // 1. Battery Open-Circuit Voltage & Load Sag
    const soc = Math.max(0, Math.min(1, this.batteryChargePct / 100));
    const vOpen = battery.emptyV + (battery.fullV - battery.emptyV) * Math.pow(soc, 0.72);
    const vSag = env.enableBatterySag ? this.totalCurrentA * battery.internalOhm : 0;
    this.batteryVoltage = Math.max(4.5, vOpen - vSag);
    const vDriverOut = Math.max(0.5, this.batteryVoltage - driver.voltageDrop);

    // 2. Motor Electromechanical Model (with driver deadzone & real L/R mismatch)
    const applyDeadzone = (pwm) => {
      const a = Math.abs(pwm);
      if (a < driver.pwmDeadzone) return 0;
      return Math.sign(pwm) * ((a - driver.pwmDeadzone) / (255 - driver.pwmDeadzone));
    };
    const dutyL = applyDeadzone(this.pwmL);
    const dutyR = applyDeadzone(this.pwmR);

    const mismatch = (env.motorMismatchPct || 0) * 0.01;
    const kvScaleL = 1.0 + mismatch * 0.5;
    const kvScaleR = 1.0 - mismatch * 0.5;

    const noLoadOmegaRated = (motor.noLoadRpmAtRated * 2 * Math.PI) / 60;
    const keBase = motor.ratedVoltage / noLoadOmegaRated; // V / (rad/s)
    const ktOverRa = motor.stallTorqueAtRated / motor.ratedVoltage; // N*m / V
    const maxStallTorque = motor.stallTorqueAtRated * (vDriverOut / motor.ratedVoltage) * 1.15;

    const computeMotor = (duty, wheelOmega, kvScale) => {
      const ke = keBase / kvScale;
      const vm = duty * vDriverOut;
      // Active short-brake behavior of TB6612/DRV8833 when duty == 0 (low impedance braking)
      const activeScale = duty === 0 ? 0.45 : 1.0;
      let tau = (vm - ke * wheelOmega) * ktOverRa * activeScale * motor.efficiency;
      tau = Math.max(-maxStallTorque, Math.min(maxStallTorque, tau));
      const stallI = motor.stallCurrentAtRated * (vDriverOut / motor.ratedVoltage);
      const current = motor.noLoadCurrent * Math.abs(duty) +
        (Math.abs(tau) / Math.max(0.001, motor.stallTorqueAtRated * motor.efficiency)) * motor.stallCurrentAtRated;
      return {
        tau,
        current: Math.min(driver.maxCurrentA, Math.min(stallI * 1.15, current)),
      };
    };

    const mL = computeMotor(dutyL, this.omegaL, kvScaleL);
    const mR = computeMotor(dutyR, this.omegaR, kvScaleR);

    // Arduino Uno (45mA) + IR LEDs (~14mA per channel)
    const logicCurrentA = 0.045 + sensors.length * 0.014 * (config.sensorConfig.emitterPower || 1.0);
    this.currentL = mL.current;
    this.currentR = mR.current;
    this.totalCurrentA = logicCurrentA + mL.current + mR.current;
    this.powerW = this.batteryVoltage * this.totalCurrentA;

    // Very slow realistic battery drain (accelerated 8x slightly so users can observe over long sessions if desired)
    if (env.enableBatterySag) {
      const drainPct = (this.totalCurrentA * 1000 * (dt / 3600) / battery.capacityMah) * 100;
      this.batteryChargePct = Math.max(5, this.batteryChargePct - drainPct);
    }

    // 3. Dynamic Normal Loads (Weight Transfer)
    const weightN = m * G;
    const dNLong = (m * this.longAccel * comH) / Math.max(0.05, frontSkidM);
    const dNLat = (m * this.latAccel * comH) / Math.max(0.05, W);

    const staticFront = weightN * Math.max(0.06, Math.min(0.65, comF / frontSkidM));
    this.normalFront = Math.max(0.03 * weightN, Math.min(0.72 * weightN, staticFront - dNLong));
    const normalRear = weightN - this.normalFront;
    this.normalL = Math.max(0.03 * weightN, 0.5 * normalRear + dNLat);
    this.normalR = Math.max(0.03 * weightN, 0.5 * normalRear - dNLat);

    // 4. Tire-Floor Contact Velocities & Friction-Circle Traction
    // Floor unevenness briefly modulates local normal grip slightly
    const bumpNoise = env.floorBumpinessMm > 0
      ? 1.0 - Math.min(0.25, env.floorBumpinessMm * 0.06 * Math.abs(Math.sin(this.x * 37 + this.z * 29)))
      : 1.0;

    const muLong = tire.muLong * env.floorGrip * bumpNoise;
    const muLat = tire.muLat * env.floorGrip * bumpNoise;

    // Contact patch forward velocities (positive omega = CCW = turning LEFT => right wheel faster)
    const vPatchL = this.vf - this.omega * halfW;
    const vPatchR = this.vf + this.omega * halfW;

    const slipVelL = this.omegaL * R - vPatchL;
    const slipVelR = this.omegaR * R - vPatchR;

    const maxLongL = muLong * this.normalL;
    const maxLongR = muLong * this.normalR;

    // Smooth Pacejka-like tanh tire traction curve (stiff at small slip, saturates at mu*N)
    const kLong = 14.0 * m; // N / (m/s)
    const rawFxL = maxLongL * Math.tanh((kLong * slipVelL) / Math.max(0.05, maxLongL));
    const rawFxR = maxLongR * Math.tanh((kLong * slipVelR) / Math.max(0.05, maxLongR));

    // Rear axle lateral velocity (axle sits at r_fwd = -comF)
    const vLatRear = this.vx + this.omega * comF;
    const maxLatRear = muLat * normalRear;

    // Combined friction-circle coupling: heavy longitudinal drive reduces available lateral cornering grip!
    const usedLongFrac = Math.min(0.92,
      Math.hypot(rawFxL / Math.max(0.05, maxLongL), rawFxR / Math.max(0.05, maxLongR)) * 0.65
    );
    const availLatRear = maxLatRear * Math.sqrt(Math.max(0.14, 1.0 - usedLongFrac * usedLongFrac));

    const kLat = 26.0 * m;
    const forceLatRear = -availLatRear * Math.tanh((kLat * vLatRear) / Math.max(0.05, availLatRear));

    // Front PTFE skid / caster mild drag & slight lateral scrub
    const vLatFront = this.vx - this.omega * (frontSkidM - comF);
    const muSkid = 0.055;
    const speedFront = Math.hypot(this.vf, vLatFront);
    const skidDragF = speedFront > 0.005 ? -muSkid * this.normalFront * (this.vf / speedFront) : 0;
    const skidLatF = speedFront > 0.005 ? -muSkid * this.normalFront * (vLatFront / speedFront) : 0;

    // Rolling resistance & mild air/bearing drag
    const rollRes = -tire.rollingRes * normalRear * Math.tanh(this.vf * 20);
    const aeroDrag = -0.025 * this.vf * Math.abs(this.vf);

    // Track tilt / banked ramp gravity (tilted along world +X axis)
    let slopeFwd = 0;
    let slopeRight = 0;
    if (Math.abs(env.trackTiltDeg) > 0.01) {
      const gSlope = weightN * Math.sin((env.trackTiltDeg * Math.PI) / 180);
      // World +X projected onto body fwd (-sin yaw, -cos yaw) and right (cos yaw, -sin yaw)
      slopeFwd = gSlope * (-Math.sin(this.yaw));
      slopeRight = gSlope * (Math.cos(this.yaw));
    }

    // 5. Wheel Rotational Dynamics
    const wheelInertia = 0.000018 + m * R * R * 0.08;
    const bearingDamp = 0.00018;
    const alphaL = (mL.tau - rawFxL * R - bearingDamp * this.omegaL) / wheelInertia;
    const alphaR = (mR.tau - rawFxR * R - bearingDamp * this.omegaR) / wheelInertia;

    this.omegaL += alphaL * dt;
    this.omegaR += alphaR * dt;
    // Clamp extreme wheel speeds for numerical stability
    const maxOmega = 260;
    this.omegaL = Math.max(-maxOmega, Math.min(maxOmega, this.omegaL));
    this.omegaR = Math.max(-maxOmega, Math.min(maxOmega, this.omegaR));
    this.wheelAngleL += this.omegaL * dt;
    this.wheelAngleR += this.omegaR * dt;

    // 6. Rigid-Body Newton-Euler Equations about CoM
    const sumFfwd = rawFxL + rawFxR + skidDragF + rollRes + aeroDrag + slopeFwd;
    const sumFright = forceLatRear + skidLatF + slopeRight;
    // Torque about CoM (+ = CCW left turn):
    //   Right wheel forward force (+rawFxR) pushes right side forward -> turns LEFT (+tau)
    //   Rear lateral force at r_fwd = -comF -> tau = +forceLatRear * comF
    //   Front skid lateral force at r_fwd = (frontSkidM - comF) -> tau = -skidLatF * (frontSkidM - comF)
    const yawDamp = -0.0006 * this.omega;
    const sumTau =
      (rawFxR - rawFxL) * halfW +
      forceLatRear * comF -
      skidLatF * (frontSkidM - comF) +
      yawDamp;

    const aFwd = sumFfwd / m;
    const aRight = sumFright / m;
    const alphaYaw = sumTau / Iz;

    // Smoothly track accelerations for weight transfer & telemetry G-meter
    this.longAccel = this.longAccel * 0.85 + aFwd * 0.15;
    this.latAccel = this.latAccel * 0.85 + (aRight) * 0.15;

    // Semi-implicit Euler in rotating body frame (Coriolis exact!)
    const dvf = aFwd - this.omega * this.vx;
    const dvx = aRight + this.omega * this.vf;
    this.vf += dvf * dt;
    this.vx += dvx * dt;
    this.omega += alphaYaw * dt;

    // Tiny dead-stop stiction so parked robot doesn't micro-creep
    if (dutyL === 0 && dutyR === 0 && Math.abs(env.trackTiltDeg) < 0.05) {
      if (Math.abs(this.vf) < 0.003) this.vf *= 0.90;
      if (Math.abs(this.vx) < 0.003) this.vx *= 0.90;
      if (Math.abs(this.omega) < 0.01) this.omega *= 0.90;
    }

    // 7. Integrate World Pose of Rear Drive Axle
    const vfAxle = this.vf;
    const vxAxle = this.vx + this.omega * comF;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const worldVx = vxAxle * c - vfAxle * s;
    const worldVz = -vxAxle * s - vfAxle * c;

    this.x += worldVx * dt;
    this.z += worldVz * dt;
    this.yaw += this.omega * dt;

    // Normalize yaw into [-PI, +PI]
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    // Soft competition arena wall containment
    const limX = BOARD_W * 0.5 - 0.07;
    const limZ = BOARD_H * 0.5 - 0.07;
    if (this.x > limX) { this.x = limX; this.vf *= 0.3; this.vx *= -0.3; }
    if (this.x < -limX) { this.x = -limX; this.vf *= 0.3; this.vx *= -0.3; }
    if (this.z > limZ) { this.z = limZ; this.vf *= 0.3; this.vx *= -0.3; }
    if (this.z < -limZ) { this.z = -limZ; this.vf *= 0.3; this.vx *= -0.3; }

    // 8. Chassis micro-pitch/roll & floor bump heave (visual + realistic IR height ripple!)
    const targetPitch = Math.max(-0.045, Math.min(0.045, -this.longAccel * 0.0035));
    const targetRoll = Math.max(-0.05, Math.min(0.05, this.latAccel * 0.004));
    this.pitchRad += (targetPitch - this.pitchRad) * Math.min(1, dt * 28);
    this.rollRad += (targetRoll - this.rollRad) * Math.min(1, dt * 28);

    const speedAbs = Math.hypot(this.vf, this.vx);
    const targetHeave = env.floorBumpinessMm > 0
      ? env.floorBumpinessMm * 0.35 * Math.min(1.5, speedAbs) * Math.sin(this.simTime * 42 + this.x * 19)
      : 0;
    this.heaveMm += (targetHeave - this.heaveMm) * Math.min(1, dt * 35);

    // 9. Store Tire Traction & Slip Telemetry
    this.forceLongL = rawFxL;
    this.forceLongR = rawFxR;
    this.forceLatRear = forceLatRear;
    const denom = Math.max(0.25, Math.abs(this.vf));
    this.slipRatioL = Math.abs(slipVelL) / denom;
    this.slipRatioR = Math.abs(slipVelR) / denom;
    const latSat = Math.abs(forceLatRear) / Math.max(0.05, availLatRear);
    const longSat = Math.max(Math.abs(rawFxL) / Math.max(0.05, maxLongL), Math.abs(rawFxR) / Math.max(0.05, maxLongR));
    this.slipIntensity = Math.min(1.0, Math.max(latSat * 0.95, longSat * 0.95, Math.abs(vLatRear) * 2.2));
    this.isSlipping = this.slipIntensity > 0.72 || Math.abs(vLatRear) > 0.16;
  }
}
