/**
 * Parametric 3D Arduino Line Follower Robot Mesh Builder (Three.js).
 *
 * Modeled closely after the cobalt-blue FR4 PCB competition line follower:
 * - Winged rear FR4 PCB chassis with procedural copper/silkscreen texture
 * - Underslung Arduino Uno board (silver USB-B port, DC barrel jack, ATmega328P, blinking LEDs)
 * - Dual TB6612FNG mini breakout drivers (or L298N finned heatsink module)
 * - Electrolytic capacitors, tactile pushbuttons, red JST battery header, LiPo/AA battery pack
 * - Rear N20 brass gearmotors (or yellow TT motors) + wide silicone racing tires with white hubs
 * - Twin front PCB extender rails on white nylon standoffs + curved white flat ribbon cables
 * - Contoured front IR sensor PCB + individual 3D IR sensors, glowing SMD LEDs & IR beam cones
 * - Toggleable 3D Center-of-Mass crosshair & live tire force vectors
 */

import * as THREE from 'three';
import {
  MM,
  MOTOR_PRESETS,
  DRIVER_PRESETS,
  BATTERY_PRESETS,
  TIRE_PRESETS,
  PCB_COLORS,
  computeChassisMassProps,
} from './config.js';

/** Generates a crisp procedural PCB top silkscreen & copper trace CanvasTexture */
function createPcbTexture(pcbColorKey, boardType = 'uno') {
  const palette = PCB_COLORS[pcbColorKey] || PCB_COLORS.arduino_blue;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Base soldermask
  ctx.fillStyle = palette.hex;
  ctx.fillRect(0, 0, 512, 512);

  if (pcbColorKey === 'carbon_fiber') {
    // 3K diagonal twill weave pattern
    for (let y = 0; y < 512; y += 8) {
      for (let x = 0; x < 512; x += 8) {
        const phase = ((x + y) / 8) % 2;
        ctx.fillStyle = phase === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y, 4, 8);
      }
    }
  } else {
    // Subtle copper ground plane & routed traces under soldermask
    ctx.strokeStyle = 'rgba(255,255,255,0.085)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const x = 64 + i * 28;
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x, 210);
      ctx.lineTo(x + (i % 2 === 0 ? 18 : -18), 240);
      ctx.lineTo(x + (i % 2 === 0 ? 18 : -18), 470);
      ctx.stroke();
    }
  }

  // White silkscreen border & Arduino/ESP32 Line Follower typography
  ctx.strokeStyle = 'rgba(241,245,249,0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.font = 'italic 700 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Line Follower', 256, 155);
  ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(boardType === 'esp32' ? 'ESP32 DEVKIT V1' : 'ARDUINO UNO', 256, 186);

  ctx.font = '600 13px Consolas, monospace';
  ctx.fillStyle = 'rgba(226,232,240,0.75)';
  ctx.fillText(boardType === 'esp32' ? 'BAT+  LEDC-L  LEDC-R  WI-FI' : 'BAT+  PWM-L  PWM-R  QTR-BUS', 256, 442);

  // Gold / tinned pin header solder pads along left & right edges
  for (let i = 0; i < 10; i++) {
    const py = 110 + i * 26;
    for (const px of [58, 454]) {
      ctx.fillStyle = '#e2c066';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Generates a white wheel rim with spoke & rotation dot so spinning is unmistakable */
function createWheelHubTexture(hubHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hubHex;
  ctx.fillRect(0, 0, 256, 256);

  // Recessed ring
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  // 5 spoke recesses + 1 accent rotation indicator dot
  ctx.fillStyle = '#cbd5e1';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central D-shaft boss
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(128, 128, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(114, 118, 28, 20);

  // Subtle cobalt timing mark so user can see wheel RPM & slip clearly
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(128 + 62, 128, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createExtrudedRoundedPlate(points2D, thickness, bevel = 0.0004) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  // Extrude builds in XY with thickness +Z; rotate -90 deg about X so shape (X, Y) maps to world (X, -Z) (Y=forward!)
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Creates a curved ribbon mesh along a 3D CatmullRomCurve3 */
function createFlatRibbonGeometry(curve, width, segments = 24) {
  const pts = curve.getPoints(segments);
  const positions = [];
  const uvs = [];
  const indices = [];
  const halfW = width * 0.5;

  for (let i = 0; i <= segments; i++) {
    const p = pts[i];
    const t = i / segments;
    positions.push(p.x - halfW, p.y, p.z);
    positions.push(p.x + halfW, p.y, p.z);
    uvs.push(0, t, 1, t);
    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Generates a 10-conductor flat white FFC ribbon cable texture */
function createRibbonTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#e2e8f0';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(8 + i * 15, 0, 6, 64);
  }
  // Classic red pin-1 stripe on edge of ribbon cable
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RobotMesh {
  constructor() {
    // Root moves with rear axle world (x, 0, z) and yaw
    this.root = new THREE.Group();
    this.root.name = 'RobotRoot';

    // Sprung chassis sub-group pitches/rolls/heaves dynamically
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    // Wheel rotation pivots
    this.wheelPivotL = new THREE.Group();
    this.wheelPivotR = new THREE.Group();
    this.bodyGroup.add(this.wheelPivotL, this.wheelPivotR);

    // Sub-groups for clean rebuilds
    this.chassisGroup = new THREE.Group();
    this.sensorGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.bodyGroup.add(this.chassisGroup, this.sensorGroup);
    this.root.add(this.overlayGroup);

    // Live animated references updated every frame
    this.sensorLedMeshes = [];
    this.sensorConeMeshes = [];
    this.sensorHitMeshes = [];
    this.arduinoBlinkLed = null;
    this.comMarker = null;
    this.forceArrows = {};

    this.ribbonTex = createRibbonTexture();
    this.pcbTexCache = {};

    this.overlays = {
      irCones: true,
      comMarker: false,
      forceVectors: false,
      trail: true,
    };
  }

  _disposeGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  _getPcbTexture(colorKey, boardType = 'uno') {
    const cacheKey = `${colorKey}_${boardType}`;
    if (!this.pcbTexCache[cacheKey]) {
      this.pcbTexCache[cacheKey] = createPcbTexture(colorKey, boardType);
    }
    return this.pcbTexCache[cacheKey];
  }

  /**
   * Rebuilds the entire parametric 3D robot from current config & active MCU board!
   */
  rebuild(config, boardType = 'uno') {
    this._disposeGroup(this.chassisGroup);
    this._disposeGroup(this.wheelPivotL);
    this._disposeGroup(this.wheelPivotR);
    this._disposeGroup(this.sensorGroup);
    this._disposeGroup(this.overlayGroup);
    this.sensorLedMeshes = [];
    this.sensorConeMeshes = [];
    this.sensorHitMeshes = [];

    const { chassis, sensors } = config;
    const motor = MOTOR_PRESETS[chassis.motorId] || MOTOR_PRESETS.n20_30;
    const driver = DRIVER_PRESETS[chassis.driverId] || DRIVER_PRESETS.tb6612;
    const battery = BATTERY_PRESETS[chassis.batteryId] || BATTERY_PRESETS.lipo_2s;
    const tire = TIRE_PRESETS[chassis.tireId] || TIRE_PRESETS.silicone_pro;
    const pcbMeta = PCB_COLORS[chassis.pcbColor] || PCB_COLORS.arduino_blue;
    const massProps = computeChassisMassProps(chassis, sensors);

    // Key dimensions in meters
    const trackW = chassis.trackWidthMm * MM;
    const halfTrack = trackW * 0.5;
    const wheelR = (chassis.wheelDiameterMm * 0.5) * MM;
    const tireW = chassis.tireWidthMm * MM;
    const bodyW = chassis.bodyWidthMm * MM;
    const bodyL = chassis.bodyLengthMm * MM;
    const boomL = chassis.boomLengthMm * MM;
    const boomSpread = Math.min(bodyW * 0.85, chassis.boomSpreadMm * MM);
    const pcbThick = 0.0020; // 2.0mm thick FR4 PCB

    // Deck height sits comfortably above axle/clearance
    const axleY = wheelR;
    const deckY = Math.max(chassis.groundClearanceMm * MM + 0.008, axleY + 0.003);

    // Shared PBR Materials
    const pcbMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pcbMeta.hex),
      roughness: pcbMeta.roughness,
      metalness: pcbMeta.metalness,
      clearcoat: pcbMeta.clearcoat,
      clearcoatRoughness: 0.18,
    });
    const pcbTopMat = new THREE.MeshPhysicalMaterial({
      map: this._getPcbTexture(chassis.pcbColor, boardType),
      roughness: pcbMeta.roughness,
      metalness: pcbMeta.metalness,
      clearcoat: pcbMeta.clearcoat,
      clearcoatRoughness: 0.16,
    });
    const darkPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x151921, roughness: 0.55, metalness: 0.08,
    });
    const whiteNylonMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9, roughness: 0.35, metalness: 0.02,
    });
    const silverMetalMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4, roughness: 0.22, metalness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a438, roughness: 0.28, metalness: 0.86,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xeab308, roughness: 0.22, metalness: 0.92,
    });
    const redJstMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626, roughness: 0.4, metalness: 0.05,
    });
    const greenDriverMat = new THREE.MeshPhysicalMaterial({
      color: 0x166534, roughness: 0.3, metalness: 0.12, clearcoat: 0.5,
    });

    // =========================================================================
    // 1. WINGED BLUE FR4 MAIN PCB CHASSIS (Inspired directly by reference photo)
    // =========================================================================
    const innerWheelEdge = Math.max(bodyW * 0.45, halfTrack - tireW * 0.5 - 0.0025);
    const wingHalfZ = 0.013;
    const frontY = bodyL * 0.52;
    const rearY = -bodyL * 0.42;
    const halfBW = bodyW * 0.5;

    // 2D shape in (x, forwardY) where +forwardY maps to -Z after rotateX(-PI/2)
    const mainOutline = [
      [-halfBW, frontY],
      [halfBW, frontY],
      [halfBW, wingHalfZ + 0.006],
      [innerWheelEdge, wingHalfZ],
      [innerWheelEdge, -wingHalfZ],
      [halfBW, -wingHalfZ - 0.006],
      [halfBW * 0.86, rearY],
      [-halfBW * 0.86, rearY],
      [-halfBW, -wingHalfZ - 0.006],
      [-innerWheelEdge, -wingHalfZ],
      [-innerWheelEdge, wingHalfZ],
      [-halfBW, wingHalfZ + 0.006],
    ];
    const mainPcbGeo = createExtrudedRoundedPlate(mainOutline, pcbThick, 0.0004);
    const mainPcbMesh = new THREE.Mesh(mainPcbGeo, pcbMat);
    mainPcbMesh.position.y = deckY;
    mainPcbMesh.castShadow = true;
    mainPcbMesh.receiveShadow = true;
    this.chassisGroup.add(mainPcbMesh);

    // Top silkscreen decal plate on central deck
    const silkPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW * 0.92, bodyL * 0.84),
      pcbTopMat
    );
    silkPlate.rotation.x = -Math.PI / 2;
    silkPlate.position.set(0, deckY + pcbThick + 0.00045, -(frontY + rearY) * 0.5);
    this.chassisGroup.add(silkPlate);

    // Mounting screw heads on motor wings
    for (const sx of [-1, 1]) {
      for (const sz of [-0.007, 0.007]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0014, 12), silverMetalMat);
        screw.position.set(sx * (innerWheelEdge - 0.008), deckY + pcbThick + 0.0007, sz);
        this.chassisGroup.add(screw);
      }
    }

    // =========================================================================
    // 2. ARDUINO UNO / ESP32 DEVKIT BOARD (Nested beneath main shield!)
    // =========================================================================
    if (chassis.showArduinoUno) {
      const unoY = Math.max(0.006, deckY - 0.0115);
      const isEsp32 = boardType === 'esp32';
      const unoW = isEsp32 ? Math.min(0.028, bodyW * 0.55) : Math.min(0.053, bodyW * 0.78);
      const unoL = isEsp32 ? 0.056 : 0.068;
      const unoGroup = new THREE.Group();
      unoGroup.position.set(0, unoY, 0.006);

      const unoMat = new THREE.MeshPhysicalMaterial({
        color: isEsp32 ? 0x161b26 : 0x006677,
        roughness: 0.28,
        metalness: 0.1,
        clearcoat: 0.55,
      });
      const unoBoard = new THREE.Mesh(new THREE.BoxGeometry(unoW, 0.0018, unoL), unoMat);
      unoBoard.castShadow = true;
      unoGroup.add(unoBoard);

      if (isEsp32) {
        // ESP-WROOM-32 brushed aluminum RF shield & Micro-USB port
        const rfCan = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0036, 0.022), silverMetalMat);
        rfCan.position.set(0, 0.0027, -0.012);
        unoGroup.add(rfCan);
        const microUsb = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0034, 0.007), silverMetalMat);
        microUsb.position.set(0, 0.0026, unoL * 0.5 + 0.001);
        unoGroup.add(microUsb);
      } else {
        // Iconic brushed aluminum USB-B port sticking out rear-left (+Z is rear!)
        const usbB = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.011, 0.016), silverMetalMat);
        usbB.position.set(-unoW * 0.27, 0.0064, unoL * 0.5 + 0.003);
        usbB.castShadow = true;
        unoGroup.add(usbB);

        const usbHole = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.007, 0.001), darkPlasticMat);
        usbHole.position.set(-unoW * 0.27, 0.0064, unoL * 0.5 + 0.0112);
        unoGroup.add(usbHole);

        // Black DC barrel jack sticking out rear-right
        const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.014), darkPlasticMat);
        barrel.position.set(unoW * 0.28, 0.0064, unoL * 0.5 + 0.001);
        barrel.castShadow = true;
        unoGroup.add(barrel);
      }

      // Pin header risers connecting MCU up to blue shield
      const riserH = Math.max(0.004, deckY - unoY - 0.0015);
      for (const sx of [-1, 1]) {
        const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.0026, riserH, unoL * 0.76), darkPlasticMat);
        hdr.position.set(sx * (unoW * 0.44), riserH * 0.5 + 0.001, -0.002);
        unoGroup.add(hdr);
      }

      // Power & blinking status LEDs
      const pwrLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.0026, 0.0014, 0.0018),
        new THREE.MeshBasicMaterial({ color: isEsp32 ? 0xef4444 : 0x22c55e })
      );
      pwrLed.position.set(unoW * 0.14, 0.002, unoL * 0.18);
      unoGroup.add(pwrLed);

      this.arduinoBlinkLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.0028, 0.0015, 0.0020),
        new THREE.MeshBasicMaterial({ color: isEsp32 ? 0x38bdf8 : 0xf59e0b })
      );
      this.arduinoBlinkLed.position.set(-unoW * 0.06, deckY - unoY + pcbThick + 0.0012, -0.005);
      unoGroup.add(this.arduinoBlinkLed);

      this.chassisGroup.add(unoGroup);
    }

    // =========================================================================
    // 3. TOP SHIELD ELECTRONICS (Motor Drivers, Caps, Buttons, JST Connectors)
    // =========================================================================
    const topY = deckY + pcbThick;
    if (driver.visualStyle === 'l298n') {
      // Classic Red L298N Dual H-Bridge Module with heavy finned black heatsink!
      const l298 = new THREE.Group();
      l298.position.set(0, topY, -0.004);
      const redBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.043, 0.002, 0.043),
        new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.3, clearcoat: 0.4 })
      );
      redBoard.position.y = 0.003;
      redBoard.castShadow = true;
      l298.add(redBoard);

      // Finned aluminum heatsink
      const hsBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.010), darkPlasticMat);
      hsBase.position.set(0, 0.015, -0.008);
      hsBase.castShadow = true;
      l298.add(hsBase);
      for (let f = -2; f <= 2; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.022, 0.016), darkPlasticMat);
        fin.position.set(f * 0.0048, 0.015, -0.010);
        l298.add(fin);
      }
      // Blue screw terminals
      const termMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
      for (const sx of [-1, 1]) {
        const term = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.010, 0.012), termMat);
        term.position.set(sx * 0.017, 0.009, 0.002);
        l298.add(term);
      }
      this.chassisGroup.add(l298);
    } else {
      // Dual miniature green Pololu TB6612FNG / DRV8833 + regulator modules (exact reference photo look!)
      const modPositions = [
        [-0.013, -0.004],
        [0.013, -0.004],
        [0.008, 0.014],
      ];
      for (const [mx, mz] of modPositions) {
        const mod = new THREE.Group();
        mod.position.set(mx, topY + 0.0032, mz);
        const brd = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0014, 0.019), greenDriverMat);
        brd.castShadow = true;
        mod.add(brd);
        const ic = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0014, 0.007), darkPlasticMat);
        ic.position.y = 0.0013;
        mod.add(ic);
        // Tiny gold header pins on left & right of breakout
        for (let p = -2; p <= 2; p++) {
          for (const px of [-0.0065, 0.0065]) {
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.004, 6), goldMat);
            pin.position.set(px, -0.001, p * 0.0032);
            mod.add(pin);
          }
        }
        this.chassisGroup.add(mod);
      }

      // Two aluminum SMD electrolytic capacitors (just like photo!)
      for (const [cx, cz] of [[-0.020, 0.010], [-0.002, 0.008]]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.0075, 16), silverMetalMat);
        cap.position.set(cx, topY + 0.0038, cz);
        cap.castShadow = true;
        this.chassisGroup.add(cap);
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0039, 0.0039, 0.0016, 16), darkPlasticMat);
        stripe.position.set(cx, topY + 0.0068, cz);
        this.chassisGroup.add(stripe);
      }
    }

    // Two tactile pushbuttons on right rear wing
    for (const bz of [0.003, 0.013]) {
      const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.003, 0.006), silverMetalMat);
      swBase.position.set(halfBW * 0.62, topY + 0.0015, bz);
      this.chassisGroup.add(swBase);
      const swCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.0025, 12), darkPlasticMat);
      swCap.position.set(halfBW * 0.62, topY + 0.0038, bz);
      this.chassisGroup.add(swCap);
    }

    // Red JST battery plug on left edge (matching photo!)
    const jstRed = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.009, 0.0075), redJstMat);
    jstRed.position.set(-halfBW * 0.72, topY + 0.0045, 0.012);
    jstRed.castShadow = true;
    this.chassisGroup.add(jstRed);

    // Battery Pack rendered cleanly at user's batteryOffsetMm!
    const [bWmm, bHmm, bLmm] = battery.sizeMm;
    const batW = bWmm * MM;
    const batH = bHmm * MM;
    const batL = bLmm * MM;
    const batZ = -chassis.batteryOffsetMm * MM;
    const batGroup = new THREE.Group();
    // Mount sleekly along top rear or underside depending on size so it doesn't clip wheels
    const batY = topY + (driver.visualStyle === 'l298n' ? 0.003 : 0.009) + batH * 0.5;
    batGroup.position.set(0, batY, batZ);

    const batMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(battery.color),
      roughness: 0.35,
      metalness: 0.15,
    });
    const batBody = new THREE.Mesh(new THREE.BoxGeometry(batW, batH, batL), batMat);
    batBody.castShadow = true;
    batGroup.add(batBody);

    // Yellow Kapton tape ends on LiPo pouches
    const kaptonMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.1 });
    const kapton = new THREE.Mesh(new THREE.BoxGeometry(batW + 0.0006, batH + 0.0005, 0.005), kaptonMat);
    kapton.position.z = batL * 0.44;
    batGroup.add(kapton);

    // Black Velcro battery strap
    const strap = new THREE.Mesh(new THREE.BoxGeometry(batW + 0.002, batH + 0.0018, 0.008), darkPlasticMat);
    batGroup.add(strap);
    this.chassisGroup.add(batGroup);

    // =========================================================================
    // 4. REAR DIFFERENTIAL MOTORS & WIDE SILICONE RACING WHEELS
    // =========================================================================
    const hubTex = createWheelHubTexture(tire.hubColor || '#f1f5f9');
    const tireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tire.color),
      roughness: 0.88,
      metalness: 0.04,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      map: hubTex,
      roughness: 0.38,
      metalness: 0.05,
    });
    const hubInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tire.hubColor || '#f1f5f9'),
      roughness: 0.4,
    });

    this.wheelPivotL.position.set(-halfTrack, axleY, 0);
    this.wheelPivotR.position.set(halfTrack, axleY, 0);

    for (const side of [-1, 1]) {
      const pivot = side < 0 ? this.wheelPivotL : this.wheelPivotR;

      // Tire outer cylinder (axis along X)
      const tireCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR, wheelR, tireW, 32),
        tireMat
      );
      tireCyl.rotation.z = Math.PI / 2;
      tireCyl.castShadow = true;
      tireCyl.receiveShadow = true;
      pivot.add(tireCyl);

      // Subtle beveled shoulder rings
      const rimR = wheelR * 0.66;
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(rimR, rimR, tireW + 0.0008, 24),
        [hubInnerMat, hubMat, hubMat]
      );
      rim.rotation.z = Math.PI / 2;
      pivot.add(rim);

      // Motor assembly mounted inboard of the wheel
      const motorInboardX = side * (halfTrack - tireW * 0.5 - 0.013);
      if (motor.visualStyle === 'tt') {
        const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42 });
        const ttBox = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.044), yellowMat);
        ttBox.position.set(motorInboardX, axleY, -0.010);
        ttBox.castShadow = true;
        this.chassisGroup.add(ttBox);
      } else {
        // Authentic N20 Micro Metal Gearmotor: brass gearbox outer + brushed silver can inner!
        const gb = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.010, 0.012), brassMat);
        gb.position.set(side * (halfTrack - tireW * 0.5 - 0.006), axleY, 0);
        gb.castShadow = true;
        this.chassisGroup.add(gb);

        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.015, 18), silverMetalMat);
        can.rotation.z = Math.PI / 2;
        can.position.set(side * (halfTrack - tireW * 0.5 - 0.0185), axleY, 0);
        can.castShadow = true;
        this.chassisGroup.add(can);

        // White nylon motor bracket clamping N20 beneath blue PCB wing
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.013, 0.0145), whiteNylonMat);
        bracket.position.set(side * (halfTrack - tireW * 0.5 - 0.007), axleY + 0.001, 0);
        this.chassisGroup.add(bracket);
      }

      // Steel motor axle shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 10), silverMetalMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(side * (halfTrack - tireW * 0.5 - 0.001), axleY, 0);
      this.chassisGroup.add(shaft);
    }

    // =========================================================================
    // 5. FRONT EXTENDER PCB BOOMS, STANDOFFS, RIBBON CABLES & FRONT PTFE SKID
    // =========================================================================
    const avgSensorZMm = sensors.length
      ? sensors.reduce((a, s) => a + s.z, 0) / sensors.length
      : 3.5;
    // Sensor PCB sits ~4.5mm above the optical lens bottom (sensor.z)
    const sensorPcbY = Math.max(0.0055, avgSensorZMm * MM + 0.0042);

    // Find forward anchor of front sensor bar
    const frontRowSensors = sensors.filter(s => (s.row || 0) === 0);
    const barSensors = frontRowSensors.length > 0 ? frontRowSensors : sensors;
    const minSensorY = barSensors.length ? Math.min(...barSensors.map(s => s.y)) * MM : boomL;
    const maxSensorY = barSensors.length ? Math.max(...barSensors.map(s => s.y)) * MM : boomL;
    const boomEndFwd = Math.max(frontY + 0.025, minSensorY);

    const railHalfSpread = boomSpread * 0.5;
    const railWidth = 0.0085;
    const railStartFwd = frontY - 0.014;
    const railLen = Math.max(0.025, boomEndFwd - railStartFwd + 0.006);

    for (const sx of [-1, 1]) {
      const rx = sx * railHalfSpread;

      // White nylon hex standoff dropping from main PCB down to extender rail (just like photo!)
      const standoffH = Math.max(0.002, deckY - sensorPcbY - pcbThick);
      if (deckY > sensorPcbY + pcbThick + 0.001) {
        const standoff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0026, 0.0026, standoffH, 6),
          whiteNylonMat
        );
        standoff.position.set(rx, sensorPcbY + pcbThick + standoffH * 0.5, -(frontY - 0.006));
        standoff.castShadow = true;
        this.chassisGroup.add(standoff);
      }

      // Blue FR4 Extender Rail stretching forward to front sensor array
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(railWidth, pcbThick, railLen),
        pcbMat
      );
      rail.position.set(rx, sensorPcbY + pcbThick * 0.5, -(railStartFwd + railLen * 0.5 - 0.004));
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.chassisGroup.add(rail);

      // Decorative white mounting-hole rings along the boom rail (matching photo!)
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, pcbThick + 0.0005, 12), silverMetalMat);
      ring.position.set(rx, sensorPcbY + pcbThick * 0.5, -(railStartFwd + railLen * 0.5));
      this.chassisGroup.add(ring);

      // White JST Connector on Main PCB front edge & Sensor Bar rear edge + Arching White Flat Ribbon Cable!
      const jstX = sx * Math.min(railHalfSpread * 0.72, bodyW * 0.25);
      const jstStartZ = -(frontY - 0.003);
      const jstEndZ = -(boomEndFwd - 0.002);

      const jstMain = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0045, 0.006), whiteNylonMat);
      jstMain.position.set(jstX, topY + 0.0022, jstStartZ);
      this.chassisGroup.add(jstMain);

      const jstFront = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0042, 0.0055), whiteNylonMat);
      jstFront.position.set(jstX, sensorPcbY + pcbThick + 0.0021, jstEndZ);
      this.chassisGroup.add(jstFront);

      // Smooth arched FFC ribbon cable linking mainboard to sensor bar!
      const midZ = (jstStartZ + jstEndZ) * 0.5;
      const archY = Math.max(topY, sensorPcbY) + 0.0065;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(jstX, topY + 0.0036, jstStartZ - 0.002),
        new THREE.Vector3(jstX, archY, jstStartZ + (midZ - jstStartZ) * 0.45),
        new THREE.Vector3(jstX, (topY + sensorPcbY) * 0.5 + 0.004, midZ + (jstEndZ - midZ) * 0.35),
        new THREE.Vector3(jstX, sensorPcbY + pcbThick + 0.0034, jstEndZ + 0.002),
      ]);
      const ribbonGeo = createFlatRibbonGeometry(curve, 0.0095, 22);
      const ribbonMat = new THREE.MeshStandardMaterial({
        map: this.ribbonTex,
        roughness: 0.42,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.castShadow = true;
      this.chassisGroup.add(ribbonMesh);
    }

    // Front Low-Friction PTFE / Stainless Steel Ball Caster Skid touching floor Y=0
    const skidFwd = Math.min(boomEndFwd - 0.004, (chassis.frontSkidOffsetMm || boomL / MM * 0.88) * MM);
    const skidH = Math.max(0.003, sensorPcbY);
    const skidMount = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0035, skidH * 0.65, 12),
      whiteNylonMat
    );
    skidMount.position.set(0, sensorPcbY - skidH * 0.32, -skidFwd);
    this.chassisGroup.add(skidMount);

    const skidBallR = Math.min(0.0042, skidH * 0.48);
    const skidBall = new THREE.Mesh(
      new THREE.SphereGeometry(skidBallR, 16, 12),
      silverMetalMat
    );
    skidBall.position.set(0, skidBallR, -skidFwd);
    this.chassisGroup.add(skidBall);

    // Cross-brace tie rod at front skid
    const tieBrace = new THREE.Mesh(
      new THREE.BoxGeometry(boomSpread + railWidth, pcbThick, 0.007),
      pcbMat
    );
    tieBrace.position.set(0, sensorPcbY + pcbThick * 0.5, -skidFwd);
    this.chassisGroup.add(tieBrace);

    // =========================================================================
    // 6. PARAMETRIC CONTOURED FRONT SENSOR ARRAY PCB & INDIVIDUAL 3D IR SENSORS
    // =========================================================================
    this._buildSensorArray(sensors, pcbMat, darkPlasticMat, silverMetalMat, sensorPcbY, pcbThick, railHalfSpread, boomEndFwd);

    // =========================================================================
    // 7. 3D ENGINEERING OVERLAYS (CoM Crosshair & Live Force Vectors)
    // =========================================================================
    this._buildOverlays(massProps, wheelR);
  }

  _buildSensorArray(sensors, pcbMat, darkPlasticMat, silverMetalMat, sensorPcbY, pcbThick, railHalfSpread, boomEndFwd) {
    if (!sensors || sensors.length === 0) return;

    // Sort front-row sensors left-to-right to extrude a sleek contoured curved PCB bar
    const sorted = [...sensors].filter(s => (s.row || 0) === 0).sort((a, b) => a.x - b.x);
    const extraRow = sensors.filter(s => (s.row || 0) !== 0);

    if (sorted.length >= 2) {
      const barHalfDepth = 0.0085;
      const tipExt = 0.009;
      const frontEdge = [];
      const backEdge = [];

      // Left flared wing tip
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      frontEdge.push([first.x * MM - tipExt, first.y * MM + barHalfDepth * 0.65]);
      for (const s of sorted) {
        frontEdge.push([s.x * MM, s.y * MM + barHalfDepth]);
      }
      frontEdge.push([last.x * MM + tipExt, last.y * MM + barHalfDepth * 0.65]);

      backEdge.push([last.x * MM + tipExt, last.y * MM - barHalfDepth * 0.85]);
      for (let i = sorted.length - 1; i >= 0; i--) {
        const s = sorted[i];
        backEdge.push([s.x * MM, s.y * MM - barHalfDepth]);
      }
      backEdge.push([first.x * MM - tipExt, first.y * MM - barHalfDepth * 0.85]);

      const barOutline = [...frontEdge, ...backEdge];
      const barGeo = createExtrudedRoundedPlate(barOutline, pcbThick, 0.0003);
      const barMesh = new THREE.Mesh(barGeo, pcbMat);
      barMesh.position.y = sensorPcbY;
      barMesh.castShadow = true;
      barMesh.receiveShadow = true;
      this.sensorGroup.add(barMesh);
    }

    // Extra row (e.g., dual-row inner sensors) gets its own sleek blue PCB cross-bridge!
    if (extraRow.length > 0) {
      const xs = extraRow.map(s => s.x * MM);
      const ys = extraRow.map(s => s.y * MM);
      const minX = Math.min(...xs, -railHalfSpread) - 0.008;
      const maxX = Math.max(...xs, railHalfSpread) + 0.008;
      const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const subBar = new THREE.Mesh(
        new THREE.BoxGeometry(maxX - minX, pcbThick, 0.014),
        pcbMat
      );
      subBar.position.set((minX + maxX) * 0.5, sensorPcbY + pcbThick * 0.5, -avgY);
      subBar.castShadow = true;
      this.sensorGroup.add(subBar);
    }

    // Individual 3D IR Sensors, top indicator SMD LEDs & translucent IR beam cones
    const irEmitMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.15, metalness: 0.2 });
    const irRecvMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.3 });

    for (let i = 0; i < sensors.length; i++) {
      const s = sensors[i];
      const lx = s.x * MM;
      const lz = -s.y * MM;
      const sensorBottomY = Math.max(0.0012, s.z * MM);
      const housingH = 0.0038;

      // Support post if individual sensor Z differs from main bar height
      if (sensorPcbY > sensorBottomY + housingH + 0.001) {
        const postH = sensorPcbY - (sensorBottomY + housingH);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.005, postH, 0.005), darkPlasticMat);
        post.position.set(lx, sensorBottomY + housingH + postH * 0.5, lz);
        this.sensorGroup.add(post);
      }

      // Black TCRT5000 / QTR-MD sensor housing facing downward
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.0062, housingH, 0.0052), darkPlasticMat);
      housing.position.set(lx, sensorBottomY + housingH * 0.5, lz);
      housing.castShadow = true;
      this.sensorGroup.add(housing);

      // Dual optical lenses (IR emitter + phototransistor) on underside
      const lens1 = new THREE.Mesh(new THREE.SphereGeometry(0.0012, 8, 6), irEmitMat);
      lens1.position.set(lx - 0.0015, sensorBottomY, lz);
      const lens2 = new THREE.Mesh(new THREE.SphereGeometry(0.0012, 8, 6), irRecvMat);
      lens2.position.set(lx + 0.0015, sensorBottomY, lz);
      this.sensorGroup.add(lens1, lens2);

      // Top-side SMD Indicator LED (glows live when detecting line!)
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: new THREE.Color(0x38bdf8),
        emissiveIntensity: 0.05,
        roughness: 0.2,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.0026, 0.0014, 0.0018), ledMat);
      led.position.set(lx, sensorPcbY + pcbThick + 0.0007, lz + 0.0022);
      this.sensorGroup.add(led);
      this.sensorLedMeshes.push(led);

      // Translucent IR Emission Cone matching exact physical beam spread r(heightMm)!
      const beamR = 0.0011 + (s.z * MM) * 0.49;
      const coneH = Math.max(0.0015, sensorBottomY - 0.0006);
      const coneGeo = new THREE.ConeGeometry(beamR, coneH, 16, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(lx, coneH * 0.5 + 0.0006, lz);
      cone.visible = this.overlays.irCones;
      this.sensorGroup.add(cone);
      this.sensorConeMeshes.push(cone);

      // Glowing Floor Hit Spot Disc directly beneath sensor on track surface
      const hitGeo = new THREE.CircleGeometry(beamR, 18);
      hitGeo.rotateX(-Math.PI / 2);
      const hitMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(lx, 0.0009, lz);
      hit.visible = this.overlays.irCones;
      this.sensorGroup.add(hit);
      this.sensorHitMeshes.push(hit);
    }
  }

  _buildOverlays(massProps, wheelR) {
    // 1. Center of Mass (CoM) 3D CAD Target Marker
    const comGrp = new THREE.Group();
    const comSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.0065, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false, transparent: true, opacity: 0.92 })
    );
    comSphere.renderOrder = 20;
    const comRing = new THREE.Mesh(
      new THREE.RingGeometry(0.0075, 0.010, 24),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide, depthTest: false })
    );
    comRing.rotation.x = -Math.PI / 2;
    comRing.renderOrder = 21;
    // Plumb line to track floor
    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -massProps.comHeightM, 0),
    ]);
    const plumb = new THREE.Line(
      plumbGeo,
      new THREE.LineBasicMaterial({ color: 0xfacc15, depthTest: false })
    );
    plumb.renderOrder = 20;

    comGrp.add(comSphere, comRing, plumb);
    comGrp.position.set(0, massProps.comHeightM, -massProps.comForwardM);
    comGrp.visible = this.overlays.comMarker;
    this.overlayGroup.add(comGrp);
    this.comMarker = comGrp;

    // 2. Live Tire Drive & Velocity Force Arrows
    const halfW = massProps.trackWidthM * 0.5;
    const makeArrow = (color, origin) => {
      const a = new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, -1),
        origin,
        0.04,
        color,
        0.012,
        0.007
      );
      a.visible = this.overlays.forceVectors;
      this.overlayGroup.add(a);
      return a;
    };
    this.forceArrows = {
      left: makeArrow(0x22c55e, new THREE.Vector3(-halfW, wheelR * 0.5, 0)),
      right: makeArrow(0x22c55e, new THREE.Vector3(halfW, wheelR * 0.5, 0)),
      lat: makeArrow(0xf97316, new THREE.Vector3(0, wheelR * 0.6, 0)),
      vel: makeArrow(0x38bdf8, new THREE.Vector3(0, massProps.comHeightM + 0.025, -massProps.comForwardM)),
    };
  }

  setOverlays(overlays) {
    this.overlays = { ...this.overlays, ...overlays };
    for (const c of this.sensorConeMeshes) c.visible = this.overlays.irCones;
    for (const h of this.sensorHitMeshes) h.visible = this.overlays.irCones;
    if (this.comMarker) this.comMarker.visible = this.overlays.comMarker;
    for (const key of Object.keys(this.forceArrows)) {
      if (this.forceArrows[key]) this.forceArrows[key].visible = this.overlays.forceVectors;
    }
  }

  /**
   * Synchronizes 3D robot pose, spinning wheels, chassis suspension tilt,
   * glowing sensor LEDs, IR cones, and live force vectors at 60fps.
   */
  updateFromSim(physics, controller) {
    this.root.position.set(physics.x, 0, physics.z);
    this.root.rotation.y = physics.yaw;

    // Dynamic chassis pitch, roll & bump heave
    this.bodyGroup.position.y = physics.heaveMm * MM;
    this.bodyGroup.rotation.x = physics.pitchRad;
    this.bodyGroup.rotation.z = physics.rollRad;

    // Spin left & right wheels!
    // Forward motion is along local -Z => forward rolling rotates around -X axis
    this.wheelPivotL.rotation.x = -physics.wheelAngleL;
    this.wheelPivotR.rotation.x = -physics.wheelAngleR;

    // Blink Arduino status LED smoothly
    if (this.arduinoBlinkLed) {
      const pulse = Math.sin(physics.simTime * 16) > 0;
      this.arduinoBlinkLed.material.color.setHex(
        controller.lineDetected ? (pulse ? 0xf59e0b : 0x78350f) : 0xef4444
      );
    }

    // Update each sensor's glowing SMD LED + IR Cone & Hit Spot color!
    const readings = controller.sensorReadings;
    for (let i = 0; i < this.sensorLedMeshes.length; i++) {
      const r = readings[i];
      if (!r) continue;
      const intensity = r.norm; // 0 = floor, 1 = on line
      const active = r.active;

      const led = this.sensorLedMeshes[i];
      if (active) {
        led.material.emissive.setHex(0xff6b2b); // crisp bright orange-red line hit!
        led.material.emissiveIntensity = 0.6 + intensity * 2.2;
        led.material.color.setHex(0xff8c42);
      } else {
        led.material.emissive.setHex(0x0ea5e9);
        led.material.emissiveIntensity = 0.06;
        led.material.color.setHex(0x1e293b);
      }

      if (this.overlays.irCones) {
        const cone = this.sensorConeMeshes[i];
        const hit = this.sensorHitMeshes[i];
        if (cone && hit) {
          if (active) {
            cone.material.color.setHex(0xf97316);
            cone.material.opacity = 0.25 + intensity * 0.25;
            hit.material.color.setHex(0xf97316);
            hit.material.opacity = 0.55 + intensity * 0.35;
          } else {
            cone.material.color.setHex(0x38bdf8);
            cone.material.opacity = 0.14;
            hit.material.color.setHex(0x38bdf8);
            hit.material.opacity = 0.28;
          }
        }
      }
    }

    // Update Force Vectors if visible
    if (this.overlays.forceVectors && this.forceArrows.left) {
      const scaleF = 0.08;
      const setForceArrow = (arrow, dirVec, mag, slipping) => {
        if (mag < 0.004) {
          arrow.visible = false;
          return;
        }
        arrow.visible = true;
        arrow.setDirection(dirVec.normalize());
        const len = Math.min(0.16, Math.max(0.015, mag));
        arrow.setLength(len, Math.min(0.018, len * 0.35), 0.008);
        arrow.setColor(slipping ? 0xef4444 : 0x22c55e);
      };

      setForceArrow(
        this.forceArrows.left,
        new THREE.Vector3(0, 0, physics.forceLongL >= 0 ? -1 : 1),
        Math.abs(physics.forceLongL) * scaleF,
        physics.slipRatioL > 0.35
      );
      setForceArrow(
        this.forceArrows.right,
        new THREE.Vector3(0, 0, physics.forceLongR >= 0 ? -1 : 1),
        Math.abs(physics.forceLongR) * scaleF,
        physics.slipRatioR > 0.35
      );

      // Lateral cornering force arrow
      const latMag = Math.abs(physics.forceLatRear) * scaleF;
      if (latMag > 0.005) {
        this.forceArrows.lat.visible = true;
        this.forceArrows.lat.setDirection(new THREE.Vector3(physics.forceLatRear >= 0 ? 1 : -1, 0, 0));
        this.forceArrows.lat.setLength(Math.min(0.14, latMag), 0.014, 0.007);
        this.forceArrows.lat.setColor(physics.isSlipping ? 0xef4444 : 0xf59e0b);
      } else {
        this.forceArrows.lat.visible = false;
      }

      // Velocity arrow
      const vMag = Math.hypot(physics.vf, physics.vx);
      if (vMag > 0.02) {
        this.forceArrows.vel.visible = true;
        this.forceArrows.vel.setDirection(new THREE.Vector3(physics.vx, 0, -physics.vf).normalize());
        this.forceArrows.vel.setLength(Math.min(0.22, vMag * 0.14), 0.016, 0.008);
      } else {
        this.forceArrows.vel.visible = false;
      }
    }
  }
}
