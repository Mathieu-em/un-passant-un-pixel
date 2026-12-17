import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const container = document.querySelector("#scene");

// Scene and camera
const scene = new THREE.Scene();
scene.background = new THREE.Color("#f2f0ea");

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

// Minimal lighting
scene.add(new THREE.HemisphereLight("#ffffff", "#777777", 2.2));
const keyLight = new THREE.DirectionalLight("#ffffff", 3);
keyLight.position.set(4, 5, 8);
scene.add(keyLight);

const sculpture = new THREE.Group();
scene.add(sculpture);

const black = new THREE.MeshStandardMaterial({
  color: "#171717",
  roughness: 0.58,
  metalness: 0.05,
});
const accent = new THREE.MeshStandardMaterial({
  color: "#ff4f37",
  roughness: 0.48,
  metalness: 0.03,
});

// Abstract forms assembled into a single sculpture.
const forms = [
  new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), black),
  new THREE.Mesh(new THREE.TorusKnotGeometry(0.82, 0.24, 96, 12), accent),
  new THREE.Mesh(new THREE.OctahedronGeometry(0.78), black),
  new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.12, 18, 80), black),
  new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.45, 8, 18), accent),
];

forms[0].position.set(-0.35, 0.15, 0);
forms[1].position.set(1.2, 0.2, 0.2);
forms[1].rotation.set(0.7, 0.2, -0.35);
forms[2].position.set(-1.35, 1.15, -0.15);
forms[2].rotation.set(0.3, 0.6, 0);
forms[3].position.set(-0.15, -1.05, 0.15);
forms[3].rotation.set(Math.PI * 0.58, 0.15, 0.2);
forms[4].position.set(1.32, -1.05, -0.1);
forms[4].rotation.set(0.2, 0.1, -0.7);

forms.forEach((form) => sculpture.add(form));

const pointer = new THREE.Vector2();
const pointerTarget = new THREE.Vector2();

function updatePointer(clientX, clientY) {
  pointerTarget.x = (clientX / window.innerWidth) * 2 - 1;
  pointerTarget.y = -(clientY / window.innerHeight) * 2 + 1;
}

window.addEventListener("pointermove", (event) => {
  updatePointer(event.clientX, event.clientY);
});

window.addEventListener("pointerdown", (event) => {
  updatePointer(event.clientX, event.clientY);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  // Keep the composition legible on narrow screens.
  camera.position.z = window.innerWidth < 600 ? 12 : 10;
});

const clock = new THREE.Clock();

function animate() {
  const elapsed = clock.getElapsedTime();
  pointer.lerp(pointerTarget, 0.045);

  sculpture.rotation.y = pointer.x * 0.32 + elapsed * 0.08;
  sculpture.rotation.x = pointer.y * 0.18 + Math.sin(elapsed * 0.35) * 0.07;
  sculpture.position.y = Math.sin(elapsed * 0.55) * 0.08;

  forms.forEach((form, index) => {
    form.rotation.x += 0.0015 * (index % 2 ? 1 : -1);
    form.rotation.y += 0.002 * (index % 3 ? 1 : -1);
  });

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();
