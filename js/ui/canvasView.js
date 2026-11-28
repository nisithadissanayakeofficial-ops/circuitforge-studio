/**
 * Interactive Workbench Renderer:
 * - Realistic Arduino Uno R3 & ESP32 DevKit V1 boards with live LEDs & clickable buttons
 * - 13 interactive hardware components with sliders, buttons, rotary dials, LCD & OLED displays
 * - Smooth jumper wire routing, live voltage/PWM probes, pan & zoom
 */
import { BOARD_SPECS } from "../simulator/hardwareBus.js";
import { getComponentDef } from "../components/catalog.js";

const LED_HEX = {
  red: "#ef4444",
  green: "#22c55e",
  blue: "#3b82f6",
  yellow: "#eab308",
  white: "#f8fafc"
};

export class CanvasView {
  constructor({ bus, onStateMutated, onOpenGuide, onRequestReset }) {
    this.bus = bus;
    this.onStateMutated = onStateMutated;
    this.onOpenGuide = onOpenGuide;
    this.onRequestReset = onRequestReset;

    this.viewport = document.getElementById("workbench-viewport");
    this.world = document.getElementById("workbench-world");
    this.wiresSvg = document.getElementById("wires-svg");
    this.wiresLayer = document.getElementById("wires-layer");
    this.wirePreview = document.getElementById("wire-preview");
    this.objectsLayer = document.getElementById("objects-layer");
    this.tooltip = document.getElementById("pin-tooltip");
    this.inspector = document.getElementById("selection-inspector");
    this.hintEl = document.getElementById("canvas-hint");

    // Pan & Zoom State
    this.zoom = 1.0;
    this.panX = 40;
    this.panY = 55;
    this.mcuPos = { x: 80, y: 120 };

    // Interaction State
    this.activeWireColor = "#ef4444";
    this.showLiveProbes = true;
    this.wiringStart = null; // endpoint string e.g. "mcu:D13" or "led_1:A"
    this.selectedItem = null; // { kind: 'comp'|'wire', id }
    this.dragState = null;

    this.nodeElements = new Map(); // id -> HTMLElement
    this.pinElements = new Map();  // endpoint -> HTMLElement

    this.bindViewportEvents();
  }

  applyTransform() {
    this.world.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    const readout = document.getElementById("zoom-readout");
    if (readout) readout.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  setZoom(nextZoom, focalClientX = null, focalClientY = null) {
    const clamped = Math.max(0.45, Math.min(1.85, nextZoom));
    if (focalClientX !== null && focalClientY !== null) {
      const rect = this.viewport.getBoundingClientRect();
      const vx = focalClientX - rect.left;
      const vy = focalClientY - rect.top;
      const worldX = (vx - this.panX) / this.zoom;
      const worldY = (vy - this.panY) / this.zoom;
      this.zoom = clamped;
      this.panX = vx - worldX * this.zoom;
      this.panY = vy - worldY * this.zoom;
    } else {
      this.zoom = clamped;
    }
    this.applyTransform();
  }

  fitToContent() {
    const boxes = [{ x: this.mcuPos.x, y: this.mcuPos.y, w: 280, h: 290 }];
    for (const c of this.bus.components) {
      const def = getComponentDef(c.type);
      if (def) boxes.push({ x: c.x, y: c.y, w: def.width, h: def.height + 30 });
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of boxes) {
      minX = Math.min(minX, b.x - 20);
      minY = Math.min(minY, b.y - 30);
      maxX = Math.max(maxX, b.x + b.w + 25);
      maxY = Math.max(maxY, b.y + b.h + 25);
    }
    const rect = this.viewport.getBoundingClientRect();
    const contentW = Math.max(360, maxX - minX);
    const contentH = Math.max(280, maxY - minY);
    const scale = Math.min((rect.width - 40) / contentW, (rect.height - 90) / contentH, 1.12);
    this.zoom = Math.max(0.55, Math.round(scale * 100) / 100);
    this.panX = Math.round((rect.width - contentW * this.zoom) / 2 - minX * this.zoom);
    this.panY = Math.round(52 + (rect.height - 70 - contentH * this.zoom) / 2 - minY * this.zoom);
    this.applyTransform();
  }

  clientToWorld(clientX, clientY) {
    const rect = this.viewport.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.panX) / this.zoom,
      y: (clientY - rect.top - this.panY) / this.zoom
    };
  }

  bindViewportEvents() {
    this.viewport.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      this.setZoom(this.zoom * factor, e.clientX, e.clientY);
    }, { passive: false });

    this.viewport.addEventListener("pointerdown", (e) => {
      if (e.target === this.viewport || e.target === this.world || e.target === this.objectsLayer) {
        if (this.wiringStart) {
          this.cancelWiring();
          return;
        }
        this.selectItem(null);
        this.viewport.classList.add("panning");
        this.dragState = {
          mode: "pan",
          startX: e.clientX,
          startY: e.clientY,
          origPanX: this.panX,
          origPanY: this.panY
        };
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (this.wiringStart) {
        const pt = this.clientToWorld(e.clientX, e.clientY);
        const startCoords = this.getEndpointCoords(this.wiringStart);
        if (startCoords) {
          this.wirePreview.setAttribute("d", this.computeWirePath(startCoords.x, startCoords.y, pt.x, pt.y));
          this.wirePreview.style.stroke = this.activeWireColor;
          this.wirePreview.classList.remove("hidden");
        }
      }

      if (!this.dragState) return;
      if (this.dragState.mode === "pan") {
        this.panX = this.dragState.origPanX + (e.clientX - this.dragState.startX);
        this.panY = this.dragState.origPanY + (e.clientY - this.dragState.startY);
        this.applyTransform();
      } else if (this.dragState.mode === "node") {
        const dx = (e.clientX - this.dragState.startX) / this.zoom;
        const dy = (e.clientY - this.dragState.startY) / this.zoom;
        const nx = Math.round((this.dragState.origX + dx) / 10) * 10;
        const ny = Math.round((this.dragState.origY + dy) / 10) * 10;
        if (this.dragState.target === "mcu") {
          this.mcuPos.x = nx;
          this.mcuPos.y = ny;
          const mcuEl = this.nodeElements.get("mcu");
          if (mcuEl) {
            mcuEl.style.left = `${nx}px`;
            mcuEl.style.top = `${ny}px`;
          }
        } else {
          const comp = this.bus.components.find((c) => c.id === this.dragState.target);
          if (comp) {
            comp.x = nx;
            comp.y = ny;
            const el = this.nodeElements.get(comp.id);
            if (el) {
              el.style.left = `${nx}px`;
              el.style.top = `${ny}px`;
            }
          }
        }
        this.renderWires();
      }
    });

    window.addEventListener("pointerup", () => {
      if (this.dragState) {
        const changed = this.dragState.mode === "node";
        this.dragState = null;
        this.viewport.classList.remove("panning");
        if (changed && this.onStateMutated) this.onStateMutated();
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.wiringStart) {
        this.cancelWiring();
      }
      if ((e.key === "Delete" || e.key === "Backspace") && this.selectedItem) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === "TEXTAREA" || activeTag === "INPUT" || activeTag === "SELECT") return;
        e.preventDefault();
        this.deleteSelectedItem();
      }
    });
  }

  cancelWiring() {
    if (this.wiringStart) {
      const prevEl = this.pinElements.get(this.wiringStart);
      if (prevEl) prevEl.classList.remove("wiring-source");
    }
    this.wiringStart = null;
    this.wirePreview.classList.add("hidden");
    this.hintEl.textContent =
      "Tip: Click any pin to start a jumper wire. Interact directly with buttons, knobs & sensors while simulation runs!";
  }

  handlePinClick(endpoint, e) {
    e.stopPropagation();
    if (!this.wiringStart) {
      this.wiringStart = endpoint;
      const pinEl = this.pinElements.get(endpoint);
      if (pinEl) pinEl.classList.add("wiring-source");
      this.hintEl.textContent = `Wiring from ${endpoint.replace(":", " · ")} — click destination pin to connect, or press Esc to cancel.`;
      return;
    }

    if (this.wiringStart === endpoint) {
      this.cancelWiring();
      return;
    }

    // Prevent duplicate identical wire
    const dup = this.bus.wires.some(
      (w) =>
        (w.from === this.wiringStart && w.to === endpoint) ||
        (w.from === endpoint && w.to === this.wiringStart)
    );
    if (!dup) {
      let autoColor = this.activeWireColor;
      if (this.wiringStart.includes("GND") || endpoint.includes("GND") || endpoint.endsWith(":C") || endpoint.endsWith(":NEG")) {
        autoColor = "#94a3b8";
      } else if (this.wiringStart.includes("5V") || this.wiringStart.includes("3V3") || endpoint.includes("VCC")) {
        autoColor = "#ef4444";
      }
      this.bus.wires.push({
        id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        from: this.wiringStart,
        to: endpoint,
        color: autoColor
      });
      this.bus.propagateHardware();
      if (this.onStateMutated) this.onStateMutated();
    }

    this.cancelWiring();
    this.updateConnectedPinMarkers();
    this.renderWires();
  }

  getEndpointCoords(endpoint) {
    const [owner, pinId] = endpoint.split(":");
    if (owner === "mcu") {
      const specPin = this.bus.spec.pins.find((p) => p.id === pinId);
      if (!specPin) return null;
      return { x: this.mcuPos.x + specPin.x, y: this.mcuPos.y + specPin.y, side: specPin.side };
    }
    const comp = this.bus.components.find((c) => c.id === owner);
    if (!comp) return null;
    const def = getComponentDef(comp.type);
    const pin = def?.pins.find((p) => p.id === pinId);
    if (!pin) return null;
    return { x: comp.x + pin.x, y: comp.y + pin.y, side: "bottom" };
  }

  computeWirePath(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const sag = Math.min(85, Math.max(24, dist * 0.28));
    // Clean schematic-style smooth cubic curve
    if (Math.abs(dx) > Math.abs(dy)) {
      const cx1 = x1 + dx * 0.42;
      const cy1 = y1 + (dy >= 0 ? sag * 0.35 : -sag * 0.35);
      const cx2 = x2 - dx * 0.42;
      const cy2 = y2 - (dy >= 0 ? sag * 0.35 : -sag * 0.35);
      return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
    }
    const cx1 = x1;
    const cy1 = y1 + (y2 > y1 ? sag : -sag);
    const cx2 = x2;
    const cy2 = y2 + (y1 > y2 ? sag : -sag);
    return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  }

  rebuildAll() {
    this.objectsLayer.innerHTML = "";
    this.nodeElements.clear();
    this.pinElements.clear();

    this.renderMcuNode();
    for (const comp of this.bus.components) {
      this.renderComponentNode(comp);
    }
    this.updateConnectedPinMarkers();
    this.renderWires();
    this.applyTransform();
    this.renderSelectionInspector();
  }

  renderMcuNode() {
    const spec = this.bus.spec;
    const el = document.createElement("div");
    el.className = "hw-node";
    el.style.left = `${this.mcuPos.x}px`;
    el.style.top = `${this.mcuPos.y}px`;

    if (this.bus.boardType === "uno") {
      el.style.width = "280px";
      el.style.height = "220px";
      el.innerHTML = `
        <div class="hw-title-tag">Arduino Uno R3 (ATmega328P)</div>
        <div class="hw-card-frame">
          <svg width="280" height="220" viewBox="0 0 280 220">
            <!-- Teal Uno PCB -->
            <rect x="8" y="6" width="264" height="208" rx="10" fill="#0b6477" stroke="#14919b" stroke-width="2"/>
            <rect x="14" y="12" width="252" height="196" rx="7" fill="#0e7490" opacity="0.55"/>
            <!-- USB Type-B Port -->
            <rect x="0" y="38" width="34" height="44" rx="3" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>
            <rect x="5" y="45" width="22" height="30" rx="2" fill="#94a3b8"/>
            <!-- DC Barrel Jack -->
            <rect x="0" y="142" width="38" height="36" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
            <!-- Pin Header Plastic Strips -->
            <rect x="18" y="10" width="246" height="12" rx="2" fill="#0f172a"/>
            <rect x="58" y="198" width="78" height="12" rx="2" fill="#0f172a"/>
            <rect x="162" y="198" width="94" height="12" rx="2" fill="#0f172a"/>
            <!-- ATmega328P DIP IC -->
            <rect x="114" y="114" width="126" height="38" rx="3" fill="#18181b" stroke="#3f3f46" stroke-width="1.2"/>
            <circle cx="122" cy="133" r="3" fill="#3f3f46"/>
            <text x="177" y="137" fill="#a1a1aa" font-family="monospace" font-size="9" text-anchor="middle">ATMEGA328P-PU</text>
            <!-- 16MHz Crystal -->
            <rect x="76" y="118" width="24" height="12" rx="6" fill="#e2e8f0" stroke="#94a3b8"/>
            <text x="88" y="126.5" fill="#334155" font-family="monospace" font-size="6.5" text-anchor="middle">16M</text>
            <!-- Reset Button -->
            <g id="mcu-reset-btn" class="tactile-cap" style="cursor:pointer">
              <rect x="20" y="18" width="0" height="0"/>
              <rect x="42" y="42" width="22" height="22" rx="4" fill="#e2e8f0" stroke="#475569"/>
              <circle cx="53" cy="53" r="6.5" fill="#ef4444"/>
            </g>
            <text x="53" y="74" fill="#cffafe" font-family="monospace" font-size="7.5" text-anchor="middle">RESET</text>
            <!-- Built-in Status LEDs -->
            <circle id="uno-led-l" cx="114" cy="64" r="4.5" fill="#451a03" stroke="#78350f"/>
            <text x="124" y="67" fill="#e0f2fe" font-family="monospace" font-size="8.5" font-weight="bold">L (13)</text>
            <circle id="uno-led-tx" cx="114" cy="80" r="3.6" fill="#451a03"/>
            <text x="123" y="83" fill="#bae6fd" font-family="monospace" font-size="7.5">TX</text>
            <circle id="uno-led-rx" cx="114" cy="93" r="3.6" fill="#451a03"/>
            <text x="123" y="96" fill="#bae6fd" font-family="monospace" font-size="7.5">RX</text>
            <circle id="uno-led-on" cx="236" cy="78" r="4.2" fill="#22c55e"/>
            <text x="236" y="92" fill="#bbf7d0" font-family="monospace" font-size="7.5" text-anchor="middle">ON</text>
            <!-- Silkscreen Branding -->
            <text x="190" y="64" fill="#ffffff" font-family="sans-serif" font-weight="800" font-size="14" text-anchor="middle">UNO R3</text>
            <text x="190" y="78" fill="#a5f3fc" font-family="monospace" font-size="8" text-anchor="middle">VIRTUAL ARDUINO</text>
            <!-- Top Pin Labels -->
            <text x="24" y="34" fill="#cbd5e1" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
            <text x="40" y="34" fill="#fde047" font-family="monospace" font-size="7.5" text-anchor="middle">13</text>
            <text x="56" y="34" fill="#e2e8f0" font-family="monospace" font-size="7.5" text-anchor="middle">12</text>
            <text x="72" y="34" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">~11</text>
            <text x="88" y="34" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">~10</text>
            <text x="104" y="34" fill="#7dd3fc" font-family="monospace" font-size="7.5" text-anchor="middle">~9</text>
            <text x="120" y="34" fill="#e2e8f0" font-family="monospace" font-size="7.5" text-anchor="middle">8</text>
            <text x="144" y="34" fill="#e2e8f0" font-family="monospace" font-size="7.5" text-anchor="middle">7</text>
            <text x="160" y="34" fill="#7dd3fc" font-family="monospace" font-size="7.5" text-anchor="middle">~6</text>
            <text x="176" y="34" fill="#7dd3fc" font-family="monospace" font-size="7.5" text-anchor="middle">~5</text>
            <text x="192" y="34" fill="#e2e8f0" font-family="monospace" font-size="7.5" text-anchor="middle">4</text>
            <text x="208" y="34" fill="#7dd3fc" font-family="monospace" font-size="7.5" text-anchor="middle">~3</text>
            <text x="224" y="34" fill="#e2e8f0" font-family="monospace" font-size="7.5" text-anchor="middle">2</text>
            <text x="240" y="34" fill="#cbd5e1" font-family="monospace" font-size="7" text-anchor="middle">TX</text>
            <text x="256" y="34" fill="#cbd5e1" font-family="monospace" font-size="7" text-anchor="middle">RX</text>
            <!-- Bottom Pin Labels -->
            <text x="64" y="193" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">3V3</text>
            <text x="80" y="193" fill="#fca5a5" font-family="monospace" font-size="7.5" text-anchor="middle">5V</text>
            <text x="96" y="193" fill="#cbd5e1" font-family="monospace" font-size="6.5" text-anchor="middle">GND</text>
            <text x="112" y="193" fill="#cbd5e1" font-family="monospace" font-size="6.5" text-anchor="middle">GND</text>
            <text x="128" y="193" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">VIN</text>
            <text x="168" y="193" fill="#fdba74" font-family="monospace" font-size="7.5" text-anchor="middle">A0</text>
            <text x="184" y="193" fill="#fdba74" font-family="monospace" font-size="7.5" text-anchor="middle">A1</text>
            <text x="200" y="193" fill="#fdba74" font-family="monospace" font-size="7.5" text-anchor="middle">A2</text>
            <text x="216" y="193" fill="#fdba74" font-family="monospace" font-size="7.5" text-anchor="middle">A3</text>
            <text x="232" y="193" fill="#86efac" font-family="monospace" font-size="7" text-anchor="middle">A4</text>
            <text x="248" y="193" fill="#86efac" font-family="monospace" font-size="7" text-anchor="middle">A5</text>
          </svg>
        </div>
      `;
    } else {
      el.style.width = "170px";
      el.style.height = "290px";
      const labelRows = spec.pins
        .map((p) => {
          const isLeft = p.side === "left";
          const lx = isLeft ? 26 : 144;
          const anchor = isLeft ? "start" : "end";
          const color = p.caps.includes("PWR")
            ? "#fca5a5"
            : p.caps.includes("GND")
            ? "#94a3b8"
            : p.caps.includes("I2C")
            ? "#86efac"
            : p.caps.includes("ADC")
            ? "#fdba74"
            : "#e2e8f0";
          return `<text x="${lx}" y="${p.y + 3}" fill="${color}" font-family="monospace" font-size="7.5" text-anchor="${anchor}">${p.label}</text>`;
        })
        .join("");

      el.innerHTML = `
        <div class="hw-title-tag">ESP32 DevKit V1 (Wi-Fi + BLE)</div>
        <div class="hw-card-frame">
          <svg width="170" height="290" viewBox="0 0 170 290">
            <!-- Matte Black ESP32 PCB -->
            <rect x="4" y="6" width="162" height="276" rx="9" fill="#111827" stroke="#334155" stroke-width="2"/>
            <!-- PCB Meander Antenna + WiFi Radio Arcs -->
            <rect x="42" y="10" width="86" height="24" rx="3" fill="#090d16" stroke="#1e293b"/>
            <path d="M52 28V16h10v12h10V16h10v12h10V16h10v12h12" fill="none" stroke="#eab308" stroke-width="1.6"/>
            <g id="esp32-wifi-waves" opacity="0.15">
              <path d="M73 8 a16 12 0 0 1 24 0" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"/>
              <path d="M66 3 a26 18 0 0 1 38 0" fill="none" stroke="#22d3ee" stroke-width="1.5" stroke-linecap="round"/>
            </g>
            <!-- Metallic ESP-WROOM-32 Shield -->
            <rect x="42" y="36" width="86" height="78" rx="4" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.5"/>
            <text x="85" y="72" fill="#1e293b" font-family="monospace" font-weight="700" font-size="9" text-anchor="middle">ESP-WROOM-32</text>
            <text x="85" y="85" fill="#475569" font-family="monospace" font-size="7.5" text-anchor="middle">240MHz DualCore</text>
            <!-- Pin Labels -->
            ${labelRows}
            <!-- Built-in LEDs -->
            <circle id="esp-led-pwr" cx="68" cy="248" r="3.6" fill="#ef4444"/>
            <text x="68" y="260" fill="#fca5a5" font-family="monospace" font-size="6.5" text-anchor="middle">PWR</text>
            <circle id="esp-led-d2" cx="102" cy="248" r="4" fill="#1e3a8a" stroke="#3b82f6"/>
            <text x="102" y="260" fill="#93c5fd" font-family="monospace" font-size="6.5" text-anchor="middle">D2</text>
            <!-- EN & BOOT Tactile Buttons -->
            <g id="mcu-reset-btn" style="cursor:pointer">
              <rect x="34" y="264" width="22" height="14" rx="2.5" fill="#cbd5e1"/>
              <circle cx="45" cy="271" r="4" fill="#1e293b"/>
            </g>
            <text x="45" y="240" fill="#94a3b8" font-family="monospace" font-size="6.5" text-anchor="middle">EN</text>
            <g id="esp-boot-btn" style="cursor:pointer">
              <rect x="114" y="264" width="22" height="14" rx="2.5" fill="#cbd5e1"/>
              <circle cx="125" cy="271" r="4" fill="#1e293b"/>
            </g>
            <text x="125" y="240" fill="#94a3b8" font-family="monospace" font-size="6.5" text-anchor="middle">BOOT</text>
            <!-- Micro USB Port -->
            <rect x="67" y="272" width="36" height="15" rx="2" fill="#94a3b8" stroke="#475569"/>
          </svg>
        </div>
      `;
    }

    // Bind MCU drag
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".hw-pin") || e.target.closest("#mcu-reset-btn") || e.target.closest("#esp-boot-btn")) return;
      e.stopPropagation();
      this.selectItem(null);
      this.dragState = {
        mode: "node",
        target: "mcu",
        startX: e.clientX,
        startY: e.clientY,
        origX: this.mcuPos.x,
        origY: this.mcuPos.y
      };
    });

    // Reset button
    const resetBtn = el.querySelector("#mcu-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this.onRequestReset) this.onRequestReset();
      });
    }

    // ESP32 BOOT button (GPIO 0 active LOW)
    const bootBtn = el.querySelector("#esp-boot-btn");
    if (bootBtn) {
      bootBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this.bus.bootButtonPressed = true;
      });
      window.addEventListener("pointerup", () => {
        this.bus.bootButtonPressed = false;
      });
    }

    // Create interactive pin sockets
    for (const p of spec.pins) {
      const endpoint = `mcu:${p.id}`;
      const pinEl = this.createPinSocket(endpoint, p.x, p.y, p.caps[0], `${spec.name} · ${p.label}`, `Capabilities: ${p.caps.join(", ")} ${typeof p.code === "number" ? `| Code: ${p.alias || p.code}` : ""}`);
      el.appendChild(pinEl);
    }

    this.objectsLayer.appendChild(el);
    this.nodeElements.set("mcu", el);
  }

  createPinSocket(endpoint, x, y, capTag, tooltipTitle, tooltipMeta) {
    const pinEl = document.createElement("div");
    let cls = "hw-pin";
    const norm = String(capTag || "").toLowerCase();
    if (norm === "pwr" || norm === "power") cls += " pin-power";
    else if (norm === "gnd") cls += " pin-gnd";
    else if (norm === "adc") cls += " pin-adc";
    else if (norm === "i2c") cls += " pin-i2c";
    else cls += " pin-pwm";

    pinEl.className = cls;
    pinEl.style.left = `${x}px`;
    pinEl.style.top = `${y}px`;
    pinEl.dataset.endpoint = endpoint;

    const badge = document.createElement("div");
    badge.className = "pin-probe-badge hidden";
    pinEl.appendChild(badge);

    pinEl.addEventListener("pointerenter", (e) => {
      this.showPinTooltip(e.clientX, e.clientY, tooltipTitle, tooltipMeta, endpoint);
      this.focusWiresForEndpoint(endpoint);
    });
    pinEl.addEventListener("pointermove", (e) => {
      this.movePinTooltip(e.clientX, e.clientY);
    });
    pinEl.addEventListener("pointerleave", () => {
      this.tooltip.classList.add("hidden");
      this.clearWireFocus();
    });
    pinEl.addEventListener("click", (e) => this.handlePinClick(endpoint, e));

    this.pinElements.set(endpoint, pinEl);
    return pinEl;
  }

  showPinTooltip(cx, cy, title, meta, endpoint) {
    let liveLine = "";
    if (endpoint.startsWith("mcu:")) {
      const pid = endpoint.slice(4);
      const sp = this.bus.spec.pins.find((s) => s.id === pid);
      if (sp && typeof sp.code === "number") {
        const st = this.bus.pins.get(sp.code);
        if (st) {
          liveLine = `<div style="margin-top:3px;color:#34d399;font-family:monospace">${st.mode} · ${st.voltage.toFixed(2)}V · PWM ${st.pwm}/255</div>`;
        }
      }
    }
    this.tooltip.innerHTML = `
      <div class="pin-tooltip-title">${title}</div>
      <div class="pin-tooltip-meta">${meta}${liveLine}</div>
    `;
    this.tooltip.classList.remove("hidden");
    this.movePinTooltip(cx, cy);
  }

  movePinTooltip(cx, cy) {
    this.tooltip.style.left = `${cx + 14}px`;
    this.tooltip.style.top = `${cy + 14}px`;
  }

  renderComponentNode(comp) {
    const def = getComponentDef(comp.type);
    if (!def) return;

    const el = document.createElement("div");
    el.className = "hw-node";
    if (this.selectedItem?.kind === "comp" && this.selectedItem.id === comp.id) {
      el.classList.add("selected");
    }
    el.style.left = `${comp.x}px`;
    el.style.top = `${comp.y}px`;
    el.style.width = `${def.width}px`;
    el.style.height = `${def.height}px`;

    el.innerHTML = `
      <div class="hw-title-tag">${def.name}</div>
      <div class="hw-card-frame">${this.buildComponentMarkup(comp, def)}</div>
    `;

    // Bind Component Specific Interactive Controls
    this.bindComponentControls(comp, el);

    // Drag & Selection
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".hw-pin") || e.target.closest("input") || e.target.closest(".no-drag")) return;
      e.stopPropagation();
      this.selectItem({ kind: "comp", id: comp.id });
      this.dragState = {
        mode: "node",
        target: comp.id,
        startX: e.clientX,
        startY: e.clientY,
        origX: comp.x,
        origY: comp.y
      };
    });

    // Add pin sockets
    for (const p of def.pins) {
      const ep = `${comp.id}:${p.id}`;
      const pinEl = this.createPinSocket(ep, p.x, p.y, p.type, `${def.name} · ${p.label}`, `Terminal ${p.id}`);
      el.appendChild(pinEl);
    }

    this.objectsLayer.appendChild(el);
    this.nodeElements.set(comp.id, el);
  }

  buildComponentMarkup(comp, def) {
    switch (comp.type) {
      case "led": {
        const hex = LED_HEX[comp.state.color] || "#ef4444";
        return `
          <svg width="68" height="86" viewBox="0 0 68 86">
            <circle class="led-glow-halo" cx="34" cy="30" r="24" fill="${hex}" opacity="0"/>
            <line x1="24" y1="52" x2="24" y2="78" stroke="#94a3b8" stroke-width="2.5"/>
            <line x1="44" y1="52" x2="44" y2="78" stroke="#94a3b8" stroke-width="2.5"/>
            <path class="led-dome" d="M18 32a16 16 0 0 1 32 0v18H18V32z" fill="${hex}" fill-opacity="0.32" stroke="${hex}" stroke-width="2"/>
            <rect x="15" y="48" width="38" height="5" rx="2" fill="${hex}" opacity="0.65"/>
            <text x="20" y="70" fill="#94a3b8" font-family="monospace" font-size="8">+</text>
            <text x="48" y="70" fill="#94a3b8" font-family="monospace" font-size="8">−</text>
          </svg>
        `;
      }

      case "rgb_led":
        return `
          <svg width="88" height="92" viewBox="0 0 88 92">
            <circle class="rgb-glow-halo" cx="44" cy="30" r="26" fill="#ffffff" opacity="0"/>
            <line x1="16" y1="54" x2="16" y2="82" stroke="#ef4444" stroke-width="2"/>
            <line x1="35" y1="54" x2="35" y2="82" stroke="#94a3b8" stroke-width="2.5"/>
            <line x1="53" y1="54" x2="53" y2="82" stroke="#22c55e" stroke-width="2"/>
            <line x1="72" y1="54" x2="72" y2="82" stroke="#3b82f6" stroke-width="2"/>
            <path class="rgb-dome" d="M26 32a18 18 0 0 1 36 0v20H26V32z" fill="#cbd5e1" fill-opacity="0.25" stroke="#94a3b8" stroke-width="2"/>
            <text x="16" y="73" fill="#fca5a5" font-family="monospace" font-size="7.5" text-anchor="middle">R</text>
            <text x="35" y="73" fill="#cbd5e1" font-family="monospace" font-size="7" text-anchor="middle">−</text>
            <text x="53" y="73" fill="#86efac" font-family="monospace" font-size="7.5" text-anchor="middle">G</text>
            <text x="72" y="73" fill="#93c5fd" font-family="monospace" font-size="7.5" text-anchor="middle">B</text>
          </svg>
        `;

      case "neopixel": {
        const ledsMarkup = Array.from({ length: 8 }, (_, idx) => {
          const ang = (idx / 8) * Math.PI * 2 - Math.PI / 2;
          const cx = 63 + Math.cos(ang) * 37;
          const cy = 58 + Math.sin(ang) * 37;
          return `<circle class="neo-px" data-px="${idx}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.5" fill="#1e293b" stroke="#475569" stroke-width="1.3"/>`;
        }).join("");
        return `
          <svg width="126" height="138" viewBox="0 0 126 138">
            <circle cx="63" cy="58" r="52" fill="#0f172a" stroke="#334155" stroke-width="2"/>
            <circle cx="63" cy="58" r="22" fill="#080c14" stroke="#1e293b" stroke-width="1.5"/>
            ${ledsMarkup}
            <rect x="22" y="112" width="82" height="20" rx="4" fill="#111827" stroke="#334155"/>
            <text x="34" y="121" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">VCC</text>
            <text x="63" y="121" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">DIN</text>
            <text x="92" y="121" fill="#94a3b8" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
          </svg>
        `;
      }

      case "lcd1602":
        return `
          <div style="width:218px;height:106px;background:#14532d;border:2px solid #22c55e;border-radius:7px;padding:10px 10px 10px 30px;position:relative;box-shadow:0 8px 20px rgba(0,0,0,0.45)">
            <div style="position:absolute;left:4px;top:21px;font-family:monospace;font-size:6.5px;color:#bbf7d0;line-height:18px">
              GND<br/>VCC<br/>SDA<br/>SCL
            </div>
            <div class="lcd-screen off">${comp.state.lines[0]}\n${comp.state.lines[1]}</div>
            <div style="font-family:monospace;font-size:8px;color:#86efac;margin-top:5px;display:flex;justify-content:space-between">
              <span>16×2 I2C LCD</span><span>0x27</span>
            </div>
          </div>
        `;

      case "oled":
        return `
          <div style="width:164px;height:120px;background:#1e3a8a;border:2px solid #3b82f6;border-radius:7px;padding:26px 16px 8px;position:relative;box-shadow:0 8px 20px rgba(0,0,0,0.45)">
            <div style="position:absolute;top:2px;left:36px;right:20px;display:flex;justify-content:space-around;font-family:monospace;font-size:7px;color:#bfdbfe">
              <span>GND</span><span>VCC</span><span>SCL</span><span>SDA</span>
            </div>
            <canvas class="oled-canvas" width="128" height="64" style="width:128px;height:64px"></canvas>
            <div style="font-family:monospace;font-size:7.5px;color:#93c5fd;text-align:center;margin-top:4px">SSD1306 128×64 I2C</div>
          </div>
        `;

      case "ultrasonic":
        return `
          <div style="position:relative;width:148px;height:112px">
            <div class="hw-interactive-overlay no-drag" style="top:-34px;left:8px;right:8px">
              <div class="hw-slider-pill">
                <div class="hw-slider-row">
                  <span>Target</span>
                  <strong class="ultra-val">${comp.state.distanceCm} cm</strong>
                </div>
                <input type="range" class="ultra-slider" min="2" max="400" value="${comp.state.distanceCm}" />
              </div>
            </div>
            <svg width="148" height="112" viewBox="0 0 148 112">
              <rect x="6" y="14" width="136" height="78" rx="6" fill="#0284c7" stroke="#38bdf8" stroke-width="1.8"/>
              <!-- Ultrasonic Transducers -->
              <circle cx="40" cy="52" r="24" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
              <circle cx="40" cy="52" r="16" fill="#334155"/>
              <circle cx="108" cy="52" r="24" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
              <circle cx="108" cy="52" r="16" fill="#334155"/>
              <path class="ultra-waves" d="M52 10 Q74 -2 96 10" fill="none" stroke="#22d3ee" stroke-width="2" opacity="0.25"/>
              <text x="74" y="28" fill="#e0f2fe" font-family="monospace" font-size="8" font-weight="bold" text-anchor="middle">HC-SR04</text>
              <text x="42" y="96" fill="#fde047" font-family="monospace" font-size="6.8" text-anchor="middle">VCC</text>
              <text x="64" y="96" fill="#fde047" font-family="monospace" font-size="6.8" text-anchor="middle">TRIG</text>
              <text x="86" y="96" fill="#fde047" font-family="monospace" font-size="6.8" text-anchor="middle">ECHO</text>
              <text x="108" y="96" fill="#fde047" font-family="monospace" font-size="6.8" text-anchor="middle">GND</text>
            </svg>
          </div>
        `;

      case "dht22":
        return `
          <div style="position:relative;width:128px;height:136px">
            <svg width="128" height="136" viewBox="0 0 128 136">
              <rect x="16" y="6" width="96" height="108" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>
              <rect x="24" y="14" width="80" height="32" rx="3" fill="#e2e8f0"/>
              <line x1="34" y1="18" x2="34" y2="42" stroke="#94a3b8" stroke-width="2"/>
              <line x1="50" y1="18" x2="50" y2="42" stroke="#94a3b8" stroke-width="2"/>
              <line x1="66" y1="18" x2="66" y2="42" stroke="#94a3b8" stroke-width="2"/>
              <line x1="82" y1="18" x2="82" y2="42" stroke="#94a3b8" stroke-width="2"/>
              <line x1="94" y1="18" x2="94" y2="42" stroke="#94a3b8" stroke-width="2"/>
              <text x="34" y="119" fill="#475569" font-family="monospace" font-size="7" text-anchor="middle">VCC</text>
              <text x="64" y="119" fill="#0284c7" font-family="monospace" font-size="7" text-anchor="middle">DATA</text>
              <text x="94" y="119" fill="#475569" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
            </svg>
            <div class="hw-interactive-overlay no-drag" style="top:50px;left:20px;width:88px;background:rgba(15,23,42,0.92);border-radius:5px;padding:4px 6px">
              <div class="hw-slider-row" style="font-size:9px"><span>🌡️</span><span class="dht-t-val">${comp.state.temperature}°C</span></div>
              <input type="range" class="dht-t-slider" min="-20" max="65" step="0.5" value="${comp.state.temperature}" style="width:100%;height:3px;accent-color:#f97316"/>
              <div class="hw-slider-row" style="font-size:9px;margin-top:2px"><span>💧</span><span class="dht-h-val">${comp.state.humidity}%</span></div>
              <input type="range" class="dht-h-slider" min="0" max="100" step="1" value="${comp.state.humidity}" style="width:100%;height:3px;accent-color:#38bdf8"/>
            </div>
          </div>
        `;

      case "ldr":
        return `
          <div style="position:relative;width:122px;height:116px">
            <svg width="122" height="116" viewBox="0 0 122 116">
              <rect x="10" y="8" width="102" height="90" rx="7" fill="#1e293b" stroke="#475569" stroke-width="2"/>
              <circle class="ldr-cell" cx="61" cy="36" r="18" fill="#7c2d12" stroke="#fb923c" stroke-width="2"/>
              <path d="M51 30h20l-20 6h20l-20 6h20" fill="none" stroke="#fed7aa" stroke-width="1.6"/>
              <text x="26" y="94" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">VCC</text>
              <text x="50" y="94" fill="#94a3b8" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
              <text x="74" y="94" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">DO</text>
              <text x="98" y="94" fill="#fdba74" font-family="monospace" font-size="7" text-anchor="middle">AO</text>
            </svg>
            <div class="hw-interactive-overlay no-drag" style="top:58px;left:16px;width:90px">
              <div class="hw-slider-row" style="font-size:9px"><span>☀️</span><span class="ldr-val">${comp.state.lux} lx</span></div>
              <input type="range" class="ldr-slider" min="0" max="1000" value="${comp.state.lux}" style="width:100%;height:4px;accent-color:#facc15"/>
            </div>
          </div>
        `;

      case "servo":
        return `
          <svg width="118" height="110" viewBox="0 0 118 110">
            <rect x="20" y="22" width="78" height="58" rx="6" fill="#1d4ed8" stroke="#60a5fa" stroke-width="1.8"/>
            <rect x="10" y="38" width="98" height="12" rx="3" fill="#1e40af"/>
            <circle cx="58" cy="48" r="17" fill="#1e3a8a" stroke="#93c5fd" stroke-width="1.4"/>
            <!-- Rotating Horn -->
            <g class="servo-horn" transform="translate(58,48) rotate(${comp.state.angle - 90})">
              <rect x="-5" y="-34" width="10" height="42" rx="5" fill="#f8fafc" stroke="#64748b" stroke-width="1.4"/>
              <circle cx="0" cy="-26" r="2" fill="#475569"/>
              <circle cx="0" cy="-18" r="2" fill="#475569"/>
              <circle cx="0" cy="0" r="4" fill="#ef4444"/>
            </g>
            <text class="servo-angle-text" x="58" y="75" fill="#dbeafe" font-family="monospace" font-size="9" font-weight="bold" text-anchor="middle">${comp.state.angle}°</text>
            <text x="32" y="92" fill="#94a3b8" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
            <text x="58" y="92" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">VCC</text>
            <text x="84" y="92" fill="#fdba74" font-family="monospace" font-size="7" text-anchor="middle">PWM</text>
          </svg>
        `;

      case "buzzer":
        return `
          <svg width="84" height="90" viewBox="0 0 84 90">
            <circle class="buzzer-ring" cx="42" cy="38" r="32" fill="none" stroke="#22d3ee" stroke-width="2" opacity="0"/>
            <circle cx="42" cy="38" r="26" fill="#18181b" stroke="#52525b" stroke-width="2"/>
            <circle cx="42" cy="38" r="8" fill="#09090b" stroke="#3f3f46"/>
            <text class="buzzer-hz" x="42" y="20" fill="#67e8f9" font-family="monospace" font-size="8" text-anchor="middle"></text>
            <text x="28" y="73" fill="#fca5a5" font-family="monospace" font-size="8" text-anchor="middle">+</text>
            <text x="56" y="73" fill="#94a3b8" font-family="monospace" font-size="8" text-anchor="middle">−</text>
          </svg>
        `;

      case "button":
        return `
          <svg width="74" height="76" viewBox="0 0 74 76">
            <rect x="14" y="14" width="46" height="48" rx="6" fill="#334155" stroke="#64748b" stroke-width="2"/>
            <circle cx="22" cy="22" r="2.5" fill="#94a3b8"/>
            <circle cx="52" cy="22" r="2.5" fill="#94a3b8"/>
            <circle cx="22" cy="54" r="2.5" fill="#94a3b8"/>
            <circle cx="52" cy="54" r="2.5" fill="#94a3b8"/>
            <g class="btn-plunger no-drag" style="cursor:pointer">
              <circle class="btn-cap" cx="37" cy="38" r="14" fill="${comp.state.pressed ? "#10b981" : "#ef4444"}" stroke="#f8fafc" stroke-width="1.5"/>
            </g>
          </svg>
        `;

      case "potentiometer": {
        const deg = -135 + (comp.state.value / 100) * 270;
        return `
          <div style="position:relative;width:118px;height:114px">
            <svg width="118" height="114" viewBox="0 0 118 114">
              <rect x="16" y="8" width="86" height="86" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
              <circle cx="59" cy="44" r="25" fill="#0f172a" stroke="#38bdf8" stroke-width="1.8"/>
              <g class="pot-dial" transform="translate(59,44) rotate(${deg})">
                <circle cx="0" cy="0" r="18" fill="#334155"/>
                <rect x="-2" y="-17" width="4" height="12" rx="2" fill="#22d3ee"/>
              </g>
              <text x="32" y="96" fill="#94a3b8" font-family="monospace" font-size="7" text-anchor="middle">GND</text>
              <text x="59" y="96" fill="#fdba74" font-family="monospace" font-size="7" text-anchor="middle">SIG</text>
              <text x="86" y="96" fill="#fca5a5" font-family="monospace" font-size="7" text-anchor="middle">VCC</text>
            </svg>
            <div class="hw-interactive-overlay no-drag" style="top:69px;left:22px;width:74px">
              <input type="range" class="pot-slider" min="0" max="100" value="${comp.state.value}" style="width:100%;height:4px;accent-color:#22d3ee"/>
            </div>
          </div>
        `;
      }

      case "resistor": {
        const bands = comp.state.ohms === 10000
          ? ["#92400e", "#000000", "#f97316"]
          : comp.state.ohms === 1000
          ? ["#92400e", "#000000", "#ef4444"]
          : ["#ef4444", "#ef4444", "#92400e"];
        const label = comp.state.ohms >= 1000 ? `${comp.state.ohms / 1000}kΩ` : `${comp.state.ohms}Ω`;
        return `
          <svg width="92" height="36" viewBox="0 0 92 36">
            <line x1="8" y1="18" x2="24" y2="18" stroke="#cbd5e1" stroke-width="2.6"/>
            <line x1="68" y1="18" x2="84" y2="18" stroke="#cbd5e1" stroke-width="2.6"/>
            <rect x="23" y="9" width="46" height="18" rx="6" fill="#fde68a" stroke="#b45309" stroke-width="1.5"/>
            <rect x="31" y="9.5" width="4.5" height="17" fill="${bands[0]}"/>
            <rect x="40" y="9.5" width="4.5" height="17" fill="${bands[1]}"/>
            <rect x="49" y="9.5" width="4.5" height="17" fill="${bands[2]}"/>
            <rect x="60" y="9.5" width="3.5" height="17" fill="#eab308"/>
            <text x="46" y="34" fill="#94a3b8" font-family="monospace" font-size="7.5" text-anchor="middle">${label}</text>
          </svg>
        `;
      }

      case "l298n":
        return `
          <svg width="176" height="146" viewBox="0 0 176 146">
            <rect x="10" y="8" width="156" height="128" rx="7" fill="#991b1b" stroke="#ef4444" stroke-width="2"/>
            <!-- Black Aluminum Heatsink -->
            <rect x="58" y="18" width="60" height="54" rx="4" fill="#18181b" stroke="#52525b" stroke-width="1.5"/>
            <line x1="68" y1="20" x2="68" y2="70" stroke="#3f3f46" stroke-width="3"/>
            <line x1="81" y1="20" x2="81" y2="70" stroke="#3f3f46" stroke-width="3"/>
            <line x1="95" y1="20" x2="95" y2="70" stroke="#3f3f46" stroke-width="3"/>
            <line x1="108" y1="20" x2="108" y2="70" stroke="#3f3f46" stroke-width="3"/>
            <!-- Screw Terminal Blocks -->
            <rect x="8" y="28" width="26" height="56" rx="2" fill="#1d4ed8" stroke="#60a5fa"/>
            <rect x="142" y="28" width="26" height="56" rx="2" fill="#1d4ed8" stroke="#60a5fa"/>
            <text x="88" y="88" fill="#fecaca" font-family="monospace" font-size="9" font-weight="bold" text-anchor="middle">L298N H-BRIDGE</text>
            <text class="l298n-status" x="88" y="102" fill="#fde047" font-family="monospace" font-size="7.5" text-anchor="middle">A:0% | B:0%</text>
            <!-- Pin Labels -->
            <text x="20" y="125" fill="#fca5a5" font-family="monospace" font-size="6.5" text-anchor="middle">VMS</text>
            <text x="38" y="125" fill="#cbd5e1" font-family="monospace" font-size="6.5" text-anchor="middle">GND</text>
            <text x="62" y="125" fill="#7dd3fc" font-family="monospace" font-size="6.5" text-anchor="middle">ENA</text>
            <text x="80" y="125" fill="#fde047" font-family="monospace" font-size="6.5" text-anchor="middle">IN1</text>
            <text x="98" y="125" fill="#fde047" font-family="monospace" font-size="6.5" text-anchor="middle">IN2</text>
            <text x="116" y="125" fill="#fde047" font-family="monospace" font-size="6.5" text-anchor="middle">IN3</text>
            <text x="134" y="125" fill="#fde047" font-family="monospace" font-size="6.5" text-anchor="middle">IN4</text>
            <text x="152" y="125" fill="#7dd3fc" font-family="monospace" font-size="6.5" text-anchor="middle">ENB</text>
          </svg>
        `;

      case "dc_motor": {
        const roleTag = comp.state.role === "right" ? "RIGHT WHEEL" : "LEFT WHEEL";
        return `
          <svg width="124" height="98" viewBox="0 0 124 98">
            <!-- Yellow TT Gearbox -->
            <rect x="14" y="20" width="76" height="56" rx="7" fill="#eab308" stroke="#fef08a" stroke-width="1.6"/>
            <text x="50" y="36" fill="#422006" font-family="monospace" font-size="7.5" font-weight="bold" text-anchor="middle">${roleTag}</text>
            <text class="motor-rpm-label" x="50" y="50" fill="#1e293b" font-family="monospace" font-size="8" font-weight="bold" text-anchor="middle">0 RPM</text>
            <!-- Rubber Tire w/ Spokes -->
            <g class="motor-wheel" transform="translate(94,48) rotate(0)">
              <circle cx="0" cy="0" r="24" fill="#18181b" stroke="#475569" stroke-width="3"/>
              <circle cx="0" cy="0" r="14" fill="#eab308"/>
              <line x1="-14" y1="0" x2="14" y2="0" stroke="#18181b" stroke-width="2.5"/>
              <line x1="0" y1="-14" x2="0" y2="14" stroke="#18181b" stroke-width="2.5"/>
            </g>
            <text x="26" y="39" fill="#422006" font-family="monospace" font-size="7.5" font-weight="bold">M+</text>
            <text x="26" y="66" fill="#422006" font-family="monospace" font-size="7.5" font-weight="bold">M−</text>
            <text x="62" y="84" fill="#93c5fd" font-family="monospace" font-size="6.8" text-anchor="middle">ENC</text>
          </svg>
        `;
      }

      case "ir_array": {
        const dots = [0, 1, 2, 3, 4]
          .map((i) => {
            const cx = 36 + i * 30;
            const on = (comp.state.readings?.[i] ?? 0) >= (comp.state.threshold ?? 0.48);
            return `
              <g class="ir-ch-toggle no-drag" data-ch="${i}" style="cursor:pointer">
                <rect x="${cx - 10}" y="14" width="20" height="26" rx="3" fill="#090d16" stroke="#475569"/>
                <circle cx="${cx - 4}" cy="24" r="3.2" fill="#38bdf8"/>
                <circle cx="${cx + 4}" cy="24" r="3.2" fill="#1e293b" stroke="#94a3b8"/>
                <circle class="ir-led-${i}" cx="${cx}" cy="48" r="4" fill="${on ? "#ef4444" : "#1e293b"}"/>
              </g>
            `;
          })
          .join("");
        return `
          <svg width="192" height="96" viewBox="0 0 192 96">
            <rect x="6" y="8" width="180" height="78" rx="7" fill="#0f172a" stroke="#38bdf8" stroke-width="1.8"/>
            ${dots}
            <text x="22" y="76" fill="#fca5a5" font-family="monospace" font-size="6.8" text-anchor="middle">VCC</text>
            <text x="44" y="76" fill="#94a3b8" font-family="monospace" font-size="6.8" text-anchor="middle">GND</text>
            <text x="74" y="76" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">S1</text>
            <text x="96" y="76" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">S2</text>
            <text x="118" y="76" fill="#fde047" font-family="monospace" font-size="7" text-anchor="middle">S3</text>
            <text x="140" y="76" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">S4</text>
            <text x="162" y="76" fill="#7dd3fc" font-family="monospace" font-size="7" text-anchor="middle">S5</text>
          </svg>
        `;
      }

      case "ir_single":
        return `
          <svg width="104" height="98" viewBox="0 0 104 98">
            <rect x="8" y="8" width="88" height="80" rx="6" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.8"/>
            <rect x="34" y="14" width="36" height="22" rx="3" fill="#090d16"/>
            <circle cx="44" cy="25" r="4.5" fill="#38bdf8"/>
            <circle cx="60" cy="25" r="4.5" fill="#334155"/>
            <circle class="ir-single-led" cx="52" cy="48" r="4.5" fill="#1e293b"/>
            <text x="52" y="63" fill="#bfdbfe" font-family="monospace" font-size="7.5" text-anchor="middle">TCRT5000 (${(comp.state.positionRole || "left").toUpperCase()})</text>
            <text x="20" y="79" fill="#fca5a5" font-family="monospace" font-size="6.5" text-anchor="middle">VCC</text>
            <text x="42" y="79" fill="#cbd5e1" font-family="monospace" font-size="6.5" text-anchor="middle">GND</text>
            <text x="64" y="79" fill="#7dd3fc" font-family="monospace" font-size="6.5" text-anchor="middle">DO</text>
            <text x="86" y="79" fill="#fdba74" font-family="monospace" font-size="6.5" text-anchor="middle">AO</text>
          </svg>
        `;

      case "mpu6050":
        return `
          <svg width="118" height="92" viewBox="0 0 118 92">
            <rect x="8" y="8" width="102" height="74" rx="6" fill="#1e40af" stroke="#60a5fa" stroke-width="1.8"/>
            <rect x="44" y="24" width="30" height="26" rx="3" fill="#090d16" stroke="#475569"/>
            <text x="59" y="40" fill="#93c5fd" font-family="monospace" font-size="7" text-anchor="middle">MPU6050</text>
            <text class="mpu-readout" x="59" y="61" fill="#fde047" font-family="monospace" font-size="7.5" text-anchor="middle">Yaw: 0°</text>
            <text x="24" y="75" fill="#fca5a5" font-family="monospace" font-size="6.5" text-anchor="middle">VCC</text>
            <text x="48" y="75" fill="#cbd5e1" font-family="monospace" font-size="6.5" text-anchor="middle">GND</text>
            <text x="72" y="75" fill="#86efac" font-family="monospace" font-size="6.5" text-anchor="middle">SCL</text>
            <text x="96" y="75" fill="#86efac" font-family="monospace" font-size="6.5" text-anchor="middle">SDA</text>
          </svg>
        `;

      case "battery_pack":
        return `
          <div style="position:relative;width:122px;height:86px">
            <svg width="122" height="86" viewBox="0 0 122 86">
              <rect x="10" y="8" width="102" height="68" rx="8" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/>
              <rect x="18" y="16" width="86" height="22" rx="4" fill="#0f172a"/>
              <text class="bat-val" x="61" y="31" fill="#34d399" font-family="monospace" font-size="9.5" font-weight="bold" text-anchor="middle">2S LiPo ${Number(comp.state.voltage || 7.8).toFixed(1)}V</text>
              <text x="36" y="70" fill="#fca5a5" font-family="monospace" font-size="7.5" font-weight="bold" text-anchor="middle">V+</text>
              <text x="86" y="70" fill="#94a3b8" font-family="monospace" font-size="7.5" font-weight="bold" text-anchor="middle">GND</text>
            </svg>
            <div class="hw-interactive-overlay no-drag" style="top:41px;left:20px;width:82px">
              <input type="range" class="bat-slider" min="6.0" max="8.4" step="0.1" value="${comp.state.voltage || 7.8}" style="width:100%;height:4px;accent-color:#10b981"/>
            </div>
          </div>
        `;

      default:
        return "";
    }
  }

  bindComponentControls(comp, el) {
    if (comp.type === "button") {
      const plunger = el.querySelector(".btn-plunger");
      const cap = el.querySelector(".btn-cap");
      const updateVisual = () => {
        if (cap) cap.setAttribute("fill", comp.state.pressed ? "#10b981" : "#ef4444");
        this.bus.propagateHardware();
      };
      plunger?.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (e.shiftKey) {
          comp.state.latched = !comp.state.latched;
          comp.state.pressed = comp.state.latched;
        } else {
          comp.state.pressed = true;
        }
        updateVisual();
      });
      window.addEventListener("pointerup", () => {
        if (!comp.state.latched && comp.state.pressed) {
          comp.state.pressed = false;
          updateVisual();
        }
      });
    } else if (comp.type === "potentiometer") {
      const slider = el.querySelector(".pot-slider");
      const dial = el.querySelector(".pot-dial");
      slider?.addEventListener("input", (e) => {
        comp.state.value = Number(e.target.value);
        const deg = -135 + (comp.state.value / 100) * 270;
        dial?.setAttribute("transform", `translate(59,44) rotate(${deg})`);
      });
    } else if (comp.type === "ultrasonic") {
      const slider = el.querySelector(".ultra-slider");
      const valLabel = el.querySelector(".ultra-val");
      slider?.addEventListener("input", (e) => {
        comp.state.distanceCm = Number(e.target.value);
        if (valLabel) valLabel.textContent = `${comp.state.distanceCm} cm`;
      });
    } else if (comp.type === "dht22") {
      const tSlider = el.querySelector(".dht-t-slider");
      const hSlider = el.querySelector(".dht-h-slider");
      const tVal = el.querySelector(".dht-t-val");
      const hVal = el.querySelector(".dht-h-val");
      tSlider?.addEventListener("input", (e) => {
        comp.state.temperature = Number(e.target.value);
        if (tVal) tVal.textContent = `${comp.state.temperature}°C`;
      });
      hSlider?.addEventListener("input", (e) => {
        comp.state.humidity = Number(e.target.value);
        if (hVal) hVal.textContent = `${comp.state.humidity}%`;
      });
    } else if (comp.type === "ldr") {
      const slider = el.querySelector(".ldr-slider");
      const valEl = el.querySelector(".ldr-val");
      slider?.addEventListener("input", (e) => {
        comp.state.lux = Number(e.target.value);
        if (valEl) valEl.textContent = `${comp.state.lux} lx`;
      });
    } else if (comp.type === "battery_pack") {
      const slider = el.querySelector(".bat-slider");
      const valEl = el.querySelector(".bat-val");
      slider?.addEventListener("input", (e) => {
        comp.state.voltage = Number(e.target.value);
        this.bus.robotTelemetry.batteryVoltage = comp.state.voltage;
        if (valEl) valEl.textContent = `2S LiPo ${comp.state.voltage.toFixed(1)}V`;
      });
    } else if (comp.type === "ir_array") {
      // Allow clicking individual IR sensors on workbench to toggle test black/white manually
      el.querySelectorAll(".ir-ch-toggle").forEach((gEl) => {
        gEl.addEventListener("click", (e) => {
          e.stopPropagation();
          const idx = Number(gEl.dataset.ch);
          comp.state.readings[idx] = comp.state.readings[idx] >= 0.48 ? 0.05 : 0.92;
        });
      });
    }
  }

  updateConnectedPinMarkers() {
    const used = new Set();
    for (const w of this.bus.wires) {
      used.add(w.from);
      used.add(w.to);
    }
    for (const [ep, el] of this.pinElements.entries()) {
      el.classList.toggle("connected", used.has(ep));
    }
  }

  renderWires() {
    this.wiresLayer.innerHTML = "";
    for (const w of this.bus.wires) {
      const p1 = this.getEndpointCoords(w.from);
      const p2 = this.getEndpointCoords(w.to);
      if (!p1 || !p2) continue;

      const d = this.computeWirePath(p1.x, p1.y, p2.x, p2.y);
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", `wire-group${this.selectedItem?.kind === "wire" && this.selectedItem.id === w.id ? " selected" : ""}`);
      g.dataset.wireId = w.id;

      const hit = document.createElementNS("http://www.w3.org/2000/svg", "path");
      hit.setAttribute("class", "wire-hit");
      hit.setAttribute("d", d);

      const shadow = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shadow.setAttribute("class", "wire-shadow");
      shadow.setAttribute("d", d);

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "wire-path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", w.color || "#38bdf8");

      const pulse = document.createElementNS("http://www.w3.org/2000/svg", "path");
      pulse.setAttribute("class", "wire-pulse");
      pulse.setAttribute("d", d);
      pulse.dataset.from = w.from;

      g.appendChild(hit);
      g.appendChild(shadow);
      g.appendChild(path);
      g.appendChild(pulse);

      g.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectItem({ kind: "wire", id: w.id });
      });

      g.addEventListener("pointerenter", () => {
        this.focusWireById(w.id, `${w.from.replace(":", " · ")}  ↔  ${w.to.replace(":", " · ")}`);
      });
      g.addEventListener("pointerleave", () => {
        this.clearWireFocus();
      });

      this.wiresLayer.appendChild(g);
    }
  }

  focusWireById(wireId, label) {
    this.wiresLayer.classList.add("wires-layer-focus");
    for (const g of this.wiresLayer.querySelectorAll(".wire-group")) {
      g.classList.toggle("wire-focused", g.dataset.wireId === wireId);
    }
    if (this.hintEl && !this.wiringStart && label) {
      this.hintEl.textContent = `Wire Connection: ${label}`;
    }
  }

  focusWiresForEndpoint(endpoint) {
    const matchingIds = new Set(
      this.bus.wires.filter((w) => w.from === endpoint || w.to === endpoint).map((w) => w.id)
    );
    if (matchingIds.size === 0) return;
    this.wiresLayer.classList.add("wires-layer-focus");
    for (const g of this.wiresLayer.querySelectorAll(".wire-group")) {
      g.classList.toggle("wire-focused", matchingIds.has(g.dataset.wireId));
    }
  }

  clearWireFocus() {
    this.wiresLayer.classList.remove("wires-layer-focus");
    for (const g of this.wiresLayer.querySelectorAll(".wire-group")) {
      g.classList.remove("wire-focused");
    }
    if (this.hintEl && !this.wiringStart) {
      this.hintEl.textContent = "Click any two pins to connect a wire. Hover any wire or pin to trace its connection.";
    }
  }

  selectItem(item) {
    this.selectedItem = item;
    for (const [id, el] of this.nodeElements.entries()) {
      el.classList.toggle("selected", item?.kind === "comp" && item.id === id);
    }
    for (const g of this.wiresLayer.querySelectorAll(".wire-group")) {
      g.classList.toggle("selected", item?.kind === "wire" && item.id === g.dataset.wireId);
    }
    this.renderSelectionInspector();
  }

  deleteSelectedItem() {
    if (!this.selectedItem) return;
    if (this.selectedItem.kind === "wire") {
      this.bus.wires = this.bus.wires.filter((w) => w.id !== this.selectedItem.id);
    } else if (this.selectedItem.kind === "comp") {
      const cid = this.selectedItem.id;
      this.bus.components = this.bus.components.filter((c) => c.id !== cid);
      this.bus.wires = this.bus.wires.filter((w) => !w.from.startsWith(`${cid}:`) && !w.to.startsWith(`${cid}:`));
    }
    this.selectedItem = null;
    this.bus.propagateHardware();
    this.rebuildAll();
    if (this.onStateMutated) this.onStateMutated();
  }

  renderSelectionInspector() {
    if (!this.selectedItem) {
      this.inspector.classList.add("hidden");
      return;
    }

    if (this.selectedItem.kind === "wire") {
      const wire = this.bus.wires.find((w) => w.id === this.selectedItem.id);
      if (!wire) {
        this.inspector.classList.add("hidden");
        return;
      }
      this.inspector.innerHTML = `
        <strong>Jumper Wire</strong>
        <span style="color:var(--text-secondary);font-family:var(--font-mono);font-size:11px">${wire.from} ↔ ${wire.to}</span>
        <button id="insp-recolor-wire" class="btn-mini">Apply Selected Color</button>
        <button id="insp-del" class="btn-mini" style="color:#fca5a5;border-color:rgba(239,68,68,0.4)">Delete (Del)</button>
      `;
      this.inspector.classList.remove("hidden");
      this.inspector.querySelector("#insp-recolor-wire")?.addEventListener("click", () => {
        wire.color = this.activeWireColor;
        this.renderWires();
      });
      this.inspector.querySelector("#insp-del")?.addEventListener("click", () => this.deleteSelectedItem());
      return;
    }

    const comp = this.bus.components.find((c) => c.id === this.selectedItem.id);
    const def = comp ? getComponentDef(comp.type) : null;
    if (!comp || !def) {
      this.inspector.classList.add("hidden");
      return;
    }

    let extraControls = "";
    if (comp.type === "led") {
      extraControls = `
        <select id="insp-led-color" class="select-compact">
          ${["red", "green", "blue", "yellow", "white"]
            .map((col) => `<option value="${col}" ${comp.state.color === col ? "selected" : ""}>${col.toUpperCase()}</option>`)
            .join("")}
        </select>
      `;
    } else if (comp.type === "resistor") {
      extraControls = `
        <select id="insp-res-ohms" class="select-compact">
          ${[220, 1000, 10000]
            .map((r) => `<option value="${r}" ${comp.state.ohms === r ? "selected" : ""}>${r >= 1000 ? `${r / 1000}kΩ` : `${r}Ω`}</option>`)
            .join("")}
        </select>
      `;
    } else if (comp.type === "button") {
      extraControls = `
        <button id="insp-btn-latch" class="btn-mini">${comp.state.latched ? "Unlatch Button" : "Latch Hold"}</button>
      `;
    } else if (comp.type === "dc_motor") {
      extraControls = `
        <select id="insp-motor-role" class="select-compact" title="Assign wheel role in 2D Robot Arena">
          <option value="left" ${comp.state.role === "left" ? "selected" : ""}>Left Drive Wheel</option>
          <option value="right" ${comp.state.role === "right" ? "selected" : ""}>Right Drive Wheel</option>
        </select>
      `;
    } else if (comp.type === "ir_single") {
      extraControls = `
        <select id="insp-ir-role" class="select-compact" title="Sensor mounting position on robot chassis">
          <option value="left" ${comp.state.positionRole === "left" ? "selected" : ""}>Left Front Sensor</option>
          <option value="center" ${comp.state.positionRole === "center" ? "selected" : ""}>Center Sensor</option>
          <option value="right" ${comp.state.positionRole === "right" ? "selected" : ""}>Right Front Sensor</option>
        </select>
      `;
    }

    this.inspector.innerHTML = `
      <strong>${def.icon} ${def.name}</strong>
      ${extraControls}
      <button id="insp-learn" class="btn-mini" style="color:var(--accent-cyan)">? How it Works</button>
      <button id="insp-del" class="btn-mini" style="color:#fca5a5;border-color:rgba(239,68,68,0.4)">Delete</button>
    `;
    this.inspector.classList.remove("hidden");

    this.inspector.querySelector("#insp-led-color")?.addEventListener("change", (e) => {
      comp.state.color = e.target.value;
      this.rebuildAll();
    });
    this.inspector.querySelector("#insp-res-ohms")?.addEventListener("change", (e) => {
      comp.state.ohms = Number(e.target.value);
      this.rebuildAll();
    });
    this.inspector.querySelector("#insp-btn-latch")?.addEventListener("click", () => {
      comp.state.latched = !comp.state.latched;
      comp.state.pressed = comp.state.latched;
      this.bus.propagateHardware();
      this.rebuildAll();
    });
    this.inspector.querySelector("#insp-motor-role")?.addEventListener("change", (e) => {
      comp.state.role = e.target.value;
      this.bus.propagateHardware();
      this.rebuildAll();
    });
    this.inspector.querySelector("#insp-ir-role")?.addEventListener("change", (e) => {
      comp.state.positionRole = e.target.value;
      this.rebuildAll();
    });
    this.inspector.querySelector("#insp-learn")?.addEventListener("click", () => {
      if (this.onOpenGuide) this.onOpenGuide(comp.type);
    });
    this.inspector.querySelector("#insp-del")?.addEventListener("click", () => this.deleteSelectedItem());
  }

  /**
   * High-frequency visual refresh loop (60fps) updating LED glows, LCD/OLED screens, Servo horn, probes & wire pulses.
   */
  syncLiveHardwareVisuals(simRunning) {
    const now = performance.now();
    const mcuEl = this.nodeElements.get("mcu");

    // 1. Update MCU Built-in LEDs
    if (mcuEl) {
      if (this.bus.boardType === "uno") {
        const pin13 = this.bus.pins.get(13);
        const lLed = mcuEl.querySelector("#uno-led-l");
        if (lLed && pin13) {
          const b = pin13.pwm / 255;
          lLed.setAttribute("fill", b > 0.05 ? "#f59e0b" : "#451a03");
          lLed.style.filter = b > 0.05 ? `drop-shadow(0 0 ${4 + b * 6}px #fbbf24)` : "none";
        }
        const txLed = mcuEl.querySelector("#uno-led-tx");
        const rxLed = mcuEl.querySelector("#uno-led-rx");
        if (txLed) txLed.setAttribute("fill", now < this.bus.txPulseUntil ? "#fbbf24" : "#451a03");
        if (rxLed) rxLed.setAttribute("fill", now < this.bus.rxPulseUntil ? "#fbbf24" : "#451a03");
      } else {
        const pin2 = this.bus.pins.get(2);
        const d2Led = mcuEl.querySelector("#esp-led-d2");
        if (d2Led && pin2) {
          const b = pin2.pwm / 255;
          d2Led.setAttribute("fill", b > 0.05 ? "#38bdf8" : "#1e3a8a");
          d2Led.style.filter = b > 0.05 ? `drop-shadow(0 0 ${5 + b * 7}px #38bdf8)` : "none";
        }
        const waves = mcuEl.querySelector("#esp32-wifi-waves");
        if (waves) {
          waves.setAttribute("opacity", this.bus.wifi.connected ? (0.55 + 0.4 * Math.sin(now / 220)).toFixed(2) : "0.14");
        }
      }
    }

    // 2. Update Placed Hardware Objects
    for (const comp of this.bus.components) {
      const el = this.nodeElements.get(comp.id);
      if (!el) continue;

      if (comp.type === "led") {
        const hex = LED_HEX[comp.state.color] || "#ef4444";
        const b = simRunning ? comp.state.brightness : 0;
        const halo = el.querySelector(".led-glow-halo");
        const dome = el.querySelector(".led-dome");
        if (halo) halo.setAttribute("opacity", (b * 0.55).toFixed(2));
        if (dome) dome.setAttribute("fill-opacity", (0.28 + b * 0.72).toFixed(2));
      } else if (comp.type === "rgb_led") {
        const { r, g, b } = simRunning ? comp.state : { r: 0, g: 0, b: 0 };
        const mag = Math.max(r, g, b) / 255;
        const col = `rgb(${r}, ${g}, ${b})`;
        const halo = el.querySelector(".rgb-glow-halo");
        const dome = el.querySelector(".rgb-dome");
        if (halo) {
          halo.setAttribute("fill", col);
          halo.setAttribute("opacity", (mag * 0.6).toFixed(2));
        }
        if (dome) {
          dome.setAttribute("fill", mag > 0.02 ? col : "#cbd5e1");
          dome.setAttribute("fill-opacity", (0.25 + mag * 0.75).toFixed(2));
        }
      } else if (comp.type === "neopixel") {
        const circles = el.querySelectorAll(".neo-px");
        circles.forEach((cEl, idx) => {
          const [r, g, b] = simRunning && comp.state.pixels[idx] ? comp.state.pixels[idx] : [0, 0, 0];
          const active = r + g + b > 10;
          const rgbStr = active ? `rgb(${r},${g},${b})` : "#1e293b";
          cEl.setAttribute("fill", rgbStr);
          cEl.style.filter = active ? `drop-shadow(0 0 6px ${rgbStr})` : "none";
        });
      } else if (comp.type === "lcd1602") {
        const scr = el.querySelector(".lcd-screen");
        if (scr) {
          scr.classList.toggle("off", !simRunning || !comp.state.backlight);
          const txt = `${comp.state.lines[0]}\n${comp.state.lines[1]}`;
          if (scr.textContent !== txt) scr.textContent = txt;
        }
      } else if (comp.type === "oled" && comp.state.dirty) {
        comp.state.dirty = false;
        const cvs = el.querySelector(".oled-canvas");
        if (cvs) {
          const ctx = cvs.getContext("2d");
          ctx.fillStyle = "#030712";
          ctx.fillRect(0, 0, 128, 64);
          if (simRunning) {
            ctx.fillStyle = "#38bdf8";
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 1;
            for (const cmd of comp.state.commands) {
              if (cmd.op === "text") {
                // Top yellow band on classic two-tone 0.96" OLED (y < 14), cyan below
                ctx.fillStyle = cmd.y < 14 ? "#fde047" : "#38bdf8";
                ctx.font = `bold ${8 * cmd.size}px monospace`;
                ctx.textBaseline = "top";
                ctx.fillText(cmd.text, cmd.x, cmd.y);
              } else if (cmd.op === "rect") {
                ctx.fillStyle = "#38bdf8";
                if (cmd.fill) ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h);
                else ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
              } else if (cmd.op === "circle") {
                ctx.beginPath();
                ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
                if (cmd.fill) ctx.fill();
                else ctx.stroke();
              } else if (cmd.op === "line") {
                ctx.beginPath();
                ctx.moveTo(cmd.x1, cmd.y1);
                ctx.lineTo(cmd.x2, cmd.y2);
                ctx.stroke();
              }
            }
          }
        }
      } else if (comp.type === "servo") {
        const horn = el.querySelector(".servo-horn");
        const label = el.querySelector(".servo-angle-text");
        if (horn) horn.setAttribute("transform", `translate(58,48) rotate(${comp.state.angle - 90})`);
        if (label) label.textContent = `${comp.state.angle}°`;
      } else if (comp.type === "buzzer") {
        const ring = el.querySelector(".buzzer-ring");
        const hz = el.querySelector(".buzzer-hz");
        const on = simRunning && comp.state.active;
        if (ring) ring.setAttribute("opacity", on ? (0.35 + 0.4 * Math.sin(now / 50)).toFixed(2) : "0");
        if (hz) hz.textContent = on && comp.state.freq ? `${comp.state.freq}Hz` : "";
      } else if (comp.type === "ultrasonic") {
        const waves = el.querySelector(".ultra-waves");
        if (waves) {
          waves.setAttribute("opacity", now < comp.state.pingUntil ? "0.95" : "0.2");
        }
        const valLabel = el.querySelector(".ultra-val");
        if (valLabel) valLabel.textContent = `${comp.state.distanceCm} cm`;
      } else if (comp.type === "l298n") {
        const stEl = el.querySelector(".l298n-status");
        if (stEl) {
          const aPct = simRunning ? Math.round((comp.state.outA || 0) * 100) : 0;
          const bPct = simRunning ? Math.round((comp.state.outB || 0) * 100) : 0;
          stEl.textContent = `A:${aPct}% | B:${bPct}%`;
        }
      } else if (comp.type === "dc_motor") {
        const rpmEl = el.querySelector(".motor-rpm-label");
        const wheelEl = el.querySelector(".motor-wheel");
        const rpm = simRunning ? comp.state.rpm || 0 : 0;
        if (rpmEl) rpmEl.textContent = `${rpm} RPM`;
        if (wheelEl) wheelEl.setAttribute("transform", `translate(94,48) rotate(${(comp.state.wheelAngle || 0).toFixed(1)})`);
      } else if (comp.type === "ir_array") {
        for (let i = 0; i < 5; i++) {
          const dot = el.querySelector(`.ir-led-${i}`);
          const on = (comp.state.readings?.[i] ?? 0) >= (comp.state.threshold ?? 0.48);
          if (dot) dot.setAttribute("fill", on ? "#ef4444" : "#1e293b");
        }
      } else if (comp.type === "ir_single") {
        const dot = el.querySelector(".ir-single-led");
        const on = (comp.state.reading ?? 0) >= (comp.state.threshold ?? 0.48);
        if (dot) dot.setAttribute("fill", on ? "#ef4444" : "#1e293b");
      } else if (comp.type === "mpu6050") {
        const mpuEl = el.querySelector(".mpu-readout");
        if (mpuEl) mpuEl.textContent = `Yaw:${Math.round(this.bus.robotTelemetry.yaw)}°`;
      }
    }

    // 3. Live Voltage Probes & Animated Electron Pulses
    for (const [ep, pinEl] of this.pinElements.entries()) {
      const badge = pinEl.querySelector(".pin-probe-badge");
      if (!badge) continue;
      if (!this.showLiveProbes || !simRunning || !ep.startsWith("mcu:") || !pinEl.classList.contains("connected")) {
        badge.classList.add("hidden");
        continue;
      }
      const sp = this.bus.spec.pins.find((s) => s.id === ep.slice(4));
      if (!sp || typeof sp.code !== "number") {
        badge.classList.add("hidden");
        continue;
      }
      const st = this.bus.pins.get(sp.code);
      if (!st) continue;
      badge.textContent = st.pwm > 0 && st.pwm < 255 ? `${Math.round((st.pwm / 255) * 100)}%` : `${st.voltage.toFixed(1)}V`;
      badge.classList.toggle("high", st.voltage > 0.4);
      badge.classList.remove("hidden");
    }

    for (const pulseEl of this.wiresLayer.querySelectorAll(".wire-pulse")) {
      const fromEp = pulseEl.dataset.from;
      const active = this.showLiveProbes && simRunning && this.bus.isEndpointEnergized(fromEp);
      pulseEl.classList.toggle("active", active);
    }
  }
}
