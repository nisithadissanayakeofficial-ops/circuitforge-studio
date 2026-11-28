/**
 * Interactive Engineering Learning Centre Controller & Live Mathematical Sandboxes:
 * - Widget 1 (adc_pwm): 10-bit Uno vs 12-bit ESP32 ADC Quantization + Live PWM Waveform
 * - Widget 2 (auto_calibration): 5-Channel IR Spin-Sweep Min/Max Auto-Calibration & Weighted Centroid Simulator
 * - Widget 3 (linear_regression): Interactive Ordinary Least Squares (OLS) Dynamic Sensor Threshold Lab
 * - Widget 4 (pid_kc_tuner): Second-Order Closed-Loop Plant + Experimental Critical Gain (Kc / Pc) & Ziegler-Nichols Tuner
 * - Widget 5 (diff_kinematics): Differential-Drive Wheel Velocity, ICC & Turn Radius Visualizer
 * - Widget 6 (loop_jitter): Control Sample Rate (Hz) & Blocking Delay Jitter vs Cornering Error Simulator
 */
import { LEARNING_CHAPTERS } from "../data/curriculum.js";

/**
 * Balanced-brace offline LaTeX-subset formatter so equations render cleanly without external CDNs.
 */
function extractBraced(str, openBraceIdx) {
  if (str[openBraceIdx] !== "{") return null;
  let depth = 0;
  for (let i = openBraceIdx; i < str.length; i++) {
    if (str[i] === "{") depth++;
    else if (str[i] === "}") {
      depth--;
      if (depth === 0) {
        return { content: str.slice(openBraceIdx + 1, i), nextIdx: i + 1 };
      }
    }
  }
  return null;
}

function formatTex(tex) {
  let s = tex;

  // 1. Expand balanced \underbrace{A}_{B}
  while (s.includes("\\underbrace{")) {
    const idx = s.indexOf("\\underbrace{");
    const first = extractBraced(s, idx + 11);
    if (!first) break;
    let cursor = first.nextIdx;
    while (s[cursor] === " ") cursor++;
    if (s[cursor] === "_") cursor++;
    const second = extractBraced(s, cursor);
    if (!second) break;
    s =
      s.slice(0, idx) +
      `<span class='m-ubrace'><span>${formatTex(first.content)}</span><small>${formatTex(second.content)}</small></span>` +
      s.slice(second.nextIdx);
  }

  // 2. Expand balanced \frac{A}{B}
  while (s.includes("\\frac{")) {
    const idx = s.indexOf("\\frac{");
    const num = extractBraced(s, idx + 5);
    if (!num) break;
    let cursor = num.nextIdx;
    while (s[cursor] === " ") cursor++;
    const den = extractBraced(s, cursor);
    if (!den) break;
    s =
      s.slice(0, idx) +
      `<span class='m-frac'><span>${formatTex(num.content)}</span><span>${formatTex(den.content)}</span></span>` +
      s.slice(den.nextIdx);
  }

  // 3. Expand balanced \text{...}
  while (s.includes("\\text{")) {
    const idx = s.indexOf("\\text{");
    const arg = extractBraced(s, idx + 5);
    if (!arg) break;
    s = s.slice(0, idx) + `<span class='m-txt'>${arg.content}</span>` + s.slice(arg.nextIdx);
  }

  // 4. Operators, Greek letters, spacing & escapes
  s = s
    .replace(/\\qquad/g, "<span style='display:inline-block;width:26px'></span>")
    .replace(/\\quad/g, "<span style='display:inline-block;width:13px'></span>")
    .replace(/\\;/g, "&nbsp;")
    .replace(/\\left|\\right|\\!|\\,/g, "")
    .replace(/\\%/g, "%")
    .replace(/\\dots/g, "…")
    .replace(/\\max/g, "<span class='m-txt'>max</span>")
    .replace(/\\min/g, "<span class='m-txt'>min</span>")
    .replace(/\\sin/g, "<span class='m-txt'>sin</span>")
    .replace(/\\cos/g, "<span class='m-txt'>cos</span>")
    .replace(/\\cdot/g, "·")
    .replace(/\\times/g, "×")
    .replace(/\\pm/g, "±")
    .replace(/\\approx/g, "≈")
    .replace(/\\implies/g, "⟹")
    .replace(/\\to/g, "→")
    .replace(/\\int_0\^t/g, "∫<sub>0</sub><sup>t</sup>")
    .replace(/\\int\b/g, "∫")
    .replace(/\\infty/g, "∞")
    .replace(/\\in\b/g, "∈")
    .replace(/\\propto/g, "∝")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\theta/g, "θ")
    .replace(/\\omega/g, "ω")
    .replace(/\\tau/g, "τ")
    .replace(/\\beta/g, "β")
    .replace(/\\partial/g, "∂")
    .replace(/\\sum/g, "∑")
    .replace(/\\bar\{([A-Za-z0-9_]+)\}/g, "$1&#772;")
    .replace(/\\hat\{([A-Za-z0-9_]+)\}/g, "$1&#770;")
    .replace(/\\dot\{([A-Za-z0-9_]+)\}/g, "$1&#775;")
    .replace(/\\lfloor/g, "⌊")
    .replace(/\\rfloor/g, "⌋")
    .replace(/\\big\(/g, "(")
    .replace(/\\big\)/g, ")");

  // 5. Balanced _{...} and ^{...}
  for (const [token, tag] of [["_{", "sub"], ["^{", "sup"]]) {
    let searchFrom = 0;
    while (true) {
      const idx = s.indexOf(token, searchFrom);
      if (idx === -1) break;
      const arg = extractBraced(s, idx + 1);
      if (!arg) {
        searchFrom = idx + 2;
        continue;
      }
      const rep = `<${tag}>${formatTex(arg.content)}</${tag}>`;
      s = s.slice(0, idx) + rep + s.slice(arg.nextIdx);
      searchFrom = idx + rep.length;
    }
  }

  s = s
    .replace(/_([A-Za-z0-9])/g, "<sub>$1</sub>")
    .replace(/\^([A-Za-z0-9])/g, "<sup>$1</sup>");

  return s;
}

function renderMathText(html) {
  return html
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, eq) => `<div class="math-display">${formatTex(eq.trim())}</div>`)
    .replace(/\$([^$\n]+?)\$/g, (_, eq) => `<span class="math-inline">${formatTex(eq.trim())}</span>`)
    .replace(/\\%/g, "%");
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function canvasPalette() {
  const dark = document.documentElement.dataset.theme === "dark";
  return {
    bg: dark ? "#181d27" : "#f8fafc",
    grid: dark ? "rgba(148,163,184,0.14)" : "#e2e8f0",
    border: dark ? "#334155" : "#cbd5e1",
    text: dark ? "#e2e8f0" : "#1e293b",
    muted: dark ? "#94a3b8" : "#64748b",
    barBg: dark ? "#252c3a" : "#e2e8f0"
  };
}

export class LearningCenter {
  constructor({ onLoadCodeToEditor, onLaunchPracticeProject, onApplyParamsToSketch, onClose }) {
    this.onLoadCodeToEditor = onLoadCodeToEditor;
    this.onLaunchPracticeProject = onLaunchPracticeProject;
    this.onApplyParamsToSketch = onApplyParamsToSketch;
    this.onClose = onClose;

    this.overlay = document.getElementById("learning-centre-modal");
    this.navEl = document.getElementById("lc-chapter-nav");
    this.articleEl = document.getElementById("lc-article-pane");
    this.progressEl = document.getElementById("lc-mastery-label");

    this.activeChapterId = LEARNING_CHAPTERS[1].id; // Open on Auto-Calibration by default or Chapter 1
    this.quizSolved = new Set();
    this.activeWidgetCleanup = null;

    try {
      const saved = JSON.parse(localStorage.getItem("circuitforge_lc_mastery_v1") || "[]");
      saved.forEach((id) => this.quizSolved.add(id));
    } catch (_) {}

    this.activeChapterId = LEARNING_CHAPTERS[0].id;
    this.bindGlobalEvents();
  }

  bindGlobalEvents() {
    document.getElementById("btn-close-lc")?.addEventListener("click", () => this.close());
    this.overlay?.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  open(chapterId = null) {
    if (chapterId && LEARNING_CHAPTERS.some((c) => c.id === chapterId)) {
      this.activeChapterId = chapterId;
    }
    this.overlay?.classList.remove("hidden");
    this.render();
  }

  close() {
    if (this.activeWidgetCleanup) {
      this.activeWidgetCleanup();
      this.activeWidgetCleanup = null;
    }
    this.overlay?.classList.add("hidden");
    if (this.onClose) this.onClose();
  }

  persistMastery() {
    try {
      localStorage.setItem("circuitforge_lc_mastery_v1", JSON.stringify([...this.quizSolved]));
    } catch (_) {}
  }

  render() {
    if (!this.navEl || !this.articleEl) return;
    if (this.activeWidgetCleanup) {
      this.activeWidgetCleanup();
      this.activeWidgetCleanup = null;
    }

    const chapter = LEARNING_CHAPTERS.find((c) => c.id === this.activeChapterId) || LEARNING_CHAPTERS[0];

    // 1. Render Left Curriculum Navigation
    this.navEl.innerHTML = LEARNING_CHAPTERS.map((ch) => {
      const done = this.quizSolved.has(ch.id);
      const isActive = ch.id === chapter.id;
      return `
        <button class="lc-nav-item ${isActive ? "active" : ""}" data-ch-id="${ch.id}">
          <div class="lc-nav-cat">${ch.category}</div>
          <div class="lc-nav-title-row">
            <span class="lc-nav-title">${ch.number}. ${ch.title}</span>
            <span class="lc-nav-check ${done ? "done" : ""}">${done ? "✓" : ""}</span>
          </div>
        </button>
      `;
    }).join("");

    this.navEl.querySelectorAll("[data-ch-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeChapterId = btn.dataset.chId;
        this.render();
      });
    });

    if (this.progressEl) {
      this.progressEl.textContent = `${this.quizSolved.size}/${LEARNING_CHAPTERS.length} Modules Mastered`;
    }

    // 2. Render Main Chapter Content + Interactive Sandbox Placeholder + Code + Quiz
    const sectionsHtml = chapter.sections
      .map(
        (sec) => `
        <section class="lc-section">
          <h3>${renderMathText(sec.heading)}</h3>
          <div class="lc-prose">${renderMathText(sec.bodyHtml)}</div>
        </section>
      `
      )
      .join("");

    const quizSolved = this.quizSolved.has(chapter.id);

    this.articleEl.innerHTML = `
      <div class="lc-article-header">
        <div>
          <span class="lc-pill">${chapter.category} · ${chapter.readTime}</span>
          <h2>${chapter.number}. ${chapter.title}</h2>
          <p class="lc-subtitle">${chapter.subtitle}</p>
        </div>
        <button id="btn-lc-practice-top" class="btn btn-run">
          Practice in Lab →
        </button>
      </div>

      ${sectionsHtml}

      <!-- Interactive Mathematical & Physics Sandbox -->
      <section class="lc-sandbox-card">
        <div class="lc-sandbox-header">
          <strong>🔬 Interactive Engineering Sandbox</strong>
          <span class="lc-sandbox-hint">Adjust parameters below to experiment in real time</span>
        </div>
        <div id="lc-widget-mount" class="lc-widget-mount"></div>
      </section>

      <!-- Reference C++ Implementation -->
      <section class="lc-code-card">
        <div class="lc-code-header">
          <strong>💻 ${chapter.codeTitle}</strong>
          <div style="display:flex;gap:8px">
            <button id="btn-lc-copy-code" class="btn-chip">Copy C++</button>
            <button id="btn-lc-send-editor" class="btn-chip active">Insert into Sketch Editor</button>
          </div>
        </div>
        <pre class="lc-pre"><code>${escapeHtml(chapter.codeSnippet)}</code></pre>
      </section>

      <!-- Concept Mastery Quiz -->
      <section class="lc-quiz-card">
        <div class="lc-quiz-title">
          <span>🧠 Concept Mastery Check</span>
          <span id="lc-quiz-status" class="lc-quiz-badge ${quizSolved ? "done" : ""}">${quizSolved ? "✓ Mastered" : "Unsolved"}</span>
        </div>
        <p class="lc-quiz-q">${chapter.quiz.question}</p>
        <div class="lc-quiz-options" id="lc-quiz-options">
          ${chapter.quiz.options
            .map(
              (opt, idx) => `
            <button class="lc-quiz-opt ${quizSolved && idx === chapter.quiz.correctIndex ? "correct" : ""}" data-opt-idx="${idx}">
              <span class="lc-opt-letter">${String.fromCharCode(65 + idx)}</span>
              <span>${opt}</span>
            </button>
          `
            )
            .join("")}
        </div>
        <div id="lc-quiz-feedback" class="lc-quiz-feedback ${quizSolved ? "" : "hidden"}">
          ${quizSolved ? `<strong>Correct!</strong> ${chapter.quiz.explanation}` : ""}
        </div>
      </section>

      <!-- Chapter Footer Navigation -->
      <div class="lc-footer-nav">
        <button id="btn-lc-prev" class="btn btn-subtle" ${chapter.number === 1 ? "disabled" : ""}>← Previous Module</button>
        <button id="btn-lc-practice-bottom" class="btn btn-run">Launch Hands-On Lab Project →</button>
        <button id="btn-lc-next" class="btn btn-subtle" ${chapter.number === LEARNING_CHAPTERS.length ? "disabled" : ""}>Next Module →</button>
      </div>
    `;

    this.articleEl.scrollTop = 0;

    // Bind Action Buttons
    const launchLab = () => {
      this.close();
      if (this.onLaunchPracticeProject) {
        this.onLaunchPracticeProject(chapter.linkedProjectId, chapter.linkedLessonId);
      }
    };
    this.articleEl.querySelector("#btn-lc-practice-top")?.addEventListener("click", launchLab);
    this.articleEl.querySelector("#btn-lc-practice-bottom")?.addEventListener("click", launchLab);

    this.articleEl.querySelector("#btn-lc-copy-code")?.addEventListener("click", (e) => {
      navigator.clipboard?.writeText(chapter.codeSnippet).catch(() => {});
      e.target.textContent = "Copied ✓";
      setTimeout(() => { e.target.textContent = "Copy C++"; }, 1500);
    });

    this.articleEl.querySelector("#btn-lc-send-editor")?.addEventListener("click", () => {
      if (this.onLoadCodeToEditor) {
        this.onLoadCodeToEditor(chapter.codeSnippet);
      }
      this.close();
    });

    // Quiz Interaction
    const fbEl = this.articleEl.querySelector("#lc-quiz-feedback");
    const stEl = this.articleEl.querySelector("#lc-quiz-status");
    this.articleEl.querySelectorAll(".lc-quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = Number(btn.dataset.optIdx);
        this.articleEl.querySelectorAll(".lc-quiz-opt").forEach((b) => b.classList.remove("correct", "wrong"));
        if (chosen === chapter.quiz.correctIndex) {
          btn.classList.add("correct");
          fbEl.innerHTML = `<strong>✓ Correct!</strong> ${chapter.quiz.explanation}`;
          fbEl.className = "lc-quiz-feedback ok";
          this.quizSolved.add(chapter.id);
          this.persistMastery();
          if (stEl) {
            stEl.textContent = "✓ Mastered";
            stEl.classList.add("done");
          }
          if (this.progressEl) {
            this.progressEl.textContent = `${this.quizSolved.size}/${LEARNING_CHAPTERS.length} Modules Mastered`;
          }
          const navBadge = this.navEl.querySelector(`[data-ch-id="${chapter.id}"] .lc-nav-check`);
          if (navBadge) {
            navBadge.textContent = "✓";
            navBadge.classList.add("done");
          }
        } else {
          btn.classList.add("wrong");
          fbEl.innerHTML = `<strong>Not quite — try again!</strong> Hint: review the equations in Section 2 above.`;
          fbEl.className = "lc-quiz-feedback err";
        }
      });
    });

    // Prev / Next Chapter
    const curIdx = LEARNING_CHAPTERS.findIndex((c) => c.id === chapter.id);
    this.articleEl.querySelector("#btn-lc-prev")?.addEventListener("click", () => {
      if (curIdx > 0) {
        this.activeChapterId = LEARNING_CHAPTERS[curIdx - 1].id;
        this.render();
      }
    });
    this.articleEl.querySelector("#btn-lc-next")?.addEventListener("click", () => {
      if (curIdx < LEARNING_CHAPTERS.length - 1) {
        this.activeChapterId = LEARNING_CHAPTERS[curIdx + 1].id;
        this.render();
      }
    });

    // Mount the Chapter-Specific Interactive Sandbox Widget!
    const mount = this.articleEl.querySelector("#lc-widget-mount");
    if (mount) {
      this.mountWidget(chapter.widgetType, mount);
    }
  }

  mountWidget(type, mount) {
    switch (type) {
      case "adc_pwm":
        this.mountAdcPwmWidget(mount);
        break;
      case "auto_calibration":
        this.mountAutoCalibrationWidget(mount);
        break;
      case "linear_regression":
        this.mountLinearRegressionWidget(mount);
        break;
      case "pid_kc_tuner":
        this.mountPidKcTunerWidget(mount);
        break;
      case "diff_kinematics":
        this.mountDiffKinematicsWidget(mount);
        break;
      case "loop_jitter":
        this.mountLoopJitterWidget(mount);
        break;
    }
  }

  /* =========================================================================
   * WIDGET 1: ADC Quantization (10-bit vs 12-bit) & PWM Waveform Visualizer
   * ========================================================================= */
  mountAdcPwmWidget(mount) {
    mount.innerHTML = `
      <div class="sbx-controls">
        <label class="sbx-ctrl">
          <span>Input Sensor Voltage: <strong id="w1-v-lbl">2.10 V</strong></span>
          <input type="range" id="w1-v" min="0" max="3.3" step="0.01" value="2.10" />
        </label>
        <label class="sbx-ctrl">
          <span>PWM Duty Value (0–255): <strong id="w1-pwm-lbl">162 (63.5%)</strong></span>
          <input type="range" id="w1-pwm" min="0" max="255" step="1" value="162" />
        </label>
      </div>
      <div class="sbx-metrics" id="w1-metrics"></div>
      <canvas id="w1-canvas" class="sbx-canvas" width="720" height="175"></canvas>
    `;

    const vInput = mount.querySelector("#w1-v");
    const pwmInput = mount.querySelector("#w1-pwm");
    const metricsEl = mount.querySelector("#w1-metrics");
    const cvs = mount.querySelector("#w1-canvas");

    const draw = () => {
      const vin = Number(vInput.value);
      const pwm = Number(pwmInput.value);
      const duty = pwm / 255;

      mount.querySelector("#w1-v-lbl").textContent = `${vin.toFixed(2)} V`;
      mount.querySelector("#w1-pwm-lbl").textContent = `${pwm} (${(duty * 100).toFixed(1)}%)`;

      const unoCode = Math.floor((vin / 5.0) * 1023);
      const espCode = Math.floor((vin / 3.3) * 4095);
      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>Uno 10-Bit (5V ref)</span><strong>${unoCode} / 1023</strong></div>
        <div class="sbx-stat"><span>ESP32 12-Bit (3.3V ref)</span><strong>${espCode} / 4095</strong></div>
        <div class="sbx-stat"><span>Average Motor Voltage (7.4V LiPo)</span><strong>${(duty * 7.4).toFixed(2)} V</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Draw 4 periods of PWM square wave + dashed V_eff line
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(40, 20, W - 60, H - 44);

      const plotW = W - 60, plotH = H - 44;
      const periodW = plotW / 4;

      // Average effective voltage dashed line
      const avgY = 20 + plotH * (1 - duty);
      ctx.save();
      ctx.strokeStyle = "#e11d48";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(40, avgY);
      ctx.lineTo(40 + plotW, avgY);
      ctx.stroke();
      ctx.fillStyle = "#e11d48";
      ctx.font = "600 11px monospace";
      ctx.fillText(`V_eff = ${(duty * 100).toFixed(0)}% Vcc`, 48, Math.max(34, avgY - 6));
      ctx.restore();

      // Square PWM waveform
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let p = 0; p < 4; p++) {
        const x0 = 40 + p * periodW;
        const xOn = x0 + periodW * duty;
        const xEnd = x0 + periodW;
        if (p === 0) ctx.moveTo(x0, duty > 0 ? 24 : 20 + plotH);
        if (duty > 0) {
          ctx.lineTo(x0, 24);
          ctx.lineTo(xOn, 24);
        }
        if (duty < 1) {
          ctx.lineTo(xOn, 20 + plotH - 2);
          ctx.lineTo(xEnd, 20 + plotH - 2);
        }
      }
      ctx.stroke();

      ctx.fillStyle = "#475569";
      ctx.font = "11px sans-serif";
      ctx.fillText("HIGH (Vcc)", 4, 28);
      ctx.fillText("LOW (0V)", 4, 20 + plotH);
      ctx.fillText("4 PWM Switching Periods (Motor Inductance Smooths Pulses to Red Dashed Average)", 170, H - 7);
    };

    vInput.addEventListener("input", draw);
    pwmInput.addEventListener("input", draw);
    draw();
  }

  /* =========================================================================
   * WIDGET 2: Autonomous 5-Channel IR Spin-Sweep Calibration & Centroid Lab
   * ========================================================================= */
  mountAutoCalibrationWidget(mount) {
    // Realistic mismatched physical gains & ambient offsets across 5 IR sensors!
    const sensorBias = [
      { whiteRaw: 195, blackRaw: 740 }, // S1: dim LED
      { whiteRaw: 110, blackRaw: 890 }, // S2: strong LED
      { whiteRaw: 245, blackRaw: 960 }, // S3: high baseline offset
      { whiteRaw: 130, blackRaw: 780 }, // S4: medium
      { whiteRaw: 290, blackRaw: 850 }  // S5: tilted slightly higher + glare
    ];
    let sMin = [1023, 1023, 1023, 1023, 1023];
    let sMax = [0, 0, 0, 0, 0];
    let linePosMm = 3.5; // -24mm .. +24mm
    let calibratedOnce = false;
    let sweepAnim = null;

    mount.innerHTML = `
      <div class="sbx-controls">
        <label class="sbx-ctrl" style="flex:1.5">
          <span>Drag Black Line Position Under 5-Sensor Bar: <strong id="w2-pos-lbl">+3.5 mm</strong></span>
          <input type="range" id="w2-pos" min="-24" max="24" step="0.5" value="3.5" />
        </label>
        <div style="display:flex;gap:8px;align-items:end">
          <button id="w2-btn-sweep" class="btn btn-run" style="padding:6px 14px">▶ Auto-Calibrate Sweep</button>
          <button id="w2-btn-reset" class="btn btn-subtle" style="padding:6px 11px">Reset Min/Max</button>
        </div>
      </div>
      <div class="sbx-metrics" id="w2-metrics"></div>
      <canvas id="w2-canvas" class="sbx-canvas" width="720" height="205"></canvas>
    `;

    const posSlider = mount.querySelector("#w2-pos");
    const posLbl = mount.querySelector("#w2-pos-lbl");
    const metricsEl = mount.querySelector("#w2-metrics");
    const cvs = mount.querySelector("#w2-canvas");

    const sampleRawAt = (posMm) => {
      const sensorMm = [-18, -9, 0, 9, 18];
      return sensorMm.map((sm, i) => {
        const dist = Math.abs(posMm - sm);
        // Gaussian IR beam footprint across 9mm wide black tape
        const darkness = Math.exp(-(dist * dist) / (2 * 6.2 * 6.2));
        const { whiteRaw, blackRaw } = sensorBias[i];
        return Math.round(whiteRaw + darkness * (blackRaw - whiteRaw));
      });
    };

    const recordMinMax = (rawArr) => {
      for (let i = 0; i < 5; i++) {
        if (rawArr[i] < sMin[i]) sMin[i] = rawArr[i];
        if (rawArr[i] > sMax[i]) sMax[i] = rawArr[i];
      }
    };

    const render = () => {
      posLbl.textContent = `${linePosMm >= 0 ? "+" : ""}${linePosMm.toFixed(1)} mm`;
      const raw = sampleRawAt(linePosMm);
      if (calibratedOnce) recordMinMax(raw);

      const cal = raw.map((r, i) => {
        if (!calibratedOnce || sMax[i] <= sMin[i] + 15) return 0;
        return Math.max(0, Math.min(1000, Math.round(((r - sMin[i]) * 1000) / (sMax[i] - sMin[i]))));
      });

      // Compare Uncalibrated Centroid vs Calibrated Centroid!
      const weights = [-18, -9, 0, 9, 18];
      const rawSum = raw.reduce((a, b) => a + b, 0);
      const rawEstMm = rawSum > 0 ? raw.reduce((acc, r, i) => acc + r * weights[i], 0) / rawSum : 0;

      const calSum = cal.reduce((a, b) => a + b, 0);
      const calEstMm = calSum > 20 ? cal.reduce((acc, c, i) => acc + c * weights[i], 0) / calSum : 0;

      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>True Line Center</span><strong>${linePosMm.toFixed(1)} mm</strong></div>
        <div class="sbx-stat"><span>Uncalibrated Raw Estimate</span><strong style="color:#dc2626">${rawEstMm.toFixed(1)} mm (Biased!)</strong></div>
        <div class="sbx-stat"><span>Calibrated Centroid Estimate</span><strong style="color:#0f766e">${calibratedOnce ? `${calEstMm.toFixed(1)} mm (Accurate!)` : "Click Auto-Calibrate →"}</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Left Half: Raw Uncalibrated Bars (with recorded min..max brackets)
      // Right Half: Normalized 0..1000 Calibrated Bars
      ctx.fillStyle = pal.text;
      ctx.font = "600 12px sans-serif";
      ctx.fillText("Raw ADC Readings (Uneven Gains & Offsets!)", 36, 22);
      ctx.fillText("Normalized Calibrated Output (0–1000 Uniform Scale)", 385, 22);

      const barBaseY = 172;
      const maxBarH = 128;

      for (let i = 0; i < 5; i++) {
        // Left: Raw ADC (0..1023)
        const lx = 48 + i * 56;
        const rh = (raw[i] / 1023) * maxBarH;
        ctx.fillStyle = pal.barBg;
        ctx.fillRect(lx, barBaseY - maxBarH, 34, maxBarH);

        // Show min..max envelope if calibrated
        if (calibratedOnce && sMax[i] > sMin[i]) {
          const yMin = barBaseY - (sMin[i] / 1023) * maxBarH;
          const yMax = barBaseY - (sMax[i] / 1023) * maxBarH;
          ctx.strokeStyle = "#0284c7";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(lx - 2, yMax, 38, yMin - yMax);
        }

        ctx.fillStyle = "#f97316";
        ctx.fillRect(lx, barBaseY - rh, 34, rh);
        ctx.fillStyle = pal.text;
        ctx.font = "11px monospace";
        ctx.fillText(String(raw[i]), lx + 4, barBaseY - rh - 5);
        ctx.fillText(`S${i + 1}`, lx + 9, barBaseY + 16);

        // Right: Calibrated (0..1000)
        const rx = 398 + i * 56;
        const ch = (cal[i] / 1000) * maxBarH;
        ctx.fillStyle = pal.barBg;
        ctx.fillRect(rx, barBaseY - maxBarH, 34, maxBarH);
        ctx.fillStyle = "#0f766e";
        ctx.fillRect(rx, barBaseY - ch, 34, ch);
        ctx.fillStyle = pal.text;
        ctx.fillText(String(cal[i]), rx + 3, barBaseY - ch - 5);
        ctx.fillText(`S${i + 1}`, rx + 9, barBaseY + 16);
      }
    };

    posSlider.addEventListener("input", (e) => {
      linePosMm = Number(e.target.value);
      render();
    });

    mount.querySelector("#w2-btn-reset")?.addEventListener("click", () => {
      sMin = [1023, 1023, 1023, 1023, 1023];
      sMax = [0, 0, 0, 0, 0];
      calibratedOnce = false;
      render();
    });

    mount.querySelector("#w2-btn-sweep")?.addEventListener("click", () => {
      if (sweepAnim) cancelAnimationFrame(sweepAnim);
      sMin = [1023, 1023, 1023, 1023, 1023];
      sMax = [0, 0, 0, 0, 0];
      calibratedOnce = true;
      let t = 0;
      const stepSweep = () => {
        t += 0.045;
        linePosMm = Math.sin(t * Math.PI * 2) * 23;
        posSlider.value = String(linePosMm);
        recordMinMax(sampleRawAt(linePosMm));
        render();
        if (t < 1.0) {
          sweepAnim = requestAnimationFrame(stepSweep);
        } else {
          linePosMm = 3.5;
          posSlider.value = "3.5";
          render();
        }
      };
      stepSweep();
    });

    this.activeWidgetCleanup = () => {
      if (sweepAnim) cancelAnimationFrame(sweepAnim);
    };

    render();
  }

  /* =========================================================================
   * WIDGET 3: Interactive OLS Linear Regression Sensor Threshold Finder
   * ========================================================================= */
  mountLinearRegressionWidget(mount) {
    // Initial calibration samples: x = Ambient Glare ADC (50..650), y = Optimal Midpoint Threshold ADC
    let samples = [
      { x: 80, y: 410 },
      { x: 165, y: 465 },
      { x: 260, y: 515 },
      { x: 370, y: 585 },
      { x: 480, y: 640 },
      { x: 590, y: 710 }
    ];
    let staticThreshold = 500;

    mount.innerHTML = `
      <div class="sbx-controls">
        <label class="sbx-ctrl" style="flex:1.4">
          <span>Compare Naive Static Threshold: <strong id="w3-static-lbl">500 ADC</strong></span>
          <input type="range" id="w3-static" min="320" max="800" step="5" value="500" />
        </label>
        <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap">
          <button id="w3-btn-noisy" class="btn btn-subtle" style="padding:6px 11px">+ Add Glare Sample</button>
          <button id="w3-btn-reset" class="btn btn-subtle" style="padding:6px 11px">Reset</button>
          <button id="w3-btn-apply" class="btn-chip active" style="padding:7px 11px">📥 Apply OLS (m, b) to Sketch</button>
        </div>
      </div>
      <div class="sbx-metrics" id="w3-metrics"></div>
      <canvas id="w3-canvas" class="sbx-canvas" width="720" height="225" title="Click anywhere on plot to add a calibration observation (x_ambient, y_threshold)!"></canvas>
      <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">
        Tip: Click anywhere on the scatter plot to add a new sensor calibration point (x<sub>ambient</sub>, y<sub>midpoint</sub>) and watch OLS recalculate m&#770;, b&#770;, and R<sup>2</sup> live!
      </div>
    `;

    const staticSlider = mount.querySelector("#w3-static");
    const staticLbl = mount.querySelector("#w3-static-lbl");
    const metricsEl = mount.querySelector("#w3-metrics");
    const cvs = mount.querySelector("#w3-canvas");

    const computeOLS = (pts) => {
      const n = pts.length;
      if (n < 2) return { m: 0, b: 500, r2: 1, mse: 0 };
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
      for (const p of pts) {
        sumX += p.x;
        sumY += p.y;
        sumXY += p.x * p.y;
        sumX2 += p.x * p.x;
      }
      const denom = n * sumX2 - sumX * sumX;
      const m = Math.abs(denom) > 1e-6 ? (n * sumXY - sumX * sumY) / denom : 0;
      const b = (sumY - m * sumX) / n;

      const meanY = sumY / n;
      let ssRes = 0, ssTot = 0;
      for (const p of pts) {
        const yHat = m * p.x + b;
        ssRes += (p.y - yHat) ** 2;
        ssTot += (p.y - meanY) ** 2;
      }
      const r2 = ssTot > 1e-6 ? Math.max(0, 1 - ssRes / ssTot) : 1;
      return { m, b, r2, mse: ssRes / n };
    };

    const padL = 54, padR = 24, padT = 20, padB = 34;
    const xToPx = (x) => padL + (x / 700) * (cvs.width - padL - padR);
    const yToPx = (y) => cvs.height - padB - ((y - 250) / 650) * (cvs.height - padT - padB);
    const pxToWorld = (px, py) => ({
      x: Math.round(Math.max(20, Math.min(680, ((px - padL) / (cvs.width - padL - padR)) * 700))),
      y: Math.round(Math.max(280, Math.min(880, 250 + ((cvs.height - padB - py) / (cvs.height - padT - padB)) * 650)))
    });

    const render = () => {
      staticLbl.textContent = `${staticThreshold} ADC`;
      const { m, b, r2, mse } = computeOLS(samples);

      // Compute Static Threshold RMSE vs OLS RMSE
      const staticMse = samples.reduce((acc, p) => acc + (p.y - staticThreshold) ** 2, 0) / Math.max(1, samples.length);

      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>OLS Equation T&#770;(x)</span><strong>T = ${m.toFixed(3)}·x + ${b.toFixed(1)}</strong></div>
        <div class="sbx-stat"><span>Goodness of Fit (R<sup>2</sup>)</span><strong style="color:#0f766e">${r2.toFixed(4)}</strong></div>
        <div class="sbx-stat"><span>OLS Error (RMSE)</span><strong style="color:#0f766e">${Math.sqrt(mse).toFixed(1)} ADC</strong></div>
        <div class="sbx-stat"><span>Static Threshold Error</span><strong style="color:#dc2626">${Math.sqrt(staticMse).toFixed(1)} ADC</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Grid
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= 700; gx += 100) {
        const px = xToPx(gx);
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, H - padB); ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.font = "10px monospace";
        ctx.fillText(String(gx), px - 10, H - 18);
      }
      for (let gy = 300; gy <= 850; gy += 150) {
        const py = yToPx(gy);
        ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(W - padR, py); ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.fillText(String(gy), 16, py + 4);
      }
      ctx.fillStyle = "#475569";
      ctx.font = "11px sans-serif";
      ctx.fillText("Ambient Illumination Reference x (ADC)", W / 2 - 95, H - 4);

      // Shaded White Floor Band (below midpoint) & Black Line Band (above midpoint)
      ctx.save();
      ctx.strokeStyle = "#dc2626";
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.8;
      const sy = yToPx(staticThreshold);
      ctx.beginPath(); ctx.moveTo(padL, sy); ctx.lineTo(W - padR, sy); ctx.stroke();
      ctx.fillStyle = "#dc2626";
      ctx.fillText(`Static Threshold = ${staticThreshold} (Fails in glare!)`, padL + 8, Math.max(32, sy - 6));
      ctx.restore();

      // OLS Fitted Line
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(xToPx(0), yToPx(b));
      ctx.lineTo(xToPx(700), yToPx(m * 700 + b));
      ctx.stroke();

      // Residual vertical lines + Scatter Points
      for (const p of samples) {
        const px = xToPx(p.x);
        const py = yToPx(p.y);
        const pyHat = yToPx(m * p.x + b);

        ctx.strokeStyle = "rgba(15, 118, 110, 0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, pyHat); ctx.stroke();

        ctx.fillStyle = "#2563eb";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };

    staticSlider.addEventListener("input", (e) => {
      staticThreshold = Number(e.target.value);
      render();
    });

    cvs.addEventListener("click", (e) => {
      const rect = cvs.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (cvs.width / rect.width);
      const sy = (e.clientY - rect.top) * (cvs.height / rect.height);
      samples.push(pxToWorld(sx, sy));
      render();
    });

    mount.querySelector("#w3-btn-noisy")?.addEventListener("click", () => {
      const x = Math.round(60 + Math.random() * 600);
      const y = Math.round(365 + 0.56 * x + (Math.random() - 0.5) * 44);
      samples.push({ x, y });
      render();
    });

    mount.querySelector("#w3-btn-reset")?.addEventListener("click", () => {
      samples = [
        { x: 80, y: 410 }, { x: 165, y: 465 }, { x: 260, y: 515 },
        { x: 370, y: 585 }, { x: 480, y: 640 }, { x: 590, y: 710 }
      ];
      render();
    });

    mount.querySelector("#w3-btn-apply")?.addEventListener("click", () => {
      const { m, b } = computeOLS(samples);
      if (this.onApplyParamsToSketch) {
        this.onApplyParamsToSketch({ kind: "ols", m, b });
      }
      this.close();
    });

    render();
  }

  /* =========================================================================
   * WIDGET 4: Closed-Loop PID & Critical Gain (Kc / Pc) Ziegler-Nichols Lab
   * ========================================================================= */
  mountPidKcTunerWidget(mount) {
    // Third-order steering plant with actuator lag so it exhibits a true finite Critical Gain Kc ≈ 120, Pc ≈ 0.58s!
    let kp = 45;
    let ki = 0;
    let kd = 0;

    mount.innerHTML = renderMathText(`
      <div class="sbx-controls" style="grid-template-columns: repeat(3, 1fr)">
        <label class="sbx-ctrl">
          <span>Proportional $K_p$: <strong id="w4-kp-lbl">45.0</strong></span>
          <input type="range" id="w4-kp" min="0" max="200" step="1" value="45" />
        </label>
        <label class="sbx-ctrl">
          <span>Integral $K_i$: <strong id="w4-ki-lbl">0.0</strong></span>
          <input type="range" id="w4-ki" min="0" max="180" step="1" value="0" />
        </label>
        <label class="sbx-ctrl">
          <span>Derivative $K_d$: <strong id="w4-kd-lbl">0.0</strong></span>
          <input type="range" id="w4-kd" min="0" max="30" step="0.5" value="0" />
        </label>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
        <button id="w4-btn-find-kc" class="btn-chip">1. Test Critical Gain ($K_p = K_c = 120, K_i=0, K_d=0$)</button>
        <button id="w4-btn-zn-classic" class="btn-chip">2. Classic Z–N PID ($0.6 K_c$)</button>
        <button id="w4-btn-zn-smooth" class="btn-chip">3. Smooth Robotics PID ($0.33 K_c$)</button>
        <button id="w4-btn-apply" class="btn-chip active">📥 Apply Gains to Sketch</button>
      </div>
      <div class="sbx-metrics" id="w4-metrics"></div>
      <canvas id="w4-canvas" class="sbx-canvas" width="720" height="215"></canvas>
    `);

    const kpEl = mount.querySelector("#w4-kp");
    const kiEl = mount.querySelector("#w4-ki");
    const kdEl = mount.querySelector("#w4-kd");
    const metricsEl = mount.querySelector("#w4-metrics");
    const cvs = mount.querySelector("#w4-canvas");

    const simulateStepResponse = () => {
      // Plant: G(s) = 100 / ((s + 2)(s + 5)(s + 10)) -> Routh-Hurwitz exact Kc:
      // (s+2)(s+5)(s+10) = s^3 + 17s^2 + 80s + 100. Characteristic eq: s^3 + 17s^2 + 80s + 100 + 100*Kp = 0
      // Marginal stability when 17*80 = 100 + 100*Kp => 1360 = 100 + 100*Kp => Kc = 12.6 (scaled x10 => Kc = 126, omega_c = sqrt(80) = 8.94 rad/s => Pc = 0.70s!)
      const dt = 0.005;
      const steps = 600; // 3.0 seconds simulated
      let x1 = -20.0; // Initial robot offset: -20 mm off-center!
      let x2 = 0.0;   // Lateral velocity
      let x3 = 0.0;   // Motor/steering actuator state
      let integ = 0.0;
      let prevErr = 20.0;
      const biasDisturbance = -18.0; // Constant motor mismatch disturbance!

      const trace = [];
      let maxOvershoot = 0;
      const peaks = [];

      for (let k = 0; k < steps; k++) {
        const t = k * dt;
        const err = 0.0 - x1; // Target is 0 mm center line
        integ = Math.max(-25, Math.min(25, integ + err * dt));
        const deriv = k === 0 ? 0 : (err - prevErr) / dt;
        prevErr = err;

        const u = (kp / 10.0) * err + (ki / 10.0) * integ + (kd / 10.0) * deriv;

        // 3rd-order linear state update: x1' = x2, x2' = x3, x3' = -100*x1 - 80*x2 - 17*x3 + 100*u + bias
        const dx1 = x2;
        const dx2 = x3;
        const dx3 = -100 * x1 - 80 * x2 - 17 * x3 + 100 * u + biasDisturbance;

        x1 += dx1 * dt;
        x2 += dx2 * dt;
        x3 += dx3 * dt;
        x1 = Math.max(-45, Math.min(45, x1));

        if (x1 > maxOvershoot) maxOvershoot = x1;
        trace.push({ t, y: x1 });

        if (k >= 2 && trace[k - 1].y > trace[k - 2].y && trace[k - 1].y > trace[k].y && Math.abs(trace[k - 1].y) > 1.5) {
          peaks.push(trace[k - 1].t);
        }
      }

      let periodStr = "--";
      if (peaks.length >= 2) {
        const diffs = [];
        for (let i = 1; i < peaks.length; i++) diffs.push(peaks[i] - peaks[i - 1]);
        const avgP = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        periodStr = `${avgP.toFixed(2)} s`;
      }

      const finalErr = Math.abs(trace[trace.length - 1].y);
      let regime = "Stable Underdamped";
      if (ki === 0 && kd === 0 && kp >= 116 && kp <= 126) regime = "🎯 Critical Gain Kc! (Sustained Oscillation)";
      else if (kp > 126 && kd < 2) regime = "⚠️ Unstable (Diverging!)";
      else if (maxOvershoot < 0.8 && finalErr < 1.5) regime = "✓ Crisp Critically Damped";

      return { trace, maxOvershoot, finalErr, periodStr, regime };
    };

    const render = () => {
      mount.querySelector("#w4-kp-lbl").textContent = kp.toFixed(1);
      mount.querySelector("#w4-ki-lbl").textContent = ki.toFixed(1);
      mount.querySelector("#w4-kd-lbl").textContent = kd.toFixed(1);

      const { trace, maxOvershoot, finalErr, periodStr, regime } = simulateStepResponse();
      const overshootPct = Math.round((Math.max(0, maxOvershoot) / 20.0) * 100);

      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>Regime</span><strong>${regime}</strong></div>
        <div class="sbx-stat"><span>Oscillation Period P<sub>c</sub></span><strong>${periodStr}</strong></div>
        <div class="sbx-stat"><span>Peak Overshoot</span><strong>${overshootPct}%</strong></div>
        <div class="sbx-stat"><span>Steady-State Error (3s)</span><strong>${finalErr.toFixed(2)} mm</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      const midY = H / 2;
      const scaleY = (H - 36) / 70; // -35mm .. +35mm

      // Gridlines
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let sec = 0; sec <= 3.0; sec += 0.5) {
        const px = 46 + (sec / 3.0) * (W - 64);
        ctx.beginPath(); ctx.moveTo(px, 14); ctx.lineTo(px, H - 24); ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.font = "10px monospace";
        ctx.fillText(`${sec.toFixed(1)}s`, px - 10, H - 8);
      }

      // Target Line Center (0 mm)
      ctx.save();
      ctx.strokeStyle = "#94a3b8";
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(46, midY); ctx.lineTo(W - 18, midY); ctx.stroke();
      ctx.fillStyle = "#475569";
      ctx.fillText("0 mm (Line Center)", 52, midY - 6);
      ctx.restore();

      // Response Curve
      ctx.strokeStyle = regime.includes("Unstable") ? "#dc2626" : regime.includes("Critical Gain") ? "#d97706" : "#0f766e";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      trace.forEach((pt, idx) => {
        const px = 46 + (pt.t / 3.0) * (W - 64);
        const py = midY - pt.y * scaleY;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };

    const syncSliders = () => {
      kpEl.value = String(kp);
      kiEl.value = String(ki);
      kdEl.value = String(kd);
      render();
    };

    kpEl.addEventListener("input", (e) => { kp = Number(e.target.value); render(); });
    kiEl.addEventListener("input", (e) => { ki = Number(e.target.value); render(); });
    kdEl.addEventListener("input", (e) => { kd = Number(e.target.value); render(); });

    // Exact Kc ≈ 120, Pc ≈ 0.70s for this 3rd-order steering plant
    const Kc = 120, Pc = 0.70;
    mount.querySelector("#w4-btn-find-kc")?.addEventListener("click", () => {
      kp = Kc; ki = 0; kd = 0;
      syncSliders();
    });
    mount.querySelector("#w4-btn-zn-classic")?.addEventListener("click", () => {
      kp = Math.round(0.60 * Kc);
      ki = Math.round((1.20 * Kc) / Pc * 0.45);
      kd = Number((0.075 * Kc * Pc).toFixed(1));
      syncSliders();
    });
    mount.querySelector("#w4-btn-zn-smooth")?.addEventListener("click", () => {
      kp = Math.round(0.33 * Kc);
      ki = Math.round((0.66 * Kc) / Pc * 0.45);
      kd = Number((0.11 * Kc * Pc).toFixed(1));
      syncSliders();
    });
    mount.querySelector("#w4-btn-apply")?.addEventListener("click", () => {
      if (this.onApplyParamsToSketch) {
        this.onApplyParamsToSketch({ kind: "pid", kp, ki, kd });
      }
      this.close();
    });

    // Start with Smooth Robotics PID selected
    kp = 40; ki = 42; kd = 9.5;
    syncSliders();
  }

  /* =========================================================================
   * WIDGET 5: Differential-Drive Kinematics & Instantaneous Center (ICC)
   * ========================================================================= */
  mountDiffKinematicsWidget(mount) {
    mount.innerHTML = renderMathText(`
      <div class="sbx-controls">
        <label class="sbx-ctrl">
          <span>Left Wheel Velocity $v_L$: <strong id="w5-vl-lbl">+30 cm/s</strong></span>
          <input type="range" id="w5-vl" min="-40" max="40" step="2" value="30" />
        </label>
        <label class="sbx-ctrl">
          <span>Right Wheel Velocity $v_R$: <strong id="w5-vr-lbl">+14 cm/s</strong></span>
          <input type="range" id="w5-vr" min="-40" max="40" step="2" value="14" />
        </label>
      </div>
      <div class="sbx-metrics" id="w5-metrics"></div>
      <canvas id="w5-canvas" class="sbx-canvas" width="720" height="190"></canvas>
    `);

    const vlEl = mount.querySelector("#w5-vl");
    const vrEl = mount.querySelector("#w5-vr");
    const metricsEl = mount.querySelector("#w5-metrics");
    const cvs = mount.querySelector("#w5-canvas");

    const draw = () => {
      const vl = Number(vlEl.value);
      const vr = Number(vrEl.value);
      const L = 14.0; // 14 cm wheelbase
      mount.querySelector("#w5-vl-lbl").textContent = `${vl >= 0 ? "+" : ""}${vl} cm/s`;
      mount.querySelector("#w5-vr-lbl").textContent = `${vr >= 0 ? "+" : ""}${vr} cm/s`;

      const v = (vr + vl) / 2;
      const omegaDeg = (((vl - vr) / L) * 180) / Math.PI;
      const rIcc = Math.abs(vl - vr) < 0.01 ? Infinity : (L / 2) * ((vl + vr) / (vl - vr));

      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>Chassis Forward Speed v</span><strong>${v.toFixed(1)} cm/s</strong></div>
        <div class="sbx-stat"><span>Yaw Turn Rate ω</span><strong>${omegaDeg.toFixed(1)} °/s</strong></div>
        <div class="sbx-stat"><span>Turn Radius R<sub>ICC</sub></span><strong>${!Number.isFinite(rIcc) ? "∞ (Straight)" : `${Math.abs(rIcc).toFixed(1)} cm`}</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      const cx = W / 2, cy = H / 2;

      // Draw predicted trajectory arc
      ctx.save();
      ctx.strokeStyle = "rgba(15, 118, 110, 0.45)";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (!Number.isFinite(rIcc)) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + v * 5, cy);
      } else {
        const rPx = Math.max(-320, Math.min(320, rIcc * 4.2));
        const iccY = cy + rPx;
        ctx.arc(cx, iccY, Math.abs(rPx), -Math.PI / 2 - 0.8, -Math.PI / 2 + 0.8);
      }
      ctx.stroke();
      ctx.restore();

      // Draw Robot Top-Down Chassis
      ctx.fillStyle = "#0284c7";
      ctx.beginPath();
      ctx.roundRect(cx - 28, cy - 24, 56, 48, 10);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(cx - 18, cy - 31, 36, 8);
      ctx.fillRect(cx - 18, cy + 23, 36, 8);

      // Left & Right Velocity Vectors
      const drawArrow = (x, y, len, col) => {
        if (Math.abs(len) < 2) return;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y);
        ctx.stroke();
      };
      drawArrow(cx, cy - 27, vl * 2.2, "#16a34a");
      drawArrow(cx, cy + 27, vr * 2.2, "#e11d48");
    };

    vlEl.addEventListener("input", draw);
    vrEl.addEventListener("input", draw);
    draw();
  }

  /* =========================================================================
   * WIDGET 6: Control Loop Sample Period & Blocking Delay Jitter Simulator
   * ========================================================================= */
  mountLoopJitterWidget(mount) {
    mount.innerHTML = `
      <div class="sbx-controls">
        <label class="sbx-ctrl">
          <span>Blocking <code>delay()</code> Inside Loop: <strong id="w6-del-lbl">10 ms (100 Hz Crisp)</strong></span>
          <input type="range" id="w6-del" min="10" max="140" step="5" value="10" />
        </label>
      </div>
      <div class="sbx-metrics" id="w6-metrics"></div>
      <canvas id="w6-canvas" class="sbx-canvas" width="720" height="175"></canvas>
    `;

    const delEl = mount.querySelector("#w6-del");
    const metricsEl = mount.querySelector("#w6-metrics");
    const cvs = mount.querySelector("#w6-canvas");

    const draw = () => {
      const delayMs = Number(delEl.value);
      const hz = Math.round(1000 / delayMs);
      const blindCm = (45 * (delayMs / 1000)).toFixed(2); // At 45 cm/s robot speed
      mount.querySelector("#w6-del-lbl").textContent = `${delayMs} ms (${hz} Hz)`;

      metricsEl.innerHTML = `
        <div class="sbx-stat"><span>Control Loop Rate</span><strong>${hz} Hz</strong></div>
        <div class="sbx-stat"><span>Blind Travel Per Tick (@ 45 cm/s)</span><strong style="color:${delayMs > 45 ? "#dc2626" : "#0f766e"}">${blindCm} cm</strong></div>
        <div class="sbx-stat"><span>Cornering Stability</span><strong>${delayMs <= 25 ? "✓ Smooth Tracking" : delayMs <= 65 ? "⚠️ Zigzag Lag" : "❌ Overshoots Line!"}</strong></div>
      `;

      const ctx = cvs.getContext("2d");
      const W = cvs.width, H = cvs.height;
      const pal = canvasPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Ideal curved tape path
      const pathY = (x) => H / 2 + Math.sin((x - 40) * 0.014) * 48;
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let x = 40; x < W - 30; x += 6) {
        if (x === 40) ctx.moveTo(x, pathY(x));
        else ctx.lineTo(x, pathY(x));
      }
      ctx.stroke();

      // Simulated robot trajectory with sample-and-hold delay lag!
      let ry = pathY(40);
      let vy = 0;
      const stepPx = Math.max(4, Math.round(delayMs * 0.45));
      ctx.strokeStyle = delayMs > 50 ? "#dc2626" : "#10b981";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(40, ry);
      for (let x = 40; x < W - 30; x += stepPx) {
        const targetY = pathY(x);
        const err = targetY - ry;
        vy = 0.55 * vy + 0.35 * err;
        ry = Math.max(14, Math.min(H - 14, ry + vy * (stepPx / 10)));
        ctx.lineTo(x + stepPx, ry);
      }
      ctx.stroke();
    };

    delEl.addEventListener("input", draw);
    draw();
  }
}
