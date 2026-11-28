/**
 * Syntax-Highlighted C++ / Arduino / ESP32 Code Editor + Snippets + Sketch Code Explainer.
 */

const KEYWORDS = new Set([
  "if", "else", "for", "while", "do", "switch", "case", "default",
  "break", "continue", "return"
]);

const TYPES = new Set([
  "void", "int", "long", "short", "float", "double", "bool", "boolean",
  "char", "byte", "String", "const", "unsigned", "static", "uint8_t", "uint16_t", "uint32_t",
  "Servo", "LiquidCrystal_I2C", "DHT", "Adafruit_NeoPixel", "Adafruit_SSD1306",
  "MPU6050", "Encoder"
]);

const CONSTANTS = new Set([
  "HIGH", "LOW", "INPUT", "OUTPUT", "INPUT_PULLUP", "LED_BUILTIN",
  "A0", "A1", "A2", "A3", "A4", "A5", "true", "false", "DHT11", "DHT22",
  "WL_CONNECTED", "NEO_GRB", "NEO_KHZ800", "WHITE", "SSD1306_WHITE", "SSD1306_SWITCHCAPVCC"
]);

const APIS = new Set([
  "setup", "loop", "pinMode", "digitalWrite", "digitalRead", "analogRead", "analogWrite",
  "ledcSetup", "ledcAttachPin", "ledcAttach", "ledcWrite", "dacWrite",
  "delay", "delayMicroseconds", "millis", "micros", "pulseIn", "tone", "noTone",
  "map", "constrain", "Serial", "WiFi", "IoT"
]);

export const CODE_SNIPPETS = {
  blink: `// Digital Blink Snippet\npinMode(13, OUTPUT);\ndigitalWrite(13, HIGH);\ndelay(400);\ndigitalWrite(13, LOW);\ndelay(400);`,
  pwm: `// Smooth PWM Brightness Fade\nfor (int b = 0; b <= 255; b += 15) {\n  analogWrite(9, b);\n  delay(30);\n}`,
  button: `// Read Tactile Pushbutton (Active LOW with internal pull-up)\npinMode(2, INPUT_PULLUP);\nif (digitalRead(2) == LOW) {\n  Serial.println("Button Pressed!");\n}`,
  pot_servo: `// Map Potentiometer Knob to Servo Angle (0..180)\nint raw = analogRead(A0);\nint angle = map(raw, 0, 1023, 0, 180);\nmyServo.write(angle);`,
  ultrasonic: `// HC-SR04 Ultrasonic Distance Measurement\ndigitalWrite(trigPin, LOW);\ndelayMicroseconds(2);\ndigitalWrite(trigPin, HIGH);\ndelayMicroseconds(10);\ndigitalWrite(trigPin, LOW);\nlong duration = pulseIn(echoPin, HIGH);\nfloat cm = duration / 58.0;`,
  lcd: `// Print to 16x2 I2C LCD (0x27)\nlcd.setCursor(0, 0);\nlcd.print("Distance: ");\nlcd.print(cm);`,
  oled: `// Draw on 128x64 I2C SSD1306 OLED\ndisplay.clearDisplay();\ndisplay.setCursor(0, 0);\ndisplay.println("ESP32 Telemetry");\ndisplay.drawRect(0, 16, 128, 12, WHITE);\ndisplay.fillRect(2, 18, 84, 8, WHITE);\ndisplay.display();`,
  dht: `// Read Temperature & Humidity from DHT22\nfloat temp = dht.readTemperature();\nfloat hum = dht.readHumidity();\nSerial.print("Temp:"); Serial.print(temp);\nSerial.print(",Hum:"); Serial.println(hum);`,
  neopixel: `// Addressable NeoPixel Ring Color Chase\nfor (int i = 0; i < 8; i++) {\n  ring.setPixelColor(i, ring.Color(0, 200, 255));\n  ring.show();\n  delay(70);\n}`,
  esp32_wifi_iot: `// Connect ESP32 to Wi-Fi & Sync Virtual IoT Cloud\nWiFi.begin("CircuitForge_Lab", "pass1234");\nIoT.publish("temperature", 24.8);\nint remoteSwitch = IoT.read("cloudSwitch");`,
  l298n_drive: `// L298N Differential Drive Helper\ndigitalWrite(IN1, leftSpd >= 0 ? HIGH : LOW);\ndigitalWrite(IN2, leftSpd >= 0 ? LOW : HIGH);\nanalogWrite(ENA, constrain(abs(leftSpd), 0, 255));\ndigitalWrite(IN3, rightSpd >= 0 ? HIGH : LOW);\ndigitalWrite(IN4, rightSpd >= 0 ? LOW : HIGH);\nanalogWrite(ENB, constrain(abs(rightSpd), 0, 255));`,
  pid_line: `// 5-Channel Weighted PID Line Error (-2.0 to +2.0)\nfloat s1 = analogRead(A0), s2 = analogRead(A1), s3 = analogRead(A2), s4 = analogRead(A3), s5 = analogRead(A4);\nfloat sum = s1 + s2 + s3 + s4 + s5;\nfloat error = (sum > 120) ? ((-2*s1 - s2 + s4 + 2*s5) / sum) : lastError;\nfloat turn = Kp * error + Kd * (error - lastError);\nlastError = error;`
};

const API_EXPLANATIONS = [
  { pattern: /\bvoid\s+setup\s*\(/, token: "void setup()", desc: "Runs once when the Arduino or ESP32 powers up or resets — ideal for configuring pin modes, Serial, Wi-Fi, and displays." },
  { pattern: /\bvoid\s+loop\s*\(/, token: "void loop()", desc: "Runs repeatedly forever after setup() finishes — forms the main real-time control loop of your embedded firmware." },
  { pattern: /\bpinMode\s*\(/, token: "pinMode(pin, mode)", desc: "Configures a GPIO pin as INPUT, OUTPUT, or INPUT_PULLUP (attaches an internal pull-up resistor to VCC)." },
  { pattern: /\bdigitalWrite\s*\(/, token: "digitalWrite(pin, val)", desc: "Sets an OUTPUT pin to HIGH (5V on Uno, 3.3V on ESP32) or LOW (0V / GND)." },
  { pattern: /\bdigitalRead\s*\(/, token: "digitalRead(pin)", desc: "Reads whether a digital pin is currently HIGH (1) or LOW (0)." },
  { pattern: /\banalogRead\s*\(/, token: "analogRead(pin)", desc: "Measures analog voltage via the ADC: returns 0–1023 on Arduino Uno (10-bit) or 0–4095 on ESP32 (12-bit)." },
  { pattern: /\banalogWrite\s*\(/, token: "analogWrite(pin, duty)", desc: "Outputs a Pulse-Width Modulated (PWM) wave from 0 (0% off) to 255 (100% full power) to dim LEDs or drive actuators." },
  { pattern: /\bledcSetup|ledcWrite\s*\(/, token: "ledcSetup / ledcWrite", desc: "ESP32 hardware LEDC peripheral for high-resolution configurable-frequency PWM generation." },
  { pattern: /\bdelay\s*\(/, token: "delay(ms)", desc: "Pauses sketch execution for the specified number of milliseconds (1000 ms = 1 second)." },
  { pattern: /\bmillis\s*\(/, token: "millis()", desc: "Returns milliseconds elapsed since boot — enables non-blocking multitasking without freezing sensors." },
  { pattern: /\bpulseIn\s*\(/, token: "pulseIn(pin, HIGH)", desc: "Measures how many microseconds a pulse stays HIGH — used with HC-SR04 ECHO to compute sound travel distance." },
  { pattern: /\btone\s*\(/, token: "tone(pin, hz, ms)", desc: "Generates a square-wave audio frequency on a pin to play musical notes or alarms on a Piezo Buzzer." },
  { pattern: /\bmap\s*\(/, token: "map(v, inMin, inMax, outMin, outMax)", desc: "Linearly rescales a number from one range into another (e.g. mapping ADC 0–1023 into Servo 0–180°)." },
  { pattern: /\bSerial\.(begin|print|println|available|readString)/, token: "Serial.*", desc: "UART communication over USB to print telemetry to the Serial Monitor/Plotter or read user commands." },
  { pattern: /\bLiquidCrystal_I2C\b/, token: "LiquidCrystal_I2C", desc: "Controls a 16×2 character LCD over the 2-wire I2C bus (SDA & SCL) at address 0x27." },
  { pattern: /\bAdafruit_SSD1306\b/, token: "Adafruit_SSD1306", desc: "Graphics driver for 128×64 monochrome/two-tone I2C OLED displays; call display.display() to push pixels." },
  { pattern: /\bServo\b/, token: "Servo", desc: "Generates 50Hz hobby servo control pulses (1ms–2ms) to rotate SG90 shafts between 0° and 180°." },
  { pattern: /\bDHT\b/, token: "DHT", desc: "Reads calibrated digital temperature (°C) and relative humidity (%) frames from a DHT22 sensor." },
  { pattern: /\bAdafruit_NeoPixel\b/, token: "Adafruit_NeoPixel", desc: "Drives chained WS2812B RGB LEDs over a single data pin with 24-bit color per pixel." },
  { pattern: /\bWiFi\.begin\s*\(/, token: "WiFi.begin(ssid, pass)", desc: "Connects the ESP32's 2.4 GHz radio to a wireless access point and obtains an IPv4 address." },
  { pattern: /\bIoT\.(publish|read)\s*\(/, token: "IoT.publish / IoT.read", desc: "Streams live ESP32 telemetry to the CircuitForge IoT Cloud tab and reads remote cloud switches/sliders." },
  { pattern: /\bMPU6050\b/, token: "MPU6050", desc: "6-axis inertial sensor providing real-time robot heading getYaw(), ramp tilt getPitch(), and turn rate getGyroZ()." },
  { pattern: /\bEncoder\b/, token: "Encoder", desc: "Counts optical slotted wheel encoder ticks to measure exact distance traveled in centimeters." }
];

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function highlightCpp(code) {
  const tokenRegex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|^\s*#\w+[^\n]*|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?[fFuUlL]*\b|\b[A-Za-z_]\w*\b)/gm;
  let lastIdx = 0;
  let html = "";
  let match;

  while ((match = tokenRegex.exec(code)) !== null) {
    if (match.index > lastIdx) {
      html += escapeHtml(code.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith("//") || tok.startsWith("/*")) {
      html += `<span class="tok-com">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      html += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    } else if (tok.trimStart().startsWith("#")) {
      html += `<span class="tok-pre">${escapeHtml(tok)}</span>`;
    } else if (/^(0x|\d)/.test(tok)) {
      html += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    } else if (KEYWORDS.has(tok)) {
      html += `<span class="tok-kw">${tok}</span>`;
    } else if (TYPES.has(tok)) {
      html += `<span class="tok-type">${tok}</span>`;
    } else if (CONSTANTS.has(tok)) {
      html += `<span class="tok-const">${tok}</span>`;
    } else if (APIS.has(tok)) {
      html += `<span class="tok-api">${tok}</span>`;
    } else {
      const nextChar = code[tokenRegex.lastIndex];
      if (nextChar === "(") {
        html += `<span class="tok-fn">${escapeHtml(tok)}</span>`;
      } else {
        html += escapeHtml(tok);
      }
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < code.length) {
    html += escapeHtml(code.slice(lastIdx));
  }
  if (code.endsWith("\n")) html += " ";
  return html;
}

export class CodeEditor {
  constructor({ onChange, onRunShortcut }) {
    this.textarea = document.getElementById("code-textarea");
    this.highlightCode = document.getElementById("code-highlight-content");
    this.highlightPre = document.getElementById("code-highlight");
    this.gutter = document.getElementById("line-gutter");
    this.activeLineBar = document.getElementById("active-line-highlight");
    this.explainerDrawer = document.getElementById("code-explainer-drawer");

    this.traceEnabled = true;
    this.activeLine = 0;
    this.onChange = onChange;
    this.onRunShortcut = onRunShortcut;

    this.bindEvents();
  }

  getValue() {
    return this.textarea.value;
  }

  setValue(code) {
    this.textarea.value = code;
    this.refreshView();
    if (!this.explainerDrawer.classList.contains("hidden")) {
      this.renderCodeExplanation();
    }
  }

  insertSnippet(snippetKey) {
    const text = CODE_SNIPPETS[snippetKey];
    if (!text) return;
    const start = this.textarea.selectionStart ?? this.textarea.value.length;
    const end = this.textarea.selectionEnd ?? start;
    const val = this.textarea.value;
    this.textarea.value = val.slice(0, start) + "\n" + text + "\n" + val.slice(end);
    this.refreshView();
    if (this.onChange) this.onChange(this.textarea.value);
  }

  setActiveLine(lineNum) {
    this.activeLine = lineNum;
    this.updateActiveLinePosition();
  }

  clearActiveLine() {
    this.activeLine = 0;
    this.activeLineBar.classList.add("hidden");
  }

  updateActiveLinePosition() {
    if (!this.traceEnabled || this.activeLine <= 0) {
      this.activeLineBar.classList.add("hidden");
      return;
    }
    const topPx = 14 + (this.activeLine - 1) * 21 - this.textarea.scrollTop;
    this.activeLineBar.style.top = `${topPx}px`;
    this.activeLineBar.classList.remove("hidden");
  }

  refreshView() {
    const code = this.textarea.value;
    this.highlightCode.innerHTML = highlightCpp(code);
    const lineCount = Math.max(1, code.split("\n").length);
    const nums = [];
    for (let i = 1; i <= lineCount; i++) nums.push(i);
    this.gutter.textContent = nums.join("\n");
    this.syncScroll();
  }

  syncScroll() {
    this.highlightPre.scrollTop = this.textarea.scrollTop;
    this.highlightPre.scrollLeft = this.textarea.scrollLeft;
    this.gutter.scrollTop = this.textarea.scrollTop;
    this.updateActiveLinePosition();
  }

  toggleExplainer() {
    const willOpen = this.explainerDrawer.classList.contains("hidden");
    if (willOpen) {
      this.renderCodeExplanation();
      this.explainerDrawer.classList.remove("hidden");
    } else {
      this.explainerDrawer.classList.add("hidden");
    }
    return willOpen;
  }

  renderCodeExplanation() {
    const code = this.textarea.value;
    const matches = API_EXPLANATIONS.filter((item) => item.pattern.test(code));
    if (matches.length === 0) {
      this.explainerDrawer.innerHTML = `<div style="color:var(--text-secondary)">Write Arduino or ESP32 functions in the editor above to see interactive line-by-line API explanations here.</div>`;
      return;
    }
    this.explainerDrawer.innerHTML =
      `<div style="font-weight:700;color:var(--accent-cyan);margin-bottom:2px">📖 Functions &amp; Hardware Objects Used in This Sketch (${matches.length})</div>` +
      matches
        .map(
          (m) => `<div class="explainer-item"><code>${escapeHtml(m.token)}</code><span>${escapeHtml(m.desc)}</span></div>`
        )
        .join("");
  }

  bindEvents() {
    this.textarea.addEventListener("input", () => {
      this.refreshView();
      if (!this.explainerDrawer.classList.contains("hidden")) {
        this.renderCodeExplanation();
      }
      if (this.onChange) this.onChange(this.textarea.value);
    });

    this.textarea.addEventListener("scroll", () => this.syncScroll());

    this.textarea.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (this.onRunShortcut) this.onRunShortcut();
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        const val = this.textarea.value;
        this.textarea.value = val.slice(0, start) + "  " + val.slice(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + 2;
        this.refreshView();
        return;
      }

      if (e.key === "Enter") {
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        const val = this.textarea.value;
        const lineStart = val.lastIndexOf("\n", start - 1) + 1;
        const currentLine = val.slice(lineStart, start);
        const indentMatch = currentLine.match(/^\s*/);
        let indent = indentMatch ? indentMatch[0] : "";
        if (currentLine.trimEnd().endsWith("{")) {
          indent += "  ";
        }
        e.preventDefault();
        this.textarea.value = val.slice(0, start) + "\n" + indent + val.slice(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + 1 + indent.length;
        this.refreshView();
      }
    });
  }
}
