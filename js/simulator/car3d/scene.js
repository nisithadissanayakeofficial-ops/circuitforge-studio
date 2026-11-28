/**
 * Three.js WebGL 3D Robotics Laboratory Scene, Multi-Camera Rig,
 * Track Table Renderer, Overhead Glare Rig, Path Trail & Click-to-Place Picking.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOARD_W, BOARD_H, GLARE_SPOTS } from './tracks.js';

const MAX_TRAIL_POINTS = 900;

export class SimScene {
  constructor(containerEl, trackField, robotMesh) {
    this.container = containerEl;
    this.trackField = trackField;
    this.robotMesh = robotMesh;

    this.cameraMode = 'orbit'; // 'orbit' | 'chase' | 'macro' | 'overhead' | 'fpv'
    this.followOrbit = false;
    this.placeMode = false;
    this.onTrackPlace = null;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(containerEl.clientWidth, containerEl.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    containerEl.appendChild(this.renderer.domElement);

    // Scene & Studio Environment Reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b101b);
    this.scene.fog = new THREE.Fog(0x0b101b, 5.5, 13.5);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, containerEl.clientWidth) / Math.max(1, containerEl.clientHeight),
      0.008,
      30
    );
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 0.09;
    this.controls.maxDistance = 4.6;

    // Smoothed camera interpolation helpers
    this._camTarget = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();

    // Build World
    this._buildLights();
    this._buildLabTableAndTrack();
    this._buildPathTrail();

    // Add Robot
    this.scene.add(this.robotMesh.root);

    // Events
    this._setupResize();
    this._setupPicking();
  }

  _buildLights() {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.keyLight.position.set(1.25, 2.35, 1.15);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.4;
    this.keyLight.shadow.camera.far = 6.5;
    const d = 1.65;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.004;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.42);
    this.fillLight.position.set(-1.6, 1.4, -1.1);
    this.scene.add(this.fillLight);

    // Overhead fluorescent lab light fixtures & corresponding floor glare decals!
    this.glareDecals = [];
    this.lampPanels = [];
    const glareCanvas = document.createElement('canvas');
    glareCanvas.width = 256;
    glareCanvas.height = 256;
    const gctx = glareCanvas.getContext('2d');
    const grad = gctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.45, 'rgba(240,249,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 256);
    const glareTex = new THREE.CanvasTexture(glareCanvas);

    for (const spot of GLARE_SPOTS) {
      // Subtle specular glare spot on track floor
      const decalMat = new THREE.MeshBasicMaterial({
        map: glareTex,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(spot.r * 2.4, spot.r * 2.4), decalMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(spot.x, 0.0005, spot.z);
      this.scene.add(decal);
      this.glareDecals.push(decal);

      // Subtle overhead studio fixture bar (visible when orbiting low)
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.015, 0.12),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45 })
      );
      lamp.position.set(spot.x, 1.45, spot.z);
      this.scene.add(lamp);
      this.lampPanels.push(lamp);
    }
  }

  _buildLabTableAndTrack() {
    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);

    // Track Surface Mesh (exact 2.40 m x 1.80 m board)
    this.trackTexture = new THREE.CanvasTexture(this.trackField.visualCanvas);
    this.trackTexture.colorSpace = THREE.SRGBColorSpace;
    this.trackTexture.anisotropy = 16;

    const trackGeo = new THREE.PlaneGeometry(BOARD_W, BOARD_H);
    trackGeo.rotateX(-Math.PI / 2);
    this.trackMat = new THREE.MeshStandardMaterial({
      map: this.trackTexture,
      roughness: 0.62,
      metalness: 0.04,
    });
    this.trackMesh = new THREE.Mesh(trackGeo, this.trackMat);
    this.trackMesh.receiveShadow = true;
    this.trackMesh.name = 'TrackSurface';
    this.arenaGroup.add(this.trackMesh);

    // Raised Aluminum / Dark Slate Table Frame around the Competition Board
    const tableW = BOARD_W + 0.14;
    const tableH = BOARD_H + 0.14;
    const tableThickness = 0.048;
    const tableBody = new THREE.Mesh(
      new THREE.BoxGeometry(tableW, tableThickness, tableH),
      new THREE.MeshStandardMaterial({ color: 0x161d2b, roughness: 0.55, metalness: 0.25 })
    );
    tableBody.position.y = -tableThickness * 0.5 - 0.001;
    tableBody.receiveShadow = true;
    this.arenaGroup.add(tableBody);

    // Subtle anodized aluminum perimeter rim rails (keeps arena looking like a real competition rig)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
    const rimH = 0.014;
    const rimT = 0.018;
    const northRim = new THREE.Mesh(new THREE.BoxGeometry(tableW, rimH, rimT), rimMat);
    northRim.position.set(0, rimH * 0.5 - 0.002, -tableH * 0.5 + rimT * 0.5);
    const southRim = northRim.clone();
    southRim.position.z = tableH * 0.5 - rimT * 0.5;
    const westRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, tableH), rimMat);
    westRim.position.set(-tableW * 0.5 + rimT * 0.5, rimH * 0.5 - 0.002, 0);
    const eastRim = westRim.clone();
    eastRim.position.x = tableW * 0.5 - rimT * 0.5;
    for (const r of [northRim, southRim, westRim, eastRim]) {
      r.castShadow = true;
      r.receiveShadow = true;
      this.arenaGroup.add(r);
    }

    // Subtle dark laboratory floor grid beneath the competition table
    const labGrid = new THREE.GridHelper(10, 40, 0x1e293b, 0x111827);
    labGrid.position.y = -0.35;
    this.scene.add(labGrid);
  }

  _buildPathTrail() {
    this.trailPositions = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.trailColors = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.trailCount = 0;
    this.lastTrailX = Infinity;
    this.lastTrailZ = Infinity;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    geo.setDrawRange(0, 0);

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
    });
    this.trailLine = new THREE.Line(geo, mat);
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);
  }

  clearTrail() {
    this.trailCount = 0;
    this.lastTrailX = Infinity;
    this.lastTrailZ = Infinity;
    this.trailLine.geometry.setDrawRange(0, 0);
  }

  appendTrailPoint(wx, wz, status = 'good') {
    if (!this.trailLine.visible) return;
    const dist = Math.hypot(wx - this.lastTrailX, wz - this.lastTrailZ);
    if (dist < 0.009) return;
    this.lastTrailX = wx;
    this.lastTrailZ = wz;

    if (this.trailCount >= MAX_TRAIL_POINTS) {
      // Shift left by 1 vertex
      this.trailPositions.copyWithin(0, 3);
      this.trailColors.copyWithin(0, 3);
      this.trailCount = MAX_TRAIL_POINTS - 1;
    }

    const idx = this.trailCount * 3;
    this.trailPositions[idx] = wx;
    this.trailPositions[idx + 1] = 0.0022;
    this.trailPositions[idx + 2] = wz;

    let r = 0.13, g = 0.77, b = 0.45; // emerald locked
    if (status === 'slip') {
      r = 0.94; g = 0.27; b = 0.27;   // red tire slip / lost line
    } else if (status === 'warn') {
      r = 0.96; g = 0.62; b = 0.04;   // amber slight error
    }
    this.trailColors[idx] = r;
    this.trailColors[idx + 1] = g;
    this.trailColors[idx + 2] = b;

    this.trailCount++;
    this.trailLine.geometry.attributes.position.needsUpdate = true;
    this.trailLine.geometry.attributes.color.needsUpdate = true;
    this.trailLine.geometry.setDrawRange(0, this.trailCount);
  }

  setTrailVisible(visible) {
    this.trailLine.visible = visible;
  }

  refreshTrackTexture() {
    this.trackTexture.needsUpdate = true;
  }

  updateEnvironmentVisuals(env) {
    // Adjust studio light intensity to visually match Ambient Lux!
    const luxFactor = 0.45 + (env.ambientLux / 1500) * 1.15;
    this.hemiLight.intensity = 0.45 + (env.ambientLux / 1500) * 0.85;
    this.keyLight.intensity = 0.95 * luxFactor;

    // Glare decals & overhead lamp brightness respond to Glare Intensity!
    const gOp = env.glareIntensity * 0.58;
    for (const d of this.glareDecals) {
      d.material.opacity = gOp;
      d.visible = env.glareIntensity > 0.02;
    }
    for (const l of this.lampPanels) {
      l.material.opacity = 0.15 + env.glareIntensity * 0.7;
    }

    // Track roughness looks glossier when glare is high or grip is dusty
    this.trackMat.roughness = Math.max(0.22, 0.68 - env.glareIntensity * 0.35);

    // Subtle visual table tilt feedback when Track Slope is non-zero
    const tiltRad = ((env.trackTiltDeg || 0) * Math.PI) / 180;
    this.arenaGroup.rotation.z = -tiltRad * 0.5;
  }

  /**
   * Focuses initial showcase angle right onto the hero Arduino PCB car!
   */
  focusHeroOnRobot(physics) {
    const yaw = physics.yaw;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // 3/4 hero studio angle showing rear N20 tires, Arduino USB-B, twin booms & curved IR bar!
    const targetX = physics.x + fwdX * 0.05;
    const targetZ = physics.z + fwdZ * 0.05;
    const camX = targetX - fwdX * 0.24 + rightX * 0.25;
    const camZ = targetZ - fwdZ * 0.24 + rightZ * 0.25;

    this.camera.position.set(camX, 0.22, camZ);
    this.controls.target.set(targetX, 0.02, targetZ);
    this.controls.update();
  }

  setCameraMode(mode, physics) {
    this.cameraMode = mode;
    this.controls.enabled = (mode === 'orbit');
    if (mode === 'overhead') {
      this.camera.position.set(0, 2.38, 0.02);
      this.camera.lookAt(0, 0, 0);
    } else if (mode === 'orbit' && physics) {
      this.focusHeroOnRobot(physics);
    }
  }

  updateCamera(dt, physics) {
    const yaw = physics.yaw;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const lerpAlpha = 1.0 - Math.exp(-dt * 8.5);

    if (this.cameraMode === 'orbit') {
      if (this.followOrbit) {
        // Keep the visual midpoint of chassis + front sensor boom rock-solid centered!
        const goalX = physics.x + fwdX * 0.055;
        const goalZ = physics.z + fwdZ * 0.055;
        const followAlpha = 1.0 - Math.exp(-dt * 18.0);
        const dx = (goalX - this.controls.target.x) * followAlpha;
        const dz = (goalZ - this.controls.target.z) * followAlpha;
        this.controls.target.x += dx;
        this.controls.target.z += dz;
        this.camera.position.x += dx;
        this.camera.position.z += dz;
      }
      this.controls.update();
    } else if (this.cameraMode === 'chase') {
      this._camPos.set(
        physics.x - fwdX * 0.34 + rightX * 0.02,
        0.22,
        physics.z - fwdZ * 0.34 + rightZ * 0.02
      );
      this._camTarget.set(
        physics.x + fwdX * 0.14,
        0.018,
        physics.z + fwdZ * 0.14
      );
      this.camera.position.lerp(this._camPos, lerpAlpha);
      this.controls.target.lerp(this._camTarget, lerpAlpha);
      this.camera.lookAt(this.controls.target);
    } else if (this.cameraMode === 'macro') {
      // Close-up front-3/4 macro camera watching IR sensors & cones scan the black line!
      this._camPos.set(
        physics.x + fwdX * 0.26 + rightX * 0.14,
        0.105,
        physics.z + fwdZ * 0.26 + rightZ * 0.14
      );
      this._camTarget.set(
        physics.x + fwdX * 0.11,
        0.010,
        physics.z + fwdZ * 0.11
      );
      this.camera.position.lerp(this._camPos, lerpAlpha * 1.4);
      this.controls.target.lerp(this._camTarget, lerpAlpha * 1.4);
      this.camera.lookAt(this.controls.target);
    } else if (this.cameraMode === 'fpv') {
      // Onboard Arduino POV camera looking straight over the blue booms & white ribbon cables!
      this.camera.position.set(
        physics.x + fwdX * 0.005,
        0.072,
        physics.z + fwdZ * 0.005
      );
      this.camera.lookAt(
        physics.x + fwdX * 0.28,
        0.004,
        physics.z + fwdZ * 0.28
      );
    } else if (this.cameraMode === 'overhead') {
      this._camPos.set(0, 2.38, 0.03);
      this._camTarget.set(0, 0, 0);
      this.camera.position.lerp(this._camPos, lerpAlpha);
      this.camera.lookAt(0, 0, 0);
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  _setupResize() {
    const ro = new ResizeObserver(() => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.renderer.render(this.scene, this.camera);
    });
    ro.observe(this.container);
  }

  _setupPicking() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.placeMode && !e.shiftKey) return;
      if (e.button !== 0) return;
      const rect = dom.getBoundingClientRect();
      this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._raycaster.setFromCamera(this._pointer, this.camera);
      const hits = this._raycaster.intersectObject(this.trackMesh);
      if (hits.length > 0 && this.onTrackPlace) {
        const p = hits[0].point;
        this.onTrackPlace(p.x, p.z);
      }
    });
  }
}
