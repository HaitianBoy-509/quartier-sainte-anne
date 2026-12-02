import * as THREE from 'three';

const shoulder = new THREE.Vector3();
const elbowNow = new THREE.Vector3();
const handNow = new THREE.Vector3();
const toTarget = new THREE.Vector3();
const dir = new THREE.Vector3();
const poleDir = new THREE.Vector3();
const axis = new THREE.Vector3();
const bend = new THREE.Vector3();
const elbow = new THREE.Vector3();
const origin = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const parentQ = new THREE.Quaternion();
const worldQ = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const handQ = new THREE.Quaternion();
const basis = new THREE.Matrix4();
const side = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const barrelWorld = new THREE.Vector3();
const parentScale = new THREE.Vector3();
const wrist = new THREE.Vector3();
const fingers = new THREE.Vector3();
const gripPoint = new THREE.Vector3();

function boneNamed(model, suffix) {
  let found = null;
  model.traverse((node) => {
    if (node.name.replace(':', '') === `mixamorig${suffix}`) found = node;
  });
  return found;
}

export function armBones(model) {
  return {
    upperR: boneNamed(model, 'RightArm'),
    lowerR: boneNamed(model, 'RightForeArm'),
    handR: boneNamed(model, 'RightHand'),
    upperL: boneNamed(model, 'LeftArm'),
    lowerL: boneNamed(model, 'LeftForeArm'),
    handL: boneNamed(model, 'LeftHand'),
  };
}

function aimBone(bone, target) {
  bone.updateWorldMatrix(true, false);
  origin.setFromMatrixPosition(bone.matrixWorld);
  yAxis.set(0, 1, 0).transformDirection(bone.matrixWorld);
  if (yAxis.lengthSq() < 1e-8) return;
  yAxis.normalize();
  toTarget.copy(target).sub(origin);
  if (toTarget.lengthSq() < 1e-8) return;
  toTarget.normalize();
  turn.setFromUnitVectors(yAxis, toTarget);
  bone.getWorldQuaternion(worldQ);
  worldQ.premultiply(turn);
  if (bone.parent) {
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(parentQ);
    parentQ.invert();
    bone.quaternion.copy(parentQ).multiply(worldQ);
  } else {
    bone.quaternion.copy(worldQ);
  }
  bone.updateMatrixWorld(true);
}

function reach(upper, lower, hand, target, pole, along) {
  if (!upper || !lower || !hand) return;
  upper.updateWorldMatrix(true, true);
  shoulder.setFromMatrixPosition(upper.matrixWorld);
  elbowNow.setFromMatrixPosition(lower.matrixWorld);
  handNow.setFromMatrixPosition(hand.matrixWorld);
  const upperLen = shoulder.distanceTo(elbowNow);
  const lowerLen = elbowNow.distanceTo(handNow);
  if (upperLen < 0.02 || lowerLen < 0.02) return;

  toTarget.copy(target).sub(shoulder);
  const maxReach = upperLen + lowerLen - 0.01;
  if (toTarget.length() > maxReach) toTarget.setLength(maxReach);
  if (toTarget.length() < 0.05) return;
  const dist = toTarget.length();
  dir.copy(toTarget).multiplyScalar(1 / dist);
  const cos = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  poleDir.copy(pole).sub(shoulder);
  axis.crossVectors(dir, poleDir);
  if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0);
  axis.normalize();
  bend.crossVectors(axis, dir).normalize();
  elbow.copy(shoulder).addScaledVector(dir, cos * upperLen).addScaledVector(bend, sin * upperLen);
  aimBone(upper, elbow);
  aimBone(lower, target);
  if (along) aimBone(hand, target.clone().addScaledVector(along, 0.22));
  curlFingers(hand);
  hand.updateMatrixWorld(true);
}

const fingerCurl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.9);
const thumbCurl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);

function curlFingers(hand) {
  hand.traverse((node) => {
    const name = node.name.replace(/:/g, '');
    if (/HandThumb\d/.test(name)) node.quaternion.multiply(thumbCurl);
    else if (/Hand(Index|Middle|Ring|Pinky)\d/.test(name)) node.quaternion.multiply(fingerCurl);
  });
}

function alignWeapon(object, hand, forward) {
  if (object.parent !== hand) {
    if (!object.userData.baseScale) object.userData.baseScale = object.scale.clone();
    object.scale.copy(object.userData.baseScale);
    hand.add(object);
    hand.getWorldScale(parentScale);
    object.scale.set(
      object.userData.baseScale.x / (parentScale.x || 1),
      object.userData.baseScale.y / (parentScale.y || 1),
      object.userData.baseScale.z / (parentScale.z || 1),
    );
  }

  const localBarrel = new THREE.Vector3().fromArray(object.userData.localBarrel || [1, 0, 0]).normalize();
  worldQ.setFromUnitVectors(localBarrel, forward.clone().normalize());
  hand.getWorldQuaternion(handQ);
  object.quaternion.copy(handQ.invert()).multiply(worldQ);

  wrist.setFromMatrixPosition(hand.matrixWorld);
  fingers.set(0, 1, 0).transformDirection(hand.matrixWorld).normalize();
  const length = object.userData.length || 0.5;
  gripPoint.copy(wrist).addScaledVector(forward, length * 0.08).addScaledVector(fingers, 0.02);
  hand.worldToLocal(object.position.copy(gripPoint));
}

function poseWeapon(figure, object, root, aimed) {
  const bones = figure.bones;
  if (!bones?.handR) return false;
  root.updateWorldMatrix(true, true);

  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
  forward.y = 0;
  if (forward.lengthSq() < 1e-6) forward.set(0, 0, 1);
  forward.normalize();
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const feet = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld);
  const twoHanded = object.userData.twoHanded !== false && (object.userData.length || 0) > 0.4;

  const kick = figure.kick || 0;
  const restDir = forward.clone();
  restDir.y = aimed ? (twoHanded ? -0.05 : -0.08) + kick * 0.4 : (twoHanded ? -0.22 : -0.55);
  restDir.normalize();

  const rightTarget = feet.clone()
    .addScaledVector(forward, (aimed ? (twoHanded ? 0.42 : 0.36) : (twoHanded ? 0.3 : 0.22)) - kick * 0.14)
    .addScaledVector(right, aimed ? (twoHanded ? -0.28 : -0.22) : (twoHanded ? 0.08 : 0.14));
  rightTarget.y = feet.y + (aimed ? (twoHanded ? 1.32 : 1.38) : (twoHanded ? 1.02 : 0.96));

  const poleR = feet.clone().addScaledVector(right, 0.36).addScaledVector(forward, aimed ? 0.12 : 0.02);
  poleR.y = feet.y + (aimed ? 1.15 : 0.9);
  reach(bones.upperR, bones.lowerR, bones.handR, rightTarget, poleR, restDir);
  alignWeapon(object, bones.handR, restDir);

  if (twoHanded && bones.handL) {
    const leftTarget = rightTarget.clone().addScaledVector(restDir, aimed ? 0.38 : 0.34);
    const poleL = feet.clone().addScaledVector(right, -0.3).addScaledVector(forward, aimed ? 0.24 : 0.16);
    poleL.y = feet.y + (aimed ? 1.22 : 0.98);
    reach(bones.upperL, bones.lowerL, bones.handL, leftTarget, poleL, restDir);
  }
  return true;
}

export function poseCarry(figure, object, root) {
  return poseWeapon(figure, object, root, false);
}

export function poseAim(figure, object, root) {
  return poseWeapon(figure, object, root, true);
}

export function releaseScale(object) {
  if (object?.userData?.baseScale) object.scale.copy(object.userData.baseScale);
}
