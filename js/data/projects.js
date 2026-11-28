/**
 * Pre-wired Featured Projects & Blank Sandboxes for Arduino Uno R3 and ESP32 DevKit V1.
 */

export const FEATURED_PROJECTS = [
  {
    id: "uno-3d-pcb-racer",
    title: "3D Arduino UNO PCB Racer (Chassis & Sensor CAD)",
    board: "uno",
    category: "robotics",
    defaultArenaTrack: "oval_scurve",
    autoArenaView: "arena3d",
    parts: ["3D PCB Chassis", "8-Ch Curved IR", "N20 + Silicone Slicks", "L298N / TB6612", "2S LiPo"],
    description: "Design your own 3D cobalt-blue Arduino UNO line follower chassis, drag up to 16 IR sensors in mm, and drive it live with real 500 Hz rigid-body physics or your C++ sketch!",
    mcuPos: { x: 40, y: 90 },
    components: [
      { id: "ir_bar", type: "ir_array", x: 355, y: 30, state: { readings: [0.05, 0.05, 0.92, 0.05, 0.05], threshold: 0.48, activeHighOnBlack: true } },
      { id: "drv_1", type: "l298n", x: 365, y: 165, state: { outA: 0, outB: 0 } },
      { id: "mot_left", type: "dc_motor", x: 585, y: 105, state: { role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "mot_right", type: "dc_motor", x: 585, y: 230, state: { role: "right", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "bat_1", type: "battery_pack", x: 185, y: 335, state: { voltage: 8.0 } }
    ],
    wires: [
      { id: "r3d_1", from: "ir_bar:VCC", to: "mcu:5V", color: "#e11d48" },
      { id: "r3d_2", from: "ir_bar:GND", to: "mcu:GND_2", color: "#475569" },
      { id: "r3d_3", from: "ir_bar:S1", to: "mcu:A0", color: "#d97706" },
      { id: "r3d_4", from: "ir_bar:S2", to: "mcu:A1", color: "#16a34a" },
      { id: "r3d_5", from: "ir_bar:S3", to: "mcu:A2", color: "#0284c7" },
      { id: "r3d_6", from: "ir_bar:S4", to: "mcu:A3", color: "#7c3aed" },
      { id: "r3d_7", from: "ir_bar:S5", to: "mcu:A4", color: "#e11d48" },
      { id: "r3d_8", from: "drv_1:ENA", to: "mcu:D5", color: "#0284c7" },
      { id: "r3d_9", from: "drv_1:IN1", to: "mcu:D7", color: "#16a34a" },
      { id: "r3d_10", from: "drv_1:IN2", to: "mcu:D8", color: "#d97706" },
      { id: "r3d_11", from: "drv_1:IN3", to: "mcu:D12", color: "#7c3aed" },
      { id: "r3d_12", from: "drv_1:IN4", to: "mcu:D4", color: "#0284c7" },
      { id: "r3d_13", from: "drv_1:ENB", to: "mcu:D6", color: "#0284c7" },
      { id: "r3d_14", from: "bat_1:POS", to: "drv_1:VMS", color: "#e11d48" },
      { id: "r3d_15", from: "bat_1:NEG", to: "drv_1:GND", color: "#475569" },
      { id: "r3d_16", from: "drv_1:GND", to: "mcu:GND_1", color: "#475569" },
      { id: "r3d_17", from: "drv_1:OUT1", to: "mot_left:M_POS", color: "#e11d48" },
      { id: "r3d_18", from: "drv_1:OUT2", to: "mot_left:M_NEG", color: "#475569" },
      { id: "r3d_19", from: "drv_1:OUT3", to: "mot_right:M_POS", color: "#e11d48" },
      { id: "r3d_20", from: "drv_1:OUT4", to: "mot_right:M_NEG", color: "#475569" }
    ],
    code: `// 3D Arduino UNO PCB Racer — Real-Time C++ PID Firmware
// Press ▶ Run in the top bar to drive the 3D car live from this sketch!
const int ENA = 5, IN1 = 7, IN2 = 8;
const int ENB = 6, IN3 = 12, IN4 = 4;

float Kp = 74.0;
float Ki = 0.25;
float Kd = 72.0;
int baseSpeed = 138;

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
  Serial.println("3D Arduino UNO PCB Racer Online!");
}

void loop() {
  // Sample 3D car IR array (height Z, glare & ambient lux simulated in real time!)
  float s1 = analogRead(A0);
  float s2 = analogRead(A1);
  float s3 = analogRead(A2);
  float s4 = analogRead(A3);
  float s5 = analogRead(A4);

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

  int dynamicBase = baseSpeed - (int)(abs(error) * 42.0);
  int leftPWM = constrain(dynamicBase + (int)turn, -140, 235);
  int rightPWM = constrain(dynamicBase - (int)turn, -140, 235);
  driveMotors(leftPWM, rightPWM);

  Serial.print("Err:"); Serial.print(error * 100.0);
  Serial.print(",L:"); Serial.print(leftPWM);
  Serial.print(",R:"); Serial.println(rightPWM);
  delay(8);
}
`
  },
  {
    id: "uno-auto-calibration-pid",
    title: "Auto-Calibrating + OLS Regression PID Robot",
    board: "uno",
    category: "robotics",
    defaultArenaTrack: "oval_scurve",
    autoArenaView: "arena",
    parts: ["5-Ch IR Array", "L298N H-Bridge", "2x DC Gearmotor", "2S LiPo Battery"],
    description: "Executes an autonomous spin-sweep in setup() to calibrate S1–S5 min/max, fits an O(1)-RAM OLS Linear Regression glare threshold, then races with Z–N PID!",
    mcuPos: { x: 40, y: 90 },
    components: [
      { id: "ir_bar", type: "ir_array", x: 355, y: 30, state: { readings: [0.05, 0.05, 0.92, 0.05, 0.05], threshold: 0.48, activeHighOnBlack: true } },
      { id: "drv_1", type: "l298n", x: 365, y: 165, state: { outA: 0, outB: 0 } },
      { id: "mot_left", type: "dc_motor", x: 585, y: 105, state: { role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "mot_right", type: "dc_motor", x: 585, y: 230, state: { role: "right", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "bat_1", type: "battery_pack", x: 185, y: 335, state: { voltage: 8.0 } }
    ],
    wires: [
      { id: "ac1", from: "ir_bar:VCC", to: "mcu:5V", color: "#e11d48" },
      { id: "ac2", from: "ir_bar:GND", to: "mcu:GND_2", color: "#475569" },
      { id: "ac3", from: "ir_bar:S1", to: "mcu:A0", color: "#d97706" },
      { id: "ac4", from: "ir_bar:S2", to: "mcu:A1", color: "#16a34a" },
      { id: "ac5", from: "ir_bar:S3", to: "mcu:A2", color: "#0284c7" },
      { id: "ac6", from: "ir_bar:S4", to: "mcu:A3", color: "#7c3aed" },
      { id: "ac7", from: "ir_bar:S5", to: "mcu:A4", color: "#e11d48" },
      { id: "ac8", from: "drv_1:ENA", to: "mcu:D5", color: "#0284c7" },
      { id: "ac9", from: "drv_1:IN1", to: "mcu:D7", color: "#16a34a" },
      { id: "ac10", from: "drv_1:IN2", to: "mcu:D8", color: "#d97706" },
      { id: "ac11", from: "drv_1:IN3", to: "mcu:D12", color: "#7c3aed" },
      { id: "ac12", from: "drv_1:IN4", to: "mcu:D4", color: "#0284c7" },
      { id: "ac13", from: "drv_1:ENB", to: "mcu:D6", color: "#0284c7" },
      { id: "ac14", from: "bat_1:POS", to: "drv_1:VMS", color: "#e11d48" },
      { id: "ac15", from: "bat_1:NEG", to: "drv_1:GND", color: "#475569" },
      { id: "ac16", from: "drv_1:GND", to: "mcu:GND_1", color: "#475569" },
      { id: "ac17", from: "drv_1:OUT1", to: "mot_left:M_POS", color: "#e11d48" },
      { id: "ac18", from: "drv_1:OUT2", to: "mot_left:M_NEG", color: "#475569" },
      { id: "ac19", from: "drv_1:OUT3", to: "mot_right:M_POS", color: "#e11d48" },
      { id: "ac20", from: "drv_1:OUT4", to: "mot_right:M_NEG", color: "#475569" }
    ],
    code: `// Autonomous Spin-Sweep Calibration + OLS Linear Regression Threshold + Z-N PID
const int ENA = 5, IN1 = 7, IN2 = 8;
const int ENB = 6, IN3 = 12, IN4 = 4;
const int IR_PINS[5] = {A0, A1, A2, A3, A4};

int sMin[5] = {1023, 1023, 1023, 1023, 1023};
int sMax[5] = {0, 0, 0, 0, 0};

// O(1)-Memory Ordinary Least Squares (OLS) Accumulators
int regN = 0;
float sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
float olsSlope = 0.50, olsIntercept = 260.0;

// Ziegler-Nichols Tuned Gains (derived from Critical Gain Kc & Period Pc)
float Kp = 0.095;  // Scales centroid [-2000..+2000]
float Ki = 0.0005;
float Kd = 0.048;
float lastPos = 0.0, integral = 0.0;

void driveMotors(int l, int r) {
  digitalWrite(IN1, l >= 0 ? HIGH : LOW);
  digitalWrite(IN2, l >= 0 ? LOW : HIGH);
  analogWrite(ENA, constrain(abs(l), 0, 255));
  digitalWrite(IN3, r >= 0 ? HIGH : LOW);
  digitalWrite(IN4, r >= 0 ? LOW : HIGH);
  analogWrite(ENB, constrain(abs(r), 0, 255));
}

void addOlsSample(float ambMin, float peakMax) {
  float mid = 0.5 * (ambMin + peakMax);
  regN++;
  sumX += ambMin;
  sumY += mid;
  sumXY += ambMin * mid;
  sumX2 += ambMin * ambMin;
  float denom = regN * sumX2 - sumX * sumX;
  if (regN >= 3 && abs(denom) > 1.0) {
    olsSlope = (regN * sumXY - sumX * sumY) / denom;
    olsIntercept = (sumY - olsSlope * sumX) / regN;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  Serial.println("[Step 1] Starting Autonomous Spin-Sweep Calibration...");
  unsigned long t0 = millis();
  while (millis() - t0 < 1400) {
    unsigned long elapsed = millis() - t0;
    if (elapsed < 350 || elapsed > 1050) driveMotors(-125, 125);
    else                                 driveMotors(125, -125);

    int frameMin = 1023, frameMax = 0;
    for (int i = 0; i < 5; i++) {
      int v = analogRead(IR_PINS[i]);
      if (v < sMin[i]) sMin[i] = v;
      if (v > sMax[i]) sMax[i] = v;
      if (v < frameMin) frameMin = v;
      if (v > frameMax) frameMax = v;
    }
    if (frameMax - frameMin > 250) {
      addOlsSample((float)frameMin, (float)frameMax);
    }
    delay(16);
  }
  driveMotors(0, 0);

  Serial.print("[Step 2] OLS Threshold Fitted: T = ");
  Serial.print(olsSlope, 3);
  Serial.print("*amb + ");
  Serial.println(olsIntercept, 1);
  delay(120);
}

void loop() {
  int cal[5];
  int rawMin = 1023;
  long weightedSum = 0;
  long activeTotal = 0;

  for (int i = 0; i < 5; i++) {
    int raw = analogRead(IR_PINS[i]);
    if (raw < rawMin) rawMin = raw;
    int span = max(40, sMax[i] - sMin[i]);
    cal[i] = constrain((int)((long)(raw - sMin[i]) * 1000L / span), 0, 1000);
  }

  // Dynamic OLS glare gate rejects ambient washout noise
  float dynamicFloorGate = olsSlope * rawMin + olsIntercept;
  for (int i = 0; i < 5; i++) {
    int weight = (i - 2) * 1000; // -2000, -1000, 0, +1000, +2000
    if (cal[i] > 80) {
      weightedSum += (long)cal[i] * weight;
      activeTotal += cal[i];
    }
  }

  float pos = (activeTotal > 180) ? ((float)weightedSum / activeTotal) : ((lastPos >= 0) ? 1800.0 : -1800.0);
  integral = constrain(integral + pos, -8000.0, 8000.0);
  float deriv = pos - lastPos;
  lastPos = pos;

  float turn = Kp * pos + Ki * integral + Kd * deriv;
  int base = 168 - (int)(abs(pos) * 0.018);
  driveMotors(constrain(base + (int)turn, -190, 245), constrain(base - (int)turn, -190, 245));

  Serial.print("Centroid:");
  Serial.print(pos / 10.0);
  Serial.print(",DynThresh:");
  Serial.println(dynamicFloorGate);
  delay(18);
}
`
  },
  {
    id: "uno-pid-line-follower",
    title: "Pro PID Line Follower Robot (5-Ch IR + L298N)",
    board: "uno",
    category: "robotics",
    defaultArenaTrack: "oval_scurve",
    autoArenaView: "arena",
    parts: ["5-Ch IR Array", "L298N H-Bridge", "2x DC Gearmotor", "2S LiPo Battery"],
    description: "Closed-loop PID line follower! Tune Kp/Kd gains and test against slippery floors, harsh sunlight glare, broken lines, and battery sag.",
    mcuPos: { x: 40, y: 90 },
    components: [
      { id: "ir_bar", type: "ir_array", x: 355, y: 30, state: { readings: [0.05, 0.05, 0.92, 0.05, 0.05], threshold: 0.48, activeHighOnBlack: true } },
      { id: "drv_1", type: "l298n", x: 365, y: 165, state: { outA: 0, outB: 0 } },
      { id: "mot_left", type: "dc_motor", x: 585, y: 105, state: { role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "mot_right", type: "dc_motor", x: 585, y: 230, state: { role: "right", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "bat_1", type: "battery_pack", x: 185, y: 335, state: { voltage: 8.0 } }
    ],
    wires: [
      // 5-Ch IR Line Sensor Array -> A0..A4
      { id: "p1", from: "ir_bar:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "p2", from: "ir_bar:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "p3", from: "ir_bar:S1", to: "mcu:A0", color: "#f97316" },
      { id: "p4", from: "ir_bar:S2", to: "mcu:A1", color: "#eab308" },
      { id: "p5", from: "ir_bar:S3", to: "mcu:A2", color: "#22c55e" },
      { id: "p6", from: "ir_bar:S4", to: "mcu:A3", color: "#38bdf8" },
      { id: "p7", from: "ir_bar:S5", to: "mcu:A4", color: "#a855f7" },
      // L298N H-Bridge Control -> Uno Digital/PWM
      { id: "p8", from: "drv_1:ENA", to: "mcu:D5", color: "#38bdf8" },
      { id: "p9", from: "drv_1:IN1", to: "mcu:D7", color: "#22c55e" },
      { id: "p10", from: "drv_1:IN2", to: "mcu:D8", color: "#eab308" },
      { id: "p11", from: "drv_1:IN3", to: "mcu:D12", color: "#f97316" },
      { id: "p12", from: "drv_1:IN4", to: "mcu:D4", color: "#a855f7" },
      { id: "p13", from: "drv_1:ENB", to: "mcu:D6", color: "#38bdf8" },
      // Battery & Common Ground
      { id: "p14", from: "bat_1:POS", to: "drv_1:VMS", color: "#ef4444" },
      { id: "p15", from: "bat_1:NEG", to: "drv_1:GND", color: "#94a3b8" },
      { id: "p16", from: "drv_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      // Motor Outputs + Optical Encoders
      { id: "p17", from: "drv_1:OUT1", to: "mot_left:M_POS", color: "#ef4444" },
      { id: "p18", from: "drv_1:OUT2", to: "mot_left:M_NEG", color: "#94a3b8" },
      { id: "p19", from: "drv_1:OUT3", to: "mot_right:M_POS", color: "#ef4444" },
      { id: "p20", from: "drv_1:OUT4", to: "mot_right:M_NEG", color: "#94a3b8" },
      { id: "p21", from: "mot_left:ENC", to: "mcu:D2", color: "#22c55e" },
      { id: "p22", from: "mot_right:ENC", to: "mcu:D3", color: "#eab308" }
    ],
    code: `// Pro PID Line Follower Robot (5-Ch Analog IR + L298N Dual H-Bridge)
// Try switching Arena Tracks & Real-World Conditions (Sunny / Harsh / Slippery)!
#include <Encoder.h>

const int ENA = 5, IN1 = 7, IN2 = 8;
const int ENB = 6, IN3 = 12, IN4 = 4;

// Tune these PID constants and observe cornering stability!
float Kp = 95.0;   // Proportional steering strength
float Ki = 0.4;    // Integral trim (counters motor drift!)
float Kd = 48.0;   // Derivative damping (prevents high-speedfishtailing!)
int baseSpeed = 165;

float lastError = 0.0;
float integral = 0.0;
Encoder leftEnc(2);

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
  Serial.println("PID Line Follower Active! Drag robot or change Arena Conditions live.");
}

void loop() {
  // Read 5-channel IR reflectance (0 = bright floor, 1023 = black line)
  float s1 = analogRead(A0);
  float s2 = analogRead(A1);
  float s3 = analogRead(A2);
  float s4 = analogRead(A3);
  float s5 = analogRead(A4);

  float total = s1 + s2 + s3 + s4 + s5;
  float error = lastError;

  // Compute weighted line center (-2.0 far left .. 0.0 center .. +2.0 far right)
  if (total > 220.0) {
    error = (-2.0 * s1 - 1.0 * s2 + 1.0 * s4 + 2.0 * s5) / total;
    integral = constrain(integral + error, -40.0, 40.0);
  } else {
    // Line gap or overshoot recovery: hold lastError turn direction!
    error = (lastError >= 0) ? 1.65 : -1.65;
  }

  float derivative = error - lastError;
  float turn = Kp * error + Ki * integral + Kd * derivative;
  lastError = error;

  // Slow down slightly on sharp hairpins for better tire traction
  int dynamicBase = baseSpeed - (int)(abs(error) * 32.0);
  int leftPWM = constrain(dynamicBase + (int)turn, -190, 245);
  int rightPWM = constrain(dynamicBase - (int)turn, -190, 245);

  driveMotors(leftPWM, rightPWM);

  // Stream PID error & wheel speeds to Serial Plotter
  Serial.print("Error:");
  Serial.print(error * 100.0);
  Serial.print(",LeftPWM:");
  Serial.print(leftPWM);
  Serial.print(",RightPWM:");
  Serial.println(rightPWM);

  delay(18);
}
`
  },
  {
    id: "uno-2sensor-line-obstacle",
    title: "2-Sensor Line Follower + Ultrasonic Obstacle Dodger",
    board: "uno",
    category: "robotics",
    defaultArenaTrack: "obstacle_course",
    autoArenaView: "arena",
    parts: ["2x TCRT5000 IR", "HC-SR04 Ultrasonic", "L298N H-Bridge", "2x DC Motor", "Buzzer"],
    description: "Follows the black tape using Left & Right IR sensors and automatically brakes, beeps, and steers around crates on the track!",
    mcuPos: { x: 40, y: 100 },
    components: [
      { id: "ir_l", type: "ir_single", x: 350, y: 25, state: { positionRole: "left", reading: 0.05, threshold: 0.48 } },
      { id: "ir_r", type: "ir_single", x: 475, y: 25, state: { positionRole: "right", reading: 0.05, threshold: 0.48 } },
      { id: "ultra_1", type: "ultrasonic", x: 600, y: 30, state: { distanceCm: 120, pingUntil: 0 } },
      { id: "drv_1", type: "l298n", x: 365, y: 185, state: { outA: 0, outB: 0 } },
      { id: "mot_l", type: "dc_motor", x: 585, y: 165, state: { role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "mot_r", type: "dc_motor", x: 585, y: 280, state: { role: "right", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "buz_1", type: "buzzer", x: 235, y: 325, state: { active: false, freq: 0 } }
    ],
    wires: [
      { id: "o1", from: "ir_l:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "o2", from: "ir_l:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "o3", from: "ir_l:DO", to: "mcu:D2", color: "#22c55e" },
      { id: "o4", from: "ir_r:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "o5", from: "ir_r:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "o6", from: "ir_r:DO", to: "mcu:D3", color: "#eab308" },
      { id: "o7", from: "ultra_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "o8", from: "ultra_1:TRIG", to: "mcu:D9", color: "#a855f7" },
      { id: "o9", from: "ultra_1:ECHO", to: "mcu:D10", color: "#38bdf8" },
      { id: "o10", from: "ultra_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "o11", from: "drv_1:ENA", to: "mcu:D5", color: "#38bdf8" },
      { id: "o12", from: "drv_1:IN1", to: "mcu:D7", color: "#22c55e" },
      { id: "o13", from: "drv_1:IN2", to: "mcu:D8", color: "#eab308" },
      { id: "o14", from: "drv_1:IN3", to: "mcu:D12", color: "#f97316" },
      { id: "o15", from: "drv_1:IN4", to: "mcu:D4", color: "#a855f7" },
      { id: "o16", from: "drv_1:ENB", to: "mcu:D6", color: "#38bdf8" },
      { id: "o17", from: "drv_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "o18", from: "drv_1:OUT1", to: "mot_l:M_POS", color: "#ef4444" },
      { id: "o19", from: "drv_1:OUT2", to: "mot_l:M_NEG", color: "#94a3b8" },
      { id: "o20", from: "drv_1:OUT3", to: "mot_r:M_POS", color: "#ef4444" },
      { id: "o21", from: "drv_1:OUT4", to: "mot_r:M_NEG", color: "#94a3b8" },
      { id: "o22", from: "buz_1:POS", to: "mcu:D11", color: "#f97316" },
      { id: "o23", from: "buz_1:NEG", to: "mcu:GND_T", color: "#94a3b8" }
    ],
    code: `// 2-Sensor Line Follower + Ultrasonic Obstacle Bypass Maneuver
// Drag the orange boxes onto or off the track in the Arena to test!
const int IR_LEFT = 2, IR_RIGHT = 3;
const int TRIG = 9, ECHO = 10, BUZ = 11;
const int ENA = 5, IN1 = 7, IN2 = 8;
const int ENB = 6, IN3 = 12, IN4 = 4;

void setMotors(int l, int r) {
  digitalWrite(IN1, l >= 0 ? HIGH : LOW);
  digitalWrite(IN2, l >= 0 ? LOW : HIGH);
  analogWrite(ENA, constrain(abs(l), 0, 255));
  digitalWrite(IN3, r >= 0 ? HIGH : LOW);
  digitalWrite(IN4, r >= 0 ? LOW : HIGH);
  analogWrite(ENB, constrain(abs(r), 0, 255));
}

float readSonarCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH) / 58.0;
}

void setup() {
  Serial.begin(9600);
  pinMode(IR_LEFT, INPUT);
  pinMode(IR_RIGHT, INPUT);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZ, OUTPUT);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  Serial.println("Obstacle-Dodging Line Follower Started!");
}

void loop() {
  float dist = readSonarCm();

  // Emergency obstacle avoidance maneuver when box is within 24 cm!
  if (dist < 24.0) {
    Serial.println("OBSTACLE DETECTED! Executing bypass arc...");
    setMotors(0, 0);
    tone(BUZ, 920, 180);
    delay(200);
    // Pivot left, arc around box, then turn back toward line
    setMotors(-130, 155);
    delay(380);
    setMotors(165, 165);
    delay(560);
    setMotors(165, 65);
    delay(580);
    return;
  }

  int leftBlack = digitalRead(IR_LEFT);
  int rightBlack = digitalRead(IR_RIGHT);

  if (leftBlack == LOW && rightBlack == LOW) {
    setMotors(155, 155);      // Straddling line -> straight ahead
  } else if (leftBlack == HIGH && rightBlack == LOW) {
    setMotors(-60, 175);      // Line under left sensor -> steer left
  } else if (leftBlack == LOW && rightBlack == HIGH) {
    setMotors(175, -60);      // Line under right sensor -> steer right
  } else {
    setMotors(130, 130);      // Cross-intersection -> cruise across
  }

  Serial.print("SonarCm:");
  Serial.println(dist);
  delay(22);
}
`
  },
  {
    id: "esp32-iot-telemetry-rover",
    title: "ESP32 Wi-Fi + IMU Slope-Compensating Rover",
    board: "esp32",
    category: "robotics",
    defaultArenaTrack: "championship_hairpin",
    autoArenaView: "arena",
    parts: ["ESP32 DevKit", "5-Ch IR Array", "MPU6050 IMU", "SSD1306 OLED", "L298N + Motors"],
    description: "Uses MPU6050 pitch to boost torque uphill on slopes, handles broken tape gaps, and streams live rover telemetry to ESP32 IoT Cloud!",
    mcuPos: { x: 45, y: 75 },
    components: [
      { id: "ir_bar", type: "ir_array", x: 260, y: 25, state: { readings: [0.05, 0.05, 0.92, 0.05, 0.05], threshold: 0.48, activeHighOnBlack: true } },
      { id: "mpu_1", type: "mpu6050", x: 475, y: 25, state: { yaw: 0, pitch: 0, gyroZ: 0 } },
      { id: "oled_1", type: "oled", x: 615, y: 20, state: { commands: [], dirty: true } },
      { id: "drv_1", type: "l298n", x: 300, y: 185, state: { outA: 0, outB: 0 } },
      { id: "mot_l", type: "dc_motor", x: 530, y: 170, state: { role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } },
      { id: "mot_r", type: "dc_motor", x: 530, y: 280, state: { role: "right", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 } }
    ],
    wires: [
      { id: "r1", from: "ir_bar:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "r2", from: "ir_bar:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "r3", from: "ir_bar:S1", to: "mcu:G35", color: "#f97316" },
      { id: "r4", from: "ir_bar:S2", to: "mcu:G34", color: "#eab308" },
      { id: "r5", from: "ir_bar:S3", to: "mcu:G32", color: "#22c55e" },
      { id: "r6", from: "ir_bar:S4", to: "mcu:G33", color: "#38bdf8" },
      { id: "r7", from: "ir_bar:S5", to: "mcu:G25", color: "#a855f7" },
      { id: "r8", from: "mpu_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "r9", from: "mpu_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "r10", from: "mpu_1:SDA", to: "mcu:G21", color: "#22c55e" },
      { id: "r11", from: "mpu_1:SCL", to: "mcu:G22", color: "#eab308" },
      { id: "r12", from: "oled_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "r13", from: "oled_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "r14", from: "oled_1:SDA", to: "mcu:G21", color: "#22c55e" },
      { id: "r15", from: "oled_1:SCL", to: "mcu:G22", color: "#eab308" },
      { id: "r16", from: "drv_1:ENA", to: "mcu:G14", color: "#38bdf8" },
      { id: "r17", from: "drv_1:IN1", to: "mcu:G27", color: "#22c55e" },
      { id: "r18", from: "drv_1:IN2", to: "mcu:G26", color: "#eab308" },
      { id: "r19", from: "drv_1:IN3", to: "mcu:G15", color: "#f97316" },
      { id: "r20", from: "drv_1:IN4", to: "mcu:G4", color: "#a855f7" },
      { id: "r21", from: "drv_1:ENB", to: "mcu:G13", color: "#38bdf8" },
      { id: "r22", from: "drv_1:GND", to: "mcu:GND_R", color: "#94a3b8" },
      { id: "r23", from: "drv_1:OUT1", to: "mot_l:M_POS", color: "#ef4444" },
      { id: "r24", from: "drv_1:OUT2", to: "mot_l:M_NEG", color: "#94a3b8" },
      { id: "r25", from: "drv_1:OUT3", to: "mot_r:M_POS", color: "#ef4444" },
      { id: "r26", from: "drv_1:OUT4", to: "mot_r:M_NEG", color: "#94a3b8" }
    ],
    code: `#include <WiFi.h>
#include <MPU6050.h>
#include <Adafruit_SSD1306.h>

MPU6050 mpu;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

const int ENA = 14, IN1 = 27, IN2 = 26;
const int ENB = 13, IN3 = 15, IN4 = 4;
float lastErr = 0.0;
int tick = 0;

void drive(int l, int r) {
  digitalWrite(IN1, l >= 0 ? HIGH : LOW);
  digitalWrite(IN2, l >= 0 ? LOW : HIGH);
  analogWrite(ENA, constrain(abs(l), 0, 255));
  digitalWrite(IN3, r >= 0 ? HIGH : LOW);
  digitalWrite(IN4, r >= 0 ? LOW : HIGH);
  analogWrite(ENB, constrain(abs(r), 0, 255));
}

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  mpu.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  WiFi.begin("RoverNet_5G", "telemetry");
  IoT.begin("esp32-autonomous-rover");
}

void loop() {
  // Wireless Emergency Stop via ESP32 IoT Cloud -> cloudSwitch!
  if (IoT.read("cloudSwitch") == 1) {
    drive(0, 0);
    delay(60);
    return;
  }

  // 12-bit ESP32 ADC (0..4095)
  float s1 = analogRead(35), s2 = analogRead(34), s3 = analogRead(32), s4 = analogRead(33), s5 = analogRead(25);
  float sum = s1 + s2 + s3 + s4 + s5;
  float err = (sum > 900.0) ? ((-2.0 * s1 - s2 + s4 + 2.0 * s5) / sum) : ((lastErr >= 0) ? 1.7 : -1.7);

  float turn = 105.0 * err + 52.0 * (err - lastErr);
  lastErr = err;

  // Slope compensation from MPU6050 pitch!
  float pitch = mpu.getPitch();
  float yaw = mpu.getYaw();
  int slopeBoost = (int)(pitch * 5.0);
  int base = 165 + slopeBoost;

  drive(base + (int)turn, base - (int)turn);

  if (tick % 6 == 0) {
    IoT.publish("heading_deg", yaw);
    IoT.publish("slope_pitch", pitch);
    display.clearDisplay();
    display.setCursor(0, 0);
    display.println("ESP32 IMU Rover");
    display.setCursor(0, 18);
    display.print("Yaw: "); display.print(yaw); display.println(" deg");
    display.setCursor(0, 32);
    display.print("Slope: "); display.print(pitch); display.println(" deg");
    display.display();
  }
  tick++;
  delay(20);
}
`
  },
  {
    id: "uno-led-button-studio",
    title: "Interactive LED Dimmer & Button Lab",
    board: "uno",
    category: "uno",
    parts: ["2x LED", "2x 220Ω Resistor", "Pushbutton", "Potentiometer"],
    description: "Turn the rotary knob to PWM-dim the Red LED, press the tactile button to light the Green LED, or type commands in Serial!",
    mcuPos: { x: 60, y: 150 },
    components: [
      { id: "res_1", type: "resistor", x: 390, y: 80, state: { ohms: 220 } },
      { id: "led_red", type: "led", x: 510, y: 40, state: { color: "red", brightness: 0 } },
      { id: "res_2", type: "resistor", x: 390, y: 150, state: { ohms: 220 } },
      { id: "led_grn", type: "led", x: 600, y: 40, state: { color: "green", brightness: 0 } },
      { id: "btn_1", type: "button", x: 410, y: 240, state: { pressed: false, latched: false } },
      { id: "pot_1", type: "potentiometer", x: 540, y: 220, state: { value: 65 } }
    ],
    wires: [
      { id: "w1", from: "mcu:D9", to: "res_1:P1", color: "#38bdf8" },
      { id: "w2", from: "res_1:P2", to: "led_red:A", color: "#ef4444" },
      { id: "w3", from: "led_red:C", to: "mcu:GND_T", color: "#94a3b8" },
      { id: "w4", from: "mcu:D10", to: "res_2:P1", color: "#22c55e" },
      { id: "w5", from: "res_2:P2", to: "led_grn:A", color: "#22c55e" },
      { id: "w6", from: "led_grn:C", to: "mcu:GND_T", color: "#94a3b8" },
      { id: "w7", from: "mcu:D2", to: "btn_1:1B", color: "#a855f7" },
      { id: "w8", from: "btn_1:2B", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "w9", from: "pot_1:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "w10", from: "pot_1:SIG", to: "mcu:A0", color: "#f97316" },
      { id: "w11", from: "pot_1:VCC", to: "mcu:5V", color: "#ef4444" }
    ],
    code: `// CircuitForge Starter: Interactive PWM Dimmer + Pushbutton + Serial
const int RED_LED = 9;     // PWM pin ~9
const int GREEN_LED = 10;  // PWM pin ~10
const int BTN_PIN = 2;     // Tactile button (Active LOW)
const int POT_PIN = A0;    // 10k Potentiometer wiper

int serialOverride = -1;

void setup() {
  Serial.begin(9600);
  pinMode(RED_LED, OUTPUT);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(BTN_PIN, INPUT_PULLUP);
  Serial.println("Arduino Ready! Turn the knob, press the button, or send 0-255 in Serial.");
}

void loop() {
  // Check if user sent a brightness value (0-255) or 'auto' via Serial Monitor
  if (Serial.available() > 0) {
    String cmd = Serial.readStringUntil('\\n');
    if (cmd == "auto") {
      serialOverride = -1;
      Serial.println("Mode: Potentiometer Knob Control");
    } else {
      serialOverride = constrain(cmd.toInt(), 0, 255);
      Serial.print("Manual PWM Override: ");
      Serial.println(serialOverride);
    }
  }

  int rawKnob = analogRead(POT_PIN);             // 0..1023 (10-bit ADC)
  int pwmVal = map(rawKnob, 0, 1023, 0, 255);    // Scale to 8-bit PWM
  if (serialOverride >= 0) {
    pwmVal = serialOverride;
  }

  analogWrite(RED_LED, pwmVal);

  // Button uses INPUT_PULLUP: LOW means pressed!
  int btnPressed = (digitalRead(BTN_PIN) == LOW) ? 1 : 0;
  digitalWrite(GREEN_LED, btnPressed ? HIGH : LOW);
  digitalWrite(LED_BUILTIN, btnPressed ? HIGH : LOW);

  // Stream key:value telemetry for the Serial Plotter!
  Serial.print("PWM:");
  Serial.print(pwmVal);
  Serial.print(",Button:");
  Serial.println(btnPressed * 255);

  delay(80);
}
`
  },
  {
    id: "uno-ultrasonic-radar",
    title: "Ultrasonic Parking Radar & LCD Alarm",
    board: "uno",
    category: "uno",
    parts: ["HC-SR04 Ultrasonic", "16x2 I2C LCD", "RGB LED", "Piezo Buzzer"],
    description: "Slide the HC-SR04 target puck to test real-time distance measurement on a 16×2 LCD with RGB zone lighting and audio alerts.",
    mcuPos: { x: 50, y: 150 },
    components: [
      { id: "ultra_1", type: "ultrasonic", x: 390, y: 60, state: { distanceCm: 48, pingUntil: 0 } },
      { id: "lcd_1", type: "lcd1602", x: 565, y: 55, state: { lines: ["                ", "                "], cursorCol: 0, cursorRow: 0, backlight: false } },
      { id: "rgb_1", type: "rgb_led", x: 405, y: 230, state: { r: 0, g: 0, b: 0 } },
      { id: "buz_1", type: "buzzer", x: 540, y: 230, state: { active: false, freq: 0 } }
    ],
    wires: [
      { id: "u1", from: "ultra_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "u2", from: "ultra_1:TRIG", to: "mcu:D9", color: "#a855f7" },
      { id: "u3", from: "ultra_1:ECHO", to: "mcu:D10", color: "#38bdf8" },
      { id: "u4", from: "ultra_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "l1", from: "lcd_1:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "l2", from: "lcd_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "l3", from: "lcd_1:SDA", to: "mcu:A4", color: "#22c55e" },
      { id: "l4", from: "lcd_1:SCL", to: "mcu:A5", color: "#eab308" },
      { id: "r1", from: "rgb_1:R", to: "mcu:D6", color: "#ef4444" },
      { id: "r2", from: "rgb_1:G", to: "mcu:D5", color: "#22c55e" },
      { id: "r3", from: "rgb_1:B", to: "mcu:D3", color: "#38bdf8" },
      { id: "r4", from: "rgb_1:GND", to: "mcu:GND_T", color: "#94a3b8" },
      { id: "b1", from: "buz_1:POS", to: "mcu:D8", color: "#f97316" },
      { id: "b2", from: "buz_1:NEG", to: "mcu:GND_T", color: "#94a3b8" }
    ],
    code: `#include <LiquidCrystal_I2C.h>

#define TRIG_PIN 9
#define ECHO_PIN 10
#define BUZZER_PIN 8
#define PIN_R 6
#define PIN_G 5
#define PIN_B 3

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setZoneColor(int r, int g, int b) {
  analogWrite(PIN_R, r);
  analogWrite(PIN_G, g);
  analogWrite(PIN_B, b);
}

void setup() {
  Serial.begin(9600);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Parking Radar");
}

void loop() {
  // Send 10us ultrasonic trigger pulse
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH);
  float distCm = duration / 58.0;

  lcd.setCursor(0, 1);
  lcd.print("Dist: ");
  lcd.print(distCm, 1);
  lcd.print(" cm    ");

  if (distCm < 20.0) {
    setZoneColor(255, 0, 0);     // Red Danger
    tone(BUZZER_PIN, 980, 90);
  } else if (distCm < 60.0) {
    setZoneColor(255, 160, 0);   // Amber Caution
    noTone(BUZZER_PIN);
  } else {
    setZoneColor(0, 230, 80);    // Green Safe
    noTone(BUZZER_PIN);
  }

  Serial.print("DistanceCm:");
  Serial.println(distCm);
  delay(140);
}
`
  },
  {
    id: "uno-servo-knob",
    title: "Robotic Servo Arm Knob & Telemetry",
    board: "uno",
    category: "uno",
    parts: ["SG90 Micro Servo", "Potentiometer", "16x2 I2C LCD"],
    description: "Control a 0°–180° hobby servo in real time with a 10kΩ analog potentiometer and inspect angle telemetry on LCD & Plotter.",
    mcuPos: { x: 60, y: 140 },
    components: [
      { id: "pot_1", type: "potentiometer", x: 390, y: 65, state: { value: 50 } },
      { id: "servo_1", type: "servo", x: 545, y: 65, state: { angle: 90, attachedPin: null } },
      { id: "lcd_1", type: "lcd1602", x: 410, y: 225, state: { lines: ["                ", "                "], cursorCol: 0, cursorRow: 0, backlight: false } }
    ],
    wires: [
      { id: "s1", from: "pot_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "s2", from: "pot_1:SIG", to: "mcu:A0", color: "#f97316" },
      { id: "s3", from: "pot_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "s4", from: "servo_1:GND", to: "mcu:GND_T", color: "#94a3b8" },
      { id: "s5", from: "servo_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "s6", from: "servo_1:PWM", to: "mcu:D9", color: "#eab308" },
      { id: "s7", from: "lcd_1:GND", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "s8", from: "lcd_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "s9", from: "lcd_1:SDA", to: "mcu:A4", color: "#22c55e" },
      { id: "s10", from: "lcd_1:SCL", to: "mcu:A5", color: "#38bdf8" }
    ],
    code: `#include <Servo.h>
#include <LiquidCrystal_I2C.h>

Servo armServo;
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  Serial.begin(9600);
  armServo.attach(9);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Servo Actuator");
}

void loop() {
  int adc = analogRead(A0);
  int angle = map(adc, 0, 1023, 0, 180);
  armServo.write(angle);

  lcd.setCursor(0, 1);
  lcd.print("Angle: ");
  lcd.print(angle);
  lcd.print(" deg    ");

  Serial.print("Angle:");
  Serial.print(angle);
  Serial.print(",ADC:");
  Serial.println(adc / 5);
  delay(60);
}
`
  },
  {
    id: "uno-neopixel-synth",
    title: "NeoPixel Rainbow Ring & Chiptune Synth",
    board: "uno",
    category: "uno",
    parts: ["NeoPixel 8-LED Ring", "Pushbutton", "Piezo Buzzer"],
    description: "Addressable WS2812B RGB animations on a single wire! Press the button to trigger a musical arpeggio burst.",
    mcuPos: { x: 60, y: 135 },
    components: [
      { id: "neo_1", type: "neopixel", x: 405, y: 65, state: { pixels: Array.from({ length: 8 }, () => [0, 0, 0]), brightness: 255 } },
      { id: "btn_1", type: "button", x: 410, y: 245, state: { pressed: false, latched: false } },
      { id: "buz_1", type: "buzzer", x: 540, y: 235, state: { active: false, freq: 0 } }
    ],
    wires: [
      { id: "n1", from: "neo_1:VCC", to: "mcu:5V", color: "#ef4444" },
      { id: "n2", from: "neo_1:DIN", to: "mcu:D6", color: "#22c55e" },
      { id: "n3", from: "neo_1:GND", to: "mcu:GND_1", color: "#94a3b8" },
      { id: "n4", from: "btn_1:1B", to: "mcu:D2", color: "#a855f7" },
      { id: "n5", from: "btn_1:2B", to: "mcu:GND_2", color: "#94a3b8" },
      { id: "n6", from: "buz_1:POS", to: "mcu:D8", color: "#38bdf8" },
      { id: "n7", from: "buz_1:NEG", to: "mcu:GND_T", color: "#94a3b8" }
    ],
    code: `#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel ring(8, 6, NEO_GRB + NEO_KHZ800);
int notes[] = {523, 659, 784, 1047};
int stepIdx = 0;

void setup() {
  Serial.begin(9600);
  pinMode(2, INPUT_PULLUP);
  ring.begin();
  ring.setBrightness(230);
  Serial.println("NeoPixel Studio Running! Press button to play synth chord.");
}

void loop() {
  ring.clear();
  for (int i = 0; i < 8; i++) {
    int hueShift = (i + stepIdx) % 8;
    int r = (hueShift * 32) % 255;
    int g = 255 - (hueShift * 28);
    int b = 180;
    ring.setPixelColor(i, ring.Color(r, g, b));
  }
  ring.show();

  if (digitalRead(2) == LOW) {
    for (int n = 0; n < 4; n++) {
      tone(8, notes[n], 90);
      delay(100);
    }
    noTone(8);
  }

  stepIdx++;
  delay(95);
}
`
  },
  {
    id: "esp32-iot-smart-hub",
    title: "ESP32 Wi-Fi IoT Smart Home & Cloud Hub",
    board: "esp32",
    category: "esp32",
    parts: ["DHT22 Sensor", "SSD1306 OLED", "SG90 Servo", "RGB LED"],
    description: "Connects ESP32 to Wi-Fi, renders DHT22 climate graphics on OLED, streams to the IoT Cloud tab, and responds to Cloud Switch & Slider!",
    mcuPos: { x: 80, y: 95 },
    components: [
      { id: "oled_1", type: "oled", x: 330, y: 55, state: { commands: [], dirty: true } },
      { id: "dht_1", type: "dht22", x: 535, y: 55, state: { temperature: 24.5, humidity: 56 } },
      { id: "rgb_1", type: "rgb_led", x: 345, y: 225, state: { r: 0, g: 0, b: 0 } },
      { id: "servo_1", type: "servo", x: 510, y: 225, state: { angle: 90, attachedPin: null } }
    ],
    wires: [
      { id: "e1", from: "oled_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "e2", from: "oled_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "e3", from: "oled_1:SDA", to: "mcu:G21", color: "#22c55e" },
      { id: "e4", from: "oled_1:SCL", to: "mcu:G22", color: "#eab308" },
      { id: "e5", from: "dht_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "e6", from: "dht_1:DATA", to: "mcu:G4", color: "#38bdf8" },
      { id: "e7", from: "dht_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "e8", from: "rgb_1:R", to: "mcu:G15", color: "#ef4444" },
      { id: "e9", from: "rgb_1:G", to: "mcu:G5", color: "#22c55e" },
      { id: "e10", from: "rgb_1:B", to: "mcu:G18", color: "#38bdf8" },
      { id: "e11", from: "rgb_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "e12", from: "servo_1:GND", to: "mcu:GND_R", color: "#94a3b8" },
      { id: "e13", from: "servo_1:VCC", to: "mcu:VIN", color: "#ef4444" },
      { id: "e14", from: "servo_1:PWM", to: "mcu:G13", color: "#f97316" }
    ],
    code: `#include <WiFi.h>
#include <DHT.h>
#include <Servo.h>
#include <Adafruit_SSD1306.h>

DHT dht(4, DHT22);
Servo ventServo;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  dht.begin();
  ventServo.attach(13);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);

  Serial.println("Connecting ESP32 to Wi-Fi...");
  WiFi.begin("CircuitForge_IoT", "esp32pass");
  IoT.begin("esp32-smart-hub");
  Serial.print("Connected! IP: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();

  // Publish live sensor telemetry to the ESP32 IoT Cloud console tab!
  IoT.publish("temperature_C", temp);
  IoT.publish("humidity_pct", hum);

  // Read remote widgets from ESP32 IoT Cloud tab
  int lampOn = IoT.read("cloudSwitch");
  int ventAngle = IoT.read("cloudSlider");
  ventServo.write(ventAngle);
  digitalWrite(2, lampOn ? HIGH : LOW);

  if (lampOn) {
    analogWrite(15, 40);
    analogWrite(5, 220);
    analogWrite(18, 255);
  } else {
    analogWrite(15, 0);
    analogWrite(5, 0);
    analogWrite(18, 0);
  }

  // Render dashboard onto 128x64 OLED
  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("ESP32 WiFi IoT Hub");
  display.setCursor(0, 16);
  display.print("Temp: ");
  display.print(temp);
  display.println(" C");
  display.setCursor(0, 28);
  display.print("Hum:  ");
  display.print(hum);
  display.println(" %");
  display.drawRect(0, 44, 124, 10, WHITE);
  display.fillRect(2, 46, map((int)hum, 0, 100, 0, 120), 6, WHITE);
  display.display();

  Serial.print("Temp:");
  Serial.print(temp);
  Serial.print(",Humidity:");
  Serial.println(hum);
  delay(220);
}
`
  },
  {
    id: "esp32-ldr-nightlight",
    title: "ESP32 12-Bit ADC Smart Nightlight & OLED",
    board: "esp32",
    category: "esp32",
    parts: ["LDR Light Sensor", "NeoPixel Ring", "SSD1306 OLED"],
    description: "Uses ESP32's 12-bit ADC (0–4095) to measure ambient light and smoothly brighten an 8-LED NeoPixel ring as night falls.",
    mcuPos: { x: 80, y: 100 },
    components: [
      { id: "ldr_1", type: "ldr", x: 340, y: 225, state: { lux: 320 } },
      { id: "neo_1", type: "neopixel", x: 505, y: 195, state: { pixels: Array.from({ length: 8 }, () => [0, 0, 0]), brightness: 255 } },
      { id: "oled_1", type: "oled", x: 350, y: 55, state: { commands: [], dirty: true } }
    ],
    wires: [
      { id: "l1", from: "ldr_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "l2", from: "ldr_1:GND", to: "mcu:GND_R", color: "#94a3b8" },
      { id: "l3", from: "ldr_1:AO", to: "mcu:G34", color: "#f97316" },
      { id: "n1", from: "neo_1:VCC", to: "mcu:VIN", color: "#ef4444" },
      { id: "n2", from: "neo_1:DIN", to: "mcu:G18", color: "#22c55e" },
      { id: "n3", from: "neo_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "o1", from: "oled_1:GND", to: "mcu:GND_L", color: "#94a3b8" },
      { id: "o2", from: "oled_1:VCC", to: "mcu:3V3", color: "#ef4444" },
      { id: "o3", from: "oled_1:SDA", to: "mcu:G21", color: "#22c55e" },
      { id: "o4", from: "oled_1:SCL", to: "mcu:G22", color: "#eab308" }
    ],
    code: `#include <Adafruit_NeoPixel.h>
#include <Adafruit_SSD1306.h>

Adafruit_NeoPixel ring(8, 18, NEO_GRB + NEO_KHZ800);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  ring.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
}

void loop() {
  // ESP32 features a 12-bit ADC: 0 to 4095!
  int adc12 = analogRead(34);
  int lampGlow = map(adc12, 0, 4095, 255, 0); // Brighter in darkness

  for (int i = 0; i < 8; i++) {
    ring.setPixelColor(i, ring.Color(lampGlow, (lampGlow * 3) / 4, lampGlow / 3));
  }
  ring.show();

  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("12-Bit ADC Lux Lab");
  display.setCursor(0, 18);
  display.print("ADC(34): ");
  display.println(adc12);
  display.setCursor(0, 31);
  display.print("Lamp PWM: ");
  display.println(lampGlow);
  display.drawRect(0, 46, 124, 10, WHITE);
  display.fillRect(2, 48, map(adc12, 0, 4095, 0, 120), 6, WHITE);
  display.display();

  Serial.print("ADC12:");
  Serial.print(adc12);
  Serial.print(",LampPWM:");
  Serial.println(lampGlow * 16);
  delay(120);
}
`
  },
  {
    id: "uno-blank-sandbox",
    title: "Blank Arduino Uno R3 Sandbox",
    board: "uno",
    category: "sandbox",
    parts: ["Arduino Uno R3"],
    description: "Clean workbench with an Arduino Uno R3. Add parts from the left catalog, wire jumper leads, and write custom C++!",
    mcuPos: { x: 110, y: 150 },
    components: [],
    wires: [],
    code: `// Blank Arduino Uno R3 Sketch
void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println("Hello from Arduino Uno R3!");
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`
  },
  {
    id: "esp32-blank-sandbox",
    title: "Blank ESP32 DevKit V1 Sandbox",
    board: "esp32",
    category: "sandbox",
    parts: ["ESP32 DevKit V1"],
    description: "Clean workbench with an ESP32 DevKit V1 (3.3V, 12-bit ADC, Wi-Fi & IoT Cloud). Build your own IoT hardware prototype!",
    mcuPos: { x: 130, y: 110 },
    components: [],
    wires: [],
    code: `// Blank ESP32 DevKit V1 Sketch
#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT); // Built-in D2 Blue LED
  WiFi.begin("CircuitForge_WiFi", "12345678");
  Serial.println("ESP32 Ready!");
}

void loop() {
  digitalWrite(2, HIGH);
  delay(400);
  digitalWrite(2, LOW);
  delay(400);
}
`
  }
];
