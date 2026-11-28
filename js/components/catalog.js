/**
 * Interactive Hardware Component Definitions, Pinouts, Default States & Encyclopedia Guides.
 */

export const COMPONENT_CATALOG = [
  {
    type: "led",
    name: "LED (5mm)",
    category: "Displays & Light",
    icon: "💡",
    shortDesc: "Dimmable indicator LED (Red/Green/Blue/Yellow/White)",
    width: 68,
    height: 86,
    pins: [
      { id: "A", label: "Anode (+)", type: "pwm", x: 24, y: 78 },
      { id: "C", label: "Cathode (−/GND)", type: "gnd", x: 44, y: 78 }
    ],
    defaultState: () => ({ color: "red", brightness: 0, noResistorWarn: false }),
    guide: {
      howItWorks: "A Light-Emitting Diode (LED) conducts current in one direction from Anode (+) to Cathode (−). Brightness scales with average current — microcontrollers dim LEDs rapidly pulsing them via PWM (`analogWrite` or `ledcWrite`).",
      wiringUno: "Anode (+) → 220Ω Resistor → Digital/PWM Pin (e.g. D9 or D13). Cathode (−) → GND.",
      wiringEsp32: "Anode (+) → 220Ω Resistor → GPIO (e.g. D4 or D15). Cathode (−) → GND.",
      snippet: `pinMode(9, OUTPUT);\nanalogWrite(9, 180); // 0..255 PWM brightness`
    }
  },
  {
    type: "rgb_led",
    name: "RGB LED",
    category: "Displays & Light",
    icon: "🌈",
    shortDesc: "Common-cathode full-color mixing LED",
    width: 88,
    height: 92,
    pins: [
      { id: "R", label: "Red (+)", type: "pwm", x: 16, y: 82 },
      { id: "GND", label: "Common GND (−)", type: "gnd", x: 35, y: 82 },
      { id: "G", label: "Green (+)", type: "pwm", x: 53, y: 82 },
      { id: "B", label: "Blue (+)", type: "pwm", x: 72, y: 82 }
    ],
    defaultState: () => ({ r: 0, g: 0, b: 0 }),
    guide: {
      howItWorks: "Packages Red, Green, and Blue LED dies inside one diffused lens. Driving each channel with 8-bit PWM (0–255) mixes up to 16.7 million colors.",
      wiringUno: "R → ~9, GND → GND, G → ~10, B → ~11 (ideally via 220Ω resistors).",
      wiringEsp32: "R → D15, GND → GND, G → D4, B → D5.",
      snippet: `analogWrite(9, 255);  // Red\nanalogWrite(10, 80);  // Green\nanalogWrite(11, 220); // Blue`
    }
  },
  {
    type: "neopixel",
    name: "NeoPixel Ring (8-LED)",
    category: "Displays & Light",
    icon: "🔆",
    shortDesc: "WS2812B addressable RGB LED ring",
    width: 126,
    height: 138,
    pins: [
      { id: "VCC", label: "VCC (5V/3.3V)", type: "power", x: 34, y: 128 },
      { id: "DIN", label: "Data In (DIN)", type: "pwm", x: 63, y: 128 },
      { id: "GND", label: "GND", type: "gnd", x: 92, y: 128 }
    ],
    defaultState: () => ({
      pixels: Array.from({ length: 8 }, () => [0, 0, 0]),
      brightness: 255
    }),
    guide: {
      howItWorks: "Each WS2812B pixel has a tiny built-in driver IC receiving 24-bit GRB color packets over a single timing-critical wire (`DIN`), cascading data to the next pixel.",
      wiringUno: "VCC → 5V, DIN → D6, GND → GND.",
      wiringEsp32: "VCC → VIN 5V (or 3V3), DIN → D18, GND → GND.",
      snippet: `#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel ring(8, 6, NEO_GRB + NEO_KHZ800);\n// In loop:\nring.setPixelColor(0, ring.Color(0, 220, 255));\nring.show();`
    }
  },
  {
    type: "lcd1602",
    name: "16x2 Character LCD (I2C)",
    category: "Displays & Light",
    icon: "📟",
    shortDesc: "2-row × 16-column backlit I2C display (0x27)",
    width: 218,
    height: 106,
    pins: [
      { id: "GND", label: "GND", type: "gnd", x: 14, y: 28 },
      { id: "VCC", label: "VCC (5V)", type: "power", x: 14, y: 46 },
      { id: "SDA", label: "SDA (I2C Data)", type: "i2c", x: 14, y: 64 },
      { id: "SCL", label: "SCL (I2C Clock)", type: "i2c", x: 14, y: 82 }
    ],
    defaultState: () => ({
      lines: ["                ", "                "],
      cursorCol: 0,
      cursorRow: 0,
      backlight: false
    }),
    guide: {
      howItWorks: "Pairs an HD44780 16×2 character matrix with a PCF8574 I2C backpack at address `0x27`, reducing 16 parallel wires down to just 2 I2C signal wires (`SDA` and `SCL`).",
      wiringUno: "GND → GND, VCC → 5V, SDA → A4, SCL → A5.",
      wiringEsp32: "GND → GND, VCC → VIN 5V, SDA → D21, SCL → D22.",
      snippet: `#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\n// In setup:\nlcd.init();\nlcd.backlight();\nlcd.setCursor(0, 0);\nlcd.print("Hello World!");`
    }
  },
  {
    type: "oled",
    name: "SSD1306 OLED (128x64)",
    category: "Displays & Light",
    icon: "🖥️",
    shortDesc: "Crisp graphical pixel I2C OLED screen",
    width: 164,
    height: 120,
    pins: [
      { id: "GND", label: "GND", type: "gnd", x: 46, y: 14 },
      { id: "VCC", label: "VCC (3.3V/5V)", type: "power", x: 68, y: 14 },
      { id: "SCL", label: "SCL (I2C Clock)", type: "i2c", x: 94, y: 14 },
      { id: "SDA", label: "SDA (I2C Data)", type: "i2c", x: 116, y: 14 }
    ],
    defaultState: () => ({ commands: [], dirty: true }),
    guide: {
      howItWorks: "Self-emissive 128×64 organic LED pixel array driven over I2C (`0x3C`). Draw text, bars, circles, and lines into a RAM buffer, then push them with `display.display()`.",
      wiringUno: "GND → GND, VCC → 5V, SCL → A5, SDA → A4.",
      wiringEsp32: "GND → GND, VCC → 3V3, SCL → D22, SDA → D21.",
      snippet: `#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 display(128, 64, &Wire, -1);\ndisplay.clearDisplay();\ndisplay.setCursor(0, 0);\ndisplay.println("ESP32 Ready");\ndisplay.display();`
    }
  },
  {
    type: "ultrasonic",
    name: "HC-SR04 Ultrasonic",
    category: "Sensors",
    icon: "📡",
    shortDesc: "Non-contact acoustic distance sensor (2–400 cm)",
    width: 148,
    height: 112,
    pins: [
      { id: "VCC", label: "VCC (5V)", type: "power", x: 42, y: 102 },
      { id: "TRIG", label: "TRIG (Trigger)", type: "pwm", x: 64, y: 102 },
      { id: "ECHO", label: "ECHO (Pulse Out)", type: "pwm", x: 86, y: 102 },
      { id: "GND", label: "GND", type: "gnd", x: 108, y: 102 }
    ],
    defaultState: () => ({ distanceCm: 48, pingUntil: 0 }),
    guide: {
      howItWorks: "Sending a 10µs HIGH pulse to `TRIG` emits an 8-cycle 40 kHz ultrasonic burst. `ECHO` stays HIGH until the sound wave bounces back: `distance_cm = pulse_us / 58.0`.",
      wiringUno: "VCC → 5V, TRIG → D9, ECHO → D10, GND → GND.",
      wiringEsp32: "VCC → VIN 5V, TRIG → D5, ECHO → D18, GND → GND.",
      snippet: `digitalWrite(trigPin, LOW);\ndelayMicroseconds(2);\ndigitalWrite(trigPin, HIGH);\ndelayMicroseconds(10);\ndigitalWrite(trigPin, LOW);\nlong dur = pulseIn(echoPin, HIGH);\nfloat cm = dur / 58.0;`
    }
  },
  {
    type: "dht22",
    name: "DHT22 Temp & Humidity",
    category: "Sensors",
    icon: "🌡️",
    shortDesc: "Digital temperature (−40–80°C) & humidity sensor",
    width: 128,
    height: 136,
    pins: [
      { id: "VCC", label: "VCC (3.3V–5V)", type: "power", x: 34, y: 126 },
      { id: "DATA", label: "SDA / DATA", type: "pwm", x: 64, y: 126 },
      { id: "GND", label: "GND", type: "gnd", x: 94, y: 126 }
    ],
    defaultState: () => ({ temperature: 24.5, humidity: 56 }),
    guide: {
      howItWorks: "Combines a capacitive humidity element and NTC thermistor with an internal ADC, sending calibrated digital frames over a single wire.",
      wiringUno: "VCC → 5V, DATA → D4, GND → GND.",
      wiringEsp32: "VCC → 3V3, DATA → D4, GND → GND.",
      snippet: `#include <DHT.h>\nDHT dht(4, DHT22);\nfloat t = dht.readTemperature();\nfloat h = dht.readHumidity();`
    }
  },
  {
    type: "ldr",
    name: "LDR Light Sensor",
    category: "Sensors",
    icon: "☀️",
    shortDesc: "Photoresistor module with Analog & Digital out",
    width: 122,
    height: 116,
    pins: [
      { id: "VCC", label: "VCC", type: "power", x: 26, y: 106 },
      { id: "GND", label: "GND", type: "gnd", x: 50, y: 106 },
      { id: "DO", label: "DO (Threshold)", type: "pwm", x: 74, y: 106 },
      { id: "AO", label: "AO (Analog Lux)", type: "adc", x: 98, y: 106 }
    ],
    defaultState: () => ({ lux: 620 }),
    guide: {
      howItWorks: "A Cadmium-Sulfide (CdS) cell whose resistance drops dramatically as light increases. Paired in a voltage divider, `AO` outputs an analog voltage read via `analogRead()`.",
      wiringUno: "VCC → 5V, GND → GND, AO → A0 (0–1023).",
      wiringEsp32: "VCC → 3V3, GND → GND, AO → D34 (0–4095).",
      snippet: `int rawLight = analogRead(A0);\nSerial.println(rawLight);`
    }
  },
  {
    type: "l298n",
    name: "L298N Dual H-Bridge",
    category: "Robotics & Motion",
    icon: "⚡",
    shortDesc: "Dual DC motor driver (ENA/IN1-IN4/ENB + OUT1-OUT4)",
    width: 176,
    height: 146,
    pins: [
      // Left Motor Output Screw Terminals
      { id: "OUT1", label: "OUT1 (Motor A +)", type: "pwm", x: 14, y: 42 },
      { id: "OUT2", label: "OUT2 (Motor A −)", type: "pwm", x: 14, y: 72 },
      // Right Motor Output Screw Terminals
      { id: "OUT3", label: "OUT3 (Motor B +)", type: "pwm", x: 162, y: 42 },
      { id: "OUT4", label: "OUT4 (Motor B −)", type: "pwm", x: 162, y: 72 },
      // Bottom Power & Control Header
      { id: "VMS", label: "12V / VMS Motor Power", type: "power", x: 20, y: 136 },
      { id: "GND", label: "GND (Common Ground)", type: "gnd", x: 38, y: 136 },
      { id: "ENA", label: "ENA (Left Speed PWM)", type: "pwm", x: 62, y: 136 },
      { id: "IN1", label: "IN1 (Left Dir 1)", type: "pwm", x: 80, y: 136 },
      { id: "IN2", label: "IN2 (Left Dir 2)", type: "pwm", x: 98, y: 136 },
      { id: "IN3", label: "IN3 (Right Dir 1)", type: "pwm", x: 116, y: 136 },
      { id: "IN4", label: "IN4 (Right Dir 2)", type: "pwm", x: 134, y: 136 },
      { id: "ENB", label: "ENB (Right Speed PWM)", type: "pwm", x: 152, y: 136 }
    ],
    defaultState: () => ({ outA: 0, outB: 0 }),
    guide: {
      howItWorks: "Contains two full H-Bridge transistor circuits allowing a low-current MCU to reverse polarity and PWM-control speed of two DC motors independently. `IN1=HIGH, IN2=LOW` spins Motor A forward; `IN1=LOW, IN2=HIGH` reverses; `ENA`/`ENB` control speed (`0..255` PWM, or default 100% if Enable jumper is left unwired).",
      wiringUno: "ENA → ~D5, IN1 → D7, IN2 → D8, IN3 → D12, IN4 → D13 (or D4), ENB → ~D6, GND → Uno GND + Battery −, VMS → Battery +.",
      wiringEsp32: "ENA → G25, IN1 → G26, IN2 → G27, IN3 → G14, IN4 → G12, ENB → G13, GND → GND.",
      snippet: `// Drive Left Motor Forward at PWM 180\ndigitalWrite(IN1, HIGH);\ndigitalWrite(IN2, LOW);\nanalogWrite(ENA, 180);`
    }
  },
  {
    type: "dc_motor",
    name: "DC Gearmotor + Encoder",
    category: "Robotics & Motion",
    icon: "🛞",
    shortDesc: "Robot drive wheel motor (Left/Right) with RPM & encoder",
    width: 124,
    height: 98,
    pins: [
      { id: "M_POS", label: "Motor Terminal (+)", type: "pwm", x: 14, y: 36 },
      { id: "M_NEG", label: "Motor Terminal (−)", type: "pwm", x: 14, y: 64 },
      { id: "ENC", label: "Optical Encoder Out", type: "pwm", x: 62, y: 90 }
    ],
    defaultState: () => ({ role: "left", power: 0, rpm: 0, wheelAngle: 0, encoderTicks: 0 }),
    guide: {
      howItWorks: "1:48 geared TT hobby motor with rubber tire and slotted optical encoder disc (20 ticks/rev). Select whether this motor acts as the robot's **Left Wheel** or **Right Wheel** in its inspector!",
      wiringUno: "Connect M+ / M− to L298N OUT1/OUT2 (Left) or OUT3/OUT4 (Right). Optional ENC → D2/D3.",
      wiringEsp32: "Connect M+ / M− to L298N OUT1/OUT2 or OUT3/OUT4. Optional ENC → G32/G33.",
      snippet: `#include <Encoder.h>\nEncoder leftEnc(2);\nlong ticks = leftEnc.read();`
    }
  },
  {
    type: "ir_array",
    name: "5-Ch IR Line Sensor Array",
    category: "Robotics & Motion",
    icon: "🛤️",
    shortDesc: "5× TCRT5000 reflectance bar for PID line followers",
    width: 192,
    height: 96,
    pins: [
      { id: "VCC", label: "VCC (5V/3.3V)", type: "power", x: 22, y: 86 },
      { id: "GND", label: "GND", type: "gnd", x: 44, y: 86 },
      { id: "S1", label: "S1 (Far Left)", type: "adc", x: 74, y: 86 },
      { id: "S2", label: "S2 (Left)", type: "adc", x: 96, y: 86 },
      { id: "S3", label: "S3 (Center)", type: "adc", x: 118, y: 86 },
      { id: "S4", label: "S4 (Right)", type: "adc", x: 140, y: 86 },
      { id: "S5", label: "S5 (Far Right)", type: "adc", x: 162, y: 86 }
    ],
    defaultState: () => ({
      readings: [0.05, 0.05, 0.92, 0.05, 0.05], // 0.0 white .. 1.0 black line
      threshold: 0.48,
      activeHighOnBlack: true
    }),
    guide: {
      howItWorks: "Projects 950nm infrared beams onto the floor across 5 spaced sensors (`S1..S5`). White surfaces reflect IR strongly; black tape absorbs IR. Supports both `digitalRead()` (`HIGH` = over black line) and `analogRead()` (`0..1023` or `0..4095` darkness) for ultra-smooth PID control!",
      wiringUno: "VCC → 5V, GND → GND, S1..S5 → A0, A1, A2, A3, A4 (for analog PID or digitalRead!).",
      wiringEsp32: "VCC → 3V3, GND → GND, S1..S5 → G35, G34, G32, G33, G25.",
      snippet: `// Weighted error (-2000 to +2000) across 5 sensors\nint s1 = analogRead(A0), s2 = analogRead(A1), s3 = analogRead(A2), s4 = analogRead(A3), s5 = analogRead(A4);`
    }
  },
  {
    type: "ir_single",
    name: "IR Line Sensor (TCRT5000)",
    category: "Robotics & Motion",
    icon: "👁️",
    shortDesc: "Single infrared line/edge reflectance sensor",
    width: 104,
    height: 98,
    pins: [
      { id: "VCC", label: "VCC", type: "power", x: 20, y: 88 },
      { id: "GND", label: "GND", type: "gnd", x: 42, y: 88 },
      { id: "DO", label: "DO (Digital Line)", type: "pwm", x: 64, y: 88 },
      { id: "AO", label: "AO (Analog Reflect)", type: "adc", x: 86, y: 88 }
    ],
    defaultState: () => ({ positionRole: "left", reading: 0.08, threshold: 0.48 }),
    guide: {
      howItWorks: "Single-channel IR emitter + phototransistor + LM393 comparator. Place two sensors (set Role to `Left` and `Right` in inspector) to straddle a black line!",
      wiringUno: "VCC → 5V, GND → GND, DO → D3 (Left) / D4 (Right).",
      wiringEsp32: "VCC → 3V3, GND → GND, DO → G16 / G17.",
      snippet: `int onBlack = digitalRead(3); // HIGH (1) when over black tape`
    }
  },
  {
    type: "mpu6050",
    name: "MPU6050 6-Axis IMU",
    category: "Robotics & Motion",
    icon: "🧭",
    shortDesc: "I2C Gyroscope + Accelerometer (Yaw, Slope Pitch, G-Force)",
    width: 118,
    height: 92,
    pins: [
      { id: "VCC", label: "VCC (3.3V–5V)", type: "power", x: 24, y: 82 },
      { id: "GND", label: "GND", type: "gnd", x: 48, y: 82 },
      { id: "SCL", label: "SCL (I2C Clock)", type: "i2c", x: 72, y: 82 },
      { id: "SDA", label: "SDA (I2C Data)", type: "i2c", x: 96, y: 82 }
    ],
    defaultState: () => ({ yaw: 0, pitch: 0, gyroZ: 0 }),
    guide: {
      howItWorks: "MEMS 3-axis gyroscope and 3-axis accelerometer on I2C (`0x68`). Measures exact heading turns (`getYaw()`), floor ramp inclination (`getPitch()`), and collision acceleration (`getAccX()`).",
      wiringUno: "VCC → 5V, GND → GND, SCL → A5, SDA → A4.",
      wiringEsp32: "VCC → 3V3, GND → GND, SCL → D22, SDA → D21.",
      snippet: `#include <MPU6050.h>\nMPU6050 mpu;\nmpu.begin();\nfloat heading = mpu.getYaw();\nfloat slope = mpu.getPitch();`
    }
  },
  {
    type: "battery_pack",
    name: "2S LiPo Battery (7.4V)",
    category: "Robotics & Motion",
    icon: "🔋",
    shortDesc: "High-current robot motor battery with voltage sag control",
    width: 122,
    height: 86,
    pins: [
      { id: "POS", label: "V+ (6.0V–8.4V)", type: "power", x: 36, y: 78 },
      { id: "NEG", label: "GND (−)", type: "gnd", x: 86, y: 78 }
    ],
    defaultState: () => ({ voltage: 7.8 }),
    guide: {
      howItWorks: "Supplies high-current motor power to `L298N VMS`. Lowering voltage simulates battery depletion, reducing motor top RPM unless your PID controller compensates!",
      wiringUno: "V+ → L298N VMS (and optional Uno VIN), GND (−) → Common GND.",
      wiringEsp32: "V+ → L298N VMS, GND (−) → Common GND.",
      snippet: `// Tip: Share Common GND between Battery (−), L298N GND, and Arduino/ESP32 GND!`
    }
  },
  {
    type: "servo",
    name: "Micro Servo (SG90)",
    category: "Actuators & Audio",
    icon: "🦾",
    shortDesc: "0°–180° precision position motor",
    width: 118,
    height: 110,
    pins: [
      { id: "GND", label: "GND (Brown)", type: "gnd", x: 32, y: 100 },
      { id: "VCC", label: "VCC 5V (Red)", type: "power", x: 58, y: 100 },
      { id: "PWM", label: "PWM Signal (Orange)", type: "pwm", x: 84, y: 100 }
    ],
    defaultState: () => ({ angle: 90, attachedPin: null }),
    guide: {
      howItWorks: "Uses closed-loop feedback gears and a potentiometer inside. A 50 Hz PWM signal with 1 ms–2 ms pulse width commands an exact shaft angle from `0°` to `180°`.",
      wiringUno: "GND → GND, VCC → 5V, PWM → ~D9.",
      wiringEsp32: "GND → GND, VCC → VIN 5V, PWM → D13.",
      snippet: `#include <Servo.h>\nServo myServo;\nmyServo.attach(9);\nmyServo.write(135); // 0 to 180 deg`
    }
  },
  {
    type: "buzzer",
    name: "Piezo Buzzer",
    category: "Actuators & Audio",
    icon: "🔊",
    shortDesc: "Plays musical frequencies & alarms via tone()",
    width: 84,
    height: 90,
    pins: [
      { id: "POS", label: "Signal (+)", type: "pwm", x: 28, y: 80 },
      { id: "NEG", label: "GND (−)", type: "gnd", x: 56, y: 80 }
    ],
    defaultState: () => ({ active: false, freq: 0 }),
    guide: {
      howItWorks: "A piezoelectric ceramic disc flexes microscopically when voltage alternates across it, vibrating air at audible frequencies (`tone(pin, 440)` plays concert A4!).",
      wiringUno: "Signal (+) → D8, GND (−) → GND.",
      wiringEsp32: "Signal (+) → D27, GND (−) → GND.",
      snippet: `tone(8, 523, 200); // Play C5 for 200ms\ndelay(250);\nnoTone(8);`
    }
  },
  {
    type: "button",
    name: "Tactile Pushbutton",
    category: "Inputs & Passives",
    icon: "🔘",
    shortDesc: "Momentary switch (click/hold or Shift+Click latch)",
    width: 74,
    height: 76,
    pins: [
      { id: "1A", label: "1A", type: "pwm", x: 14, y: 14 },
      { id: "2A", label: "2A", type: "pwm", x: 60, y: 14 },
      { id: "1B", label: "1B", type: "pwm", x: 14, y: 62 },
      { id: "2B", label: "2B", type: "gnd", x: 60, y: 62 }
    ],
    defaultState: () => ({ pressed: false, latched: false }),
    guide: {
      howItWorks: "Left legs (`1A`–`1B`) are permanently connected; right legs (`2A`–`2B`) are permanently connected. Pressing bridges left to right! Use `INPUT_PULLUP` and wire the other side to `GND` — reads `LOW` when pressed.",
      wiringUno: "1B → Digital Pin D2 (`INPUT_PULLUP`), 2B → GND.",
      wiringEsp32: "1B → GPIO D19 (`INPUT_PULLUP`), 2B → GND.",
      snippet: `pinMode(2, INPUT_PULLUP);\nif (digitalRead(2) == LOW) {\n  // Button is pressed!\n}`
    }
  },
  {
    type: "potentiometer",
    name: "Potentiometer (10kΩ)",
    category: "Inputs & Passives",
    icon: "🎛️",
    shortDesc: "Interactive rotary analog voltage knob (0–100%)",
    width: 118,
    height: 114,
    pins: [
      { id: "GND", label: "GND", type: "gnd", x: 32, y: 104 },
      { id: "SIG", label: "Wiper (Analog Out)", type: "adc", x: 59, y: 104 },
      { id: "VCC", label: "VCC (5V/3.3V)", type: "power", x: 86, y: 104 }
    ],
    defaultState: () => ({ value: 50 }),
    guide: {
      howItWorks: "A variable 3-terminal resistor divider. Turning the wiper sweeps `SIG` smoothly from `0V` (`GND`) to `VCC` (`5V` on Uno = `0..1023`, `3.3V` on ESP32 = `0..4095`).",
      wiringUno: "GND → GND, SIG → A0, VCC → 5V.",
      wiringEsp32: "GND → GND, SIG → D32 or D34, VCC → 3V3.",
      snippet: `int knob = analogRead(A0);\nint angle = map(knob, 0, 1023, 0, 180);`
    }
  },
  {
    type: "resistor",
    name: "Resistor (220Ω–10kΩ)",
    category: "Inputs & Passives",
    icon: "〰️",
    shortDesc: "Current-limiting or pull-up/down axial resistor",
    width: 92,
    height: 36,
    pins: [
      { id: "P1", label: "Terminal 1", type: "pwm", x: 8, y: 18 },
      { id: "P2", label: "Terminal 2", type: "pwm", x: 84, y: 18 }
    ],
    defaultState: () => ({ ohms: 220 }),
    guide: {
      howItWorks: "Limits electrical current according to Ohm's Law (`V = I × R`). A `220Ω` resistor protects an LED connected to a 5V or 3.3V pin; a `10kΩ` resistor is ideal for pull-ups/pull-downs.",
      wiringUno: "Place inline between MCU Digital Pin (`P1`) and LED Anode (`P2`).",
      wiringEsp32: "Place inline between ESP32 GPIO (`P1`) and LED Anode (`P2`).",
      snippet: `// Ohm's Law for Red LED (~2V forward drop) on 5V Uno:\n// I = (5V - 2V) / 220 ohm = 13.6 mA (safe & bright!)`
    }
  }
];

export function getComponentDef(type) {
  return COMPONENT_CATALOG.find((c) => c.type === type);
}
