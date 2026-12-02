import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { asset } from './asset.js';

export const ROUNDS = {
  pistol: 12,
  revolver: 6,
  smg: 30,
  rifle: 24,
  shotgun: 6,
  sniper: 5,
};

export const FIRE_DELAY = {
  pistol: 0.34,
  revolver: 0.55,
  smg: 0.09,
  rifle: 0.13,
  shotgun: 0.72,
  sniper: 0.9,
};

const KINDS = [
  { id: 'pistol', name: 'Pistolet', url: asset('weapons/pistol.glb'), length: 0.26 },
  { id: 'revolver', name: 'Revolver', url: asset('weapons/revolver.glb'), length: 0.3 },
  { id: 'smg', name: 'Mitraillette', url: asset('weapons/smg.glb'), length: 0.55 },
  { id: 'rifle', name: 'Fusil', url: asset('weapons/rifle.glb'), length: 0.9 },
  { id: 'shotgun', name: 'Fusil à pompe', url: asset('weapons/shotgun.glb'), length: 0.92 },
  { id: 'sniper', name: 'Sniper', url: asset('weapons/sniper.glb'), length: 1.08 },
];

const SPOTS = [
  { id: 'pistol', x: -16.5, z: 1.55, yaw: 0.5 },
  { id: 'rifle', x: -3.2, z: -1.45, yaw: 1.1 },
  { id: 'shotgun', x: 15.5, z: 1.35, yaw: -0.4 },
  { id: 'smg', x: 24.2, z: -1.2, yaw: 0.8 },
  { id: 'revolver', x: -21.5, z: -15.6, yaw: 2.2 },
  { id: 'sniper', x: 9.4, z: -18.2, yaw: 0.3 },
  { id: 'pistol', x: 4.2, z: 1.9, yaw: -1.2 },
];

function prepare(model, length) {
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  model.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (size.y >= size.x && size.y >= size.z) model.rotation.x = -Math.PI / 2;
  else if (size.z >= size.x && size.z >= size.y) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const longest = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const span = Math.max(longest.x, longest.y, longest.z);
  if (span > 0) model.scale.multiplyScalar(length / span);
  const axis = new THREE.Vector3(
    longest.x >= longest.y && longest.x >= longest.z ? 1 : 0,
    longest.y >= longest.x && longest.y >= longest.z ? 1 : 0,
    longest.z >= longest.x && longest.z >= longest.y ? 1 : 0,
  );
  model.userData.localBarrel = axis.applyQuaternion(model.quaternion.clone().invert()).toArray();
  model.userData.length = length;
  model.userData.twoHanded = length > 0.4;
}

export async function createWeapons(scene) {
  const loader = new GLTFLoader();
  const templates = new Map();
  for (const kind of KINDS) {
    const gltf = await loader.loadAsync(kind.url);
    prepare(gltf.scene, kind.length);
    templates.set(kind.id, { kind, scene: gltf.scene });
  }

  const weapons = SPOTS.map((spot) => {
    const template = templates.get(spot.id);
    const model = template.scene.clone(true);
    model.userData.localBarrel = template.scene.userData.localBarrel;
    model.userData.length = template.scene.userData.length;
    model.userData.twoHanded = template.scene.userData.twoHanded;
    model.position.set(spot.x, 0, spot.z);
    model.rotation.y += spot.yaw;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    model.position.y -= bounds.min.y;
    scene.add(model);
    return {
      id: template.kind.id,
      name: template.kind.name,
      model,
      restRotation: model.rotation.clone(),
      x: spot.x,
      z: spot.z,
      carried: false,
      barrel: template.scene.userData.barrel,
      length: template.scene.userData.length,
      twoHanded: template.scene.userData.twoHanded,
      ammo: ROUNDS[template.kind.id],
      cooldown: 0,
    };
  });

  const crateMaterial = new THREE.MeshStandardMaterial({ color: '#d7b15a', roughness: 0.55, metalness: 0.15 });
  const crateGeometry = new THREE.BoxGeometry(0.34, 0.18, 0.24);
  const crates = [
    [-1.2, 4.85],
    [12, -4.75],
    [-15, -4.7],
    [6.5, -16.1],
    [21, 4.7],
  ].map(([x, z]) => {
    const mesh = new THREE.Mesh(crateGeometry, crateMaterial);
    mesh.castShadow = true;
    mesh.position.set(x, 0.16, z);
    scene.add(mesh);
    return { x, z, mesh, ready: true, timer: 0 };
  });

  function updateCrates(dt) {
    for (const crate of crates) {
      if (crate.ready) {
        crate.mesh.rotation.y += dt * 0.6;
        continue;
      }
      crate.timer -= dt;
      if (crate.timer <= 0) {
        crate.ready = true;
        crate.mesh.visible = true;
      }
    }
  }

  function takeCrate(crate) {
    crate.ready = false;
    crate.mesh.visible = false;
    crate.timer = 16;
  }

  const preview = createPreview(templates);

  function drop(weapon, x, z) {
    weapon.carried = false;
    weapon.x = x;
    weapon.z = z;
    scene.add(weapon.model);
    weapon.model.rotation.copy(weapon.restRotation);
    weapon.model.position.set(x, 0, z);
    weapon.model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(weapon.model);
    weapon.model.position.y -= bounds.min.y;
  }

  return { weapons, drop, preview, crates, updateCrates, takeCrate };
}

function createPreview(templates) {
  const canvas = document.getElementById('inspect-view');
  const models = new Map();
  let renderer = null;
  let previewScene = null;
  let camera = null;
  let rig = null;
  let current = null;

  const worldX = new THREE.Vector3(1, 0, 0);
  const worldY = new THREE.Vector3(0, 1, 0);
  const worldZ = new THREE.Vector3(0, 0, 1);

  function measure(model) {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    return { bounds, size: bounds.getSize(new THREE.Vector3()) };
  }

  function frame(model) {
    model.position.set(0, 0, 0);
    let { size } = measure(model);
    if (size.y >= size.x && size.y >= size.z) model.rotateOnWorldAxis(worldZ, Math.PI / 2);
    else if (size.z >= size.x && size.z >= size.y) model.rotateOnWorldAxis(worldY, Math.PI / 2);
    ({ size } = measure(model));
    if (size.z > size.y) model.rotateOnWorldAxis(worldX, Math.PI / 2);
    const fitted = measure(model);
    model.position.sub(fitted.bounds.getCenter(new THREE.Vector3()));
    const { size: finalSize } = measure(model);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const distX = (finalSize.x / 2) / Math.tan(hFov / 2);
    const distY = (finalSize.y / 2) / Math.tan(vFov / 2);
    model.userData.distance = Math.max(distX, distY) * 1.22;
  }

  function ensure() {
    if (renderer) return;
    const width = canvas.clientWidth || 300;
    const height = canvas.clientHeight || 180;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setClearColor(0x3a332c, 1);

    previewScene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, width / height, 0.01, 40);
    const pmrem = new THREE.PMREMGenerator(renderer);
    previewScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    previewScene.add(new THREE.AmbientLight(0xfff6ee, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(4, 6, 5);
    previewScene.add(key);
    const fill = new THREE.DirectionalLight(0xd5e2f2, 1.1);
    fill.position.set(-4, 2, -3);
    previewScene.add(fill);

    rig = new THREE.Group();
    previewScene.add(rig);
    for (const [id, template] of templates) {
      const model = template.scene.clone(true);
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = false;
        node.receiveShadow = false;
      });
      frame(model);
      model.visible = false;
      rig.add(model);
      models.set(id, model);
    }
  }

  return {
    show(id) {
      ensure();
      if (current === id) return;
      current = id;
      rig.rotation.set(0.22, 0.45, 0);
      for (const [key, model] of models) model.visible = key === id;
    },
    hide() {
      current = null;
    },
    update(dt) {
      if (!current || !renderer) return;
      const model = models.get(current);
      rig.rotation.y = 0.45 + Math.sin(performance.now() * 0.0011) * 0.32;
      const distance = model.userData.distance;
      camera.position.set(0.42, 0.28, 1).normalize().multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      renderer.render(previewScene, camera);
    },
  };
}
