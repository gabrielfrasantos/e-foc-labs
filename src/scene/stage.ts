import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface View extends Size {
  readonly fieldOfView: number; // degrees
  readonly target: THREE.Vector3;
  readonly from: THREE.Vector3; // direction only: the distance follows from the size to fit
}

const clickSlack = 5; // px
const clickReach = 28; // px

// The renderer, camera and light that every bench shares. It renders on demand.
export class Stage {
  readonly scene = new THREE.Scene();
  readonly controls: OrbitControls;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private size: Size;

  constructor(readonly canvas: HTMLCanvasElement, view: View, private readonly onRender: () => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(view.fieldOfView, 1, 1, 400);
    this.size = view;
    this.camera.position.copy(view.target).add(view.from);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(view.target);
    Object.assign(this.controls, { enablePan: false, enableZoom: false });
    this.controls.addEventListener('change', () => this.render());
    this.light();
  }

  get aspect(): number {
    return this.camera.aspect;
  }

  // From the target to the camera
  get direction(): THREE.Vector3 {
    return this.camera.position.clone().sub(this.controls.target);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
    this.onRender();
  }

  resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.lookFrom(this.direction);
  }

  // Moves the camera along `direction`, far enough back to fit `size`
  lookFrom(direction: THREE.Vector3, size: Size = this.size): void {
    this.size = size;
    const halfHeight = Math.max(size.height, size.width / this.camera.aspect) / 2;
    const distance = halfHeight / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.copy(this.controls.target).addScaledVector(direction.clone().normalize(), distance);
    this.controls.update();
    this.render();
  }

  // A point of the scene in canvas pixels
  locate(point: THREE.Vector3): { x: number; y: number } {
    const { x, y } = point.clone().project(this.camera);
    return { x: ((x + 1) / 2) * this.canvas.clientWidth, y: ((1 - y) / 2) * this.canvas.clientHeight };
  }

  // Calls back with the target nearest to a click. A drag turns the view instead.
  onClick(targets: readonly THREE.Object3D[], picked: (target: THREE.Object3D) => void): void {
    let pressed = { x: 0, y: 0 };
    this.canvas.addEventListener('pointerdown', ({ offsetX, offsetY }) => { pressed = { x: offsetX, y: offsetY }; });
    this.canvas.addEventListener('click', ({ offsetX, offsetY }) => {
      if (Math.hypot(offsetX - pressed.x, offsetY - pressed.y) > clickSlack) return;
      const away = (target: THREE.Object3D) => {
        const { x, y } = this.locate(target.position);
        return Math.hypot(x - offsetX, y - offsetY);
      };
      const nearest = targets.reduce((best, target) => (away(target) < away(best) ? target : best));
      if (away(nearest) < clickReach) picked(nearest);
    });
  }

  private light(): void {
    const generator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    generator.dispose();
    const sun = new THREE.DirectionalLight('#fff4e2', 2.6);
    sun.position.set(-7, 9, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -12, near: 1, far: 40 });
    this.scene.add(sun);
  }
}
