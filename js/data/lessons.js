/**
 * Interactive Guided Academy Lessons with Live Auto-Verified Hardware & Code Checkpoints.
 */

export const ACADEMY_LESSONS = [
  {
    id: "lesson-1-pwm",
    number: 1,
    board: "uno",
    projectId: "uno-led-button-studio",
    title: "Digital GPIO & PWM LED Dimming",
    summary: "Learn how microcontrollers switch 5V signals, protect LEDs with resistors, and fake analog brightness using PWM.",
    conceptHtml: `
      <p>Microcontroller pins are digital switches: <code>HIGH</code> outputs <strong>5.0V</strong> (on Uno) and <code>LOW</code> outputs <strong>0V</strong>.</p>
      <p>To dim an LED smoothly, pins marked with <code>~</code> pulse rapidly between 0V and 5V — called <strong>Pulse-Width Modulation (PWM)</strong>. Calling <code>analogWrite(9, 127)</code> sets a 50% duty cycle!</p>
      <p>Always place a <code>220Ω</code> resistor inline so current stays safely near <code>14 mA</code>.</p>
    `,
    checkpoints: [
      {
        id: "c1_run",
        text: "Click 'Start Simulation' to boot the Arduino Uno",
        check: ({ running }) => running
      },
      {
        id: "c1_led",
        text: "Light up any LED on the workbench",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "led" && c.state.brightness > 0.1)
      },
      {
        id: "c1_dim",
        text: "Turn the Potentiometer slider to dim the Red LED between 15% and 85% PWM",
        check: ({ running, bus }) =>
          running &&
          bus.components.some((c) => c.type === "led" && c.state.brightness >= 0.15 && c.state.brightness <= 0.85)
      }
    ]
  },
  {
    id: "lesson-2-inputs",
    number: 2,
    board: "uno",
    projectId: "uno-led-button-studio",
    title: "Buttons (INPUT_PULLUP) & 10-Bit ADC",
    summary: "Read physical switches without floating noise and measure variable voltages from 0 to 1023.",
    conceptHtml: `
      <p>An unconnected input pin floats randomly! Configuring <code>pinMode(2, INPUT_PULLUP)</code> connects an internal resistor to 5V so the pin reads <code>HIGH</code> until pressing the button shorts it to <code>GND</code> (<code>LOW</code>).</p>
      <p>Analog pins <code>A0–A5</code> feed an <strong>Analog-to-Digital Converter (ADC)</strong> that turns <code>0V..5V</code> into integers <code>0..1023</code>.</p>
    `,
    checkpoints: [
      {
        id: "c2_btn",
        text: "Press & hold (or Shift+Click latch) the Pushbutton on the canvas to light the Green LED",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "button" && c.state.pressed)
      },
      {
        id: "c2_knob_hi",
        text: "Turn the Potentiometer above 85% and watch the Serial Monitor / Plotter",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "potentiometer" && c.state.value >= 85)
      }
    ]
  },
  {
    id: "lesson-3-ultrasonic",
    number: 3,
    board: "uno",
    projectId: "uno-ultrasonic-radar",
    title: "Ultrasonic Physics & 2-Wire I2C LCD",
    summary: "Measure sound echo time in microseconds with HC-SR04 and drive a 16×2 display over SDA/SCL.",
    conceptHtml: `
      <p>Sound travels at ~<code>0.0343 cm/µs</code>. Since the ultrasonic wave travels to the object and back, <code>distance_cm = pulseIn(ECHO, HIGH) / 58.0</code>.</p>
      <p>Meanwhile, the <strong>I2C bus</strong> lets an Arduino talk to displays and sensors over just two shared pins: <code>A4 (SDA)</code> and <code>A5 (SCL)</code>.</p>
    `,
    checkpoints: [
      {
        id: "c3_lcd",
        text: "Load Lesson Circuit & Start Simulation to initialize the 16×2 I2C LCD",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "lcd1602" && c.state.backlight)
      },
      {
        id: "c3_danger",
        text: "Drag the HC-SR04 Target slider below 20 cm to trigger the Red RGB & Buzzer alarm!",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "ultrasonic" && c.state.distanceCm < 20)
      }
    ]
  },
  {
    id: "lesson-4-esp32-adc",
    number: 4,
    board: "esp32",
    projectId: "esp32-ldr-nightlight",
    title: "ESP32 3.3V Logic, 12-Bit ADC & OLED",
    summary: "Upgrade to the 240 MHz ESP32: 4× finer analog precision (0–4095), NeoPixels, and 128×64 OLED graphics.",
    conceptHtml: `
      <p>Unlike the 5V 8-bit Arduino Uno, the <strong>ESP32</strong> runs at <strong>3.3V logic</strong> at 240 MHz and packs a <strong>12-bit ADC</strong> (<code>0..4095</code> steps across 0–3.3V!).</p>
      <p>Its default hardware I2C pins are <code>GPIO 21 (SDA)</code> and <code>GPIO 22 (SCL)</code>, driving high-speed graphical OLEDs effortlessly.</p>
    `,
    checkpoints: [
      {
        id: "c4_esp",
        text: "Run the ESP32 Nightlight simulation to draw graphics on the SSD1306 OLED",
        check: ({ running, bus }) =>
          running && bus.boardType === "esp32" && bus.components.some((c) => c.type === "oled" && c.state.commands.length > 0)
      },
      {
        id: "c4_dark",
        text: "Slide the LDR Light Sensor below 180 lx (night) to auto-brighten the NeoPixel Ring",
        check: ({ running, bus }) =>
          running && bus.components.some((c) => c.type === "ldr" && c.state.lux < 180)
      }
    ]
  },
  {
    id: "lesson-5-esp32-iot",
    number: 5,
    board: "esp32",
    projectId: "esp32-iot-smart-hub",
    title: "ESP32 Wi-Fi & Bidirectional IoT Cloud",
    summary: "Connect ESP32 to Wi-Fi, stream DHT22 sensor telemetry to the cloud, and actuate hardware remotely.",
    conceptHtml: `
      <p>The ESP32's killer superpower is integrated 2.4 GHz Wi-Fi + Bluetooth! Calling <code>WiFi.begin(ssid, pass)</code> brings the board online.</p>
      <p>Use <code>IoT.publish("topic", val)</code> to push live telemetry to the <strong>ESP32 IoT Cloud</strong> tab, and <code>IoT.read("cloudSwitch")</code> to control lamps &amp; servos from the cloud!</p>
    `,
    checkpoints: [
      {
        id: "c5_wifi",
        text: "Run the ESP32 IoT Hub sketch to associate with Virtual Wi-Fi",
        check: ({ running, bus }) => running && bus.wifi.connected
      },
      {
        id: "c5_pub",
        text: "Stream live DHT22 temperature & humidity to the ESP32 IoT Cloud",
        check: ({ running, bus }) => running && bus.iotTelemetry.size >= 2
      },
      {
        id: "c5_remote",
        text: "Open the 'ESP32 IoT Cloud' console tab and toggle cloudSwitch ON (1)!",
        check: ({ running, bus }) => running && bus.iotControls.cloudSwitch === 1
      }
    ]
  },
  {
    id: "lesson-6-hbridge-dodge",
    number: 6,
    board: "uno",
    projectId: "uno-2sensor-line-obstacle",
    title: "Differential Drive, L298N & Obstacle Avoidance",
    summary: "Wire dual DC gearmotors through an L298N H-Bridge and fuse TCRT5000 line sensors with HC-SR04 sonar.",
    conceptHtml: `
      <p>Microcontroller pins can only source ~20–40 mA — far too little for DC motors! An <strong>L298N Dual H-Bridge</strong> switches high battery current from <code>VMS</code> while letting PWM on <code>ENA/ENB</code> vary left &amp; right wheel speeds independently.</p>
      <p>Spinning the <strong>Left wheel faster</strong> turns the chassis right; reversing one wheel pivots on the spot!</p>
    `,
    checkpoints: [
      {
        id: "c6_spin",
        text: "Load Lesson Circuit & Start Simulation to drive both DC motors in the Arena",
        check: ({ running, bus }) =>
          running && Math.abs(bus.robotTelemetry.leftMotorPower) > 0.1
      },
      {
        id: "c6_dodge",
        text: "Drag an orange Box onto the line ahead of the robot (< 24 cm) to trigger Ultrasonic Bypass!",
        check: ({ running, arena }) =>
          running && Boolean(arena && arena.robot.ultrasonicHit.distCm < 24)
      }
    ]
  },
  {
    id: "lesson-7-pid-realworld",
    number: 7,
    board: "uno",
    projectId: "uno-pid-line-follower",
    title: "PID Line Follower Under Real-World Conditions",
    summary: "Master Kp, Ki, Kd control and stress-test your robot against low tire grip, sunlight IR glare, and battery sag.",
    conceptHtml: `
      <p>Simple ON/OFF ("bang-bang") line followers zigzag violently and skid off sharp turns. A <strong>PID Controller</strong> computes smooth steering:</p>
      <p><code>turn = Kp·error + Ki·integral + Kd·(error - lastError)</code></p>
      <p><code>Kp</code> pulls toward the line, <code>Kd</code> damps oscillation on slippery floors, and <code>Ki</code> cancels mechanical motor mismatch!</p>
    `,
    checkpoints: [
      {
        id: "c7_drive",
        text: "Load the Pro PID Line Follower & Start Simulation",
        check: ({ running, arena }) =>
          running && Boolean(arena && arena.robot.forwardSpeed > 12)
      },
      {
        id: "c7_stress",
        text: "Switch Arena Conditions to '☀️ Sunny' or '🌪️ Harsh' (or lower Grip μ < 0.65) while driving!",
        check: ({ running, arena }) =>
          running && Boolean(arena && (arena.env.sunGlare >= 30 || arena.env.friction <= 0.65))
      }
    ]
  }
];
