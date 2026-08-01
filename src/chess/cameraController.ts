import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { CameraPreset, PieceColor } from '../types';

/**
 * Camera Constraint Constants - Prevent extreme low/high angles, disorientation, and piece occlusion.
 */

// 1. Min Polar Angle (Pitch from vertical): ~0.20 rad (~11.5° from vertical / 78.5° above board plane).
export const CAMERA_MIN_POLAR = 0.20;

// 2. Max Polar Angle (Pitch from vertical): ~1.25 rad (~71.6° from vertical / 18.4° above board plane).
export const CAMERA_MAX_POLAR = 1.25;

// 3. Distance bounds
export const CAMERA_MIN_DIST = 6.0;
export const CAMERA_MAX_DIST = 18.0;

/**
 * CameraController & Anti-Occlusion System
 * Handles industry-standard 3D framing, free-roaming 360° orbit bounds, GSAP preset switching,
 * turn board-flipping, and raycasted piece opacity fading.
 */
export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private container: HTMLElement;
  private currentOrientationColor: PieceColor = 'w';
  private fadedPieceMeshes: THREE.Mesh[] = [];

  private lastInteractionTime: number = Date.now();
  private isUserInteracting: boolean = false;
  private isTweening: boolean = false;
  private activeTween: gsap.core.Tween | null = null;
  private currentPreset: CameraPreset = 'standard';

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls, container: HTMLElement) {
    this.camera = camera;
    this.controls = controls;
    this.container = container;

    this.applyOrbitConstraints();
    this.attachEventListeners();
  }

  // Constrain orbit limits so board is always comfortably playable without extreme flat angles or clipping
  public applyOrbitConstraints() {
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.75;

    this.controls.minPolarAngle = CAMERA_MIN_POLAR;
    this.controls.maxPolarAngle = CAMERA_MAX_POLAR;

    this.controls.minDistance = CAMERA_MIN_DIST;
    this.controls.maxDistance = CAMERA_MAX_DIST;

    this.controls.target.set(0, 0, 0);
    this.updateAzimuthConstraints();
  }

  // Attach touch/drag interaction listeners to pause auto-recenter & interrupt active GSAP tweens
  private attachEventListeners() {
    this.controls.addEventListener('start', () => {
      this.isUserInteracting = true;
      if (this.activeTween) {
        this.activeTween.kill();
        this.activeTween = null;
      }
      this.isTweening = false;
    });

    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
      this.lastInteractionTime = Date.now();
    });

    this.controls.addEventListener('change', () => {
      this.lastInteractionTime = Date.now();
    });

    const onPointerActivity = () => {
      this.lastInteractionTime = Date.now();
    };

    this.container.addEventListener('pointerdown', onPointerActivity);
    this.container.addEventListener('pointermove', onPointerActivity);
  }

  // Update active orientation color ('w' vs 'b') for spherical clamping
  public updateAzimuthConstraints(color: PieceColor = this.currentOrientationColor) {
    this.currentOrientationColor = color;
    // Keep OrbitControls azimuth bounds unconstrained on the control object itself
    // so OrbitControls internal calculations never lock or wrap invalidly,
    // while clampCameraToBounds enforces hard azimuth bounds in spherical coordinates every frame.
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
  }

  // Enforce polar angle and distance bounds continuously on camera
  private clampCameraToBounds() {
    const target = this.controls.target;
    const relPos = this.camera.position.clone().sub(target);
    const spherical = new THREE.Spherical().setFromVector3(relPos);

    // 1. Clamp Polar Pitch Angle (40° - 55° standard, range 11.5° - 71.6°)
    spherical.phi = THREE.MathUtils.clamp(spherical.phi, CAMERA_MIN_POLAR, CAMERA_MAX_POLAR);

    // 2. Clamp Zoom Distance
    spherical.radius = THREE.MathUtils.clamp(spherical.radius, CAMERA_MIN_DIST, CAMERA_MAX_DIST);

    // Apply clamped spherical coordinates back to camera position
    const clampedRelPos = new THREE.Vector3().setFromSpherical(spherical);
    this.camera.position.copy(clampedRelPos.add(target));
  }

  // Calculate standard target camera vector for a given preset and orientation
  public getPresetPosition(
    preset: CameraPreset,
    color: PieceColor = this.currentOrientationColor,
    isPortrait: boolean = false
  ): THREE.Vector3 {
    let phi = Math.PI / 4; // Standard 45° downward tilt angle
    let radius = 12.0;
    let deltaTheta = 0;

    switch (preset) {
      case 'standard':
      case 'white':
      case 'black':
        phi = Math.PI / 4; // 45° tilt
        radius = 12.0;
        deltaTheta = 0;
        break;
      case 'close':
      case 'cinematic':
        phi = 0.65; // ~37° tilt close-up
        radius = 8.5;
        deltaTheta = 0;
        break;
      case 'overhead':
      case 'top':
        phi = 0.28; // ~16° from top-down overhead
        radius = 13.0;
        deltaTheta = 0;
        break;
      case 'isometric':
        phi = Math.PI / 4; // 45° tilt
        radius = 12.0;
        deltaTheta = Math.PI / 6; // +30° isometric angle
        break;
      default:
        phi = Math.PI / 4;
        radius = 12.0;
        deltaTheta = 0;
    }

    if (preset === 'white') color = 'w';
    if (preset === 'black') color = 'b';

    if (isPortrait) {
      const width = this.container.clientWidth || 800;
      const height = this.container.clientHeight || 600;
      const aspect = width / height;
      const mult = Math.min(1.45, Math.max(1.0, 1.0 / (aspect * 0.85)));
      radius *= mult;
    }

    const baseTheta = color === 'w' ? 0 : Math.PI;
    const finalTheta = baseTheta + deltaTheta;

    const spherical = new THREE.Spherical(radius, phi, finalTheta);
    return new THREE.Vector3().setFromSpherical(spherical).add(this.controls.target);
  }

  // Auto-fits camera distance & FOV based on viewport aspect ratio so 8x8 board has padding
  public updateResponsiveFraming() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const aspect = width / height;

    this.camera.aspect = aspect;

    if (aspect < 1.0) {
      // Portrait mode (mobile): adjust FOV dynamically so 10-unit board width fits horizontal field of view
      this.camera.fov = 45 / Math.min(1.0, aspect * 0.9);
      this.controls.target.set(0, -0.3, 0);
    } else {
      // Landscape mode (desktop / tablet): standard 45deg FOV
      this.camera.fov = 45;
      this.controls.target.set(0, 0, 0);
    }

    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  // Set standard Camera Presets with GSAP tween
  public setPreset(preset: CameraPreset, isPortrait: boolean = false) {
    this.currentPreset = preset;
    if (preset === 'white') this.currentOrientationColor = 'w';
    if (preset === 'black') this.currentOrientationColor = 'b';

    this.updateAzimuthConstraints();

    const targetPos = this.getPresetPosition(preset, this.currentOrientationColor, isPortrait);

    if (this.activeTween) this.activeTween.kill();
    this.isTweening = true;

    this.activeTween = gsap.to(this.camera.position, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration: 0.9,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.controls.update();
      },
      onComplete: () => {
        this.isTweening = false;
        this.activeTween = null;
        this.lastInteractionTime = Date.now();
      },
    });
  }

  // Flips board perspective 180 degrees for active player turn
  public flipBoardToColor(color: PieceColor) {
    this.currentOrientationColor = color;

    this.updateAzimuthConstraints();

    const isPortrait = this.container.clientWidth / this.container.clientHeight < 1.0;
    const targetPos = this.getPresetPosition(this.currentPreset, color, isPortrait);

    if (this.activeTween) this.activeTween.kill();
    this.isTweening = true;

    this.activeTween = gsap.to(this.camera.position, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration: 1.0,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.controls.update();
      },
      onComplete: () => {
        this.isTweening = false;
        this.activeTween = null;
        this.lastInteractionTime = Date.now();
      },
    });
  }

  // Auto-recenter camera to Standard View preset position
  public recenterToStandardPreset(animated: boolean = true) {
    const isPortrait = this.container.clientWidth / this.container.clientHeight < 1.0;
    const targetPos = this.getPresetPosition('standard', this.currentOrientationColor, isPortrait);

    if (this.camera.position.distanceTo(targetPos) < 0.15) return;

    if (this.activeTween) this.activeTween.kill();

    if (animated) {
      this.isTweening = true;
      this.activeTween = gsap.to(this.camera.position, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 0.8,
        ease: 'power2.out',
        onUpdate: () => this.controls.update(),
        onComplete: () => {
          this.isTweening = false;
          this.activeTween = null;
          this.lastInteractionTime = Date.now();
        },
      });
    } else {
      this.isTweening = true;
      this.activeTween = gsap.to(this.camera.position, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 1.2,
        ease: 'power2.inOut',
        onUpdate: () => this.controls.update(),
        onComplete: () => {
          this.isTweening = false;
          this.activeTween = null;
          this.lastInteractionTime = Date.now();
        },
      });
    }
  }

  // Rotate camera incrementally by angle radians (e.g. 45° left or right)
  public rotateByAngle(angleDeltaRadians: number) {
    const target = this.controls.target;
    const relPos = this.camera.position.clone().sub(target);
    const spherical = new THREE.Spherical().setFromVector3(relPos);
    spherical.theta += angleDeltaRadians;

    const targetPos = new THREE.Vector3().setFromSpherical(spherical).add(target);

    if (this.activeTween) this.activeTween.kill();
    this.isTweening = true;
    this.activeTween = gsap.to(this.camera.position, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration: 0.5,
      ease: 'power2.out',
      onUpdate: () => this.controls.update(),
      onComplete: () => {
        this.isTweening = false;
        this.activeTween = null;
        this.lastInteractionTime = Date.now();
      },
    });
  }

  public rotateLeft() {
    this.rotateByAngle(Math.PI / 4); // 45° left
  }

  public rotateRight() {
    this.rotateByAngle(-Math.PI / 4); // 45° right
  }

  public resetCamera() {
    this.recenterToStandardPreset(true);
  }

  // Smoothly recenters camera after move execution
  public recenterAfterMove() {
    this.recenterToStandardPreset(true);
  }

  // Frame update called from main render loop
  public update() {
    this.controls.update();

    // Continuously enforce polar angle & distance bounds
    this.clampCameraToBounds();
  }

  // Anti-occlusion: Fades out piece meshes that physically block view lines to legal move tiles
  public updateAntiOcclusion(
    pieceMeshes: Map<string, THREE.Mesh>,
    targetPositions: THREE.Vector3[]
  ) {
    // Restore previously faded pieces
    this.restoreFadedPieces();

    if (targetPositions.length === 0) return;

    const raycaster = new THREE.Raycaster();
    const camPos = this.camera.position.clone();
    const meshesToCheck: THREE.Mesh[] = Array.from(pieceMeshes.values());

    targetPositions.forEach((destPos) => {
      const dir = destPos.clone().sub(camPos);
      const dist = dir.length();
      dir.normalize();

      raycaster.set(camPos, dir);
      raycaster.far = dist - 0.2; // Only check objects between camera and target

      const intersects = raycaster.intersectObjects(meshesToCheck, true);
      intersects.forEach((hit) => {
        let parentMesh: THREE.Mesh | null = null;
        if (hit.object instanceof THREE.Mesh) {
          parentMesh = hit.object;
        } else if (hit.object.parent instanceof THREE.Mesh) {
          parentMesh = hit.object.parent;
        }

        if (parentMesh && !this.fadedPieceMeshes.includes(parentMesh)) {
          this.fadedPieceMeshes.push(parentMesh);
          const mat = parentMesh.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => {
              m.transparent = true;
              gsap.to(m, { opacity: 0.35, duration: 0.2 });
            });
          } else if (mat) {
            mat.transparent = true;
            gsap.to(mat, { opacity: 0.35, duration: 0.2 });
          }
        }
      });
    });
  }

  // Restores opacity of all temporarily faded blocking pieces
  public restoreFadedPieces() {
    this.fadedPieceMeshes.forEach((mesh) => {
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          gsap.to(m, {
            opacity: 1.0,
            duration: 0.2,
            onComplete: () => {
              m.transparent = false;
            },
          });
        });
      } else if (mat) {
        gsap.to(mat, {
          opacity: 1.0,
          duration: 0.2,
          onComplete: () => {
            mat.transparent = false;
          },
        });
      }
    });
    this.fadedPieceMeshes = [];
  }
}
