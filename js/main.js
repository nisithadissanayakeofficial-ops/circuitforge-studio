/**
 * CircuitForge Studio — Main Orchestrator
 * Connects HardwareBus, ArduinoRuntime, CanvasView, CodeEditor, ConsoleView, Projects & Academy.
 */
import { BuzzerAudio } from "./simulator/audio.js";
import { HardwareBus, BOARD_SPECS } from "./simulator/hardwareBus.js";
import { ArduinoRuntime, compileSketch } from "./compiler/interpreter.js";
import { COMPONENT_CATALOG, getComponentDef } from "./components/catalog.js";
import { CanvasView } from "./ui/canvasView.js";
import { CodeEditor } from "./ui/codeEditor.js";
import { ConsoleView } from "./ui/consoleView.js";
import { RobotArena } from "./simulator/robotArena.js";
import { Car3DLab } from "./simulator/car3d/car3dStudio.js";
import { LearningCenter } from "./ui/learningCenter.js";
import { LEARNING_CHAPTERS } from "./data/curriculum.js";
import { FEATURED_PROJECTS } from "./data/projects.js";
import { ACADEMY_LESSONS } from "./data/lessons.js";

class CircuitForgeStudio {
  constructor() {
    this.buzzer = new BuzzerAudio();
    this.bus = new HardwareBus(this.buzzer);
    this.runtime = new ArduinoRuntime(this.bus);
    this.consoleView = new ConsoleView(this.bus);
    this.arena = new RobotArena(this.bus);
    this.car3d = new Car3DLab({
      bus: this.bus,
      onLoadCodeToEditor: (code) => {
        this.editor.setValue(code);
        this.setCompileBadge("Synced", "ok");
      },
      onToast: (msg) => this.toast(msg)
    });
    this.stageMode = "split";

    this.canvasView = new CanvasView({
      bus: this.bus,
      onStateMutated: () => {
        this.pushCircuitHistory();
        this.persistWorkspaceDraft();
      },
      onOpenGuide: (compType) => this.openComponentGuide(compType),
      onRequestReset: () => this.resetSimulation()
    });

    this.historyStack = [];
    this.historyIndex = -1;

    this.editor = new CodeEditor({
      onChange: () => {
        this.setCompileBadge("Edited", "ok");
        this.persistWorkspaceDraft();
      },
      onRunShortcut: () => this.toggleSimulation()
    });

    this.learningCenter = new LearningCenter({
      onLoadCodeToEditor: (snippet) => {
        this.editor.setValue(snippet);
        this.toast("Loaded chapter C++ code into Sketch Editor!");
      },
      onApplyParamsToSketch: (payload) => this.applyMathParamsToSketch(payload),
      onLaunchPracticeProject: (projectId, lessonId) => {
        if (lessonId) {
          this.activeLessonId = lessonId;
          this.renderAcademySidebar();
        }
        const proj = FEATURED_PROJECTS.find((p) => p.id === projectId);
        if (proj) {
          this.loadProject(proj, true);
          this.toast(`Launched hands-on lab: ${proj.title}`);
        }
      },
      onClose: () => this.syncMasteryBadge()
    });

    // Academy State
    this.activeLessonId = ACADEMY_LESSONS[0].id;
    this.completedCheckpoints = new Set();
    this.completedLessons = new Set();
    this.selectedGuideType = "led";
    this.compCounter = 20;

    this.runtime.onError = (err) => {
      this.consoleView.showDiagnostic(`Runtime Error: ${err.message}`, false);
      this.consoleView.appendSystemLine(`[Fault] ${err.message}`, "serial-err");
      this.setCompileBadge("Fault", "err");
      this.syncRunButtons();
    };

    this.runtime.onLineChange = (line) => {
      this.editor.setActiveLine(line);
    };

    this.initUI();
    this.loadProject(FEATURED_PROJECTS[0], false);
    this.startAnimationLoop();
  }

  initUI() {
    this.renderPartsCatalog("");
    this.renderAcademySidebar();
    this.renderGuideSidebar(this.selectedGuideType);
    this.renderProjectsModal("all");

    // Search parts
    document.getElementById("part-search")?.addEventListener("input", (e) => {
      this.renderPartsCatalog(e.target.value);
    });

    // Sidebar tabs
    document.querySelectorAll(".sidebar-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.switchSidebarTab(btn.dataset.sidebarTab);
      });
    });

    // Console tabs
    document.querySelectorAll(".console-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.switchConsoleTab(btn.dataset.consoleTab);
      });
    });

    // Board Switcher
    document.querySelectorAll(".board-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetBoard = btn.dataset.board;
        if (targetBoard === this.bus.boardType) return;
        this.switchBoard(targetBoard);
      });
    });

    // Transport Controls
    document.getElementById("btn-run")?.addEventListener("click", () => this.toggleSimulation());
    document.getElementById("btn-reset")?.addEventListener("click", () => this.resetSimulation());
    document.getElementById("sim-speed")?.addEventListener("change", (e) => {
      this.runtime.speedMultiplier = Number(e.target.value) || 1;
    });

    // Audio Mute Toggle
    const audioBtn = document.getElementById("btn-audio-toggle");
    audioBtn?.addEventListener("click", () => {
      const nextMuted = !this.buzzer.muted;
      this.buzzer.setMuted(nextMuted);
      audioBtn.textContent = nextMuted ? "Muted" : "On";
      audioBtn.classList.toggle("active", !nextMuted);
      this.toast(nextMuted ? "Buzzer audio muted" : "Buzzer audio enabled");
    });

    // Left Sidebar Collapse Toggle
    document.getElementById("btn-toggle-sidebar")?.addEventListener("click", () => {
      const lp = document.getElementById("left-panel");
      lp?.classList.toggle("collapsed");
      if (this.stageMode !== "arena") {
        requestAnimationFrame(() => this.canvasView.fitToContent());
      }
    });

    // Light / Calm Dark Theme Switcher
    const savedTheme = localStorage.getItem("circuitforge_theme");
    if (savedTheme === "dark" || savedTheme === "light") {
      document.documentElement.dataset.theme = savedTheme;
      const iconEl = document.getElementById("theme-icon");
      if (iconEl) iconEl.textContent = savedTheme === "dark" ? "☀️" : "🌙";
    }
    document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      const iconEl = document.getElementById("theme-icon");
      if (iconEl) iconEl.textContent = next === "dark" ? "☀️" : "🌙";
      try { localStorage.setItem("circuitforge_theme", next); } catch (_) {}
      this.consoleView.renderPlotter();
      if (!document.getElementById("learning-centre-modal")?.classList.contains("hidden")) {
        this.learningCenter.render();
      }
    });

    // Circuit Undo / Redo
    document.getElementById("btn-undo")?.addEventListener("click", () => this.undoCircuit());
    document.getElementById("btn-redo")?.addEventListener("click", () => this.redoCircuit());
    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        this.undoCircuit();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault();
        this.redoCircuit();
      }
    });

    // Collapsible Console Toggle
    const consolePanel = document.getElementById("console-panel");
    const consoleToggleBtn = document.getElementById("btn-toggle-console");
    consoleToggleBtn?.addEventListener("click", () => {
      const isCollapsed = consolePanel?.classList.toggle("collapsed");
      consoleToggleBtn.textContent = isCollapsed ? "▴" : "▾";
    });

    // Progressive-Disclosure Popover Menus
    const setupPopover = (btnId, menuId) => {
      const btn = document.getElementById(btnId);
      const menu = document.getElementById(menuId);
      btn?.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasHidden = menu?.classList.contains("hidden");
        document.querySelectorAll(".popover-menu").forEach((m) => m.classList.add("hidden"));
        if (wasHidden) menu?.classList.remove("hidden");
      });
      menu?.addEventListener("click", (e) => e.stopPropagation());
    };
    setupPopover("btn-more-menu", "header-more-popover");
    setupPopover("btn-toggle-painter", "arena-painter-popover");
    setupPopover("btn-toggle-conditions", "arena-conditions-popover");
    setupPopover("btn-car3d-chassis", "car3d-chassis-popover");
    setupPopover("btn-car3d-sensors", "car3d-sensors-popover");
    setupPopover("btn-car3d-env", "car3d-env-popover");
    setupPopover("btn-car3d-pid", "car3d-pid-popover");
    window.addEventListener("click", () => {
      document.querySelectorAll(".popover-menu").forEach((m) => m.classList.add("hidden"));
    });

    // Wire Swatches
    document.querySelectorAll(".wire-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        document.querySelectorAll(".wire-swatch").forEach((s) => s.classList.remove("active"));
        sw.classList.add("active");
        this.canvasView.activeWireColor = sw.dataset.color;
      });
    });

    // Canvas Toolbar
    const xrayBtn = document.getElementById("btn-xray");
    xrayBtn?.addEventListener("click", () => {
      this.canvasView.showLiveProbes = !this.canvasView.showLiveProbes;
      xrayBtn.classList.toggle("active", this.canvasView.showLiveProbes);
    });
    document.getElementById("btn-auto-layout")?.addEventListener("click", () => this.canvasView.fitToContent());
    document.getElementById("btn-zoom-in")?.addEventListener("click", () => this.canvasView.setZoom(this.canvasView.zoom + 0.15));
    document.getElementById("btn-zoom-out")?.addEventListener("click", () => this.canvasView.setZoom(this.canvasView.zoom - 0.15));
    document.getElementById("btn-clear-wires")?.addEventListener("click", () => {
      this.bus.wires = [];
      this.bus.propagateHardware();
      this.canvasView.updateConnectedPinMarkers();
      this.canvasView.renderWires();
      this.toast("Cleared all jumper wires");
    });

    // Editor Actions
    const snippetSelect = document.getElementById("snippet-picker");
    snippetSelect?.addEventListener("change", (e) => {
      if (e.target.value) {
        this.editor.insertSnippet(e.target.value);
        this.toast("Inserted hardware snippet into sketch");
        e.target.value = "";
      }
    });

    const traceBtn = document.getElementById("btn-trace-toggle");
    traceBtn?.addEventListener("click", () => {
      this.editor.traceEnabled = !this.editor.traceEnabled;
      traceBtn.classList.toggle("active", this.editor.traceEnabled);
      this.editor.updateActiveLinePosition();
    });

    const explainBtn = document.getElementById("btn-explain-code");
    explainBtn?.addEventListener("click", () => {
      const opened = this.editor.toggleExplainer();
      explainBtn.classList.toggle("active", opened);
    });

    document.getElementById("btn-verify")?.addEventListener("click", () => this.verifyCurrentSketch());
    document.getElementById("btn-clear-console")?.addEventListener("click", () => this.consoleView.clearAll());

    // Projects Modal & Learn Quick Button
    const modal = document.getElementById("projects-modal");
    document.getElementById("btn-projects")?.addEventListener("click", () => modal.classList.remove("hidden"));
    document.getElementById("btn-close-projects")?.addEventListener("click", () => modal.classList.add("hidden"));
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });

    document.querySelectorAll("#project-filters .filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll("#project-filters .filter-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        this.renderProjectsModal(chip.dataset.filter);
      });
    });

    document.getElementById("btn-academy-quick")?.addEventListener("click", () => {
      this.learningCenter.open();
    });

    document.getElementById("btn-car3d-quick")?.addEventListener("click", () => {
      document.getElementById("header-more-popover")?.classList.add("hidden");
      const proj3d = FEATURED_PROJECTS.find((p) => p.id === "uno-3d-pcb-racer") || FEATURED_PROJECTS[0];
      this.loadProject(proj3d, false);
      this.setStageMode("arena3d");
      this.toast("Opened 3D Arduino Car & Chassis CAD Lab!");
    });

    document.getElementById("btn-robot-quick")?.addEventListener("click", () => {
      document.getElementById("header-more-popover")?.classList.add("hidden");
      const pidProj = FEATURED_PROJECTS.find((p) => p.id === "uno-pid-line-follower") || FEATURED_PROJECTS[0];
      this.loadProject(pidProj, true);
      this.toast("Launched PID Line Follower Robot!");
    });

    // Stage Mode Switcher (Circuit | Split | Arena)
    document.querySelectorAll(".stage-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setStageMode(btn.dataset.stageMode);
      });
    });

    // Arena Track, Painter Tools & Real-World Physics Controls
    this.initArenaControls();

    // Export / Save / Import
    document.getElementById("btn-export-ino")?.addEventListener("click", () => this.exportInoFile());
    document.getElementById("btn-save-json")?.addEventListener("click", () => this.exportProjectJson());
    document.getElementById("input-import-json")?.addEventListener("change", (e) => this.importProjectFile(e));

    // Pane Resizers
    this.initPaneResizers();
  }

  initPaneResizers() {
    const vResizer = document.getElementById("pane-resizer-v");
    const rightPanel = document.getElementById("right-panel");
    const hResizer = document.getElementById("pane-resizer-h");
    const consolePanel = document.getElementById("console-panel");

    let resizingV = false;
    let resizingH = false;

    vResizer?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      resizingV = true;
      vResizer.classList.add("dragging");
    });

    hResizer?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      resizingH = true;
      hResizer.classList.add("dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (resizingV && rightPanel) {
        const newW = Math.max(360, Math.min(window.innerWidth * 0.64, window.innerWidth - e.clientX));
        rightPanel.style.width = `${newW}px`;
      }
      if (resizingH && consolePanel && rightPanel) {
        const rect = rightPanel.getBoundingClientRect();
        const newH = Math.max(145, Math.min(rect.height * 0.62, rect.bottom - e.clientY));
        consolePanel.style.height = `${newH}px`;
      }
    });

    window.addEventListener("pointerup", () => {
      resizingV = false;
      resizingH = false;
      vResizer?.classList.remove("dragging");
      hResizer?.classList.remove("dragging");
    });
  }

  setStageMode(mode) {
    this.stageMode = mode;
    document.querySelectorAll(".stage-mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.stageMode === mode);
    });
    const circuitSub = document.getElementById("circuit-substage");
    const arenaSub = document.getElementById("arena-substage");
    const arena3dSub = document.getElementById("arena3d-substage");
    circuitSub?.classList.toggle("hidden", mode === "arena" || mode === "arena3d");
    arenaSub?.classList.toggle("hidden", mode === "circuit" || mode === "arena3d");
    arena3dSub?.classList.toggle("hidden", mode !== "arena3d");

    this.car3d.setActive(mode === "arena3d", this.runtime.running);

    if (mode === "circuit" || mode === "split") {
      requestAnimationFrame(() => this.canvasView.fitToContent());
    }
    if (mode === "arena" || mode === "split") {
      this.arena.sampleAllSensors();
      this.arena.render();
    }
  }

  initArenaControls() {
    const trackSelect = document.getElementById("arena-track-select");
    trackSelect?.addEventListener("change", (e) => {
      this.arena.loadTrack(e.target.value);
      this.arena.render();
      this.toast(`Switched test track: ${e.target.options[e.target.selectedIndex].text}`);
    });

    document.querySelectorAll("[data-arena-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-arena-tool]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.arena.toolMode = btn.dataset.arenaTool;
      });
    });

    document.getElementById("btn-arena-respawn")?.addEventListener("click", () => {
      this.arena.respawnRobot();
      this.arena.render();
    });

    document.getElementById("btn-arena-nudge")?.addEventListener("click", () => {
      this.arena.nudgeRobot();
      this.toast("Injected physical sideways nudge — observe PID recovery!");
    });

    document.getElementById("btn-arena-clear")?.addEventListener("click", () => {
      this.arena.clearTrackToWhite();
      this.arena.toolMode = "draw_black";
      document.querySelectorAll("[data-arena-tool]").forEach((b) => {
        b.classList.toggle("active", b.dataset.arenaTool === "draw_black");
      });
      this.arena.render();
      this.toast("Blank floor ready — draw custom black tape paths with your mouse!");
    });

    const syncConditionInputsFromEnv = () => {
      const env = this.arena.env;
      const setSlider = (id, lblId, val, fmt) => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(lblId);
        if (el) el.value = String(val);
        if (lbl) lbl.textContent = fmt;
      };
      setSlider("rng-cond-friction", "lbl-cond-friction", env.friction, env.friction.toFixed(2));
      setSlider("rng-cond-glare", "lbl-cond-glare", env.sunGlare, `${env.sunGlare}%`);
      setSlider("rng-cond-mismatch", "lbl-cond-mismatch", env.motorMismatch, `${env.motorMismatch > 0 ? "+" : ""}${env.motorMismatch}%`);
      setSlider("rng-cond-slope", "lbl-cond-slope", env.slopeDeg, `${env.slopeDeg}°`);
      setSlider("rng-cond-bat", "lbl-cond-bat", env.batteryV, `${env.batteryV.toFixed(1)}V`);
    };

    document.querySelectorAll("[data-env-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-env-preset]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.arena.applyEnvironmentPreset(btn.dataset.envPreset);
        syncConditionInputsFromEnv();
        const condNameEl = document.getElementById("active-cond-name");
        if (condNameEl) condNameEl.textContent = btn.textContent.trim();
        this.canvasView.rebuildAll();
        this.arena.render();
        this.toast(`Conditions: ${btn.textContent.trim()}`);
      });
    });

    const bindCond = (id, lblId, key, formatter, afterChange) => {
      document.getElementById(id)?.addEventListener("input", (e) => {
        const num = Number(e.target.value);
        this.arena.env[key] = num;
        const lbl = document.getElementById(lblId);
        if (lbl) lbl.textContent = formatter(num);
        const condNameEl = document.getElementById("active-cond-name");
        if (condNameEl) condNameEl.textContent = "Custom";
        document.querySelectorAll("[data-env-preset]").forEach((b) => b.classList.remove("active"));
        if (afterChange) afterChange(num);
        this.arena.render();
      });
    };

    bindCond("rng-cond-friction", "lbl-cond-friction", "friction", (v) => v.toFixed(2));
    bindCond("rng-cond-glare", "lbl-cond-glare", "sunGlare", (v) => `${v}%`);
    bindCond("rng-cond-mismatch", "lbl-cond-mismatch", "motorMismatch", (v) => `${v > 0 ? "+" : ""}${v}%`);
    bindCond("rng-cond-slope", "lbl-cond-slope", "slopeDeg", (v) => `${v}°`);
    bindCond("rng-cond-bat", "lbl-cond-bat", "batteryV", (v) => `${v.toFixed(1)}V`, () => {
      this.arena.syncBatteryToBus();
    });
  }

  switchSidebarTab(tabId) {
    document.querySelectorAll(".sidebar-tab").forEach((b) => {
      const active = b.dataset.sidebarTab === tabId;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    document.getElementById("sidebar-parts")?.classList.toggle("active", tabId === "parts");
    document.getElementById("sidebar-learn")?.classList.toggle("active", tabId === "learn");
    document.getElementById("sidebar-guide")?.classList.toggle("active", tabId === "guide");
  }

  switchConsoleTab(tabId) {
    const cp = document.getElementById("console-panel");
    if (cp?.classList.contains("collapsed")) {
      cp.classList.remove("collapsed");
      const toggleBtn = document.getElementById("btn-toggle-console");
      if (toggleBtn) toggleBtn.textContent = "▾";
    }
    document.querySelectorAll(".console-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.consoleTab === tabId);
    });
    document.getElementById("console-serial")?.classList.toggle("active", tabId === "serial");
    document.getElementById("console-plotter")?.classList.toggle("active", tabId === "plotter");
    document.getElementById("console-iot")?.classList.toggle("active", tabId === "iot");
    document.getElementById("console-pins")?.classList.toggle("active", tabId === "pins");
  }

  switchBoard(boardType) {
    this.stopSimulation();
    // Remove MCU-attached wires since pin headers differ between Uno & ESP32
    this.bus.wires = this.bus.wires.filter((w) => !w.from.startsWith("mcu:") && !w.to.startsWith("mcu:"));
    this.bus.setBoardType(boardType);
    this.updateBoardHeaderUI();
    this.canvasView.rebuildAll();
    this.car3d.onBoardChanged(boardType);
    this.toast(`Switched workbench to ${BOARD_SPECS[boardType].name}`);
  }

  updateBoardHeaderUI() {
    document.querySelectorAll(".board-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.board === this.bus.boardType);
    });
    const specEl = document.getElementById("board-spec-summary");
    if (specEl) specEl.textContent = this.bus.spec.summary;
    const fnEl = document.getElementById("sketch-filename");
    if (fnEl) fnEl.textContent = this.bus.boardType === "esp32" ? "sketch_esp32.ino" : "sketch_uno.ino";
  }

  renderPartsCatalog(query) {
    const q = query.trim().toLowerCase();
    const container = document.getElementById("parts-catalog");
    if (!container) return;

    const grouped = new Map();
    for (const item of COMPONENT_CATALOG) {
      if (q && !item.name.toLowerCase().includes(q) && !item.shortDesc.toLowerCase().includes(q)) {
        continue;
      }
      if (!grouped.has(item.category)) grouped.set(item.category, []);
      grouped.get(item.category).push(item);
    }

    let html = "";
    for (const [cat, items] of grouped.entries()) {
      html += `<div><div class="part-category-title">${cat}</div><div class="part-grid">`;
      for (const p of items) {
        html += `
          <div class="part-card">
            <div class="part-thumb">${p.icon}</div>
            <div class="part-info">
              <div class="part-name">${p.name}</div>
              <div class="part-desc" title="${p.shortDesc}">${p.shortDesc}</div>
            </div>
            <div class="part-card-btns">
              <button class="btn-mini" data-guide="${p.type}" title="Learn how ${p.name} works">?</button>
              <button class="btn-mini btn-mini-add" data-add="${p.type}" title="Add ${p.name} to workbench">+ Add</button>
            </div>
          </div>
        `;
      }
      html += `</div></div>`;
    }

    container.innerHTML = html || `<div style="color:var(--text-muted);padding:10px">No matching hardware parts.</div>`;

    container.querySelectorAll("[data-add]").forEach((btn) => {
      btn.addEventListener("click", () => this.addComponentToWorkbench(btn.dataset.add));
    });
    container.querySelectorAll("[data-guide]").forEach((btn) => {
      btn.addEventListener("click", () => this.openComponentGuide(btn.dataset.guide));
    });
  }

  addComponentToWorkbench(type) {
    const def = getComponentDef(type);
    if (!def) return;
    this.compCounter++;
    const offset = (this.compCounter % 6) * 24;
    const comp = {
      id: `${type}_${this.compCounter}`,
      type,
      x: 380 + offset,
      y: 90 + offset,
      state: def.defaultState()
    };
    this.bus.components.push(comp);
    this.canvasView.renderComponentNode(comp);
    this.canvasView.selectItem({ kind: "comp", id: comp.id });
    this.persistWorkspaceDraft();
    this.toast(`Placed ${def.name} on workbench`);
  }

  openComponentGuide(type) {
    this.selectedGuideType = type;
    this.renderGuideSidebar(type);
    this.switchSidebarTab("guide");
  }

  renderGuideSidebar(activeType) {
    const container = document.getElementById("guide-container");
    if (!container) return;
    const def = getComponentDef(activeType) || COMPONENT_CATALOG[0];

    const selectorHtml = `
      <select id="guide-part-select" class="select-compact" style="width:100%;padding:7px">
        ${COMPONENT_CATALOG.map(
          (c) => `<option value="${c.type}" ${c.type === def.type ? "selected" : ""}>${c.icon} ${c.name}</option>`
        ).join("")}
      </select>
    `;

    container.innerHTML = `
      ${selectorHtml}
      <div class="guide-card">
        <h4>${def.icon} ${def.name}</h4>
        <p>${def.guide.howItWorks}</p>
        <div class="part-category-title" style="margin-top:4px">Terminals / Pins</div>
        <div class="guide-pin-list">
          ${def.pins.map((p) => `<span class="guide-pin-badge">${p.id}: ${p.label}</span>`).join("")}
        </div>
        <div class="part-category-title" style="margin-top:4px">Arduino Uno R3 Wiring</div>
        <p>${def.guide.wiringUno}</p>
        <div class="part-category-title" style="margin-top:4px">ESP32 DevKit V1 Wiring</div>
        <p>${def.guide.wiringEsp32}</p>
        <div class="part-category-title" style="margin-top:4px">Example C++ Code</div>
        <pre class="guide-pre">${def.guide.snippet.replace(/</g, "&lt;")}</pre>
        <div style="display:flex;gap:6px;margin-top:4px">
          <button id="btn-guide-place" class="btn btn-subtle" style="flex:1">+ Place on Canvas</button>
        </div>
      </div>
    `;

    container.querySelector("#guide-part-select")?.addEventListener("change", (e) => {
      this.selectedGuideType = e.target.value;
      this.renderGuideSidebar(this.selectedGuideType);
    });
    container.querySelector("#btn-guide-place")?.addEventListener("click", () => {
      this.addComponentToWorkbench(def.type);
    });
  }

  renderAcademySidebar() {
    const container = document.getElementById("academy-container");
    if (!container) return;

    const activeLesson = ACADEMY_LESSONS.find((l) => l.id === this.activeLessonId) || ACADEMY_LESSONS[0];

    const listHtml = ACADEMY_LESSONS.map((l) => {
      const done = this.completedLessons.has(l.id);
      return `
        <div class="lesson-card ${l.id === activeLesson.id ? "active" : ""} ${done ? "completed" : ""}" data-lesson-id="${l.id}">
          <div class="lesson-top">
            <span class="lesson-tag ${l.board}">${l.board === "esp32" ? "ESP32" : "Arduino Uno"}</span>
            <span style="font-size:11px;color:${done ? "#34d399" : "var(--text-muted)"}">${done ? "✓ Completed" : `Lesson ${l.number}`}</span>
          </div>
          <div class="lesson-title">${l.number}. ${l.title}</div>
          <div class="lesson-summary">${l.summary}</div>
        </div>
      `;
    }).join("");

    const checkpointsHtml = activeLesson.checkpoints
      .map((cp) => {
        const isDone = this.completedCheckpoints.has(cp.id);
        return `
          <li class="checkpoint-item ${isDone ? "done" : ""}" data-cp-id="${cp.id}">
            <span>${isDone ? "✅" : "⬜"}</span>
            <span>${cp.text}</span>
          </li>
        `;
      })
      .join("");

    container.innerHTML = `
      <button id="btn-open-full-lc" class="btn btn-run" style="justify-content:center;width:100%">
        🎓 Open Full Learning Centre →
      </button>
      <div class="lesson-detail-box">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="color:var(--accent)">Lab Mission ${activeLesson.number}: ${activeLesson.title}</strong>
        </div>
        <div class="lesson-concept">${activeLesson.conceptHtml}</div>
        <button id="btn-load-lesson" class="btn btn-subtle" style="justify-content:center;width:100%">
          Load Mission Circuit &amp; Code
        </button>
        <div class="part-category-title" style="margin-top:2px">Live Auto-Checkpoints</div>
        <ul class="checkpoint-list" id="active-checkpoint-list">${checkpointsHtml}</ul>
      </div>
      <div class="part-category-title">Quick Lab Missions</div>
      ${listHtml}
    `;

    container.querySelector("#btn-open-full-lc")?.addEventListener("click", () => {
      this.learningCenter.open();
    });

    container.querySelectorAll(".lesson-card").forEach((card) => {
      card.addEventListener("click", () => {
        this.activeLessonId = card.dataset.lessonId;
        this.renderAcademySidebar();
      });
    });

    container.querySelector("#btn-load-lesson")?.addEventListener("click", () => {
      const proj = FEATURED_PROJECTS.find((p) => p.id === activeLesson.projectId);
      if (proj) {
        this.loadProject(proj, true);
        this.toast(`Loaded Lesson ${activeLesson.number} circuit & starter code!`);
      }
    });

    this.syncMasteryBadge();
  }

  syncMasteryBadge() {
    const badge = document.getElementById("lesson-progress-badge");
    if (badge && this.learningCenter) {
      badge.textContent = `${this.learningCenter.quizSolved.size}/${LEARNING_CHAPTERS.length}`;
    }
  }

  evaluateLessonCheckpoints() {
    const activeLesson = ACADEMY_LESSONS.find((l) => l.id === this.activeLessonId);
    if (!activeLesson) return;

    let changed = false;
    for (const cp of activeLesson.checkpoints) {
      if (!this.completedCheckpoints.has(cp.id)) {
        if (cp.check({ running: this.runtime.running, bus: this.bus, arena: this.arena })) {
          this.completedCheckpoints.add(cp.id);
          changed = true;
          this.toast(`Checkpoint Complete: ${cp.text}`);
        }
      }
    }

    const allDone = activeLesson.checkpoints.every((cp) => this.completedCheckpoints.has(cp.id));
    if (allDone && !this.completedLessons.has(activeLesson.id)) {
      this.completedLessons.add(activeLesson.id);
      changed = true;
      this.toast(`🎉 Mastered Lesson ${activeLesson.number}: ${activeLesson.title}!`);
    }

    if (changed) {
      this.renderAcademySidebar();
    }
  }

  renderProjectsModal(filter) {
    const grid = document.getElementById("projects-grid");
    if (!grid) return;
    const items = FEATURED_PROJECTS.filter((p) => filter === "all" || p.category === filter);

    grid.innerHTML = items
      .map(
        (p) => `
      <div class="project-card">
        <div>
          <span class="lesson-tag ${p.board}">${p.board === "esp32" ? "ESP32 DevKit V1" : "Arduino Uno R3"}</span>
          <h3>${p.title}</h3>
          <p>${p.description}</p>
          <div class="project-parts-tags">
            ${p.parts.map((pt) => `<span class="project-part-tag">${pt}</span>`).join("")}
          </div>
        </div>
        <button class="btn btn-subtle" data-load-proj="${p.id}" style="justify-content:center;width:100%">
          Open Project in Workbench →
        </button>
      </div>
    `
      )
      .join("");

    grid.querySelectorAll("[data-load-proj]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proj = FEATURED_PROJECTS.find((item) => item.id === btn.dataset.loadProj);
        if (proj) {
          this.loadProject(proj, false);
          document.getElementById("projects-modal")?.classList.add("hidden");
          this.toast(`Loaded "${proj.title}"`);
        }
      });
    });
  }

  loadProject(proj, autoStart = false) {
    this.stopSimulation();
    this.bus.setBoardType(proj.board);
    this.canvasView.mcuPos = { ...(proj.mcuPos || { x: 80, y: 120 }) };
    this.bus.components = JSON.parse(JSON.stringify(proj.components)).map((c) => {
      const def = getComponentDef(c.type);
      return {
        ...c,
        state: { ...(def ? def.defaultState() : {}), ...(c.state || {}) }
      };
    });
    this.bus.wires = JSON.parse(JSON.stringify(proj.wires));

    if (proj.defaultArenaTrack) {
      this.arena.loadTrack(proj.defaultArenaTrack);
      const sel = document.getElementById("arena-track-select");
      if (sel) sel.value = proj.defaultArenaTrack;
    } else {
      this.arena.respawnRobot();
    }

    this.updateBoardHeaderUI();
    const projPill = document.getElementById("active-project-name");
    if (projPill) projPill.textContent = proj.title || "Custom Lab";
    this.editor.setValue(proj.code);
    this.consoleView.clearAll();
    this.canvasView.selectItem(null);
    this.canvasView.rebuildAll();
    this.historyStack = [];
    this.historyIndex = -1;
    this.pushCircuitHistory();
    this.setStageMode(proj.autoArenaView || "circuit");
    this.setCompileBadge("Ready", "ok");

    if (autoStart) {
      this.startSimulation();
    }
  }

  pushCircuitHistory() {
    const snap = JSON.stringify({
      mcuPos: this.canvasView.mcuPos,
      components: this.bus.components,
      wires: this.bus.wires
    });
    if (this.historyStack[this.historyIndex] === snap) return;
    this.historyStack = this.historyStack.slice(0, this.historyIndex + 1);
    this.historyStack.push(snap);
    if (this.historyStack.length > 40) this.historyStack.shift();
    this.historyIndex = this.historyStack.length - 1;
    this.syncUndoRedoButtons();
  }

  restoreCircuitSnapshot(snapStr) {
    try {
      const snap = JSON.parse(snapStr);
      this.canvasView.mcuPos = snap.mcuPos;
      this.bus.components = snap.components;
      this.bus.wires = snap.wires;
      this.bus.propagateHardware();
      this.canvasView.selectItem(null);
      this.canvasView.rebuildAll();
      this.syncUndoRedoButtons();
    } catch (_) {}
  }

  undoCircuit() {
    if (this.historyIndex <= 0) return;
    this.historyIndex--;
    this.restoreCircuitSnapshot(this.historyStack[this.historyIndex]);
    this.toast("Undid circuit change");
  }

  redoCircuit() {
    if (this.historyIndex >= this.historyStack.length - 1) return;
    this.historyIndex++;
    this.restoreCircuitSnapshot(this.historyStack[this.historyIndex]);
    this.toast("Redid circuit change");
  }

  syncUndoRedoButtons() {
    const u = document.getElementById("btn-undo");
    const r = document.getElementById("btn-redo");
    if (u) u.disabled = this.historyIndex <= 0;
    if (r) r.disabled = this.historyIndex >= this.historyStack.length - 1;
  }

  applyMathParamsToSketch(payload) {
    let code = this.editor.getValue();
    if (payload.kind === "ols") {
      const mVal = payload.m.toFixed(3);
      const bVal = payload.b.toFixed(1);
      if (/olsSlope\s*=/.test(code)) {
        code = code
          .replace(/olsSlope\s*=\s*[-0-9.]+/, `olsSlope = ${mVal}`)
          .replace(/olsIntercept\s*=\s*[-0-9.]+/, `olsIntercept = ${bVal}`);
      } else {
        code = `// Fitted OLS Sensor Threshold Model (from Learning Centre)\nfloat olsSlope = ${mVal}, olsIntercept = ${bVal};\n\n` + code;
      }
      this.editor.setValue(code);
      this.toast(`Applied OLS model (T = ${mVal}·x + ${bVal}) to Sketch!`);
    } else if (payload.kind === "pid") {
      const kpV = payload.kp.toFixed(1);
      const kiV = (payload.ki / 100).toFixed(3);
      const kdV = (payload.kd * 4.5).toFixed(1);
      if (/float\s+Kp\s*=/.test(code)) {
        code = code
          .replace(/(float\s+Kp\s*=\s*)[-0-9.]+/, `$1${kpV}`)
          .replace(/(float\s+Ki\s*=\s*)[-0-9.]+/, `$1${kiV}`)
          .replace(/(float\s+Kd\s*=\s*)[-0-9.]+/, `$1${kdV}`);
      } else {
        code = `// Ziegler-Nichols Tuned PID Gains\nfloat Kp = ${kpV}, Ki = ${kiV}, Kd = ${kdV};\n\n` + code;
      }
      this.editor.setValue(code);
      this.toast(`Applied tuned PID gains (Kp=${kpV}, Ki=${kiV}, Kd=${kdV}) to Sketch!`);
    }
  }

  verifyCurrentSketch() {
    try {
      compileSketch(this.editor.getValue());
      this.consoleView.hideDiagnostic();
      this.setCompileBadge("Verified ✓", "ok");
      this.toast("Sketch compiled cleanly with 0 syntax errors!");
      return true;
    } catch (err) {
      this.setCompileBadge("Syntax Error", "err");
      this.consoleView.showDiagnostic(err.message, false);
      this.switchConsoleTab("serial");
      return false;
    }
  }

  toggleSimulation() {
    if (this.runtime.running) {
      this.stopSimulation();
    } else {
      this.startSimulation();
    }
  }

  startSimulation() {
    this.consoleView.clearAll();
    try {
      this.runtime.loadAndStart(this.editor.getValue());
      this.setCompileBadge("Running", "ok");
      this.consoleView.appendSystemLine(
        `--- Booting ${this.bus.spec.name} (${this.bus.spec.mcu} @ ${this.bus.spec.clockLabel}) ---`
      );
      this.syncRunButtons();
      this.car3d.onMcuRunStateChanged(true);
    } catch (err) {
      this.setCompileBadge("Compile Error", "err");
      this.consoleView.showDiagnostic(err.message, false);
      this.consoleView.appendSystemLine(`[Compile Error] ${err.message}`, "serial-err");
      this.switchConsoleTab("serial");
      this.syncRunButtons();
    }
  }

  stopSimulation() {
    this.runtime.stop();
    this.bus.resetMcuState();
    this.editor.clearActiveLine();
    this.setCompileBadge("Stopped", "ok");
    this.syncRunButtons();
    this.car3d.onMcuRunStateChanged(false);
  }

  resetSimulation() {
    if (!this.runtime.running) {
      this.startSimulation();
      return;
    }
    this.consoleView.appendSystemLine("--- Hardware RESET Triggered ---");
    this.runtime.reset();
    if (this.stageMode === "arena3d") {
      this.car3d.resetRobot(false);
    }
  }

  syncRunButtons() {
    const runBtn = document.getElementById("btn-run");
    const runLabel = document.getElementById("label-run");
    const resetBtn = document.getElementById("btn-reset");
    const simLed = document.getElementById("sim-status-led");
    const running = this.runtime.running;

    if (runBtn) runBtn.classList.toggle("running", running);
    if (runLabel) runLabel.textContent = running ? "Stop" : "Run";
    if (resetBtn) resetBtn.disabled = !running;
    if (simLed) simLed.classList.toggle("running", running);
    document.getElementById("arena-start-hint")?.classList.toggle("hidden", running);
  }

  setCompileBadge(text, state) {
    const el = document.getElementById("compile-badge");
    if (!el) return;
    el.textContent = text;
    el.className = `compile-badge ${state}`;
  }

  formatMillis(ms) {
    const totalSec = ms / 1000;
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = (totalSec % 60).toFixed(2).padStart(5, "0");
    return `${mins}:${secs}`;
  }

  startAnimationLoop() {
    let lastTs = performance.now();
    let frameNum = 0;

    const tick = (now) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      frameNum++;

      if (this.runtime.running) {
        this.runtime.stepFrame(dt);
        const timeEl = document.getElementById("sim-time-label");
        if (timeEl) timeEl.textContent = this.formatMillis(this.runtime.simMillis);
      }

      if (this.stageMode === "arena3d") {
        this.car3d.stepAndRender(dt, this.runtime.running, this.runtime.speedMultiplier);
      } else {
        // Sub-step 2D robot physics cleanly in <= 20ms increments for crisp cornering even on busy CPUs
        let rem = dt * this.runtime.speedMultiplier;
        while (rem > 0) {
          const sub = Math.min(20, rem);
          this.arena.stepPhysics(sub, this.runtime.running);
          rem -= sub;
        }
        if (this.stageMode !== "circuit") {
          this.arena.render();
        }
      }

      this.canvasView.syncLiveHardwareVisuals(this.runtime.running);

      if (frameNum % 4 === 0) {
        this.consoleView.samplePinWaveforms(this.runtime.running);
        this.consoleView.renderPlotter();
      }
      if (frameNum % 12 === 0) {
        this.consoleView.renderIoTDashboard();
        this.consoleView.renderPinsTable();
        this.evaluateLessonCheckpoints();
      }

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  persistWorkspaceDraft() {
    try {
      const payload = {
        board: this.bus.boardType,
        mcuPos: this.canvasView.mcuPos,
        components: this.bus.components,
        wires: this.bus.wires,
        code: this.editor.getValue()
      };
      localStorage.setItem("circuitforge_autosave_v1", JSON.stringify(payload));
    } catch (_) {}
  }

  exportInoFile() {
    const blob = new Blob([this.editor.getValue()], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = this.bus.boardType === "esp32" ? "circuitforge_esp32.ino" : "circuitforge_arduino.ino";
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast("Downloaded .ino sketch file");
  }

  exportProjectJson() {
    const bundle = {
      version: 1,
      title: "Custom CircuitForge Lab",
      board: this.bus.boardType,
      mcuPos: this.canvasView.mcuPos,
      components: this.bus.components,
      wires: this.bus.wires,
      code: this.editor.getValue()
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `circuitforge_${this.bus.boardType}_lab.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast("Saved full circuit + code JSON bundle");
  }

  importProjectFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        if (file.name.endsWith(".ino")) {
          this.editor.setValue(text);
          this.toast(`Imported sketch ${file.name}`);
        } else {
          const parsed = JSON.parse(text);
          this.loadProject(parsed, false);
          this.toast(`Imported lab project ${file.name}`);
        }
      } catch (err) {
        this.toast(`Import failed: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  toast(msg) {
    const wrap = document.getElementById("toast-container");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2800);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.studio = new CircuitForgeStudio();
});
