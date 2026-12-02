import * as THREE from 'three';
import { createTextures } from './textures.js';
import { createWorld } from './world.js';
import { createCharacter } from './character.js';
import { createEnemies } from './enemies.js';
import { createCars } from './cars.js';
import { createWeapons, FIRE_DELAY } from './weapons.js';
import { createCameraRig } from './camera.js';
import { createShowcase } from './showcase.js';
import { nearestHit, resolveCircle, sampleHeight } from './collision.js';
import { createSound } from './sound.js';

const WALK_SPEED = 1.62;
const RUN_SPEED = 4.84;
const RADIUS = 0.46;

const keys = new Set();
const combat = { aiming: false, firing: false };
const aimHold = { mouse: false, key: false };
const fireHold = { mouse: false, key: false };

function syncCombat() {
  combat.aiming = aimHold.mouse || aimHold.key;
  combat.firing = fireHold.mouse || fireHold.key;
}

function clearCombat() {
  aimHold.mouse = false;
  aimHold.key = false;
  fireHold.mouse = false;
  fireHold.key = false;
  syncCombat();
}
const canvas = document.getElementById('game');
const loading = document.getElementById('loading');
const bar = document.getElementById('bar');
const status = document.getElementById('status');
const hint = document.getElementById('hint');
const prompt = document.getElementById('prompt');
const inspect = document.getElementById('inspect');
const inspectName = document.getElementById('inspect-name');

function setProgress(amount, label) {
  bar.style.width = `${Math.round(amount)}%`;
  status.textContent = label;
}

function boot() {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd5e4f0, 70, 190);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 500);
  const sunDir = new THREE.Vector3(-0.62, 0.74, -0.26).normalize();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(380, 28, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uTop: { value: new THREE.Color('#3d86c7') },
        uHorizon: { value: new THREE.Color('#d5e6f3') },
        uWarm: { value: new THREE.Color('#f3d2a4') },
        uSun: { value: sunDir.clone() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vDir = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uWarm;
        uniform vec3 uSun;
        void main() {
          vec3 dir = normalize(vDir);
          float height = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 color = mix(uHorizon, uTop, smoothstep(0.42, 0.85, height));
          float sunDot = max(dot(dir, normalize(uSun)), 0.0);
          color += uWarm * pow(sunDot, 6.0) * 0.45;
          color += vec3(1.0, 0.96, 0.88) * pow(sunDot, 90.0);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xfff2dc, 4.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  scene.add(new THREE.HemisphereLight(0xd5e6f5, 0x8b7352, 0.72));
  const fill = new THREE.DirectionalLight(0xc5d4e6, 0.38);
  fill.position.set(20, 14, 12);
  scene.add(fill);

  return { renderer, scene, camera, sun, sunDir };
}

async function main() {
  setProgress(8, 'Preparing the light');
  const { renderer, scene, camera, sun, sunDir } = boot();

  setProgress(16, 'Mixing plaster and asphalt');
  const textures = createTextures();
  const world = await createWorld(scene, textures, setProgress);

  setProgress(82, 'Chargement des armes');
  const armory = await createWeapons(scene);
  setProgress(88, 'Chargement des personnages');
  const player = await createCharacter(setProgress);
  setProgress(94, 'Les soldats arrivent');
  const enemies = await createEnemies(scene, world.colliders, world.surfaces);
  setProgress(97, 'Les voitures se garent');
  const cars = await createCars(scene, world.colliders, world.surfaces);
  const position = new THREE.Vector3(-2.2, 0, 0.4);
  const showcase = createShowcase();
  player.group.position.copy(showcase.stand);
  showcase.scene.add(player.group);

  const rig = createCameraRig(camera);
  const sound = createSound();
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const desired = new THREE.Vector3();

  setProgress(100, 'Choisis un personnage');
  await new Promise((resolve) => setTimeout(resolve, 280));
  loading.classList.add('hide');

  const picker = document.getElementById('picker');
  const pickerList = document.getElementById('picker-list');
  const menuButton = document.getElementById('menu-button');
  const menu = document.getElementById('menu');
  let playing = false;
  let entering = false;
  let menuOpen = false;
  let alive = true;
  let health = 100;
  let survived = 0;
  let reserve = 0;
  let vehicle = null;
  const tracers = [];
  const shotFrom = new THREE.Vector3();
  const shotDir = new THREE.Vector3();
  const hud = document.getElementById('hud');
  const healthFill = document.getElementById('health-fill');
  const ammoLabel = document.getElementById('ammo');
  const surviveLabel = document.getElementById('survive');
  const crosshair = document.getElementById('crosshair');
  const fight = document.getElementById('fight');
  let learnedShot = false;
  const hurt = document.getElementById('hurt');
  const threat = document.getElementById('threat');
  const healthBar = document.getElementById('health');
  let threatLife = 0;
  let hitMark = 0;
  let stepTimer = 0.2;
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe08a }),
  );
  muzzleFlash.visible = false;
  scene.add(muzzleFlash);
  let muzzleTime = 0;
  const down = document.getElementById('down');
  const downTime = document.getElementById('down-time');
  let chosen = 0;
  let showcaseSpin = 0;
  const enter = document.getElementById('enter');
  const enterWho = document.getElementById('enter-who');
  const enterFill = document.getElementById('enter-fill');
  const enterLabel = document.getElementById('enter-label');
  const enterPct = document.getElementById('enter-pct');

  function setMenu(open) {
    menuOpen = open;
    menu.classList.toggle('hide', !open);
    if (open && document.pointerLockElement) document.exitPointerLock();
  }

  function quitGame() {
    window.close();
    menu.querySelector('h2').textContent = 'Ferme la fenêtre';
  }

  function showChoice(index) {
    chosen = index;
    const name = player.use(index);
    if (!playing) showcaseSpin = 0;
    if (actorLabel) actorLabel.textContent = name;
    pickerList.querySelectorAll('button').forEach((button, buttonIndex) => {
      button.classList.toggle('selected', buttonIndex === index);
    });
  }

  player.names.forEach((name, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `${name}<span>${index + 1}</span>`;
    button.addEventListener('click', () => showChoice(index));
    pickerList.appendChild(button);
  });
  showChoice(0);
  picker.classList.remove('hide');

  function arrive() {
    showcase.scene.remove(player.group);
    player.group.position.copy(position);
    rig.horizontalForward(forward);
    player.face(Math.atan2(forward.x, forward.z));
    scene.add(player.group);
  }

  function begin() {
    if (playing || entering) return;
    sound.unlock();
    entering = true;
    picker.classList.add('hide');
    enterWho.textContent = player.name;
    enterFill.style.width = '0%';
    enterPct.textContent = '0%';
    enterLabel.textContent = 'Les rues s’ouvrent';
    enter.classList.remove('hide', 'done');
    arrive();
    const started = performance.now();
    const duration = 1800;
    const labels = [
      [0, 'Les rues s’ouvrent'],
      [0.36, 'Les maisons'],
      [0.7, 'Le quartier'],
      [0.9, 'On y est'],
    ];
    function tick(now) {
      const t = Math.min(1, (now - started) / duration);
      enterFill.style.width = `${Math.round(t * 100)}%`;
      enterPct.textContent = `${Math.round(t * 100)}%`;
      let label = labels[0][1];
      for (const step of labels) if (t >= step[0]) label = step[1];
      enterLabel.textContent = label;
      if (t < 1) {
        requestAnimationFrame(tick);
        return;
      }
      playing = true;
      entering = false;
      hint.classList.remove('hide');
      hud.classList.remove('hide');
      menuButton.classList.remove('hide');
      if (actorLabel) actorLabel.classList.remove('hide');
      hintAge = 0;
      look.dx = 0;
      look.dy = 0;
      enter.classList.add('done');
      setTimeout(() => enter.classList.add('hide'), 460);
    }
    requestAnimationFrame(tick);
  }

  menuButton.addEventListener('click', () => setMenu(true));
  document.getElementById('menu-resume').addEventListener('click', () => setMenu(false));
  document.getElementById('menu-quit').addEventListener('click', quitGame);

  document.getElementById('picker-start').addEventListener('click', begin);

  let hintAge = 0;
  let previous = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;

    if (!playing) {
      if (entering) {
        player.update(dt, 0, false);
        rig.update(dt, position, world.colliders);
        sun.position.copy(position).addScaledVector(sunDir, 48);
        sun.target.position.set(position.x, 1.2, position.z);
        sun.target.updateMatrixWorld();
        renderer.render(scene, camera);
      } else {
        showcaseSpin += dt * 0.22;
        player.update(dt, 0, false);
        let turn = showcaseSpin - player.facingYaw();
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        player.group.rotation.y += turn;
        showcase.update(dt);
        renderer.render(showcase.scene, showcase.camera);
      }
      requestAnimationFrame(frame);
      return;
    }

    if (menuOpen || !alive) {
      sound.engine(0);
      player.update(dt, 0, false);
      rig.update(dt, position, world.colliders);
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
      return;
    }

    if (look.dx !== 0 || look.dy !== 0) {
      rig.addLook(look.dx, look.dy);
      look.dx = 0;
      look.dy = 0;
    }

    survived += dt;
    armory.updateCrates(dt);
    for (const weapon of armory.weapons) weapon.cooldown = Math.max(0, weapon.cooldown - dt);
    const held = armory.weapons.find((weapon) => weapon.model === player.carrying) || null;
    const aiming = combat.aiming && !vehicle && !!held;

    rig.horizontalForward(forward);
    right.set(-forward.z, 0, forward.x);

    if (vehicle) {
      cars.drive(
        vehicle,
        dt,
        keys.has('KeyW') || keys.has('ArrowUp'),
        keys.has('KeyS') || keys.has('ArrowDown'),
        keys.has('KeyA') || keys.has('ArrowLeft'),
        keys.has('KeyD') || keys.has('ArrowRight'),
      );
      position.set(vehicle.x, vehicle.group.position.y, vehicle.z);
      player.group.visible = false;
      player.setAiming(false);
      sound.engine(vehicle.speed);
    } else {
      sound.engine(0);
      player.group.visible = true;
      const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
      desired.set(0, 0, 0);
      if (keys.has('KeyW') || keys.has('ArrowUp')) desired.add(forward);
      if (keys.has('KeyS') || keys.has('ArrowDown')) desired.sub(forward);
      if (keys.has('KeyD') || keys.has('ArrowRight')) desired.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) desired.sub(right);
      if (desired.lengthSq() > 1) desired.normalize();

      const moving = desired.lengthSq() > 0.001;
      desired.multiplyScalar(moving ? (running ? RUN_SPEED : WALK_SPEED) : 0);
      velocity.lerp(desired, 1 - Math.exp(-(moving ? 7.2 : 9.5) * dt));

      position.x += velocity.x * dt;
      position.z += velocity.z * dt;
      resolveCircle(position, RADIUS, world.colliders);

      const ground = sampleHeight(position.x, position.z, world.surfaces);
      position.y = THREE.MathUtils.damp(position.y, ground, 16, dt);
      player.group.position.copy(position);

      const speed = Math.hypot(velocity.x, velocity.z);
      if (aiming) player.face(Math.atan2(forward.x, forward.z));
      else if (speed > 0.18) player.setFacing(Math.atan2(velocity.x, velocity.z), dt);
      player.setAiming(aiming);
      player.update(dt, speed, running && speed > 0.4);
      if (speed > 0.35) {
        stepTimer -= dt;
        if (stepTimer <= 0) {
          sound.step(running && speed > 0.4);
          stepTimer = running && speed > 0.4 ? 0.32 : 0.48;
        }
      } else {
        stepTimer = 0.12;
      }
      if (aiming && combat.firing) shoot(held);
    }

    const attacks = enemies.update(dt, position);
    for (const attack of attacks) {
      const end = position.clone();
      end.y += 1.2;
      if (attack.kind === 'gun') {
        addStreak(attack.from, end, 0xffc14a);
        sound.enemyShot(position.distanceTo(attack.from));
      }
      addBurst(end, attack.kind === 'gun' ? 0xff5a3c : 0xff8a55);
      if (survived < 4) continue;
      hurtPlayer(attack.damage, attack.from);
    }
    rig.update(dt, position, world.colliders, vehicle ? 6.4 : aiming ? 1.55 : undefined, aiming ? 0.72 : 0);

    for (const door of world.doors) {
      const target = door.open ? 1.35 : 0;
      door.hinge.rotation.y = THREE.MathUtils.damp(door.hinge.rotation.y, target, 10, dt);
    }
    const action = nearestAction();
    prompt.textContent = action ? action.label : '';
    prompt.classList.toggle('hide', !action);
    if (action && action.kind === 'weapon') {
      inspect.classList.remove('hide');
      inspectName.textContent = action.weapon.name;
      armory.preview.show(action.weapon.id);
      armory.preview.update(dt);
    } else {
      inspect.classList.add('hide');
      armory.preview.hide();
    }

    sun.position.copy(position).addScaledVector(sunDir, 48);
    sun.target.position.set(position.x, 1.2, position.z);
    sun.target.updateMatrixWorld();

    if (!hint.classList.contains('hide')) {
      hintAge += dt;
      if (hintAge > 12 || velocity.lengthSq() > 0.2) hint.classList.add('hide');
    }

    for (let index = tracers.length - 1; index >= 0; index -= 1) {
      const tracer = tracers[index];
      tracer.life -= dt;
      if (tracer.burst) {
        const t = 1 - tracer.life / tracer.max;
        tracer.line.scale.setScalar(1 + t * 4.5);
        tracer.line.material.opacity = Math.max(0, 1 - t);
      }
      if (tracer.life > 0) continue;
      scene.remove(tracer.line);
      tracer.line.geometry.dispose();
      tracer.line.material.dispose();
      tracers.splice(index, 1);
    }
    const minutes = Math.floor(survived / 60);
    const seconds = Math.floor(survived % 60);
    surviveLabel.textContent = `${minutes}:${String(seconds).padStart(2, '0')}`;
    healthFill.style.width = `${health}%`;
    healthBar.classList.toggle('low', alive && health <= 32);
    ammoLabel.textContent = held ? `${held.name}  ${held.ammo}` : reserve > 0 ? `Munitions ${reserve}` : 'Sans arme';
    ammoLabel.classList.toggle('low', !!(held && held.ammo <= 6));
    if (!learnedShot && !vehicle) {
      fight.classList.remove('hide');
      fight.innerHTML = !held
        ? 'Ramasse une arme avec <b>E</b>. Maintiens <b>C</b> pour viser, <b>V</b> pour tirer.'
        : aiming
          ? '<b>V</b> pour tirer sur le soldat'
          : 'Maintiens <b>C</b> pour viser, puis <b>V</b> pour tirer';
    } else {
      fight.classList.add('hide');
    }
    crosshair.classList.toggle('hide', !aiming);
    if (hitMark > 0) hitMark -= dt;
    crosshair.classList.toggle('hit', hitMark > 0);
    if (threatLife > 0) {
      threatLife = Math.max(0, threatLife - dt);
      threat.style.opacity = String(threatLife / 0.55);
    }
    if (muzzleTime > 0) {
      muzzleTime -= dt;
      muzzleFlash.visible = muzzleTime > 0;
      muzzleFlash.scale.setScalar(0.6 + Math.random() * 0.7);
    }
    const pain = Number(hurt.style.opacity || 0);
    const floor = alive && health <= 32 ? 0.16 : 0;
    hurt.style.opacity = String(Math.max(floor, pain - dt * 1.6));

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    showcase.resize(window.innerWidth, window.innerHeight);
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function addTracer(from, to, color) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color }),
    );
    scene.add(line);
    tracers.push({ line, life: 0.08 });
  }

  function addStreak(from, to, color) {
    const direction = to.clone().sub(from);
    const length = Math.max(0.2, direction.length());
    direction.multiplyScalar(1 / length);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.012, length, 6),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.position.copy(from).addScaledVector(direction, length * 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    scene.add(mesh);
    tracers.push({ line: mesh, life: 0.14 });
  }

  function addBurst(at, color, scale = 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
    );
    mesh.scale.setScalar(scale);
    mesh.position.copy(at);
    scene.add(mesh);
    tracers.push({ line: mesh, life: 0.22, burst: true, max: 0.22 });
  }

  function showThreat(from) {
    rig.horizontalForward(forward);
    const look = Math.atan2(forward.x, forward.z);
    const incoming = Math.atan2(from.x - position.x, from.z - position.z);
    let rel = incoming - look;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    threat.style.transform = `rotate(${-rel}rad)`;
    threat.style.opacity = '1';
    threatLife = 0.55;
  }

  function weaponMuzzle(object) {
    object.updateWorldMatrix(true, true);
    const barrel = object.userData.localBarrel;
    const dir = new THREE.Vector3(barrel ? barrel[0] : 0, barrel ? barrel[1] : 1, barrel ? barrel[2] : 0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
    dir.normalize().applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion()));
    return object.getWorldPosition(new THREE.Vector3()).addScaledVector(dir, (object.userData.length || 0.5) * 0.42);
  }

  function hurtPlayer(amount, from) {
    if (!alive) return;
    health = Math.max(0, health - (vehicle ? amount * 0.4 : amount));
    hurt.style.opacity = '0.55';
    sound.hurt();
    rig.punch(0.04);
    if (from) showThreat(from);
    if (health > 0) return;
    sound.down();
    alive = false;
    combat.aiming = false;
    combat.firing = false;
    clearCombat();
    if (vehicle) {
      cars.exit(vehicle, position);
      player.group.position.copy(position);
      player.group.visible = true;
      vehicle = null;
    }
    if (document.pointerLockElement) document.exitPointerLock();
    const minutes = Math.floor(survived / 60);
    const seconds = Math.floor(survived % 60);
    downTime.textContent = `Tu as tenu ${minutes}:${String(seconds).padStart(2, '0')}`;
    down.classList.remove('hide');
  }

  function shoot(weapon) {
    if (!weapon || weapon.cooldown > 0) return;
    if (weapon.ammo <= 0) {
      sound.empty();
      weapon.cooldown = 0.28;
      return;
    }
    weapon.ammo -= 1;
    learnedShot = true;
    weapon.cooldown = FIRE_DELAY[weapon.id] || 0.3;
    sound.shot(weapon.id);
    rig.punch(weapon.id === 'shotgun' || weapon.id === 'sniper' ? 0.045 : 0.018);
    if (player.carrying) {
      muzzleFlash.position.copy(weaponMuzzle(player.carrying));
      muzzleFlash.visible = true;
      muzzleTime = 0.05;
    }
    camera.getWorldDirection(shotDir);
    shotFrom.copy(camera.position);
    const wall = nearestHit(shotFrom, shotDir, world.colliders, 55);
    const maxDistance = wall === null ? 55 : wall;
    const target = enemies.ray(shotFrom, shotDir, maxDistance);
    const reach = target
      ? shotFrom.distanceTo(target.group.position)
      : maxDistance;
    const end = shotFrom.clone().addScaledVector(shotDir, Math.max(0.4, reach));
    addTracer(shotFrom, end, 0xffe3a1);
    if (target) {
      const power = weapon.id === 'shotgun' ? 34 : weapon.id === 'sniper' ? 48 : 18;
      const impact = target.group.position.clone();
      impact.y += 1.2;
      addBurst(impact, 0xfff1c4);
      hitMark = 0.14;
      sound.hit();
      enemies.hurt(target, power);
    } else if (wall !== null) {
      addBurst(end, 0xd9c7a2, 0.55);
    }
  }

  function nearestAction() {
    if (!playing || !alive) return null;
    if (vehicle) return { kind: 'exit', label: 'Appuie sur E pour sortir' };
    let best = null;
    let bestDist = 1.65;
    for (const door of world.doors) {
      if (door.open) continue;
      const dist = Math.hypot(position.x - door.x, position.z - door.z);
      if (dist < bestDist) {
        best = { kind: 'door', door, label: 'Appuie sur E pour ouvrir la porte' };
        bestDist = dist;
      }
    }
    for (const weapon of armory.weapons) {
      if (weapon.carried) continue;
      const dist = Math.hypot(position.x - weapon.x, position.z - weapon.z);
      if (dist < bestDist) {
        best = { kind: 'weapon', weapon, label: `Appuie sur E pour ramasser : ${weapon.name}` };
        bestDist = dist;
      }
    }
    for (const crate of armory.crates) {
      if (!crate.ready) continue;
      const dist = Math.hypot(position.x - crate.x, position.z - crate.z);
      if (dist < bestDist) {
        best = { kind: 'ammo', crate, label: 'Appuie sur E pour prendre des munitions' };
        bestDist = dist;
      }
    }
    const car = cars.nearest(position.x, position.z);
    if (car) {
      const dist = Math.hypot(position.x - car.x, position.z - car.z);
      if (dist < 2.6 && (!best || dist < bestDist)) {
        best = { kind: 'car', car, label: `Appuie sur E pour conduire : ${car.name}` };
      }
    }
    return best;
  }

  function interact() {
    if (!alive) return;
    if (vehicle) {
      sound.door();
      cars.exit(vehicle, position);
      player.group.position.copy(position);
      player.group.visible = true;
      vehicle = null;
      return;
    }
    const action = nearestAction();
    if (!action) return;
    if (action.kind === 'door') {
      action.door.open = true;
      action.door.collider.enabled = false;
      sound.door();
      return;
    }
    if (action.kind === 'car') {
      sound.door();
      cars.enter(action.car);
      vehicle = action.car;
      player.setAiming(false);
      return;
    }
    if (action.kind === 'ammo') {
      sound.pickup();
      armory.takeCrate(action.crate);
      const current = armory.weapons.find((weapon) => weapon.model === player.carrying);
      if (current) current.ammo = Math.min(90, current.ammo + 18);
      else reserve += 18;
      return;
    }
    const previousModel = player.release();
    if (previousModel) {
      const previous = armory.weapons.find((weapon) => weapon.model === previousModel);
      if (previous) armory.drop(previous, position.x, position.z + 0.45);
    }
    sound.pickup();
    action.weapon.carried = true;
    if (reserve > 0) {
      action.weapon.ammo = Math.min(90, action.weapon.ammo + reserve);
      reserve = 0;
    }
    player.hold(action.weapon.model);
  }

  window.__haiti = {
    scene,
    camera,
    renderer,
    player,
    position,
    begin,
    choose: showChoice,
    rig,
    interact,
    toggleMenu: () => setMenu(!menuOpen),
    quit: quitGame,
    get playing() {
      return playing;
    },
    get alive() {
      return alive;
    },
  };
  document.getElementById('down-again').addEventListener('click', () => window.location.reload());
}

const actorLabel = document.getElementById('actor');

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  keys.add(event.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  const digit = Number(event.key);
  const game = window.__haiti;
  const player = game && game.player;
  if (player && event.code === 'Enter' && !game.playing) game.begin();
  if (player && event.code === 'Escape' && game.playing) {
    game.toggleMenu();
    return;
  }
  const menuOpen = !document.getElementById('menu').classList.contains('hide');
  if (menuOpen) return;
  if (game && game.playing && game.alive) {
    if (event.code === 'KeyC') {
      aimHold.key = true;
      syncCombat();
    }
    if (event.code === 'KeyV') {
      fireHold.key = true;
      syncCombat();
    }
  }
  if (player && event.code === 'KeyE' && game.playing) game.interact();
  if (!player || !(digit >= 1 && digit <= player.count)) return;
  if (!game.playing) {
    game.choose(digit - 1);
    return;
  }
  const name = player.use(digit - 1);
  if (actorLabel) actorLabel.textContent = name;
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  if (event.code === 'KeyC') aimHold.key = false;
  if (event.code === 'KeyV') fireHold.key = false;
  syncCombat();
});

let dragging = false;
const look = { dx: 0, dy: 0 };
canvas.addEventListener('mousedown', (event) => {
  const game = window.__haiti;
  if (!game || !game.playing || !game.alive) return;
  if (document.getElementById('menu').classList.contains('hide') === false) return;
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
  if (event.button === 2) {
    aimHold.mouse = true;
    syncCombat();
  }
  if (event.button === 0) {
    fireHold.mouse = true;
    syncCombat();
    dragging = true;
  }
});
window.addEventListener('mouseup', (event) => {
  if (event.button === 0) {
    fireHold.mouse = false;
    dragging = false;
  }
  if (event.button === 2) aimHold.mouse = false;
  syncCombat();
});
document.addEventListener('mousemove', (event) => {
  if (!window.__haiti || !window.__haiti.playing) return;
  if (document.pointerLockElement === canvas || dragging) {
    look.dx += event.movementX;
    look.dy += event.movementY;
  }
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

const originalMain = main;
async function start() {
  try {
    await originalMain();
  } catch (error) {
    console.error(error);
    status.textContent = error instanceof Error ? error.message : 'Failed to start';
  }
}

start();
