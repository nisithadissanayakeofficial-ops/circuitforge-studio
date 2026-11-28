/**
 * Deep Interactive Engineering Curriculum for CircuitForge Learning Centre.
 * Covers Signal Physics, Autonomous Sensor Calibration, OLS Linear Regression Thresholding,
 * PID Control & Critical Gain (Kc / Ziegler-Nichols), Differential Kinematics, and Real-Time Loops.
 */

export const LEARNING_CHAPTERS = [
  {
    id: "ch1-signals-adc-pwm",
    number: 1,
    category: "1. Hardware Foundations",
    title: "ADC Quantization & PWM Power Control",
    subtitle: "How digital microcontrollers measure continuous voltages and synthesize variable power.",
    readTime: "6 min + Interactive Lab",
    linkedProjectId: "uno-led-button-studio",
    linkedLessonId: "lesson-1-pwm",
    widgetType: "adc_pwm",
    sections: [
      {
        heading: "1. Analog-to-Digital Conversion (ADC) & Resolution",
        bodyHtml: `
          <p>Physical sensors (phototransistors, thermistors, potentiometers) produce continuous analog voltages $V_{\\text{in}} \\in [0, V_{\\text{ref}}]$. An <strong>$N$-bit Successive-Approximation ADC</strong> slices that voltage range into $2^N$ discrete integer levels:</p>
          <div class="math-block">
            $$\\text{ADC Code} = \\left\\lfloor \\frac{V_{\\text{in}}}{V_{\\text{ref}}} \\cdot (2^N - 1) \\right\\rfloor, \\qquad \\Delta V_{\\text{step}} = \\frac{V_{\\text{ref}}}{2^N - 1}$$
          </div>
          <ul>
            <li><strong>Arduino Uno R3 (10-bit, $V_{\\text{ref}} = 5.0\\text{ V}$):</strong> $2^{10} - 1 = 1023$ steps $\\implies \\Delta V \\approx 4.89\\text{ mV}$ per count.</li>
            <li><strong>ESP32 DevKit V1 (12-bit, $V_{\\text{ref}} = 3.3\\text{ V}$):</strong> $2^{12} - 1 = 4095$ steps $\\implies \\Delta V \\approx 0.81\\text{ mV}$ per count (<strong>6× finer voltage resolution</strong>, ideal for subtle IR reflectance gradients!).</li>
          </ul>
        `
      },
      {
        heading: "2. Pulse-Width Modulation (PWM) & Effective Motor/LED Voltage",
        bodyHtml: `
          <p>GPIO pins cannot output true analog voltages (except ESP32's DAC pins). Instead, PWM switches between $0\\text{ V}$ and $V_{\\text{CC}}$ at a fixed carrier frequency $f_{\\text{PWM}}$ ($490\\text{ Hz}–5\\text{ kHz}$). Because DC motor coils and human eyes act as low-pass filters, they respond to the time-averaged <strong>Duty Cycle $D$</strong>:</p>
          <div class="math-block">
            $$D = \\frac{t_{\\text{on}}}{T_{\\text{period}}} = \\frac{\\text{PWM}_{8\\text{-bit}}}{255}, \\qquad V_{\\text{eff}} = D \\cdot V_{\\text{supply}}$$
          </div>
          <p>Use the interactive signal workbench below to compare 10-bit vs. 12-bit quantization and observe how PWM duty cycle shapes average power.</p>
        `
      }
    ],
    codeTitle: "Deterministic ADC Scaling & PWM Mapping (Uno & ESP32)",
    codeSnippet: `// Works cleanly on both 10-bit Uno (1023) and 12-bit ESP32 (4095)
const int SENSOR_PIN = A0;
const int PWM_PIN = 9;
const float ADC_MAX = 1023.0; // Use 4095.0 on ESP32

void setup() {
  Serial.begin(115200);
  pinMode(PWM_PIN, OUTPUT);
}

void loop() {
  int raw = analogRead(SENSOR_PIN);
  float normalized = raw / ADC_MAX;          // 0.000 .. 1.000
  int duty = (int)(normalized * 255.0 + 0.5); // 8-bit PWM duty
  analogWrite(PWM_PIN, duty);
  delay(20);
}`,
    quiz: {
      question: "An ESP32 (3.3V reference, 12-bit ADC) reads an IR sensor voltage of 1.65V. What integer does analogRead() return, and what would happen if your code divided by 1023 instead of 4095?",
      options: [
        "Returns ~2048; dividing by 1023 would overestimate normalized reflectance at 2.0 (200%) and saturate control math.",
        "Returns ~512; dividing by 1023 gives the exact 50% reading.",
        "Returns ~4095; ESP32 saturates above 1.5V.",
        "Returns ~1650; ADC always returns millivolts directly."
      ],
      correctIndex: 0,
      explanation: "At half of 3.3V (1.65V), a 12-bit ADC outputs 0.5 × 4095 ≈ 2048. Dividing 2048 by 1023 yields 2.0 instead of 0.5 — a classic bug when porting Arduino Uno line-follower code to ESP32!"
    }
  },

  {
    id: "ch2-auto-calibration",
    number: 2,
    category: "2. Sensor Calibration",
    title: "Automatic Sensor Calibration & Centroid Localization",
    subtitle: "Eliminate sensor-to-sensor variation, height tilt, and lighting drift with autonomous spin-sweep normalization.",
    readTime: "10 min + Interactive Calibration Lab",
    linkedProjectId: "uno-auto-calibration-pid",
    linkedLessonId: "lesson-7-pid-realworld",
    widgetType: "auto_calibration",
    sections: [
      {
        heading: "1. Why Hardcoded Thresholds Fail on Real Robots",
        bodyHtml: `
          <p>In a 5-channel infrared reflectance bar (<code>TCRT5000</code> / <code>QTR-5A</code>), no two emitter-phototransistor pairs are identical:</p>
          <ul>
            <li><strong>Manufacturing tolerance:</strong> LED radiant intensity and phototransistor $\\beta$ gain vary by $\\pm 25\\%$ across channels.</li>
            <li><strong>Mechanical chassis tilt:</strong> A $1.5\\text{ mm}$ height difference from left to right shifts raw IR bounce intensity by $20–35\\%$ ($I \\propto 1/d^2$).</li>
            <li><strong>Surface &amp; lighting shifts:</strong> Classroom fluorescent light vs. window sunlight shifts both the white-floor baseline and black-tape peak.</li>
          </ul>
          <p>If Channel 1 reads $[140..760]$ and Channel 5 reads $[260..940]$, a single hardcoded threshold like <code>500</code> triggers early on one side and late on the other — biasing the robot into a permanent curve!</p>
        `
      },
      {
        heading: "2. Autonomous Spin-Sweep Min/Max Calibration",
        bodyHtml: `
          <p>Professional line followers never hardcode raw ADC limits. Instead, during the first $1.5–2.5\\text{ seconds}$ of <code>setup()</code>, the robot spins in place across the tape while updating per-sensor <code>sMin[i]</code> (brightest floor) and <code>sMax[i]</code> (darkest tape center). Every subsequent loop maps each sensor onto a uniform $[0, 1000]$ scale:</p>
          <div class="math-block">
            $$x_{\\text{cal},i} = \\text{clamp}\\!\\left(1000 \\cdot \\frac{x_{\\text{raw},i} - x_{\\min,i}}{\\max(1,\\; x_{\\max,i} - x_{\\min,i})},\\; 0,\\; 1000\\right)$$
          </div>
        `
      },
      {
        heading: "3. Continuous Sub-Sensor Position via Weighted Centroid",
        bodyHtml: `
          <p>Once all 5 channels speak the same $[0, 1000]$ language, we compute continuous line position using a <strong>center-of-mass (weighted average)</strong> across sensor positions $w = [-2000, -1000, 0, +1000, +2000]$:</p>
          <div class="math-block">
            $$P = \\frac{\\sum_{i=0}^{4} w_i \\cdot x_{\\text{cal},i}}{\\sum_{i=0}^{4} x_{\\text{cal},i}} \\in [-2000, +2000]$$
          </div>
          <p>Instead of jerky 5-step digital jumps, $P$ interpolates smoothly to sub-millimeter precision as the tape straddles two adjacent sensors! Try sweeping the sensor array in the interactive simulator below.</p>
        `
      }
    ],
    codeTitle: "Autonomous Spin-Sweep Calibration Routine (Arduino / ESP32 C++)",
    codeSnippet: `const int PINS[5] = {A0, A1, A2, A3, A4};
int sMin[5] = {1023, 1023, 1023, 1023, 1023};
int sMax[5] = {0, 0, 0, 0, 0};

void autoCalibrateSweep() {
  unsigned long start = millis();
  while (millis() - start < 1600) {
    // Pivot left for 400ms, right for 800ms, left for 400ms to cross the line
    unsigned long t = millis() - start;
    if (t < 400 || t > 1200) driveMotors(-130, 130);
    else                     driveMotors(130, -130);

    for (int i = 0; i < 5; i++) {
      int v = analogRead(PINS[i]);
      if (v < sMin[i]) sMin[i] = v;
      if (v > sMax[i]) sMax[i] = v;
    }
    delay(10);
  }
  driveMotors(0, 0);
}

int readCalibrated(int i) {
  int span = max(20, sMax[i] - sMin[i]);
  long norm = (long)(analogRead(PINS[i]) - sMin[i]) * 1000L / span;
  return constrain((int)norm, 0, 1000);
}`,
    quiz: {
      question: "During spin-sweep calibration, Sensor 2 records sMin = 120 (white mat) and sMax = 820 (black tape). During racing, analogRead(A1) returns 470. What is readCalibrated(1)?",
      options: [
        "500 (exactly 50.0% between white floor and black line)",
        "470 (unchanged raw value)",
        "573 (470 / 820 × 1000, ignoring sMin offset)",
        "350 (470 − 120, without span normalization)"
      ],
      correctIndex: 0,
      explanation: "(470 − 120) / (820 − 120) × 1000 = 350 / 700 × 1000 = 500. Subtracting sMin removes baseline ambient offset, and dividing by (sMax − sMin) normalizes channel gain!"
    }
  },

  {
    id: "ch3-linear-regression",
    number: 3,
    category: "3. Statistical Machine Learning on MCUs",
    title: "Linear Regression (OLS) for Dynamic Sensor Thresholds",
    subtitle: "Derive Ordinary Least Squares from first principles and fit adaptive thresholds in 2KB of RAM.",
    readTime: "12 min + Interactive Regression Lab",
    linkedProjectId: "uno-auto-calibration-pid",
    linkedLessonId: "lesson-7-pid-realworld",
    widgetType: "linear_regression",
    sections: [
      {
        heading: "1. Problem: Threshold Drift Under Changing Ambient Illumination",
        bodyHtml: `
          <p>Suppose your robot drives from a shaded corridor into a bright sunbeam near a window. Even after initial startup calibration, ambient infrared light $x$ (measured by outer floor sensors or an ambient LDR) shifts the raw reflectance of <em>both</em> the white floor $R_{\\text{white}}(x)$ and the black tape $R_{\\text{black}}(x)$!</p>
          <p>A single static threshold $T_0$ eventually crosses $R_{\\text{white}}(x)$ or $R_{\\text{black}}(x)$, causing false line detections or total line loss. However, if we sample pairs $(x_k, y_k)$ — where $x_k$ is the instantaneous background reference reading and $y_k = \\frac{1}{2}(R_{\\text{white},k} + R_{\\text{black},k})$ is the optimal midpoint threshold — their relationship is strongly linear:</p>
          <div class="math-block">
            $$\\hat{T}(x) = m \\cdot x + b$$
          </div>
        `
      },
      {
        heading: "2. Deriving Ordinary Least Squares (OLS) Slope & Intercept",
        bodyHtml: `
          <p>Given $n$ calibration observations $(x_1, y_1), \\dots, (x_n, y_n)$, we want parameters $(m, b)$ that minimize the <strong>Sum of Squared Residuals (SSR)</strong>:</p>
          <div class="math-block">
            $$J(m, b) = \\sum_{k=1}^{n} \\big(y_k - (m x_k + b)\\big)^2$$
          </div>
          <p>Setting partial derivatives $\\frac{\\partial J}{\\partial b} = 0$ and $\\frac{\\partial J}{\\partial m} = 0$ yields the exact closed-form normal equations:</p>
          <div class="math-block">
            $$m = \\frac{n\\sum x_k y_k - \\left(\\sum x_k\\right)\\left(\\sum y_k\\right)}{n\\sum x_k^2 - \\left(\\sum x_k\\right)^2}, \\qquad b = \\frac{\\sum y_k - m\\sum x_k}{n}$$
          </div>
          <p>Notice why the expanded summation form above is <strong>gold for microcontrollers</strong>: you do <em>not</em> need to store arrays of $x_k$ and $y_k$ in RAM! Just 5 running accumulators (<code>n</code>, <code>sumX</code>, <code>sumY</code>, <code>sumXY</code>, <code>sumX2</code> — only 20 bytes of RAM!) fit an arbitrarily large calibration dataset in $O(1)$ memory!</p>
        `
      },
      {
        heading: "3. Evaluating Model Quality with $R^2$ (Coefficient of Determination)",
        bodyHtml: `
          <div class="math-block">
            $$R^2 = 1 - \\frac{\\sum (y_k - \\hat{y}_k)^2}{\\sum (y_k - \\bar{y})^2} \\in [0, 1]$$
          </div>
          <p>An $R^2 > 0.92$ confirms your linear threshold model explains over $92\\%$ of lighting variance. Click on the plot below to add/drag noisy sensor samples and compare a <strong>Static Threshold</strong> against the live <strong>OLS Regression Line</strong>!</p>
        `
      }
    ],
    codeTitle: "O(1)-Memory Streaming OLS Linear Regression in Arduino C++",
    codeSnippet: `// Streaming Ordinary Least Squares (uses only 20 bytes of RAM!)
int regN = 0;
float sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
float regSlope = 0.0, regIntercept = 500.0;

void addCalibrationSample(float ambientRef, float idealThreshold) {
  regN++;
  sumX  += ambientRef;
  sumY  += idealThreshold;
  sumXY += ambientRef * idealThreshold;
  sumX2 += ambientRef * ambientRef;

  float denom = regN * sumX2 - sumX * sumX;
  if (regN >= 2 && abs(denom) > 0.001) {
    regSlope = (regN * sumXY - sumX * sumY) / denom;
    regIntercept = (sumY - regSlope * sumX) / regN;
  }
}

float predictDynamicThreshold(float currentAmbient) {
  return regSlope * currentAmbient + regIntercept;
}`,
    quiz: {
      question: "Why do we use the running-sum formula m = (n·Σxy − Σx·Σy) / (n·Σx² − (Σx)²) on an Arduino Uno instead of storing all calibration samples in float arrays?",
      options: [
        "It computes the exact same OLS slope & intercept in O(1) RAM (just 5 floats) without risking 2KB SRAM overflow.",
        "It ignores outliers automatically without math.",
        "Arduino C++ does not support arrays of floats.",
        "It forces the intercept b to always equal zero."
      ],
      correctIndex: 0,
      explanation: "An Arduino Uno ATmega328P has only 2,048 bytes of SRAM total! Accumulating n, sumX, sumY, sumXY, and sumX2 takes just 20 bytes regardless of whether you collect 10 or 10,000 sensor samples."
    }
  },

  {
    id: "ch4-pid-kc-tuning",
    number: 4,
    category: "4. Control Systems Engineering",
    title: "PID Control, Critical Gain (Kc) & Ziegler–Nichols Tuning",
    subtitle: "Master Kp, Ki, Kd dynamics, experimentally find Critical Gain Kc & Ultimate Period Pc, and eliminate oscillation.",
    readTime: "15 min + Interactive PID & Kc Oscillator Lab",
    linkedProjectId: "uno-pid-line-follower",
    linkedLessonId: "lesson-7-pid-realworld",
    widgetType: "pid_kc_tuner",
    sections: [
      {
        heading: "1. Anatomy of the Three-Term PID Controller",
        bodyHtml: `
          <p>Let $e(t) = r(t) - y(t)$ be the cross-track error between desired line center ($0\\text{ mm}$) and measured position. The PID control law blends <strong>present error</strong>, <strong>accumulated past error</strong>, and <strong>predicted future trend</strong>:</p>
          <div class="math-block">
            $$u(t) = \\underbrace{K_p\\, e(t)}_{\\text{Proportional Spring}} + \\underbrace{K_i \\int_0^t e(\\tau)\\,d\\tau}_{\\text{Integral Bias Canceler}} + \\underbrace{K_d \\frac{de(t)}{dt}}_{\\text{Derivative Shock Absorber}}$$
          </div>
          <ul>
            <li><strong>$K_p$ (Proportional):</strong> Acts like a mechanical spring pulling the robot back toward the line. Too low $\\implies$ sluggish wide turns; too high $\\implies$ violent overshoot and oscillation!</li>
            <li><strong>$K_d$ (Derivative):</strong> Opposes rapid rate-of-change $\\dot{e}(t)$ — acts like viscous damping braking the steering <em>as the robot approaches center</em>, preventing overshoot on slippery floors!</li>
            <li><strong>$K_i$ (Integral):</strong> Integrates persistent steady-state offset (e.g., when Left Motor is $10\\%$ weaker than Right Motor). Always clamp the integral (<strong>Anti-Windup</strong>) so it never saturates!</li>
          </ul>
        `
      },
      {
        heading: "2. Finding Critical Gain ($K_c$) & Ultimate Period ($P_c$) Experimentally",
        bodyHtml: `
          <p>Guessing $K_p, K_i, K_d$ blindly is frustrating. In 1942, <strong>John Ziegler and Nathaniel Nichols</strong> introduced the systematic <strong>Closed-Loop Ultimate Sensitivity ($K_c$) Method</strong>:</p>
          <ol>
            <li><strong>Disable I and D:</strong> Set $K_i = 0$ and $K_d = 0$ so only proportional gain $K_p$ is active.</li>
            <li><strong>Increase $K_p$ to Marginal Stability:</strong> Start with small $K_p$ and increase until the robot exhibits <strong>steady, constant-amplitude sinusoidal oscillations</strong> around the line (neither dying out nor growing unbounded). Record this exact gain as the <strong>Critical Gain $K_c$</strong> (also written $K_u$).</li>
            <li><strong>Measure Critical Period $P_c$ ($T_u$):</strong> Measure the time in seconds between two consecutive oscillation peaks on the Serial Plotter.</li>
            <li><strong>Compute Optimal Gains from $(K_c, P_c)$:</strong></li>
          </ol>
          <table class="learn-table">
            <thead>
              <tr><th>Tuning Rule</th><th>$K_p$</th><th>$K_i$ ($\\text{s}^{-1}$)</th><th>$K_d$ ($\\text{s}$)</th><th>Behavior Profile</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>P-Only</strong></td><td>$0.50\\,K_c$</td><td>$0$</td><td>$0$</td><td>Fast, nonzero steady-state error</td></tr>
              <tr><td><strong>PI Control</strong></td><td>$0.45\\,K_c$</td><td>$0.54\\,K_c / P_c$</td><td>$0$</td><td>Zero offset, poor high-speed damping</td></tr>
              <tr><td><strong>Classic Z–N PID</strong></td><td>$0.60\\,K_c$</td><td>$1.20\\,K_c / P_c$</td><td>$0.075\\,K_c P_c$</td><td>Aggressive disturbance rejection (~15% overshoot)</td></tr>
              <tr><td><strong>No-Overshoot / Smooth Robot</strong></td><td>$0.33\\,K_c$</td><td>$0.66\\,K_c / P_c$</td><td>$0.11\\,K_c P_c$</td><td>Crisp cornering without fishtailing!</td></tr>
            </tbody>
          </table>
          <p>Use the interactive <strong>Closed-Loop Plant &amp; $K_c$ Finder</strong> below: set $K_i=0, K_d=0$, sweep $K_p$ until you hit the exact Critical Gain $K_c$, and click a Ziegler–Nichols rule to watch the oscillation vanish!</p>
        `
      }
    ],
    codeTitle: "Fixed-Timestep Discrete PID with Anti-Windup & Derivative Filtering",
    codeSnippet: `// Production PID Controller (runs on exact dt seconds)
float Kp = 95.0, Ki = 0.4, Kd = 48.0;
float prevError = 0.0, integral = 0.0, dFiltered = 0.0;
unsigned long prevUs = 0;

float computePID(float error) {
  unsigned long nowUs = micros();
  float dt = (prevUs == 0) ? 0.02f : (nowUs - prevUs) * 1e-6f;
  prevUs = nowUs;
  dt = constrain(dt, 0.002f, 0.1f);

  // Integral with Anti-Windup Clamping
  integral = constrain(integral + error * dt, -35.0f, 35.0f);

  // Low-pass filtered Derivative (prevents high-frequency IR noise spikes!)
  float rawDeriv = (error - prevError) / dt;
  dFiltered = 0.7f * dFiltered + 0.3f * rawDeriv;
  prevError = error;

  return Kp * error + Ki * integral + Kd * dFiltered;
}`,
    quiz: {
      question: "While tuning your line follower with Ki = 0 and Kd = 0, you find it oscillates steadily with constant amplitude at Kp = 150, completing one full weave every Pc = 0.40 seconds. Using the Smooth / No-Overshoot Robotics rule (Kp = 0.33·Kc, Kd = 0.11·Kc·Pc), what Kp and Kd should you start with?",
      options: [
        "Kp ≈ 49.5 and Kd ≈ 6.6",
        "Kp = 150 and Kd = 0",
        "Kp = 300 and Kd = 60",
        "Kp = 75 and Kd = 375"
      ],
      correctIndex: 0,
      explanation: "With Kc = 150 and Pc = 0.40s: Kp = 0.33 × 150 = 49.5, and Kd = 0.11 × 150 × 0.40 = 6.6 (note: if your loop multiplies Kd by per-tick Δerror instead of Δerror/dt, scale Kd by 1/dt = 6.6 / 0.02 ≈ 330!)."
    }
  },

  {
    id: "ch5-kinematics-fusion",
    number: 5,
    category: "5. Mobile Robotics Kinematics",
    title: "Differential Drive Kinematics, Encoders & IMU Fusion",
    subtitle: "Translate wheel velocities into chassis trajectories, turn radii, slope compensation, and obstacle arcs.",
    readTime: "9 min + Kinematics Visualizer",
    linkedProjectId: "esp32-iot-telemetry-rover",
    linkedLessonId: "lesson-6-hbridge-dodge",
    widgetType: "diff_kinematics",
    sections: [
      {
        heading: "1. Forward & Inverse Differential-Drive Equations",
        bodyHtml: `
          <p>A differential-drive robot has two independent drive wheels separated by track width (wheelbase) $L$, rolling with linear ground speeds $v_L$ and $v_R$:</p>
          <div class="math-block">
            $$v = \\frac{v_R + v_L}{2}, \\qquad \\omega = \\frac{v_R - v_L}{L}, \\qquad R_{\\text{ICC}} = \\frac{L}{2}\\cdot\\frac{v_R + v_L}{v_R - v_L}$$
          </div>
          <ul>
            <li>$v_L = v_R$: $R_{\\text{ICC}} \\to \\infty$ (pure straight-line translation).</li>
            <li>$v_L = -v_R$: $R_{\\text{ICC}} = 0$ (zero-radius spin in place around axle midpoint!).</li>
            <li>One wheel stopped ($v_L = 0$): pivots around the stationary wheel ($R_{\\text{ICC}} = L/2$).</li>
          </ul>
        `
      },
      {
        heading: "2. Slope Feedforward with MPU6050 Pitch & Deadzone Compensation",
        bodyHtml: `
          <p>Cheap brushed DC gearmotors exhibit a <strong>static friction deadzone</strong>: below ~<code>PWM 45/255</code>, cogging torque prevents the shaft from turning at all! Adding a deadzone offset ensures crisp micro-steering corrections. Furthermore, reading <code>mpu.getPitch()</code> adds <strong>gravity feedforward</strong> ($u_{\\text{slope}} = K_{\\text{slope}} \\sin\\theta$) before the robot slows down on a ramp!</p>
        `
      }
    ],
    codeTitle: "Deadzone-Compensated H-Bridge Driver + IMU Slope Feedforward",
    codeSnippet: `int applyMotorDeadzone(int cmd, int minStartPWM) {
  if (abs(cmd) < 4) return 0; // True stop window
  int sign = (cmd > 0) ? 1 : -1;
  int mag = map(abs(cmd), 4, 255, minStartPWM, 255);
  return sign * constrain(mag, 0, 255);
}

// Combine base cruise + IMU pitch feedforward + PID steering turn
int basePWM = 155 + (int)(mpu.getPitch() * 5.5);
int leftOut  = applyMotorDeadzone(basePWM + turn, 42);
int rightOut = applyMotorDeadzone(basePWM - turn, 42);`,
    quiz: {
      question: "A robot has wheelbase L = 14 cm. If the left wheel moves forward at +20 cm/s and the right wheel reverses at −20 cm/s, what are its forward speed v and turn radius R?",
      options: [
        "v = 0 cm/s and R = 0 cm (pure in-place rotation around the axle center)",
        "v = 20 cm/s and R = 14 cm",
        "v = 40 cm/s and R = 7 cm",
        "v = 0 cm/s and R = ∞"
      ],
      correctIndex: 0,
      explanation: "v = (20 + (−20)) / 2 = 0 cm/s, and R = (L/2)·(0 / −40) = 0 cm. Equal and opposite wheel speeds spin the robot cleanly around its center point — ideal for spin-sweep sensor calibration!"
    }
  },

  {
    id: "ch6-realtime-esp32",
    number: 6,
    category: "6. Real-Time Firmware & IoT",
    title: "Deterministic Control Loops (Δt Jitter) & ESP32 Telemetry",
    subtitle: "Why delay() ruins derivative control, and how to schedule multi-rate PID + OLED + Wi-Fi tasks cleanly.",
    readTime: "8 min + Loop Timing Lab",
    linkedProjectId: "esp32-iot-smart-hub",
    linkedLessonId: "lesson-5-esp32-iot",
    widgetType: "loop_jitter",
    sections: [
      {
        heading: "1. Why Blocking delay() Breaks Derivative & Integral Math",
        bodyHtml: `
          <p>In discrete PID control, the derivative approximation $\\frac{e_k - e_{k-1}}{\\Delta t}$ assumes a known, predictable sample interval $\\Delta t$. If one loop iteration calls a slow <code>display.display()</code> ($18\\text{ ms}$) or <code>pulseIn()</code> ($15\\text{ ms}$) on top of <code>delay(20)</code>, actual $\\Delta t$ jumps erratically between $20\\text{ ms}$ and $53\\text{ ms}$ — injecting massive artificial spikes into your $K_d$ term!</p>
        `
      },
      {
        heading: "2. Multi-Rate Non-Blocking Scheduler Pattern",
        bodyHtml: `
          <p>Decouple fast control loops from slow human/telemetry tasks using independent <code>millis()</code> / <code>micros()</code> timers:</p>
          <ul>
            <li><strong>Fast Task ($100\\text{ Hz} = 10\\text{ ms}$):</strong> Read IR sensors, update PID, write H-Bridge PWM.</li>
            <li><strong>Medium Task ($15\\text{ Hz} = 66\\text{ ms}$):</strong> Trigger ultrasonic distance ping.</li>
            <li><strong>Slow Task ($4\\text{ Hz} = 250\\text{ ms}$):</strong> Refresh OLED screen &amp; publish ESP32 Wi-Fi telemetry!</li>
          </ul>
        `
      }
    ],
    codeTitle: "Multi-Rate Non-Blocking Firmware Architecture (100Hz PID + 4Hz Telemetry)",
    codeSnippet: `unsigned long lastControlMs = 0;
unsigned long lastTelemetryMs = 0;

void loop() {
  unsigned long now = millis();

  // 1. Deterministic 100 Hz (10 ms) High-Priority PID Control Loop
  if (now - lastControlMs >= 10) {
    lastControlMs += 10;
    runFastPidStep();
  }

  // 2. Low-Priority 4 Hz (250 ms) Display & ESP32 Cloud Sync
  if (now - lastTelemetryMs >= 250) {
    lastTelemetryMs = now;
    IoT.publish("cross_track_err", currentError);
  }
}`,
    quiz: {
      question: "Why should OLED rendering and Wi-Fi telemetry run in a slower 4 Hz millis() timer block rather than inside every pass of a PID motor loop?",
      options: [
        "I2C screen transfers and Wi-Fi packets take tens of milliseconds, which would starve the PID loop and cause the robot to miss sharp corners at speed.",
        "OLED screens burn out if updated faster than 5 Hz.",
        "analogRead() stops working whenever WiFi.begin() is active on all pins.",
        "C++ only allows one if-statement inside void loop()."
      ],
      correctIndex: 0,
      explanation: "At 50 cm/s, a 40 ms OLED/Wi-Fi stall means the robot travels 2.0 cm completely blind! Running PID at a crisp 50–100 Hz while throttling telemetry to 4 Hz keeps steering razor-sharp."
    }
  }
];
