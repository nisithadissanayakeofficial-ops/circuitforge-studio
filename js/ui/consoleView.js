/**
 * Multi-Tab Engineering Console:
 * 1. Serial Monitor (bidirectional RX/TX)
 * 2. Serial Plotter & Live Pin Logic/PWM Scope
 * 3. ESP32 Virtual Wi-Fi & IoT Cloud Dashboard (with bidirectional cloud controls)
 * 4. Live Pin State & Voltage Inspector
 */

const TRACE_COLORS = ["#0284c7", "#0d9488", "#d97706", "#7c3aed", "#e11d48", "#2563eb"];

export class ConsoleView {
  constructor(bus) {
    this.bus = bus;
    this.serialEl = document.getElementById("serial-output");
    this.baudEl = document.getElementById("baud-indicator");
    this.diagBar = document.getElementById("diagnostics-bar");
    this.plotterCanvas = document.getElementById("plotter-canvas");
    this.plotterLegend = document.getElementById("plotter-legend");
    this.chkScopePins = document.getElementById("chk-scope-pins");
    this.iotContainer = document.getElementById("iot-dashboard");
    this.iotPill = document.getElementById("iot-status-pill");
    this.pinsWrap = document.getElementById("pins-table-wrap");

    this.serialLineAccum = "";
    this.plotSeries = new Map(); // label -> number[]
    this.maxPoints = 140;
    this.lastIotRenderHash = "";

    this.bus.onSerialOut = (chunk) => this.appendSerialText(chunk);
    this.bindSerialInput();
  }

  bindSerialInput() {
    const form = document.getElementById("serial-input-form");
    const input = document.getElementById("serial-input");
    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = input.value;
      if (!val.trim()) return;
      this.bus.pushSerialInput(val);
      this.appendSystemLine(`> Sent to MCU RX: "${val}"`);
      input.value = "";
    });
  }

  clearAll() {
    this.serialEl.innerHTML = "";
    this.serialLineAccum = "";
    this.plotSeries.clear();
    this.hideDiagnostic();
  }

  showDiagnostic(message, isWarning = false) {
    this.diagBar.textContent = message;
    this.diagBar.classList.toggle("warn", isWarning);
    this.diagBar.classList.remove("hidden");
  }

  hideDiagnostic() {
    this.diagBar.classList.add("hidden");
  }

  appendSystemLine(text, cls = "serial-sys") {
    const span = document.createElement("div");
    span.className = cls;
    span.textContent = text;
    this.serialEl.appendChild(span);
    this.serialEl.scrollTop = this.serialEl.scrollHeight;
  }

  appendSerialText(chunk) {
    this.baudEl.textContent = `${this.bus.baudRate} baud`;
    this.serialEl.appendChild(document.createTextNode(chunk));
    if (this.serialEl.childNodes.length > 450) {
      while (this.serialEl.childNodes.length > 350) {
        this.serialEl.removeChild(this.serialEl.firstChild);
      }
    }
    this.serialEl.scrollTop = this.serialEl.scrollHeight;

    // Parse completed lines for Serial Plotter
    this.serialLineAccum += chunk;
    const lines = this.serialLineAccum.split(/\r?\n/);
    this.serialLineAccum = lines.pop() || "";
    for (const ln of lines) {
      this.ingestPlotterLine(ln.trim());
    }
  }

  ingestPlotterLine(line) {
    if (!line) return;
    // Support "Temp:24.5,Hum:60" OR plain numbers "512, 256"
    const kvMatches = [...line.matchAll(/([A-Za-z0-9_]+)\s*[:=]\s*(-?\d+(?:\.\d+)?)/g)];
    if (kvMatches.length > 0) {
      for (const m of kvMatches) {
        this.pushSeriesPoint(m[1], parseFloat(m[2]));
      }
      return;
    }
    if (/^-?\d+(\.\d+)?(\s*[,\t ]\s*-?\d+(\.\d+)?)*$/.test(line)) {
      const nums = line.split(/[,\t ]+/).map(Number);
      nums.forEach((n, idx) => {
        if (!Number.isNaN(n)) this.pushSeriesPoint(`Serial_${idx + 1}`, n);
      });
    }
  }

  pushSeriesPoint(name, val) {
    if (!this.plotSeries.has(name)) {
      this.plotSeries.set(name, []);
    }
    const arr = this.plotSeries.get(name);
    arr.push(val);
    if (arr.length > this.maxPoints) arr.shift();
  }

  samplePinWaveforms(simRunning) {
    if (!simRunning || !this.chkScopePins?.checked) return;
    const usedPins = new Set();
    for (const w of this.bus.wires) {
      if (w.from.startsWith("mcu:")) usedPins.add(w.from.slice(4));
      if (w.to.startsWith("mcu:")) usedPins.add(w.to.slice(4));
    }
    for (const pid of usedPins) {
      const sp = this.bus.spec.pins.find((p) => p.id === pid);
      if (!sp || typeof sp.code !== "number") continue;
      const st = this.bus.pins.get(sp.code);
      if (st) {
        this.pushSeriesPoint(`Pin_${sp.label}(V)`, Number(st.voltage.toFixed(2)));
      }
    }
  }

  renderPlotter() {
    const cvs = this.plotterCanvas;
    if (!cvs) return;
    const rect = cvs.getBoundingClientRect();
    if (rect.width > 10 && (cvs.width !== Math.floor(rect.width) || cvs.height !== Math.floor(rect.height))) {
      cvs.width = Math.floor(rect.width);
      cvs.height = Math.floor(rect.height);
    }

    const ctx = cvs.getContext("2d");
    const W = cvs.width;
    const H = cvs.height;
    const isDark = document.documentElement.dataset.theme === "dark";
    ctx.fillStyle = isDark ? "#171c26" : "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    // Subtle oscilloscope grid
    ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.1)" : "rgba(100, 116, 139, 0.13)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 36) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const entries = [...this.plotSeries.entries()].filter(([, pts]) => pts.length > 1);
    if (entries.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = "12px sans-serif";
      ctx.fillText("Start simulation to view real-time Serial Plotter & Pin Voltage waveforms...", 18, H / 2);
      return;
    }

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const [, pts] of entries) {
      for (const v of pts) {
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
    if (minVal === maxVal) {
      minVal -= 1;
      maxVal += 1;
    }
    const pad = (maxVal - minVal) * 0.12;
    const lo = minVal - pad;
    const hi = maxVal + pad;

    const legendParts = [];
    entries.forEach(([label, pts], idx) => {
      const col = TRACE_COLORS[idx % TRACE_COLORS.length];
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach((v, i) => {
        const x = (i / (this.maxPoints - 1)) * (W - 16) + 8;
        const y = H - 10 - ((v - lo) / (hi - lo)) * (H - 22);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      const latest = pts[pts.length - 1];
      legendParts.push(`<span style="color:${col};font-weight:700">● ${label}: ${latest}</span>`);
    });

    if (this.plotterLegend) {
      this.plotterLegend.innerHTML = legendParts.join(" &nbsp;|&nbsp; ");
    }
  }

  renderIoTDashboard() {
    const online = this.bus.wifi.connected;
    this.iotPill.textContent = online ? "Wi-Fi Online" : "Offline";
    this.iotPill.className = `iot-pill ${online ? "online" : "offline"}`;

    const telemetryEntries = [...this.bus.iotTelemetry.entries()];
    const stateHash = JSON.stringify({
      online,
      ssid: this.bus.wifi.ssid,
      telemetryEntries,
      controls: this.bus.iotControls,
      board: this.bus.boardType
    });
    if (stateHash === this.lastIotRenderHash) return;
    this.lastIotRenderHash = stateHash;

    const wifiCard = `
      <div class="iot-card">
        <div class="iot-card-label">ESP32 Radio Status</div>
        <div class="iot-card-val" style="font-size:13px;color:${online ? "#34d399" : "#94a3b8"}">
          ${online ? `Connected (${this.bus.wifi.ssid})` : "Disconnected"}
        </div>
        <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-secondary)">
          IP: ${this.bus.wifi.ip} · RSSI: ${online ? `${this.bus.wifi.rssi} dBm` : "--"}
        </div>
      </div>
    `;

    const controlCard = `
      <div class="iot-card">
        <div class="iot-card-label">Cloud → ESP32 Controls</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px">
          <span style="font-size:11px;font-family:var(--font-mono)">cloudSwitch</span>
          <button id="btn-iot-switch" class="btn-mini ${this.bus.iotControls.cloudSwitch ? "btn-mini-add" : ""}">
            ${this.bus.iotControls.cloudSwitch ? "ON (1)" : "OFF (0)"}
          </button>
        </div>
        <div style="margin-top:4px">
          <div style="display:flex;justify-content:space-between;font-size:10.5px;font-family:var(--font-mono)">
            <span>cloudSlider</span><span>${this.bus.iotControls.cloudSlider}</span>
          </div>
          <input type="range" id="rng-iot-slider" min="0" max="180" value="${this.bus.iotControls.cloudSlider}" style="width:100%;accent-color:#10b981"/>
        </div>
      </div>
    `;

    const teleCards = telemetryEntries.length
      ? telemetryEntries
          .map(
            ([k, obj]) => `
        <div class="iot-card">
          <div class="iot-card-label">Topic: ${k}</div>
          <div class="iot-card-val">${obj.value}</div>
          <div style="font-size:10px;color:var(--text-muted)">Updated ${obj.updatedAt}</div>
        </div>`
          )
          .join("")
      : `
        <div class="iot-card" style="grid-column: span 2">
          <div class="iot-card-label">Live Telemetry Stream</div>
          <div style="font-size:11.5px;color:var(--text-secondary);line-height:1.45">
            Switch to <strong>ESP32 DevKit V1</strong> and call <code>WiFi.begin("Lab", "pass")</code> and <code>IoT.publish("temp", 24.5)</code> to stream live sensor data here, or read <code>IoT.read("cloudSwitch")</code>!
          </div>
        </div>`;

    this.iotContainer.innerHTML = wifiCard + controlCard + teleCards;

    this.iotContainer.querySelector("#btn-iot-switch")?.addEventListener("click", () => {
      this.bus.iotControls.cloudSwitch = this.bus.iotControls.cloudSwitch ? 0 : 1;
      this.lastIotRenderHash = "";
      this.renderIoTDashboard();
    });

    this.iotContainer.querySelector("#rng-iot-slider")?.addEventListener("input", (e) => {
      this.bus.iotControls.cloudSlider = Number(e.target.value);
      this.lastIotRenderHash = "";
      this.renderIoTDashboard();
    });
  }

  renderPinsTable() {
    const rows = [];
    for (const p of this.bus.spec.pins) {
      if (typeof p.code !== "number") continue;
      const st = this.bus.pins.get(p.code);
      if (!st) continue;
      const ep = `mcu:${p.id}`;
      const wiredTo = this.bus.wires
        .filter((w) => w.from === ep || w.to === ep)
        .map((w) => (w.from === ep ? w.to : w.from));
      if (wiredTo.length === 0 && st.mode === "INPUT" && st.pwm === 0) continue;

      rows.push(`
        <tr>
          <td style="color:#38bdf8;font-weight:700">${p.label}</td>
          <td>${st.mode}</td>
          <td>${st.pwm > 0 && st.pwm < 255 ? `PWM ${st.pwm}/255` : st.voltage > 0.5 ? "HIGH (1)" : "LOW (0)"}</td>
          <td style="color:#34d399">${st.voltage.toFixed(2)} V</td>
          <td style="color:#94a3b8">${wiredTo.join(", ") || "Internal"}</td>
        </tr>
      `);
    }

    const warnBanner = this.bus.warnings.size
      ? `<div style="margin-bottom:6px;padding:5px 8px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.35);border-radius:6px;color:#fde68a;font-size:11px">
          ⚠️ ${[...this.bus.warnings].join(" | ")}
        </div>`
      : "";

    this.pinsWrap.innerHTML = `
      ${warnBanner}
      <table class="pins-table">
        <thead>
          <tr><th>MCU Pin</th><th>Mode</th><th>Logic / PWM</th><th>Voltage</th><th>Connected To</th></tr>
        </thead>
        <tbody>
          ${rows.length ? rows.join("") : `<tr><td colspan="5" style="color:var(--text-muted);padding:12px">Wire components or start simulation to inspect live GPIO voltages &amp; PWM states.</td></tr>`}
        </tbody>
      </table>
    `;
  }
}
