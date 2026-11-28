/**
 * Hardware Simulation Bus & Circuit Netlist Solver for Arduino Uno R3 & ESP32 DevKit V1.
 * Bridges MCU GPIO/ADC/PWM/I2C/WiFi states with interactive workbench objects.
 */

export const BOARD_SPECS = {
  uno: {
    id: "uno",
    name: "Arduino Uno R3",
    mcu: "ATmega328P",
    vcc: 5.0,
    adcBits: 10,
    adcMax: 1023,
    clockLabel: "16 MHz",
    builtinLedPin: 13,
    i2cSda: "A4",
    i2cScl: "A5",
    summary: "Arduino Uno R3 · 5V Logic · 16 MHz · 10-bit ADC (0–1023)",
    pins: [
      { id: "D0", code: 0, label: "0 RX", caps: ["DIG", "UART"], side: "top", x: 256, y: 16 },
      { id: "D1", code: 1, label: "1 TX", caps: ["DIG", "UART"], side: "top", x: 240, y: 16 },
      { id: "D2", code: 2, label: "2", caps: ["DIG", "INT"], side: "top", x: 224, y: 16 },
      { id: "D3", code: 3, label: "~3", caps: ["DIG", "PWM", "INT"], side: "top", x: 208, y: 16 },
      { id: "D4", code: 4, label: "4", caps: ["DIG"], side: "top", x: 192, y: 16 },
      { id: "D5", code: 5, label: "~5", caps: ["DIG", "PWM"], side: "top", x: 176, y: 16 },
      { id: "D6", code: 6, label: "~6", caps: ["DIG", "PWM"], side: "top", x: 160, y: 16 },
      { id: "D7", code: 7, label: "7", caps: ["DIG"], side: "top", x: 144, y: 16 },
      { id: "D8", code: 8, label: "8", caps: ["DIG"], side: "top", x: 120, y: 16 },
      { id: "D9", code: 9, label: "~9", caps: ["DIG", "PWM"], side: "top", x: 104, y: 16 },
      { id: "D10", code: 10, label: "~10", caps: ["DIG", "PWM", "SPI"], side: "top", x: 88, y: 16 },
      { id: "D11", code: 11, label: "~11", caps: ["DIG", "PWM", "SPI"], side: "top", x: 72, y: 16 },
      { id: "D12", code: 12, label: "12", caps: ["DIG", "SPI"], side: "top", x: 56, y: 16 },
      { id: "D13", code: 13, label: "13", caps: ["DIG", "LED"], side: "top", x: 40, y: 16 },
      { id: "GND_T", code: "GND", label: "GND", caps: ["GND"], side: "top", x: 24, y: 16 },
      // Bottom Power & Analog
      { id: "3V3", code: "3V3", label: "3.3V", caps: ["PWR"], side: "bottom", x: 64, y: 204 },
      { id: "5V", code: "5V", label: "5V", caps: ["PWR"], side: "bottom", x: 80, y: 204 },
      { id: "GND_1", code: "GND", label: "GND", caps: ["GND"], side: "bottom", x: 96, y: 204 },
      { id: "GND_2", code: "GND", label: "GND", caps: ["GND"], side: "bottom", x: 112, y: 204 },
      { id: "VIN", code: "VIN", label: "VIN", caps: ["PWR"], side: "bottom", x: 128, y: 204 },
      { id: "A0", code: 14, alias: "A0", label: "A0", caps: ["ADC", "DIG"], side: "bottom", x: 168, y: 204 },
      { id: "A1", code: 15, alias: "A1", label: "A1", caps: ["ADC", "DIG"], side: "bottom", x: 184, y: 204 },
      { id: "A2", code: 16, alias: "A2", label: "A2", caps: ["ADC", "DIG"], side: "bottom", x: 200, y: 204 },
      { id: "A3", code: 17, alias: "A3", label: "A3", caps: ["ADC", "DIG"], side: "bottom", x: 216, y: 204 },
      { id: "A4", code: 18, alias: "A4", label: "A4/SDA", caps: ["ADC", "I2C", "DIG"], side: "bottom", x: 232, y: 204 },
      { id: "A5", code: 19, alias: "A5", label: "A5/SCL", caps: ["ADC", "I2C", "DIG"], side: "bottom", x: 248, y: 204 }
    ]
  },
  esp32: {
    id: "esp32",
    name: "ESP32 DevKit V1",
    mcu: "ESP-WROOM-32",
    vcc: 3.3,
    adcBits: 12,
    adcMax: 4095,
    clockLabel: "240 MHz Wi-Fi/BLE",
    builtinLedPin: 2,
    i2cSda: "G21",
    i2cScl: "G22",
    summary: "ESP32 DevKit V1 · 3.3V Logic · 240 MHz Dual-Core · 12-bit ADC (0–4095) · Wi-Fi/IoT",
    pins: [
      // Left Header
      { id: "3V3", code: "3V3", label: "3V3", caps: ["PWR"], side: "left", x: 14, y: 44 },
      { id: "GND_L", code: "GND", label: "GND", caps: ["GND"], side: "left", x: 14, y: 62 },
      { id: "G15", code: 15, label: "D15", caps: ["DIG", "PWM", "ADC"], side: "left", x: 14, y: 80 },
      { id: "G2", code: 2, label: "D2 LED", caps: ["DIG", "PWM", "LED"], side: "left", x: 14, y: 98 },
      { id: "G4", code: 4, label: "D4", caps: ["DIG", "PWM", "TOUCH"], side: "left", x: 14, y: 116 },
      { id: "G16", code: 16, label: "RX2/16", caps: ["DIG", "PWM"], side: "left", x: 14, y: 134 },
      { id: "G17", code: 17, label: "TX2/17", caps: ["DIG", "PWM"], side: "left", x: 14, y: 152 },
      { id: "G5", code: 5, label: "D5", caps: ["DIG", "PWM", "SPI"], side: "left", x: 14, y: 170 },
      { id: "G18", code: 18, label: "D18", caps: ["DIG", "PWM", "SPI"], side: "left", x: 14, y: 188 },
      { id: "G19", code: 19, label: "D19", caps: ["DIG", "PWM", "SPI"], side: "left", x: 14, y: 206 },
      { id: "G21", code: 21, label: "D21/SDA", caps: ["DIG", "I2C", "PWM"], side: "left", x: 14, y: 224 },
      { id: "G22", code: 22, label: "D22/SCL", caps: ["DIG", "I2C", "PWM"], side: "left", x: 14, y: 242 },
      { id: "G23", code: 23, label: "D23", caps: ["DIG", "PWM", "SPI"], side: "left", x: 14, y: 260 },
      // Right Header
      { id: "VIN", code: "5V", label: "VIN 5V", caps: ["PWR"], side: "right", x: 156, y: 44 },
      { id: "GND_R", code: "GND", label: "GND", caps: ["GND"], side: "right", x: 156, y: 62 },
      { id: "G13", code: 13, label: "D13", caps: ["DIG", "PWM"], side: "right", x: 156, y: 80 },
      { id: "G12", code: 12, label: "D12", caps: ["DIG", "PWM"], side: "right", x: 156, y: 98 },
      { id: "G14", code: 14, label: "D14", caps: ["DIG", "PWM"], side: "right", x: 156, y: 116 },
      { id: "G27", code: 27, label: "D27", caps: ["DIG", "PWM"], side: "right", x: 156, y: 134 },
      { id: "G26", code: 26, label: "D26/DAC2", caps: ["DIG", "DAC", "PWM"], side: "right", x: 156, y: 152 },
      { id: "G25", code: 25, label: "D25/DAC1", caps: ["DIG", "DAC", "PWM"], side: "right", x: 156, y: 170 },
      { id: "G33", code: 33, label: "D33/ADC", caps: ["ADC", "DIG", "PWM"], side: "right", x: 156, y: 188 },
      { id: "G32", code: 32, label: "D32/ADC", caps: ["ADC", "DIG", "PWM"], side: "right", x: 156, y: 206 },
      { id: "G35", code: 35, label: "D35/ADC", caps: ["ADC"], side: "right", x: 156, y: 224 },
      { id: "G34", code: 34, label: "D34/ADC", caps: ["ADC"], side: "right", x: 156, y: 242 },
      { id: "G0", code: 0, label: "D0/BOOT", caps: ["DIG", "BOOT"], side: "right", x: 156, y: 260 }
    ]
  }
};

export class HardwareBus {
  constructor(buzzerAudio) {
    this.boardType = "uno";
    this.components = []; // Placed components on workbench
    this.wires = [];      // { id, from: "mcu:D13", to: "led_1:A", color }
    this.buzzer = buzzerAudio;

    // MCU Runtime State
    this.pins = new Map(); // codeNumber -> { mode, digital, pwm (0..255), voltage, ledcChannel }
    this.ledcChannels = new Map(); // chan -> { freq, resBits, duty }
    this.bootButtonPressed = false;
    this.txPulseUntil = 0;
    this.rxPulseUntil = 0;

    // Serial State
    this.baudRate = 9600;
    this.serialRxBuffer = "";
    this.onSerialOut = null;

    // ESP32 Wi-Fi & Virtual IoT Cloud State
    this.wifi = {
      connected: false,
      ssid: "",
      ip: "0.0.0.0",
      rssi: -52
    };
    this.iotTelemetry = new Map(); // key -> { value, updatedAt, history: [] }
    this.iotControls = {
      cloudSwitch: 0,
      cloudSlider: 50,
      targetTemp: 24
    };
    this.iotLogs = [];
    this.warnings = new Set();

    // Live Robotics Telemetry synced with 2D Real-World Physics Arena
    this.robotTelemetry = {
      leftMotorPower: 0,   // -1.0 .. +1.0
      rightMotorPower: 0,  // -1.0 .. +1.0
      batteryVoltage: 7.8,
      yaw: 0,
      pitch: 0,
      roll: 0,
      gyroZ: 0,
      accX: 0,
      accY: 0
    };

    this.resetMcuState();
  }

  get spec() {
    return BOARD_SPECS[this.boardType];
  }

  setBoardType(type) {
    if (BOARD_SPECS[type]) {
      this.boardType = type;
      this.resetMcuState();
    }
  }

  resetMcuState() {
    this.pins.clear();
    this.ledcChannels.clear();
    this.warnings.clear();
    this.baudRate = 9600;
    this.serialRxBuffer = "";
    this.wifi = {
      connected: false,
      ssid: "",
      ip: "0.0.0.0",
      rssi: -48
    };
    this.iotTelemetry.clear();
    this.iotLogs = [];

    for (const p of this.spec.pins) {
      if (typeof p.code === "number") {
        this.pins.set(p.code, {
          code: p.code,
          id: p.id,
          label: p.label,
          mode: "INPUT", // INPUT | OUTPUT | INPUT_PULLUP
          digital: 0,
          pwm: 0,        // 0..255 normalized
          voltage: 0,
          ledcChannel: null
        });
      }
    }

    if (this.buzzer) {
      this.buzzer.stopTone();
    }

    // Reset display / actuator dynamic states on components
    for (const c of this.components) {
      if (c.type === "lcd1602") {
        c.state.lines = ["                ", "                "];
        c.state.cursorCol = 0;
        c.state.cursorRow = 0;
        c.state.backlight = false;
      } else if (c.type === "oled") {
        c.state.commands = [];
        c.state.dirty = true;
      } else if (c.type === "neopixel") {
        c.state.pixels = Array.from({ length: 8 }, () => [0, 0, 0]);
        c.state.brightness = 255;
      } else if (c.type === "servo") {
        c.state.angle = 90;
        c.state.attachedPin = null;
      } else if (c.type === "led") {
        c.state.brightness = 0;
      } else if (c.type === "rgb_led") {
        c.state.r = 0;
        c.state.g = 0;
        c.state.b = 0;
      } else if (c.type === "buzzer") {
        c.state.active = false;
        c.state.freq = 0;
      } else if (c.type === "ultrasonic") {
        c.state.pingUntil = 0;
      } else if (c.type === "l298n") {
        c.state.outA = 0;
        c.state.outB = 0;
      } else if (c.type === "dc_motor") {
        c.state.power = 0;
        c.state.rpm = 0;
        c.state.encoderTicks = 0;
      }
    }
    this.robotTelemetry.leftMotorPower = 0;
    this.robotTelemetry.rightMotorPower = 0;
  }

  resolvePinCode(pinArg) {
    if (typeof pinArg === "number") return Math.trunc(pinArg);
    if (typeof pinArg === "string") {
      const s = pinArg.trim().toUpperCase();
      if (s === "LED_BUILTIN") return this.spec.builtinLedPin;
      if (this.boardType === "uno" && /^A[0-5]$/.test(s)) {
        return 14 + Number(s[1]);
      }
      const n = Number(s.replace(/^(GPIO|D|G)/, ""));
      if (!Number.isNaN(n)) return n;
    }
    return Number(pinArg) || 0;
  }

  pinMode(pinArg, modeVal) {
    const code = this.resolvePinCode(pinArg);
    const pin = this.pins.get(code);
    if (!pin) return;
    if (modeVal === 1 || modeVal === "OUTPUT") pin.mode = "OUTPUT";
    else if (modeVal === 2 || modeVal === "INPUT_PULLUP") {
      pin.mode = "INPUT_PULLUP";
      pin.voltage = this.spec.vcc;
    } else {
      pin.mode = "INPUT";
    }
  }

  digitalWrite(pinArg, val) {
    const code = this.resolvePinCode(pinArg);
    const pin = this.pins.get(code);
    if (!pin) return;
    if (pin.mode === "INPUT") {
      this.warnings.add(`Pin ${pin.label}: digitalWrite() called before pinMode(${code}, OUTPUT).`);
    }
    const high = val ? 1 : 0;
    pin.digital = high;
    pin.pwm = high ? 255 : 0;
    pin.voltage = high ? this.spec.vcc : 0;
    this.propagateHardware();
  }

  analogWrite(pinArg, dutyVal) {
    const code = this.resolvePinCode(pinArg);
    const pin = this.pins.get(code);
    if (!pin) return;
    const clamped = Math.max(0, Math.min(255, Math.round(Number(dutyVal) || 0)));
    pin.mode = "OUTPUT";
    pin.pwm = clamped;
    pin.digital = clamped >= 128 ? 1 : 0;
    pin.voltage = (clamped / 255) * this.spec.vcc;
    this.propagateHardware();
  }

  ledcSetup(channel, freq, resBits) {
    this.ledcChannels.set(Number(channel), {
      freq: Number(freq) || 5000,
      resBits: Number(resBits) || 8,
      duty: 0
    });
  }

  ledcAttachPin(pinArg, channel) {
    const code = this.resolvePinCode(pinArg);
    const pin = this.pins.get(code);
    if (pin) {
      pin.mode = "OUTPUT";
      pin.ledcChannel = Number(channel);
    }
  }

  ledcWrite(chanOrPin, duty) {
    const ch = Number(chanOrPin);
    const chObj = this.ledcChannels.get(ch);
    if (chObj) {
      const maxVal = Math.max(1, (1 << chObj.resBits) - 1);
      const norm255 = Math.round((Math.max(0, Math.min(maxVal, Number(duty) || 0)) / maxVal) * 255);
      chObj.duty = norm255;
      for (const pin of this.pins.values()) {
        if (pin.ledcChannel === ch) {
          pin.pwm = norm255;
          pin.digital = norm255 > 0 ? 1 : 0;
          pin.voltage = (norm255 / 255) * this.spec.vcc;
        }
      }
      this.propagateHardware();
      return;
    }
    // ESP32 Arduino Core 3.x ledcWrite(pin, duty) fallback
    this.analogWrite(chanOrPin, duty);
  }

  /**
   * Build adjacency graph of endpoints ("mcu:D13", "led_1:A", etc.).
   * Resistors & closed pushbuttons bridge their terminals in the net analysis.
   */
  buildNetGraph(includeResistors = true) {
    const adj = new Map();
    const link = (a, b) => {
      if (!adj.has(a)) adj.set(a, new Set());
      if (!adj.has(b)) adj.set(b, new Set());
      adj.get(a).add(b);
      adj.get(b).add(a);
    };

    for (const w of this.wires) {
      link(w.from, w.to);
    }

    for (const c of this.components) {
      if (includeResistors && c.type === "resistor") {
        link(`${c.id}:P1`, `${c.id}:P2`);
      } else if (c.type === "button") {
        // Standard 4-leg tactile switch: left pair bridged, right pair bridged; pressing bridges across
        link(`${c.id}:1A`, `${c.id}:1B`);
        link(`${c.id}:2A`, `${c.id}:2B`);
        if (c.state.pressed) {
          link(`${c.id}:1A`, `${c.id}:2A`);
        }
      }
    }
    return adj;
  }

  getConnectedEndpoints(startEndpoint, includeResistors = true) {
    const adj = this.buildNetGraph(includeResistors);
    const visited = new Set([startEndpoint]);
    const queue = [startEndpoint];
    while (queue.length > 0) {
      const cur = queue.shift();
      const neighbors = adj.get(cur);
      if (!neighbors) continue;
      for (const nxt of neighbors) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return visited;
  }

  findMcuPinEndpointByCode(code) {
    const p = this.spec.pins.find((item) => item.code === code);
    return p ? `mcu:${p.id}` : null;
  }

  digitalRead(pinArg) {
    const code = this.resolvePinCode(pinArg);
    if (this.boardType === "esp32" && code === 0 && this.bootButtonPressed) {
      return 0;
    }
    const ep = this.findMcuPinEndpointByCode(code);
    const pin = this.pins.get(code);
    if (!ep || !pin) return 0;

    const net = this.getConnectedEndpoints(ep, true);
    let hasGnd = false;
    let hasVcc = false;

    for (const node of net) {
      if (node.startsWith("mcu:")) {
        const pid = node.slice(4);
        const specPin = this.spec.pins.find((s) => s.id === pid);
        if (specPin) {
          if (specPin.code === "GND") hasGnd = true;
          if (specPin.code === "5V" || specPin.code === "3V3" || specPin.code === "VIN") hasVcc = true;
        }
      }
    }

    if (hasGnd && !hasVcc) {
      pin.voltage = 0;
      return 0;
    }
    if (hasVcc) {
      pin.voltage = this.spec.vcc;
      return 1;
    }
    if (pin.mode === "INPUT_PULLUP") {
      pin.voltage = this.spec.vcc;
      return 1;
    }
    // Check sensor digital outputs on net
    for (const c of this.components) {
      if (c.type === "ldr" && net.has(`${c.id}:DO`)) {
        const high = c.state.lux > 500 ? 1 : 0;
        pin.voltage = high ? this.spec.vcc : 0;
        return high;
      }
      if (c.type === "ir_single" && (net.has(`${c.id}:DO`) || net.has(`${c.id}:AO`))) {
        const dark = (c.state.reading ?? 0) >= (c.state.threshold ?? 0.48) ? 1 : 0;
        pin.voltage = dark ? this.spec.vcc : 0;
        return dark;
      }
      if (c.type === "ir_array") {
        const chNames = ["S1", "S2", "S3", "S4", "S5"];
        for (let idx = 0; idx < 5; idx++) {
          if (net.has(`${c.id}:${chNames[idx]}`)) {
            const val = c.state.readings?.[idx] ?? 0;
            const onLine = val >= (c.state.threshold ?? 0.48);
            const bit = (c.state.activeHighOnBlack ?? true) ? (onLine ? 1 : 0) : (onLine ? 0 : 1);
            pin.voltage = bit ? this.spec.vcc : 0;
            return bit;
          }
        }
      }
    }
    return pin.digital ? 1 : 0;
  }

  analogRead(pinArg) {
    const code = this.resolvePinCode(pinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    const pin = this.pins.get(code);
    if (!ep) return 0;

    const net = this.getConnectedEndpoints(ep, true);
    for (const c of this.components) {
      if (c.type === "potentiometer" && net.has(`${c.id}:SIG`)) {
        const ratio = Math.max(0, Math.min(1, (c.state.value ?? 50) / 100));
        if (pin) pin.voltage = ratio * this.spec.vcc;
        return Math.round(ratio * this.spec.adcMax);
      }
      if (c.type === "ldr" && net.has(`${c.id}:AO`)) {
        const ratio = Math.max(0, Math.min(1, (c.state.lux ?? 500) / 1000));
        if (pin) pin.voltage = ratio * this.spec.vcc;
        return Math.round(ratio * this.spec.adcMax);
      }
      if (c.type === "ir_single" && (net.has(`${c.id}:AO`) || net.has(`${c.id}:DO`))) {
        const ratio = Math.max(0, Math.min(1, c.state.reading ?? 0));
        if (pin) pin.voltage = ratio * this.spec.vcc;
        return Math.round(ratio * this.spec.adcMax);
      }
      if (c.type === "ir_array") {
        const chNames = ["S1", "S2", "S3", "S4", "S5"];
        for (let idx = 0; idx < 5; idx++) {
          if (net.has(`${c.id}:${chNames[idx]}`)) {
            const ratio = Math.max(0, Math.min(1, c.state.readings?.[idx] ?? 0));
            if (pin) pin.voltage = ratio * this.spec.vcc;
            return Math.round(ratio * this.spec.adcMax);
          }
        }
      }
    }

    // Check if tied to VCC or GND
    for (const node of net) {
      if (node.startsWith("mcu:")) {
        const specPin = this.spec.pins.find((s) => s.id === node.slice(4));
        if (specPin?.code === "GND") return 0;
        if (specPin?.code === "5V" || specPin?.code === "3V3") return this.spec.adcMax;
      }
    }
    return 0;
  }

  measureUltrasonicPulse(echoPinArg) {
    const code = this.resolvePinCode(echoPinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    let sensor = null;
    if (ep) {
      const net = this.getConnectedEndpoints(ep, true);
      sensor = this.components.find((c) => c.type === "ultrasonic" && net.has(`${c.id}:ECHO`));
    }
    if (!sensor) {
      sensor = this.components.find((c) => c.type === "ultrasonic");
    }
    if (!sensor) return 0;
    sensor.state.pingUntil = performance.now() + 360;
    const cm = Math.max(2, Math.min(400, Number(sensor.state.distanceCm) || 50));
    return Math.round(cm * 58.0);
  }

  readDht(pinArg) {
    const code = this.resolvePinCode(pinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    let sensor = null;
    if (ep) {
      const net = this.getConnectedEndpoints(ep, true);
      sensor = this.components.find((c) => c.type === "dht22" && net.has(`${c.id}:DATA`));
    }
    if (!sensor) {
      sensor = this.components.find((c) => c.type === "dht22");
    }
    if (!sensor) return { temp: 24.0, humidity: 50.0 };
    return {
      temp: Number(sensor.state.temperature ?? 24.5),
      humidity: Number(sensor.state.humidity ?? 55.0)
    };
  }

  writeServo(pinArg, angleVal) {
    const code = this.resolvePinCode(pinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    const clamped = Math.max(0, Math.min(180, Math.round(Number(angleVal) || 0)));
    let servo = null;
    if (ep) {
      const net = this.getConnectedEndpoints(ep, true);
      servo = this.components.find((c) => c.type === "servo" && net.has(`${c.id}:PWM`));
    }
    if (!servo) {
      servo = this.components.find((c) => c.type === "servo");
    }
    if (servo) {
      servo.state.angle = clamped;
      servo.state.attachedPin = code;
    }
  }

  playPinTone(pinArg, freq, durationMs = 0) {
    const code = this.resolvePinCode(pinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    let buz = null;
    if (ep) {
      const net = this.getConnectedEndpoints(ep, true);
      buz = this.components.find((c) => c.type === "buzzer" && net.has(`${c.id}:POS`));
    }
    if (!buz) {
      buz = this.components.find((c) => c.type === "buzzer");
    }
    if (buz) {
      buz.state.active = true;
      buz.state.freq = Math.round(freq);
      if (durationMs > 0) {
        setTimeout(() => {
          buz.state.active = false;
          buz.state.freq = 0;
        }, durationMs);
      }
    }
    if (this.buzzer) {
      this.buzzer.playTone(freq, durationMs);
    }
  }

  stopPinTone() {
    for (const c of this.components) {
      if (c.type === "buzzer") {
        c.state.active = false;
        c.state.freq = 0;
      }
    }
    if (this.buzzer) {
      this.buzzer.stopTone();
    }
  }

  getNetPwmLevel(endpoint) {
    const net = this.getConnectedEndpoints(endpoint, true);
    let maxDuty = 0;
    for (const node of net) {
      if (node.startsWith("mcu:")) {
        const pid = node.slice(4);
        const specPin = this.spec.pins.find((s) => s.id === pid);
        if (!specPin) continue;
        if (specPin.code === "5V" || specPin.code === "3V3" || specPin.code === "VIN") {
          maxDuty = 255;
        } else if (typeof specPin.code === "number") {
          const st = this.pins.get(specPin.code);
          if (st && st.mode === "OUTPUT") {
            maxDuty = Math.max(maxDuty, st.pwm);
          }
        }
      }
    }
    return maxDuty;
  }

  isNetGrounded(endpoint) {
    const net = this.getConnectedEndpoints(endpoint, true);
    for (const node of net) {
      if (node.startsWith("mcu:")) {
        const specPin = this.spec.pins.find((s) => s.id === node.slice(4));
        if (specPin?.code === "GND") return true;
        if (typeof specPin?.code === "number") {
          const st = this.pins.get(specPin.code);
          if (st && st.mode === "OUTPUT" && st.pwm === 0) return true;
        }
      }
    }
    return false;
  }

  hasInlineResistor(endpointA, endpointB) {
    const directNet = this.getConnectedEndpoints(endpointA, false);
    for (const c of this.components) {
      if (c.type === "resistor") {
        if (directNet.has(`${c.id}:P1`) || directNet.has(`${c.id}:P2`)) return true;
      }
    }
    const cathodeDirect = this.getConnectedEndpoints(endpointB, false);
    for (const c of this.components) {
      if (c.type === "resistor") {
        if (cathodeDirect.has(`${c.id}:P1`) || cathodeDirect.has(`${c.id}:P2`)) return true;
      }
    }
    return false;
  }

  propagateHardware() {
    for (const c of this.components) {
      if (c.type === "led") {
        const anodeDuty = this.getNetPwmLevel(`${c.id}:A`);
        const gndOk = this.isNetGrounded(`${c.id}:C`);
        if (anodeDuty > 0 && gndOk) {
          c.state.brightness = anodeDuty / 255;
          if (!this.hasInlineResistor(`${c.id}:A`, `${c.id}:C`)) {
            c.state.noResistorWarn = true;
          } else {
            c.state.noResistorWarn = false;
          }
        } else {
          c.state.brightness = 0;
          c.state.noResistorWarn = false;
        }
      } else if (c.type === "rgb_led") {
        const gndOk = this.isNetGrounded(`${c.id}:GND`);
        c.state.r = gndOk ? this.getNetPwmLevel(`${c.id}:R`) : 0;
        c.state.g = gndOk ? this.getNetPwmLevel(`${c.id}:G`) : 0;
        c.state.b = gndOk ? this.getNetPwmLevel(`${c.id}:B`) : 0;
      } else if (c.type === "buzzer") {
        const duty = this.getNetPwmLevel(`${c.id}:POS`);
        const gndOk = this.isNetGrounded(`${c.id}:NEG`);
        if (duty > 0 && gndOk && !c.state.freq) {
          c.state.active = true;
        } else if (duty === 0 && !c.state.freq) {
          c.state.active = false;
        }
      } else if (c.type === "battery_pack") {
        this.robotTelemetry.batteryVoltage = Number(c.state.voltage ?? 7.8);
      }
    }

    // Solve L298N Dual H-Bridge Drivers -> DC Gearmotors
    for (const drv of this.components) {
      if (drv.type !== "l298n") continue;
      const enaNet = this.getConnectedEndpoints(`${drv.id}:ENA`, true);
      const enbNet = this.getConnectedEndpoints(`${drv.id}:ENB`, true);
      // Real L298N boards include 5V enable jumpers when ENA/ENB are left unwired
      const enaWired = enaNet.size > 1;
      const enbWired = enbNet.size > 1;

      const enaDuty = enaWired ? this.getNetPwmLevel(`${drv.id}:ENA`) : 255;
      const enbDuty = enbWired ? this.getNetPwmLevel(`${drv.id}:ENB`) : 255;

      const in1 = this.getNetPwmLevel(`${drv.id}:IN1`);
      const in2 = this.getNetPwmLevel(`${drv.id}:IN2`);
      const in3 = this.getNetPwmLevel(`${drv.id}:IN3`);
      const in4 = this.getNetPwmLevel(`${drv.id}:IN4`);

      // Supports both standard ENA PWM + IN1/IN2 digital AND 2-wire PWM on IN1/IN2
      let outA = 0;
      if (in1 > 0 && in2 === 0) {
        outA = ((enaWired ? enaDuty : in1) / 255);
      } else if (in2 > 0 && in1 === 0) {
        outA = -((enaWired ? enaDuty : in2) / 255);
      }

      let outB = 0;
      if (in3 > 0 && in4 === 0) {
        outB = ((enbWired ? enbDuty : in3) / 255);
      } else if (in4 > 0 && in3 === 0) {
        outB = -((enbWired ? enbDuty : in4) / 255);
      }

      drv.state.outA = outA;
      drv.state.outB = outB;
    }

    // Propagate H-Bridge outputs (or direct MCU drive) to DC Gearmotors
    let leftPwr = 0;
    let rightPwr = 0;
    for (const m of this.components) {
      if (m.type !== "dc_motor") continue;
      const posNet = this.getConnectedEndpoints(`${m.id}:M_POS`, true);
      const negNet = this.getConnectedEndpoints(`${m.id}:M_NEG`, true);

      let pwr = 0;
      for (const drv of this.components) {
        if (drv.type !== "l298n") continue;
        if (posNet.has(`${drv.id}:OUT1`) && negNet.has(`${drv.id}:OUT2`)) pwr = drv.state.outA;
        else if (posNet.has(`${drv.id}:OUT2`) && negNet.has(`${drv.id}:OUT1`)) pwr = -drv.state.outA;
        else if (posNet.has(`${drv.id}:OUT3`) && negNet.has(`${drv.id}:OUT4`)) pwr = drv.state.outB;
        else if (posNet.has(`${drv.id}:OUT4`) && negNet.has(`${drv.id}:OUT3`)) pwr = -drv.state.outB;
      }

      // Direct pin fallback if driven without L298N
      if (pwr === 0) {
        const dPos = this.getNetPwmLevel(`${m.id}:M_POS`);
        const dNeg = this.getNetPwmLevel(`${m.id}:M_NEG`);
        if (dPos > 0 && this.isNetGrounded(`${m.id}:M_NEG`)) pwr = dPos / 255;
        else if (dNeg > 0 && this.isNetGrounded(`${m.id}:M_POS`)) pwr = -dNeg / 255;
      }

      m.state.power = pwr;
      const vScale = (this.robotTelemetry.batteryVoltage || 7.8) / 7.4;
      m.state.rpm = Math.round(pwr * 210 * vScale);
      if (m.state.role === "left") leftPwr = pwr;
      else if (m.state.role === "right") rightPwr = pwr;
    }

    this.robotTelemetry.leftMotorPower = leftPwr;
    this.robotTelemetry.rightMotorPower = rightPwr;
  }

  readEncoderTicks(pinArg) {
    const code = this.resolvePinCode(pinArg);
    const ep = this.findMcuPinEndpointByCode(code);
    if (ep) {
      const net = this.getConnectedEndpoints(ep, true);
      const mot = this.components.find((c) => c.type === "dc_motor" && net.has(`${c.id}:ENC`));
      if (mot) return Math.round(mot.state.encoderTicks || 0);
    }
    const fallback = this.components.find((c) => c.type === "dc_motor");
    return fallback ? Math.round(fallback.state.encoderTicks || 0) : 0;
  }

  isEndpointEnergized(endpoint) {
    return this.getNetPwmLevel(endpoint) > 0;
  }

  emitSerial(text) {
    this.txPulseUntil = performance.now() + 140;
    if (this.onSerialOut) {
      this.onSerialOut(String(text));
    }
  }

  pushSerialInput(line) {
    this.rxPulseUntil = performance.now() + 180;
    this.serialRxBuffer += String(line) + "\n";
  }

  publishIoT(key, value) {
    const k = String(key);
    const existing = this.iotTelemetry.get(k) || { value: null, updatedAt: "", history: [] };
    existing.value = value;
    existing.updatedAt = new Date().toLocaleTimeString();
    const num = Number(value);
    if (!Number.isNaN(num)) {
      existing.history.push(num);
      if (existing.history.length > 30) existing.history.shift();
    }
    this.iotTelemetry.set(k, existing);
    this.iotLogs.unshift({
      time: existing.updatedAt,
      dir: "PUB",
      topic: k,
      payload: String(value)
    });
    if (this.iotLogs.length > 25) this.iotLogs.pop();
  }
}
