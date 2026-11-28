/**
 * Configuration, hardware catalogs, robot presets, and sensor layout generators
 * for the 3D Arduino Line Follower Simulator.
 *
 * Units:
 * - UI & Chassis CAD params: millimeters (mm), grams (g), degrees (deg)
 * - Physics & 3D scene: SI units (meters, kg, radians, N, N*m, V, A)
 */

export const MM = 0.001;

export const MOTOR_PRESETS = {
  n20_30: {
    id: 'n20_30',
    name: 'N20 Micro Metal 30:1 HP',
    ratedVoltage: 6.0,
    noLoadRpmAtRated: 1000,
    stallTorqueAtRated: 0.045, // N*m
    stallCurrentAtRated: 1.6,  // A
    noLoadCurrent: 0.10,       // A
    efficiency: 0.78,
    massG: 9.5,
    visualStyle: 'n20',
    lengthMm: 24,
    diameterMm: 12,
  },
  n20_50: {
    id: 'n20_50',
    name: 'N20 Micro Metal 50:1 MP',
    ratedVoltage: 6.0,
    noLoadRpmAtRated: 600,
    stallTorqueAtRated: 0.075,
    stallCurrentAtRated: 1.25,
    noLoadCurrent: 0.08,
    efficiency: 0.76,
    massG: 9.5,
    visualStyle: 'n20',
    lengthMm: 24,
    diameterMm: 12,
  },
  n20_10: {
    id: 'n20_10',
    name: 'N20 Micro Metal 10:1 HPCB Turbo',
    ratedVoltage: 6.0,
    noLoadRpmAtRated: 2600,
    stallTorqueAtRated: 0.024,
    stallCurrentAtRated: 1.7,
    noLoadCurrent: 0.13,
    efficiency: 0.80,
    massG: 9.5,
    visualStyle: 'n20',
    lengthMm: 24,
    diameterMm: 12,
  },
  n20_100: {
    id: 'n20_100',
    name: 'N20 Micro Metal 100:1 Precision',
    ratedVoltage: 6.0,
    noLoadRpmAtRated: 320,
    stallTorqueAtRated: 0.140,
    stallCurrentAtRated: 1.1,
    noLoadCurrent: 0.07,
    efficiency: 0.72,
    massG: 10.0,
    visualStyle: 'n20',
    lengthMm: 25,
    diameterMm: 12,
  },
  tt_yellow: {
    id: 'tt_yellow',
    name: 'Yellow TT Gearbox 48:1',
    ratedVoltage: 6.0,
    noLoadRpmAtRated: 220,
    stallTorqueAtRated: 0.080,
    stallCurrentAtRated: 0.85,
    noLoadCurrent: 0.14,
    efficiency: 0.62,
    massG: 29.0,
    visualStyle: 'tt',
    lengthMm: 46,
    diameterMm: 22,
  },
};

export const DRIVER_PRESETS = {
  tb6612: {
    id: 'tb6612',
    name: 'Dual TB6612FNG (MOSFET)',
    voltageDrop: 0.25,
    massG: 5,
    maxCurrentA: 3.2,
    visualStyle: 'tb6612',
    pwmDeadzone: 14,
  },
  drv8833: {
    id: 'drv8833',
    name: 'DRV8833 Dual H-Bridge',
    voltageDrop: 0.20,
    massG: 4,
    maxCurrentA: 2.0,
    visualStyle: 'tb6612',
    pwmDeadzone: 12,
  },
  l298n: {
    id: 'l298n',
    name: 'L298N Dual BJT Module',
    voltageDrop: 1.85,
    massG: 28,
    maxCurrentA: 2.0,
    visualStyle: 'l298n',
    pwmDeadzone: 24,
  },
};

export const BATTERY_PRESETS = {
  lipo_2s: {
    id: 'lipo_2s',
    name: '2S LiPo 7.4V 500mAh',
    nominalV: 7.4,
    fullV: 8.4,
    emptyV: 6.6,
    internalOhm: 0.08,
    capacityMah: 500,
    massG: 34,
    sizeMm: [26, 13, 50], // width, height, length
    color: '#2563eb',
  },
  lipo_3s: {
    id: 'lipo_3s',
    name: '3S LiPo 11.1V 450mAh',
    nominalV: 11.1,
    fullV: 12.6,
    emptyV: 9.9,
    internalOhm: 0.10,
    capacityMah: 450,
    massG: 46,
    sizeMm: [28, 18, 52],
    color: '#1d4ed8',
  },
  liion_2s: {
    id: 'liion_2s',
    name: '2x18650 Li-Ion 7.4V',
    nominalV: 7.4,
    fullV: 8.4,
    emptyV: 6.4,
    internalOhm: 0.12,
    capacityMah: 2600,
    massG: 96,
    sizeMm: [38, 20, 68],
    color: '#0f766e',
  },
  aa_6x: {
    id: 'aa_6x',
    name: '6xAA NiMH Pack 7.2V',
    nominalV: 7.2,
    fullV: 8.1,
    emptyV: 6.2,
    internalOhm: 0.45,
    capacityMah: 2000,
    massG: 158,
    sizeMm: [48, 28, 60],
    color: '#374151',
  },
};

export const TIRE_PRESETS = {
  silicone_pro: {
    id: 'silicone_pro',
    name: 'Silicone Racing Slick (High Grip)',
    muLong: 1.28,
    muLat: 1.22,
    rollingRes: 0.014,
    color: '#17191f',
    hubColor: '#f1f5f9',
  },
  soft_rubber: {
    id: 'soft_rubber',
    name: 'Soft Rubber Pololu Tire',
    muLong: 0.94,
    muLat: 0.90,
    rollingRes: 0.019,
    color: '#232730',
    hubColor: '#e2e8f0',
  },
  hard_rubber: {
    id: 'hard_rubber',
    name: 'Standard Kit Rubber Tire',
    muLong: 0.66,
    muLat: 0.62,
    rollingRes: 0.024,
    color: '#2f343f',
    hubColor: '#facc15',
  },
  plastic_slick: {
    id: 'plastic_slick',
    name: 'Hard Plastic Wheel (Low Grip)',
    muLong: 0.36,
    muLat: 0.32,
    rollingRes: 0.012,
    color: '#475569',
    hubColor: '#cbd5e1',
  },
};

export const PCB_COLORS = {
  arduino_blue: {
    id: 'arduino_blue',
    name: 'Arduino Cobalt Blue PCB',
    hex: '#075285',
    edgeHex: '#0b72b5',
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.65,
  },
  matte_black: {
    id: 'matte_black',
    name: 'Competition Matte Black PCB',
    hex: '#161a24',
    edgeHex: '#2c3344',
    roughness: 0.55,
    metalness: 0.15,
    clearcoat: 0.15,
  },
  race_red: {
    id: 'race_red',
    name: 'Racing Crimson PCB',
    hex: '#8f1822',
    edgeHex: '#c22935',
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.55,
  },
  classic_green: {
    id: 'classic_green',
    name: 'Classic FR4 Green PCB',
    hex: '#135c33',
    edgeHex: '#1f8a4e',
    roughness: 0.30,
    metalness: 0.10,
    clearcoat: 0.45,
  },
  carbon_fiber: {
    id: 'carbon_fiber',
    name: '3K Carbon Fiber Deck',
    hex: '#1e222b',
    edgeHex: '#3c4352',
    roughness: 0.34,
    metalness: 0.32,
    clearcoat: 0.72,
  },
};

/**
 * Generates an ordered array of IR sensors in robot CAD coordinates (mm):
 *   x: lateral offset (- left, + right)
 *   y: forward offset ahead of rear drive axle (+ forward)
 *   z: mounting height above track floor (+ up)
 */
export function generateSensorLayout({
  formation = 'arc',
  count = 8,
  spanMm = 92,
  forwardMm = 138,
  arcDepthMm = 15,
  heightMm = 3.5,
  secondRowOffsetMm = 26,
}) {
  const n = Math.max(2, Math.min(16, Math.round(count)));
  const sensors = [];

  if (formation === 'dual_row' && n >= 4) {
    const frontCount = Math.max(2, n - 2);
    for (let i = 0; i < frontCount; i++) {
      const t = frontCount === 1 ? 0 : (i / (frontCount - 1)) * 2 - 1; // -1..+1
      const x = t * (spanMm / 2);
      const y = forwardMm + arcDepthMm * (1 - t * t);
      sensors.push({
        id: i,
        x: round1(x),
        y: round1(y),
        z: round1(heightMm),
        row: 0,
      });
    }
    const rearY = Math.max(28, forwardMm - secondRowOffsetMm);
    const rearHalf = Math.min(spanMm * 0.24, 18);
    sensors.push({ id: frontCount, x: round1(-rearHalf), y: round1(rearY), z: round1(heightMm), row: 1 });
    sensors.push({ id: frontCount + 1, x: round1(rearHalf), y: round1(rearY), z: round1(heightMm), row: 1 });
    return sensors;
  }

  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 (leftmost) to +1 (rightmost)
    const x = t * (spanMm / 2);
    let y = forwardMm;
    if (formation === 'arc') {
      // Forward convex curve (center sensor furthest forward, matching photo!)
      y = forwardMm + arcDepthMm * (1 - t * t);
    } else if (formation === 'v_shape') {
      // Sharp V chevron pointing forward
      y = forwardMm + arcDepthMm * (1 - Math.abs(t));
    } else if (formation === 'reverse_arc') {
      // Concave sweep (outer wings reach forward to spot 90-deg turns early)
      y = forwardMm + arcDepthMm * (t * t);
    } else if (formation === 'wing') {
      // Tight center cluster + flared outer wing sensors
      const warped = Math.sign(t) * Math.pow(Math.abs(t), 1.35);
      const wx = warped * (spanMm / 2);
      const wy = forwardMm + arcDepthMm * (1 - warped * warped * 0.7);
      sensors.push({ id: i, x: round1(wx), y: round1(wy), z: round1(heightMm), row: 0 });
      continue;
    }
    sensors.push({
      id: i,
      x: round1(x),
      y: round1(y),
      z: round1(heightMm),
      row: 0,
    });
  }
  return sensors;
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

export const ROBOT_PRESETS = {
  uno_pcb_racer: {
    id: 'uno_pcb_racer',
    name: 'Arduino UNO PCB Racer (Reference)',
    description: 'Cobalt-blue FR4 PCB chassis with rear N20 wide silicone slicks, twin extender booms, ribbon cables & curved 8-ch IR bar.',
    chassis: {
      trackWidthMm: 118,       // Center-to-center distance between left & right tires
      bodyWidthMm: 74,         // Main PCB central deck width
      bodyLengthMm: 74,        // Main PCB length around Arduino Uno
      boomLengthMm: 136,       // Distance from rear axle to front sensor bar
      boomSpreadMm: 46,        // Spacing between twin front PCB extender rails
      wheelDiameterMm: 32,     // Tire outer diameter
      tireWidthMm: 22,         // Wide racing slicks (matches uploaded photo!)
      groundClearanceMm: 9,    // Main PCB clearance above floor
      chassisMassG: 54,        // FR4 PCB + Arduino Uno + headers + hardware
      batteryOffsetMm: -2,     // Battery longitudinal position relative to rear axle
      motorId: 'n20_30',
      driverId: 'tb6612',
      batteryId: 'lipo_2s',
      tireId: 'silicone_pro',
      pcbColor: 'arduino_blue',
      showArduinoUno: true,
      frontSkidOffsetMm: 122,
    },
    sensorConfig: {
      formation: 'arc',
      count: 8,
      spanMm: 92,
      forwardMm: 136,
      arcDepthMm: 14,
      heightMm: 3.5,
      tiltDeg: 0,
      emitterPower: 1.0,
      symmetryLock: true,
    },
    pid: {
      mode: 'pid',
      baseSpeed: 150,
      maxSpeed: 235,
      minSpeed: -120,
      kp: 4.8,
      ki: 0.04,
      kd: 28.0,
      curveBrake: 0.38,
      dFilterAlpha: 0.35,
      loopHz: 400,
      lineThreshold: 0.35,
      recoverLine: true,
    },
  },
  sprint_turbo: {
    id: 'sprint_turbo',
    name: 'Competition Sprint 12-Ch (3S Turbo)',
    description: 'High-speed 10:1 HPCB N20 racer on 3S LiPo, matte black PCB, long 154mm look-ahead boom & 12-ch curved array.',
    chassis: {
      trackWidthMm: 126,
      bodyWidthMm: 70,
      bodyLengthMm: 72,
      boomLengthMm: 154,
      boomSpreadMm: 52,
      wheelDiameterMm: 30,
      tireWidthMm: 24,
      groundClearanceMm: 8,
      chassisMassG: 48,
      batteryOffsetMm: 8,
      motorId: 'n20_10',
      driverId: 'tb6612',
      batteryId: 'lipo_3s',
      tireId: 'silicone_pro',
      pcbColor: 'matte_black',
      showArduinoUno: true,
      frontSkidOffsetMm: 140,
    },
    sensorConfig: {
      formation: 'arc',
      count: 12,
      spanMm: 112,
      forwardMm: 154,
      arcDepthMm: 18,
      heightMm: 3.2,
      tiltDeg: 0,
      emitterPower: 1.0,
      symmetryLock: true,
    },
    pid: {
      mode: 'pid',
      baseSpeed: 115,
      maxSpeed: 205,
      minSpeed: -140,
      kp: 4.2,
      ki: 0.02,
      kd: 34.0,
      curveBrake: 0.48,
      dFilterAlpha: 0.30,
      loopHz: 500,
      lineThreshold: 0.35,
      recoverLine: true,
    },
  },
  starter_2wd: {
    id: 'starter_2wd',
    name: '2WD Starter Kit (TT Motors + L298N)',
    description: 'Classic classroom Arduino kit: Yellow TT motors, L298N BJT driver (1.85V drop), 6xAA battery pack & 5-ch straight IR bar.',
    chassis: {
      trackWidthMm: 138,
      bodyWidthMm: 102,
      bodyLengthMm: 118,
      boomLengthMm: 110,
      boomSpreadMm: 62,
      wheelDiameterMm: 65,
      tireWidthMm: 25,
      groundClearanceMm: 18,
      chassisMassG: 95,
      batteryOffsetMm: 18,
      motorId: 'tt_yellow',
      driverId: 'l298n',
      batteryId: 'aa_6x',
      tireId: 'hard_rubber',
      pcbColor: 'classic_green',
      showArduinoUno: true,
      frontSkidOffsetMm: 98,
    },
    sensorConfig: {
      formation: 'straight',
      count: 5,
      spanMm: 72,
      forwardMm: 112,
      arcDepthMm: 0,
      heightMm: 6.5,
      tiltDeg: 0,
      emitterPower: 0.9,
      symmetryLock: true,
    },
    pid: {
      mode: 'pid',
      baseSpeed: 175,
      maxSpeed: 245,
      minSpeed: -110,
      kp: 5.5,
      ki: 0.05,
      kd: 22.0,
      curveBrake: 0.30,
      dFilterAlpha: 0.40,
      loopHz: 250,
      lineThreshold: 0.35,
      recoverLine: true,
    },
  },
  dual_row_tech: {
    id: 'dual_row_tech',
    name: 'Technical Maze & Gap Solver (Dual-Row)',
    description: 'High-torque 50:1 N20 with 10-sensor dual-row array (8 forward arc + 2 inner pivot sensors) for 90-deg turns & gaps.',
    chassis: {
      trackWidthMm: 114,
      bodyWidthMm: 74,
      bodyLengthMm: 74,
      boomLengthMm: 128,
      boomSpreadMm: 48,
      wheelDiameterMm: 34,
      tireWidthMm: 20,
      groundClearanceMm: 9,
      chassisMassG: 56,
      batteryOffsetMm: -4,
      motorId: 'n20_50',
      driverId: 'drv8833',
      batteryId: 'lipo_2s',
      tireId: 'silicone_pro',
      pcbColor: 'race_red',
      showArduinoUno: true,
      frontSkidOffsetMm: 116,
    },
    sensorConfig: {
      formation: 'dual_row',
      count: 10,
      spanMm: 98,
      forwardMm: 128,
      arcDepthMm: 14,
      heightMm: 3.4,
      tiltDeg: 0,
      emitterPower: 1.0,
      symmetryLock: true,
    },
    pid: {
      mode: 'pid',
      baseSpeed: 175,
      maxSpeed: 245,
      minSpeed: -155,
      kp: 5.8,
      ki: 0.05,
      kd: 32.0,
      curveBrake: 0.45,
      dFilterAlpha: 0.35,
      loopHz: 450,
      lineThreshold: 0.32,
      recoverLine: true,
    },
  },
};

export const DEFAULT_ENV = {
  trackId: 'grand_prix',
  lineWidthMm: 19,
  invertedTrack: false,
  floorGrip: 1.0,
  floorBumpinessMm: 0.5,
  trackTiltDeg: 0.0,
  ambientLux: 250,
  glareIntensity: 0.25,
  sensorNoise: 0.015,
  motorMismatchPct: 1.5,
  batteryChargePct: 95,
  enableBatterySag: true,
};

export function createInitialConfig(presetId = 'uno_pcb_racer') {
  const p = ROBOT_PRESETS[presetId] || ROBOT_PRESETS.uno_pcb_racer;
  const chassis = structuredClone(p.chassis);
  const sensorConfig = structuredClone(p.sensorConfig);
  const sensors = generateSensorLayout(sensorConfig);
  const pid = structuredClone(p.pid);
  const env = structuredClone(DEFAULT_ENV);
  return { presetId: p.id, chassis, sensorConfig, sensors, pid, env };
}

/**
 * Computes physical mass properties (Total mass, CoM forward offset, yaw inertia Iz,
 * static wheel weight distribution, and theoretical max velocity) from current chassis config.
 */
export function computeChassisMassProps(chassis, sensors) {
  const motor = MOTOR_PRESETS[chassis.motorId] || MOTOR_PRESETS.n20_30;
  const driver = DRIVER_PRESETS[chassis.driverId] || DRIVER_PRESETS.tb6612;
  const battery = BATTERY_PRESETS[chassis.batteryId] || BATTERY_PRESETS.lipo_2s;

  // Component masses (kg)
  const mCore = chassis.chassisMassG * 0.001;
  const mMotors = 2 * motor.massG * 0.001;
  const mWheels = 2 * (0.004 + (chassis.wheelDiameterMm * chassis.tireWidthMm * 0.000018));
  const mDriver = driver.massG * 0.001;
  const mBattery = battery.massG * 0.001;
  // Boom rails + front sensor PCB scales with boom length and sensor count
  const mBoom = (0.007 + chassis.boomLengthMm * 0.00009);
  const mSensorBar = (0.008 + sensors.length * 0.0012);

  // Longitudinal (forward, +Y in CAD = ahead of rear axle) coordinates in meters
  const yCore = 0.008;
  const yMotors = 0.0;
  const yWheels = 0.0;
  const yDriver = 0.016;
  const yBattery = chassis.batteryOffsetMm * MM;
  const yBoom = (chassis.boomLengthMm * 0.55) * MM;
  const avgSensorY = sensors.length
    ? (sensors.reduce((s, p) => s + p.y, 0) / sensors.length) * MM
    : chassis.boomLengthMm * MM;

  const totalMass = mCore + mMotors + mWheels + mDriver + mBattery + mBoom + mSensorBar;
  const comForwardM = (
    mCore * yCore +
    mMotors * yMotors +
    mWheels * yWheels +
    mDriver * yDriver +
    mBattery * yBattery +
    mBoom * yBoom +
    mSensorBar * avgSensorY
  ) / totalMass;

  // CoM height above floor (m)
  const wheelR = (chassis.wheelDiameterMm * 0.5) * MM;
  const deckH = Math.max(chassis.groundClearanceMm * MM, wheelR * 0.55);
  const comHeightM = deckH + 0.014;

  // Parallel-axis estimate for Yaw Moment of Inertia Iz about CoM (kg*m^2)
  const halfTrack = (chassis.trackWidthMm * 0.5) * MM;
  const bodyW = chassis.bodyWidthMm * MM;
  const bodyL = chassis.bodyLengthMm * MM;
  const boomL = chassis.boomLengthMm * MM;

  const izCore = mCore * ((bodyW * bodyW + bodyL * bodyL) / 12 + Math.pow(yCore - comForwardM, 2));
  const izMotors = mMotors * (Math.pow(halfTrack * 0.65, 2) + Math.pow(yMotors - comForwardM, 2));
  const izWheels = mWheels * (Math.pow(halfTrack, 2) + Math.pow(yWheels - comForwardM, 2));
  const izDriver = mDriver * (0.0004 + Math.pow(yDriver - comForwardM, 2));
  const izBattery = mBattery * (0.0005 + Math.pow(yBattery - comForwardM, 2));
  const izBoom = mBoom * ((boomL * boomL) / 12 + Math.pow(yBoom - comForwardM, 2));
  const sensorSpanM = sensors.length > 1
    ? (Math.max(...sensors.map(s => s.x)) - Math.min(...sensors.map(s => s.x))) * MM
    : 0.06;
  const izSensors = mSensorBar * ((sensorSpanM * sensorSpanM) / 12 + Math.pow(avgSensorY - comForwardM, 2));

  const iz = Math.max(0.00018, izCore + izMotors + izWheels + izDriver + izBattery + izBoom + izSensors);

  // Static weight distribution between rear drive axle (y=0) and front skid (y=frontSkidM)
  const frontSkidM = Math.max(0.05, (chassis.frontSkidOffsetMm || chassis.boomLengthMm * 0.88) * MM);
  const frontFrac = Math.max(0.06, Math.min(0.65, comForwardM / frontSkidM));
  const rearFrac = 1.0 - frontFrac;

  // Theoretical no-load top speed at nominal battery voltage after driver drop
  const effV = Math.max(1.0, battery.nominalV - driver.voltageDrop);
  const noLoadRpm = motor.noLoadRpmAtRated * (effV / motor.ratedVoltage);
  const topSpeedMs = (noLoadRpm / 60) * Math.PI * (chassis.wheelDiameterMm * MM);

  return {
    totalMassKg: totalMass,
    totalMassG: totalMass * 1000,
    comForwardM,
    comForwardMm: comForwardM * 1000,
    comHeightM,
    iz,
    frontSkidM,
    frontWeightPct: frontFrac * 100,
    rearWeightPct: rearFrac * 100,
    topSpeedMs,
    wheelRadiusM: wheelR,
    trackWidthM: chassis.trackWidthMm * MM,
  };
}
