# CircuitForge — Virtual Arduino, ESP32 & Real-World Robotics Studio

An interactive browser-based electronics, C++ firmware, IoT, and **2D Real-World Robotics** simulation laboratory for **Arduino Uno R3** and **ESP32 DevKit V1**.

## Highlights
- **Real-World 2D Robotics & Line Follower Test Arena**:
  - Switch seamlessly between **Circuit Workbench**, **Split: Circuit + Arena**, and **Full Robot Arena**.
  - Wire up an **L298N Dual H-Bridge**, **Left & Right DC Gearmotors w/ Optical Encoders**, **5-Channel IR Line Array**, **Single TCRT5000 IR Sensors**, **HC-SR04 Ultrasonic Raycaster**, **MPU6050 6-Axis IMU**, and **2S LiPo Battery Pack**!
  - Stress-test your robot under **Real-World Conditions**: adjustable **Tire Friction (`μ` — icy skidding vs rubber mat)**, **Sunlight IR Glare & Floor Dust Noise**, **Motor Mechanical Mismatch**, **Floor Ramp Slope (`-12°..+12°`)**, **Battery Voltage Sag (`6.0V..8.4V`)**, **Faded/Broken Tape Gaps**, and **Draggable Physical Obstacles**.
  - Includes a **Custom Track Painter** to draw black tape paths, erase line gaps, and place obstacles live!
- **Dual Microcontrollers**: **Arduino Uno R3** (5V, 10-bit ADC) and **ESP32 DevKit V1** (3.3V, 240 MHz, 12-bit ADC, Wi-Fi & Bidirectional IoT Cloud).
- **19 Interactive Hardware Objects**: Robotics actuators/sensors plus LEDs, RGB LED, NeoPixel Ring, 16×2 I2C LCD, 128×64 SSD1306 OLED, DHT22, LDR, SG90 Servo, Piezo Buzzer, Pushbutton, Potentiometer, and Resistors.
- **Interactive Academy & 11 Starter Projects**: 7 guided lessons with auto-verifying checkpoints including **Differential Drive & Obstacle Avoidance** and **PID Line Following Under Real-World Conditions**.

## Run Locally
```powershell
python server.py 8765
```
Then open `http://127.0.0.1:8765` in your browser.
