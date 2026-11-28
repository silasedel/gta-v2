// Jet flames preview: flames.html?jet=jet_f22&thr=1&view=back|side|top
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initKTX2, getKTX2Loader } from '../../../web/gltfDecoders.js';
import { createJetFlames } from '../afterburner.js';
import { NOZZLES } from '../nozzles.js';

const Q = new URLSearchParams(location.search);
const key = Q.get('jet') || 'jet_f22';
const thr = +(Q.get('thr') ?? 1);
const view = Q.get('view') || 'back';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
initKTX2(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a4458);
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x40362c, 1.4));
const sun = new THREE.DirectionalLight(0xffd2a0, 1.6);
sun.position.set(-30, 20, -10);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2000);
const views = {
  back: [7, 6, -26],
  side: [-22, 4, -6],
  top: [0, 24, -14],
  close: [3, 3.2, -14],
};
camera.position.set(...(views[view] || views.back));
camera.lookAt(0, 2, -6);

const loader = new GLTFLoader();
loader.setKTX2Loader(getKTX2Loader());
const gltf = await loader.loadAsync(`/assets/vehicles/air/${key}.glb`);
scene.add(gltf.scene);
const flames = createJetFlames(NOZZLES[key]);
gltf.scene.add(flames.group);

const clock = new THREE.Clock();
let t = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  t += dt;
  flames.update(thr, 0.5, t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
for (let i = 0; i < 20; i++) flames.update(thr, 0.5, i * 0.05);
frame();
window.ready = true;
