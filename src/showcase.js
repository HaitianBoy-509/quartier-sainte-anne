import * as THREE from 'three';

const STAND = new THREE.Vector3(0.85, 0, 0);

function disc(radius, color, y) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(STAND.x, y, STAND.z);
  mesh.receiveShadow = true;
  return mesh;
}

export function createShowcase() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.08, 80);
  const clock = { time: 0 };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uTop: { value: new THREE.Color('#3d86c7') },
        uHorizon: { value: new THREE.Color('#f0d7b4') },
        uWarm: { value: new THREE.Color('#f3d2a4') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uWarm;
        void main() {
          float height = clamp(normalize(vDir).y * 0.5 + 0.5, 0.0, 1.0);
          vec3 color = mix(uHorizon, uTop, smoothstep(0.35, 0.82, height));
          color = mix(color, uWarm, smoothstep(0.55, 0.0, height) * 0.35);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  const yard = disc(16, '#c6a36a', -0.04);
  const ring = disc(2.15, '#a68462', -0.02);
  const dais = disc(1.55, '#efe2cf', -0.008);
  yard.receiveShadow = false;
  ring.receiveShadow = false;
  scene.add(yard);
  scene.add(ring);
  scene.add(dais);

  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x8b7352, 0.85));
  const sun = new THREE.DirectionalLight(0xfff2dc, 3.6);
  sun.position.set(-2.4, 7.2, 3.2);
  scene.add(sun);
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 32),
    new THREE.MeshBasicMaterial({ color: 0x3a2a1c, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(STAND.x, 0.004, STAND.z);
  scene.add(contact);
  const fill = new THREE.DirectionalLight(0xc5d4e6, 0.45);
  fill.position.set(4, 3, 5);
  scene.add(fill);

  function resize(width, height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    clock.time += dt;
    const breathe = Math.sin(clock.time * 0.55) * 0.012;
    camera.position.set(STAND.x - 0.15, 1.18 + breathe, 4.25);
    camera.lookAt(STAND.x, 0.96, STAND.z);
  }

  resize(window.innerWidth, window.innerHeight);
  update(0);

  return { scene, camera, stand: STAND, resize, update };
}
