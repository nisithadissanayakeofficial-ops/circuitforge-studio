# CircuitForge — Virtual Arduino, ESP32 & 3D Robotics Studio

An interactive browser-based electronics, C++ firmware, IoT, **2D Robot Arena**, and **3D Car & Chassis CAD Simulator** laboratory for **Arduino Uno R3** and **ESP32 DevKit V1**.

## Highlights
- **NEW — 3D Arduino Line Follower Car & Chassis CAD Lab (`3D Car Lab`)**:
  - **Parametric 3D PCB Chassis Designer**: Modeled after a competition cobalt-blue Arduino UNO FR4 PCB line follower (swaps visually to an **ESP32 DevKit V1** when switching boards!). Customize wheel track width, front extender boom length, wheel diameter, tire width, main PCB width, battery CoM offset, PCB finish, motors (`N20 10:1 / 30:1 / 50:1 / 100:1`, `Yellow TT`), motor drivers (`TB6612FNG`, `DRV8833`, `L298N`), battery packs (`2S/3S LiPo`, `2x18650`, `6xAA`), and tire compounds (`Silicone Slick` to `Hard Plastic`).
  - **Interactive Millimeter IR Sensor Positioner**: Click & drag individual IR reflectance sensors (`2–16 channels`) in real millimeter coordinates with optional L/R symmetry mirroring, per-sensor mounting height `Z` (1.5–18 mm), and 6 formation presets (`Curved Arc`, `Straight`, `V-Chevron`, `Concave`, `Dual-Row`, `Wing`).
  - **500 Hz Real-Life Physics & IR Optics**: Dynamic Center of Mass & yaw inertia, motor back-EMF & stall curves, battery internal resistance voltage sag, driver voltage drop (TB6612FNG vs L298N), friction-circle tire grip & drift/slip, floor unevenness & table slope, overhead fluorescent glare hotspots, ambient room lux bleed, and widening 3D IR beam cones.
  - **Dual Control Modes + Live C++ Bridge**: Run instantly with the **Built-In 500 Hz Multi-Sensor PID**, or switch to **MCU C++** and click **▶ Run** so your live Arduino Uno / ESP32 C++ sketch drives the 3D car through `HardwareBus` while streaming telemetry to the Serial Monitor & Plotter! Push your tuned `.ino` straight into the Code Editor or download a full N-channel Arduino sketch.
  - **5 3D Camera Modes & Overlays**: `Orbit`, `Chase`, `Macro`, `Top-Down`, and `Onboard FPV` with toggleable **IR Beams**, **CoM Crosshair**, **Live Tire Force Vectors**, and color-coded **Path Trail**.
- **Real-World 2D Robotics & Line Follower Test Arena**:
  - Switch seamlessly between **Circuit**, **2D Arena**, **3D Car Lab**, and **Split View**.
  - Wire up an **L298N Dual H-Bridge**, **Left & Right DC Gearmotors w/ Optical Encoders**, **5-Channel IR Line Array**, **Single TCRT5000 IR Sensors**, **HC-SR04 Ultrasonic Raycaster**, **MPU6050 6-Axis IMU**, and **2S LiPo Battery Pack**, plus a **Custom Track Painter**.
- **Dual Microcontrollers**: **Arduino Uno R3** (5V, 10-bit ADC) and **ESP32 DevKit V1** (3.3V, 240 MHz, 12-bit ADC, Wi-Fi & Bidirectional IoT Cloud).
- **19 Interactive Hardware Objects, Deep Engineering Learning Centre & 12 Starter Projects**: Auto-Calibration, OLS Linear Regression, Ziegler-Nichols PID / Critical Gain $K_c$ labs, and guided checkpoints.

## Run Locally
```powershell
python server.py 8765
```
Then open `http://127.0.0.1:8765` in your browser.
