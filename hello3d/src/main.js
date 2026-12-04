import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Low-end-friendly defaults: capped pixel ratio, one shadow light, instancing.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1020);
scene.fog = new THREE.Fog(0x0d1020, 25, 60);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(8, 6, 10);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1, 0);

scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x2a2238, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(6, 10, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
scene.add(sun);

// Ground
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(20, 48),
  new THREE.MeshStandardMaterial({ color: 0x2b3a55, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Hero object: a spinning torus knot
const hero = new THREE.Mesh(
  new THREE.TorusKnotGeometry(1, 0.32, 160, 20),
  new THREE.MeshStandardMaterial({ color: 0xff7a45, metalness: 0.3, roughness: 0.35 })
);
hero.position.y = 2;
hero.castShadow = true;
scene.add(hero);

// 400 instanced cubes in a ring: one draw call
const COUNT = 400;
const cubes = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.3, 0.3, 0.3),
  new THREE.MeshStandardMaterial({ roughness: 0.6 }),
  COUNT
);
cubes.castShadow = true;
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const seeds = Array.from({ length: COUNT }, (_, i) => ({
  angle: (i / COUNT) * Math.PI * 2,
  radius: 5 + Math.random() * 6,
  phase: Math.random() * Math.PI * 2,
}));
seeds.forEach((_, i) => cubes.setColorAt(i, color.setHSL(i / COUNT, 0.7, 0.6)));
scene.add(cubes);

const hud = document.getElementById('hud');
const clock = new THREE.Clock();
let frames = 0, fps = 0, lastFpsTime = 0;

function animate() {
  const t = clock.getElapsedTime();

  hero.rotation.x = t * 0.4;
  hero.rotation.y = t * 0.6;

  seeds.forEach((s, i) => {
    const a = s.angle + t * 0.15;
    dummy.position.set(Math.cos(a) * s.radius, 0.6 + Math.sin(t * 2 + s.phase) * 0.4, Math.sin(a) * s.radius);
    dummy.rotation.set(t + s.phase, t * 0.7, 0);
    dummy.updateMatrix();
    cubes.setMatrixAt(i, dummy.matrix);
  });
  cubes.instanceMatrix.needsUpdate = true;

  controls.update();
  renderer.render(scene, camera);

  frames++;
  if (t - lastFpsTime >= 0.5) {
    fps = Math.round(frames / (t - lastFpsTime));
    frames = 0;
    lastFpsTime = t;
    const { calls, triangles } = renderer.info.render;
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
    hud.textContent = `fps ${fps}\ndraw calls ${calls}\ntriangles ${triangles}\npixel ratio ${renderer.getPixelRatio()}\ngpu ${gpu}`;
  }
}
renderer.setAnimationLoop(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Hook for automated checks (Playwright) on the server
window.__hello = { renderer };
