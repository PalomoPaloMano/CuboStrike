import * as THREE from 'three';
import { SKINS, type Team, type WeaponId, type WeaponSkin } from '../shared/gameData';
import { getSkinMaterial } from './voxelMaterials';

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

const matDarkSteel = new THREE.MeshPhysicalMaterial({ color: 0x181c24, metalness: 0.85, roughness: 0.28 });
const matGunmetal = new THREE.MeshPhysicalMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.34 });
const matBrass = new THREE.MeshPhysicalMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.22 });
const matOpticGlass = new THREE.MeshPhysicalMaterial({
  color: 0x38bdf8,
  metalness: 0.2,
  roughness: 0.08,
  clearcoat: 1,
  emissive: 0x0284c7,
  emissiveIntensity: 0.45,
});
const matRedDot = new THREE.MeshBasicMaterial({ color: 0xef4444 });

export function findSkin(weaponId: WeaponId, skinId?: string): WeaponSkin {
  return (
    SKINS.find((s) => s.id === skinId && s.weaponId === weaponId) ??
    SKINS.find((s) => s.weaponId === weaponId) ??
    SKINS[0]
  );
}

/**
 * Attach Block-Strike/CS2-inspired voxel sleeves + articulated tactical gloves to a first-person viewmodel.
 */
function buildArticulatedHand(
  group: THREE.Group,
  side: 'left' | 'right',
  hx: number,
  hy: number,
  hz: number,
  matGlove: THREE.Material,
  matGloveSec: THREE.Material,
  matGloveAcc: THREE.Material,
  matSleeve: THREE.Material,
  matSkin: THREE.Material,
  pose: 'grip' | 'support' | 'open',
  rotX = 0,
  rotY = 0,
  rotZ = 0
) {
  const handGroup = new THREE.Group();
  handGroup.position.set(hx, hy, hz);
  if (rotX || rotY || rotZ) {
    handGroup.rotation.set(rotX, rotY, rotZ);
  }
  const sign = side === 'right' ? 1 : -1;

  if (pose === 'grip') {
    // Palm wrapping pistol/rifle grip
    addBox(handGroup, 0.088, 0.072, 0.11, 0, 0, 0, matGlove, 0.12, 0, 0);
    // Reinforced knuckle guard
    addBox(handGroup, 0.092, 0.022, 0.044, 0, 0.036, -0.024, matGloveAcc, 0.12, 0, 0);
    // Thumb & curled fingers around handle
    addBox(handGroup, 0.028, 0.032, 0.068, -0.046 * sign, 0.025, -0.015, matGloveSec, 0.1, 0.22 * sign, 0);
    addBox(handGroup, 0.028, 0.056, 0.048, 0.036 * sign, -0.008, -0.032, matGloveSec, 0.12, 0, 0);
    // Wrist strap + cuff + forearm sleeve pointing smoothly toward bottom screen corner
    addBox(handGroup, 0.094, 0.082, 0.038, 0.006 * sign, -0.005, 0.072, matGloveAcc, 0.14, -0.08 * sign, 0);
    addBox(handGroup, 0.086, 0.076, 0.035, 0.01 * sign, -0.006, 0.095, matSkin, 0.14, -0.08 * sign, 0);
    addBox(handGroup, 0.104, 0.098, 0.28, 0.048 * sign, -0.032, 0.22, matSleeve, 0.18, -0.18 * sign, 0);
  } else if (pose === 'support') {
    // Left support hand cupping handguard / barrel shroud cleanly
    addBox(handGroup, 0.086, 0.068, 0.11, 0, 0, 0, matGlove, 0.06, 0.18, 0);
    addBox(handGroup, 0.09, 0.022, 0.046, 0, 0.032, -0.02, matGloveAcc, 0.06, 0.18, 0);
    addBox(handGroup, 0.028, 0.032, 0.064, 0.046, 0.028, -0.015, matGloveSec, 0.08, -0.14, 0);
    addBox(handGroup, 0.07, 0.026, 0.038, -0.015, -0.028, -0.038, matGloveSec, 0.12, 0.18, 0);
    addBox(handGroup, 0.092, 0.08, 0.036, -0.022, -0.006, 0.068, matGloveAcc, 0.12, 0.24, 0);
    addBox(handGroup, 0.084, 0.074, 0.032, -0.028, -0.008, 0.09, matSkin, 0.12, 0.24, 0);
    addBox(handGroup, 0.098, 0.092, 0.28, -0.072, -0.035, 0.22, matSleeve, 0.2, 0.22, 0);
  } else {
    // Open tactical off-hand visible on left side for knives/grenades
    addBox(handGroup, 0.088, 0.062, 0.11, 0, 0, 0, matGlove, -0.08, 0.26, -0.12);
    addBox(handGroup, 0.092, 0.022, 0.046, 0, 0.03, -0.02, matGloveAcc, -0.08, 0.26, -0.12);
    for (let f = -1.5; f <= 1.5; f += 1) {
      addBox(handGroup, 0.018, 0.022, 0.056, f * 0.022, -0.006, -0.072, matGloveSec, 0.24, 0.26, -0.12);
    }
    addBox(handGroup, 0.026, 0.028, 0.06, 0.048, 0.005, -0.025, matGloveSec, 0.08, 0.04, 0);
    addBox(handGroup, 0.092, 0.076, 0.038, -0.022, -0.006, 0.068, matGloveAcc, 0.1, 0.28, 0);
    addBox(handGroup, 0.098, 0.092, 0.26, -0.078, -0.03, 0.19, matSleeve, 0.18, 0.32, 0);
  }

  group.add(handGroup);
}

export function attachFirstPersonHands(
  group: THREE.Group,
  team: Team,
  weaponId: WeaponId,
  gloveSkinId?: string
) {
  const sleeveColor = team === 'CT' ? 0x1e3a8a : 0x5c2b17;
  const gloveSkin = findSkin('gloves', gloveSkinId);
  const matGlove = getSkinMaterial(gloveSkin, 'primary');
  const matGloveSec = getSkinMaterial(gloveSkin, 'secondary');
  const matGloveAcc = getSkinMaterial(gloveSkin, 'accent');
  const matSleeve = new THREE.MeshStandardMaterial({ color: sleeveColor, roughness: 0.72 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xd9a87e, roughness: 0.75 });

  const isMelee =
    weaponId === 'knife' ||
    weaponId === 'butterfly' ||
    weaponId === 'm9bayonet' ||
    weaponId === 'talon' ||
    weaponId === 'stiletto';
  const isGrenade = weaponId === 'he' || weaponId === 'smoke' || weaponId === 'flash';
  const isPistol =
    weaponId === 'usp' ||
    weaponId === 'glock' ||
    weaponId === 'cz75' ||
    weaponId === 'deagle' ||
    weaponId === 'fiveseven' ||
    weaponId === 'r8';

  if (weaponId === 'dualies') {
    buildArticulatedHand(group, 'right', 0.0, -0.075, 0.085, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', -0.16, 0, 0);
    buildArticulatedHand(group, 'left', -0.42, -0.075, 0.085, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', -0.16, 0, 0);
    return;
  }

  if (isMelee) {
    buildArticulatedHand(group, 'right', 0.0, -0.03, 0.08, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', -0.1, 0, 0);
    buildArticulatedHand(group, 'left', -0.36, -0.05, 0.06, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'open');
    return;
  }

  if (isGrenade) {
    buildArticulatedHand(group, 'right', 0.0, -0.045, 0.03, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', -0.08, 0, 0);
    buildArticulatedHand(group, 'left', -0.34, -0.05, 0.06, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'open');
    return;
  }

  if (isPistol) {
    // Two-handed tactical pistol grip (left hand wraps around right hand base)
    buildArticulatedHand(group, 'right', 0.0, -0.075, 0.08, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', -0.2, 0, 0);
    buildArticulatedHand(group, 'left', -0.038, -0.09, 0.065, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'support', -0.14, 0.12, 0);
    return;
  }

  // Primary Long Guns: calibrate right grip and left support per weapon
  let rightY = -0.095;
  let rightZ = 0.115;
  let rightRotX = -0.22;

  let supportX = -0.046;
  let supportY = -0.04;
  let supportZ = -0.31;
  let supportRotX = 0.06;
  let supportRotY = 0.12;

  if (weaponId === 'ak47') {
    rightY = -0.1;
    rightZ = 0.118;
    rightRotX = -0.24;
    // AK-47 banana magazine is at z = -0.12 to -0.17; wooden handguard is at z = -0.32
    supportX = -0.045;
    supportY = -0.042;
    supportZ = -0.315;
    supportRotX = 0.08;
    supportRotY = 0.1;
  } else if (weaponId === 'm4a1') {
    rightY = -0.095;
    rightZ = 0.115;
    rightRotX = -0.22;
    supportX = -0.048;
    supportY = -0.038;
    supportZ = -0.29;
  } else if (weaponId === 'aug') {
    // AUG vertical foregrip at z = -0.34
    supportX = -0.025;
    supportY = -0.088;
    supportZ = -0.34;
    supportRotX = -0.12;
  } else if (weaponId === 'sg553') {
    supportX = -0.045;
    supportY = -0.04;
    supportZ = -0.275;
  } else if (weaponId === 'famas') {
    supportX = -0.045;
    supportY = -0.04;
    supportZ = -0.235;
  } else if (weaponId === 'galil') {
    supportX = -0.045;
    supportY = -0.04;
    supportZ = -0.285;
  } else if (weaponId === 'awp' || weaponId === 'scout' || weaponId === 'scar20') {
    rightY = -0.098;
    rightZ = 0.12;
    rightRotX = -0.22;
    supportX = -0.046;
    supportY = -0.045;
    supportZ = weaponId === 'scout' ? -0.285 : -0.315;
  } else if (weaponId === 'p90') {
    rightY = -0.07;
    rightZ = 0.06;
    rightRotX = -0.18;
    supportX = -0.038;
    supportY = -0.062;
    supportZ = -0.18;
  } else if (
    weaponId === 'mac10' ||
    weaponId === 'mp5' ||
    weaponId === 'mp7' ||
    weaponId === 'ump45' ||
    weaponId === 'bizon'
  ) {
    rightY = -0.085;
    rightZ = 0.095;
    rightRotX = -0.2;
    supportX = -0.044;
    supportY = -0.042;
    supportZ = weaponId === 'mac10' ? -0.15 : -0.235;
  } else if (weaponId === 'nova' || weaponId === 'xm1014' || weaponId === 'mag7') {
    supportX = -0.048;
    supportY = -0.048;
    supportZ = weaponId === 'mag7' ? -0.22 : -0.275;
  } else if (weaponId === 'vector') {
    rightY = -0.088;
    rightZ = 0.095;
    rightRotX = -0.22;
    supportX = -0.044;
    supportY = -0.048;
    supportZ = -0.19;
  } else if (weaponId === 'm249' || weaponId === 'negev') {
    rightY = -0.105;
    rightZ = 0.12;
    rightRotX = -0.22;
    supportX = -0.052;
    supportY = -0.05;
    supportZ = -0.31;
  }

  buildArticulatedHand(group, 'right', 0.0, rightY, rightZ, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'grip', rightRotX, 0, 0);
  buildArticulatedHand(group, 'left', supportX, supportY, supportZ, matGlove, matGloveSec, matGloveAcc, matSleeve, matSkin, 'support', supportRotX, supportRotY, 0);
}

/**
 * High-detail 12–22 part composite voxel weapon model facing -Z (barrel forward).
 */
export function buildWeaponMesh(
  weaponId: WeaponId,
  skinId?: string,
  firstPersonTeam?: Team,
  gloveSkinId?: string
): THREE.Group {
  const skin = findSkin(weaponId, skinId);
  const matPrimary = getSkinMaterial(skin, 'primary');
  const matSecondary = getSkinMaterial(skin, 'secondary');
  const matAccent = getSkinMaterial(skin, 'accent');

  const g = new THREE.Group();

  switch (weaponId) {
    case 'ak47': {
      // Stamped receiver + ribbed dust cover + ejection port + cleaning rod
      addBox(g, 0.078, 0.095, 0.44, 0, 0.005, 0.02, matPrimary);
      addBox(g, 0.066, 0.032, 0.36, 0, 0.06, 0.02, matDarkSteel);
      addBox(g, 0.018, 0.018, 0.24, -0.042, 0.012, -0.02, matAccent); // Side dovetail rail
      addBox(g, 0.014, 0.025, 0.12, 0.038, 0.025, -0.04, matGunmetal); // Ejection port & charging handle
      addBox(g, 0.035, 0.018, 0.02, 0.05, 0.025, -0.06, matDarkSteel);
      // Handguard + upper gas tube + cleaning rod
      addBox(g, 0.068, 0.074, 0.24, 0, -0.005, -0.32, matSecondary);
      addBox(g, 0.072, 0.014, 0.18, 0, 0.015, -0.32, matDarkSteel); // Heat slots
      addBox(g, 0.034, 0.034, 0.22, 0, 0.046, -0.31, matPrimary);
      addBox(g, 0.014, 0.014, 0.36, 0, -0.016, -0.5, matGunmetal); // Cleaning rod
      // Barrel + slanted muzzle brake + gas block + front/rear sights
      addBox(g, 0.032, 0.032, 0.36, 0, 0.02, -0.57, matDarkSteel);
      addBox(g, 0.038, 0.046, 0.04, 0, 0.032, -0.46, matGunmetal); // Gas block
      addBox(g, 0.044, 0.044, 0.065, 0, 0.02, -0.74, matAccent, 0.15, 0, 0);
      addBox(g, 0.016, 0.045, 0.022, 0, 0.056, -0.66, matDarkSteel);
      addBox(g, 0.024, 0.022, 0.035, 0, 0.08, -0.14, matDarkSteel);
      // Angled wood/skin stock + sling swivel + rubber buttpad
      addBox(g, 0.056, 0.088, 0.26, 0, -0.025, 0.36, matSecondary, 0.08, 0, 0);
      addBox(g, 0.06, 0.105, 0.03, 0, -0.035, 0.49, matDarkSteel);
      // Pistol grip + trigger guard
      addBox(g, 0.048, 0.15, 0.068, 0, -0.105, 0.12, matSecondary, -0.25, 0, 0);
      addBox(g, 0.018, 0.045, 0.075, 0, -0.062, 0.03, matDarkSteel);
      // Segmented banana magazine (3 angled segments)
      addBox(g, 0.044, 0.11, 0.072, 0, -0.09, -0.12, matAccent, 0.16, 0, 0);
      addBox(g, 0.044, 0.11, 0.07, 0, -0.18, -0.145, matAccent, 0.34, 0, 0);
      addBox(g, 0.048, 0.02, 0.076, 0, -0.235, -0.168, matDarkSteel, 0.36, 0, 0);
      break;
    }

    case 'm4a1': {
      // Upper/Lower Receiver + forward assist + picatinny top rail
      addBox(g, 0.074, 0.095, 0.4, 0, 0.005, 0.02, matPrimary);
      addBox(g, 0.022, 0.026, 0.05, 0.042, 0.02, 0.1, matGunmetal); // Forward assist
      addBox(g, 0.044, 0.018, 0.4, 0, 0.06, -0.04, matDarkSteel); // Picatinny top rail
      addBox(g, 0.068, 0.078, 0.28, 0, 0.008, -0.31, matSecondary); // Quad rail shroud
      // Cooling vents & side rail covers
      for (let i = 0; i < 4; i++) {
        addBox(g, 0.076, 0.016, 0.028, 0, 0.01, -0.21 - i * 0.06, matDarkSteel);
      }
      // Baffled Suppressor with collar rings
      addBox(g, 0.052, 0.052, 0.27, 0, 0.012, -0.58, matAccent);
      addBox(g, 0.058, 0.058, 0.03, 0, 0.012, -0.46, matDarkSteel);
      addBox(g, 0.056, 0.056, 0.02, 0, 0.012, -0.68, matDarkSteel);
      // Buffer tube & adjustable crane stock
      addBox(g, 0.042, 0.042, 0.2, 0, 0.015, 0.31, matDarkSteel);
      addBox(g, 0.06, 0.098, 0.16, 0, -0.01, 0.39, matSecondary);
      // Holographic optic with glowing red dot
      addBox(g, 0.046, 0.054, 0.125, 0, 0.088, 0.0, matDarkSteel);
      addBox(g, 0.034, 0.034, 0.02, 0, 0.092, -0.05, matOpticGlass);
      addBox(g, 0.008, 0.008, 0.01, 0, 0.092, -0.04, matRedDot);
      // Grip, trigger guard, STANAG mag
      addBox(g, 0.046, 0.14, 0.065, 0, -0.1, 0.11, matSecondary, -0.22, 0, 0);
      addBox(g, 0.018, 0.04, 0.07, 0, -0.058, 0.03, matDarkSteel);
      addBox(g, 0.042, 0.18, 0.068, 0, -0.135, -0.09, matPrimary, 0.1, 0, 0);
      addBox(g, 0.048, 0.022, 0.074, 0, -0.22, -0.1, matAccent, 0.1, 0, 0);
      break;
    }

    case 'aug': {
      // Bullpup chassis (magazine behind grip!)
      addBox(g, 0.082, 0.11, 0.56, 0, 0, 0.06, matPrimary);
      addBox(g, 0.07, 0.06, 0.18, 0, -0.03, 0.34, matSecondary); // Buttpad
      addBox(g, 0.034, 0.034, 0.32, 0, 0.02, -0.36, matDarkSteel); // Barrel
      addBox(g, 0.044, 0.044, 0.06, 0, 0.02, -0.53, matAccent); // Flash hider
      // Integrated ACOG scope
      addBox(g, 0.045, 0.045, 0.22, 0, 0.095, -0.02, matDarkSteel);
      addBox(g, 0.054, 0.054, 0.05, 0, 0.095, -0.12, matAccent);
      addBox(g, 0.04, 0.04, 0.02, 0, 0.095, -0.14, matOpticGlass);
      addBox(g, 0.03, 0.05, 0.08, 0, 0.062, -0.02, matDarkSteel); // Scope riser
      // Foregrip + Trigger loop + Rear translucent/accent mag
      addBox(g, 0.042, 0.13, 0.055, 0, -0.1, -0.2, matSecondary, 0.12, 0, 0);
      addBox(g, 0.048, 0.14, 0.065, 0, -0.1, 0.02, matSecondary, -0.2, 0, 0);
      addBox(g, 0.042, 0.16, 0.068, 0, -0.12, 0.21, matAccent, 0.08, 0, 0);
      break;
    }

    case 'famas': {
      addBox(g, 0.078, 0.105, 0.54, 0, -0.005, 0.06, matPrimary);
      // Iconic full-length carry handle
      addBox(g, 0.046, 0.028, 0.42, 0, 0.095, 0.01, matSecondary);
      addBox(g, 0.042, 0.055, 0.04, 0, 0.068, -0.18, matSecondary);
      addBox(g, 0.042, 0.055, 0.04, 0, 0.068, 0.2, matSecondary);
      addBox(g, 0.032, 0.032, 0.26, 0, 0.015, -0.32, matDarkSteel);
      addBox(g, 0.046, 0.13, 0.065, 0, -0.1, 0.0, matSecondary, -0.18, 0, 0);
      addBox(g, 0.042, 0.17, 0.064, 0, -0.13, 0.2, matAccent);
      addBox(g, 0.05, 0.09, 0.04, 0, -0.02, 0.34, matDarkSteel);
      break;
    }

    case 'galil': {
      addBox(g, 0.076, 0.096, 0.46, 0, 0.005, 0.02, matPrimary);
      addBox(g, 0.068, 0.076, 0.24, 0, 0.0, -0.32, matSecondary);
      addBox(g, 0.032, 0.032, 0.28, 0, 0.02, -0.54, matDarkSteel);
      // Skeleton folding stock
      addBox(g, 0.04, 0.02, 0.24, 0, 0.02, 0.36, matDarkSteel);
      addBox(g, 0.04, 0.02, 0.24, 0, -0.05, 0.36, matDarkSteel, 0.18, 0, 0);
      addBox(g, 0.044, 0.11, 0.03, 0, -0.02, 0.48, matDarkSteel);
      addBox(g, 0.048, 0.145, 0.065, 0, -0.105, 0.12, matSecondary, -0.22, 0, 0);
      addBox(g, 0.042, 0.2, 0.068, 0, -0.14, -0.12, matAccent, 0.24, 0, 0);
      break;
    }

    case 'awp': {
      // Heavy thumbhole sniper chassis + adjustable cheek rest
      addBox(g, 0.086, 0.11, 0.68, 0, -0.005, 0.04, matPrimary);
      addBox(g, 0.074, 0.085, 0.28, 0, -0.015, 0.44, matPrimary);
      addBox(g, 0.064, 0.026, 0.16, 0, 0.04, 0.42, matDarkSteel); // Cheek riser
      addBox(g, 0.078, 0.11, 0.04, 0, -0.02, 0.58, matDarkSteel); // Rubber buttpad
      // Bolt action handle + fluted heavy barrel + chunky muzzle brake
      addBox(g, 0.04, 0.018, 0.018, 0.055, 0.036, 0.08, matGunmetal);
      addBox(g, 0.024, 0.024, 0.024, 0.075, 0.036, 0.08, matAccent);
      addBox(g, 0.038, 0.038, 0.62, 0, 0.032, -0.58, matDarkSteel);
      addBox(g, 0.056, 0.048, 0.09, 0, 0.032, -0.9, matAccent);
      // Bipod legs folded forward
      addBox(g, 0.02, 0.02, 0.24, -0.045, -0.045, -0.38, matDarkSteel);
      addBox(g, 0.02, 0.02, 0.24, 0.045, -0.045, -0.38, matDarkSteel);
      // Scope rings + turrets + long optic tube + objective/ocular bells + emerald lens
      addBox(g, 0.035, 0.045, 0.03, 0, 0.07, -0.12, matDarkSteel);
      addBox(g, 0.035, 0.045, 0.03, 0, 0.07, 0.08, matDarkSteel);
      addBox(g, 0.056, 0.056, 0.34, 0, 0.11, -0.02, matAccent);
      addBox(g, 0.026, 0.024, 0.026, 0, 0.145, -0.02, matGunmetal); // Elevation turret
      addBox(g, 0.076, 0.076, 0.08, 0, 0.11, -0.2, matSecondary);
      addBox(g, 0.068, 0.068, 0.06, 0, 0.11, 0.16, matDarkSteel);
      addBox(g, 0.058, 0.058, 0.015, 0, 0.11, -0.24, matOpticGlass);
      // Grip & mag
      addBox(g, 0.05, 0.145, 0.07, 0, -0.11, 0.18, matSecondary, -0.22, 0, 0);
      addBox(g, 0.046, 0.11, 0.095, 0, -0.1, -0.06, matSecondary);
      break;
    }

    case 'scout': {
      addBox(g, 0.072, 0.088, 0.62, 0, 0, 0.02, matPrimary);
      addBox(g, 0.032, 0.032, 0.52, 0, 0.028, -0.5, matDarkSteel);
      addBox(g, 0.058, 0.085, 0.26, 0, -0.01, 0.42, matSecondary);
      // Scout forward scope
      addBox(g, 0.048, 0.048, 0.26, 0, 0.09, -0.04, matDarkSteel);
      addBox(g, 0.062, 0.062, 0.05, 0, 0.09, -0.17, matAccent);
      addBox(g, 0.046, 0.046, 0.015, 0, 0.09, -0.195, matOpticGlass);
      addBox(g, 0.046, 0.14, 0.065, 0, -0.1, 0.16, matSecondary, -0.22, 0, 0);
      addBox(g, 0.04, 0.09, 0.08, 0, -0.09, -0.06, matAccent);
      break;
    }

    case 'nova': {
      addBox(g, 0.076, 0.092, 0.38, 0, 0, 0.02, matPrimary);
      addBox(g, 0.038, 0.038, 0.5, 0, 0.026, -0.4, matDarkSteel); // Top barrel
      addBox(g, 0.032, 0.032, 0.44, 0, -0.015, -0.37, matGunmetal); // Under-barrel shell tube
      addBox(g, 0.068, 0.065, 0.2, 0, -0.018, -0.32, matSecondary); // Ribbed pump slide
      addBox(g, 0.058, 0.092, 0.3, 0, -0.045, 0.32, matSecondary, 0.22, 0, 0); // Shotgun stock
      addBox(g, 0.022, 0.024, 0.022, 0, 0.055, -0.63, matRedDot); // Bead sight
      break;
    }

    case 'mp5': {
      addBox(g, 0.068, 0.092, 0.38, 0, 0.005, 0.02, matPrimary);
      addBox(g, 0.056, 0.056, 0.24, 0, 0.012, -0.28, matAccent); // Integral SD suppressor
      addBox(g, 0.062, 0.048, 0.14, 0, -0.01, -0.16, matSecondary);
      // Collapsible stock bars + buttpad
      addBox(g, 0.016, 0.016, 0.2, -0.03, 0.02, 0.3, matDarkSteel);
      addBox(g, 0.016, 0.016, 0.2, 0.03, 0.02, 0.3, matDarkSteel);
      addBox(g, 0.06, 0.09, 0.035, 0, -0.01, 0.4, matSecondary);
      // Curved SMG magazine + grip + sight ring
      addBox(g, 0.046, 0.14, 0.062, 0, -0.1, 0.11, matSecondary, -0.2, 0, 0);
      addBox(g, 0.038, 0.18, 0.055, 0, -0.13, -0.07, matDarkSteel, 0.22, 0, 0);
      addBox(g, 0.034, 0.036, 0.04, 0, 0.065, -0.06, matDarkSteel);
      break;
    }

    case 'ump45': {
      addBox(g, 0.072, 0.105, 0.42, 0, 0, 0.0, matPrimary);
      addBox(g, 0.04, 0.04, 0.16, 0, 0.01, -0.27, matDarkSteel);
      addBox(g, 0.036, 0.022, 0.32, 0, 0.062, -0.02, matDarkSteel); // Top rail
      addBox(g, 0.048, 0.085, 0.22, 0, -0.01, 0.31, matSecondary); // Folding stock
      addBox(g, 0.048, 0.14, 0.062, 0, -0.1, 0.1, matSecondary, -0.18, 0, 0);
      addBox(g, 0.04, 0.21, 0.058, 0, -0.14, -0.09, matAccent, 0.06, 0, 0); // Straight stick mag
      break;
    }

    case 'p90': {
      // Ergonomic P90 bullpup loop frame
      addBox(g, 0.076, 0.11, 0.48, 0, 0, 0.04, matPrimary);
      addBox(g, 0.062, 0.036, 0.34, 0, 0.072, -0.03, matAccent); // Horizontal top mag
      // Brass bullets visible inside top mag!
      for (let i = 0; i < 6; i++) {
        addBox(g, 0.048, 0.018, 0.02, 0, 0.075, -0.14 + i * 0.045, matBrass);
      }
      addBox(g, 0.038, 0.038, 0.15, 0, 0.02, -0.25, matDarkSteel); // Barrel shroud
      addBox(g, 0.055, 0.125, 0.075, 0, -0.075, -0.1, matSecondary); // Front thumbhole
      addBox(g, 0.052, 0.125, 0.075, 0, -0.075, 0.08, matSecondary); // Rear grip
      addBox(g, 0.055, 0.04, 0.22, 0, -0.12, -0.01, matPrimary); // Bottom bridge
      addBox(g, 0.044, 0.048, 0.08, 0, 0.115, -0.06, matDarkSteel); // Reflex sight
      addBox(g, 0.018, 0.018, 0.01, 0, 0.118, -0.095, matRedDot);
      break;
    }

    case 'sg553': {
      addBox(g, 0.076, 0.098, 0.44, 0, 0.004, 0.02, matPrimary);
      addBox(g, 0.066, 0.078, 0.26, 0, 0.0, -0.32, matSecondary); // Ribbed forend
      addBox(g, 0.032, 0.032, 0.28, 0, 0.02, -0.56, matDarkSteel);
      addBox(g, 0.042, 0.042, 0.055, 0, 0.02, -0.71, matAccent);
      // ACOG Scope
      addBox(g, 0.046, 0.046, 0.2, 0, 0.09, -0.02, matDarkSteel);
      addBox(g, 0.054, 0.054, 0.045, 0, 0.09, -0.11, matAccent);
      addBox(g, 0.04, 0.04, 0.018, 0, 0.09, -0.132, matOpticGlass);
      // Folding stock + curved mag
      addBox(g, 0.056, 0.09, 0.25, 0, -0.01, 0.35, matSecondary);
      addBox(g, 0.048, 0.145, 0.065, 0, -0.105, 0.11, matSecondary, -0.22, 0, 0);
      addBox(g, 0.042, 0.2, 0.068, 0, -0.135, -0.1, matAccent, 0.18, 0, 0);
      break;
    }

    case 'scar20': {
      // Monolithic heavy DMR chassis
      addBox(g, 0.084, 0.108, 0.56, 0, 0.005, 0.0, matPrimary);
      addBox(g, 0.046, 0.02, 0.52, 0, 0.068, -0.02, matDarkSteel); // Full picatinny rail
      addBox(g, 0.036, 0.036, 0.44, 0, 0.024, -0.48, matDarkSteel); // Heavy barrel
      addBox(g, 0.05, 0.045, 0.075, 0, 0.024, -0.71, matAccent); // Muzzle brake
      // Precision sniper scope
      addBox(g, 0.054, 0.054, 0.32, 0, 0.11, -0.02, matDarkSteel);
      addBox(g, 0.068, 0.068, 0.07, 0, 0.11, -0.18, matAccent);
      addBox(g, 0.052, 0.052, 0.018, 0, 0.11, -0.215, matOpticGlass);
      // UGG boot stock + cheek pad + grip + 20rd mag
      addBox(g, 0.066, 0.105, 0.28, 0, -0.015, 0.41, matSecondary);
      addBox(g, 0.06, 0.03, 0.14, 0, 0.045, 0.38, matDarkSteel);
      addBox(g, 0.048, 0.145, 0.068, 0, -0.11, 0.14, matDarkSteel, -0.22, 0, 0);
      addBox(g, 0.046, 0.15, 0.082, 0, -0.11, -0.08, matAccent);
      break;
    }

    case 'm249': {
      // Heavy SAW body + ventilated barrel shroud
      addBox(g, 0.098, 0.12, 0.54, 0, 0.005, 0.0, matPrimary);
      addBox(g, 0.082, 0.086, 0.34, 0, 0.018, -0.4, matDarkSteel); // Heat shield
      addBox(g, 0.038, 0.038, 0.32, 0, 0.022, -0.64, matGunmetal); // Heavy barrel
      // Carry handle
      addBox(g, 0.03, 0.05, 0.18, 0.04, 0.088, -0.16, matDarkSteel);
      // Massive 100rd ammo box + visible brass ammo belt!
      addBox(g, 0.12, 0.14, 0.15, 0, -0.115, -0.12, matSecondary);
      for (let i = 0; i < 4; i++) {
        addBox(g, 0.036, 0.016, 0.022, 0.058, -0.015 - i * 0.022, -0.12, matBrass);
      }
      // Skeleton stock + grip + bipod
      addBox(g, 0.06, 0.095, 0.28, 0, -0.015, 0.4, matDarkSteel);
      addBox(g, 0.05, 0.14, 0.068, 0, -0.105, 0.12, matDarkSteel, -0.2, 0, 0);
      addBox(g, 0.022, 0.022, 0.24, -0.05, -0.04, -0.46, matGunmetal);
      addBox(g, 0.022, 0.022, 0.24, 0.05, -0.04, -0.46, matGunmetal);
      break;
    }

    case 'xm1014': {
      addBox(g, 0.08, 0.098, 0.42, 0, 0.004, 0.02, matPrimary);
      addBox(g, 0.04, 0.04, 0.52, 0, 0.028, -0.4, matDarkSteel); // Heavy barrel
      addBox(g, 0.034, 0.034, 0.48, 0, -0.014, -0.38, matGunmetal); // Tube mag
      addBox(g, 0.072, 0.068, 0.24, 0, -0.014, -0.32, matSecondary); // Tactical forend
      addBox(g, 0.04, 0.022, 0.22, 0, 0.064, 0.0, matDarkSteel); // Top rail
      addBox(g, 0.05, 0.14, 0.066, 0, -0.105, 0.15, matDarkSteel, -0.25, 0, 0); // Pistol grip
      addBox(g, 0.06, 0.096, 0.28, 0, -0.02, 0.36, matSecondary); // Collapsible stock
      break;
    }

    case 'mac10': {
      // Iconic boxy MAC-10 chassis
      addBox(g, 0.068, 0.088, 0.3, 0, 0.018, -0.02, matPrimary);
      addBox(g, 0.036, 0.036, 0.14, 0, 0.02, -0.22, matDarkSteel); // Threaded barrel
      addBox(g, 0.048, 0.16, 0.066, 0, -0.1, 0.02, matSecondary, -0.1, 0, 0); // Grip
      addBox(g, 0.036, 0.17, 0.048, 0, -0.2, 0.035, matAccent, -0.1, 0, 0); // Extended stick mag
      // Wire telescoping stock
      addBox(g, 0.016, 0.016, 0.18, -0.028, 0.02, 0.21, matGunmetal);
      addBox(g, 0.016, 0.016, 0.18, 0.028, 0.02, 0.21, matGunmetal);
      addBox(g, 0.064, 0.056, 0.02, 0, 0.01, 0.3, matDarkSteel);
      break;
    }

    case 'deagle': {
      addBox(g, 0.058, 0.078, 0.32, 0, 0.025, -0.05, matPrimary); // Heavy polygonal slide
      addBox(g, 0.042, 0.022, 0.26, 0, 0.068, -0.06, matAccent); // Vented top rib
      addBox(g, 0.022, 0.02, 0.02, 0, 0.038, 0.115, matGunmetal); // Spur hammer
      addBox(g, 0.048, 0.045, 0.24, 0, -0.018, -0.01, matSecondary); // Frame
      addBox(g, 0.046, 0.15, 0.076, 0, -0.105, 0.085, matDarkSteel, -0.24, 0, 0); // Rubber grip
      addBox(g, 0.052, 0.018, 0.082, 0, -0.175, 0.105, matAccent, -0.24, 0, 0); // Magwell basepad
      addBox(g, 0.02, 0.04, 0.06, 0, -0.055, 0.01, matDarkSteel); // Trigger guard
      addBox(g, 0.016, 0.025, 0.02, 0, 0.082, -0.19, matRedDot); // High-vis front sight
      addBox(g, 0.03, 0.025, 0.025, 0, 0.078, 0.09, matDarkSteel); // Rear sight
      break;
    }

    case 'r8': {
      // Heavy R8 tactical revolver with 8-shot fluted cylinder & underlug picatinny rail
      addBox(g, 0.052, 0.062, 0.26, 0, 0.032, -0.09, matPrimary); // Heavy shrouded barrel
      addBox(g, 0.034, 0.016, 0.14, 0, -0.008, -0.15, matDarkSteel); // Underlug rail
      addBox(g, 0.074, 0.074, 0.095, 0, 0.026, 0.02, matAccent); // 8-shot revolving cylinder
      addBox(g, 0.044, 0.055, 0.14, 0, 0.012, 0.075, matSecondary); // Revolver frame
      addBox(g, 0.022, 0.024, 0.024, 0, 0.055, 0.12, matGunmetal); // Hammer spur
      addBox(g, 0.046, 0.145, 0.064, 0, -0.092, 0.105, matDarkSteel, -0.32, 0, 0); // Contoured grip
      addBox(g, 0.02, 0.038, 0.055, 0, -0.045, 0.03, matDarkSteel); // Trigger guard
      addBox(g, 0.016, 0.022, 0.02, 0, 0.072, -0.2, matRedDot);
      break;
    }

    case 'vector': {
      // Iconic Super V futuristic angled Kriss Vector chassis
      addBox(g, 0.068, 0.088, 0.38, 0, 0.018, -0.01, matPrimary); // Upper receiver
      addBox(g, 0.042, 0.02, 0.36, 0, 0.068, -0.02, matDarkSteel); // Full picatinny top rail
      addBox(g, 0.064, 0.11, 0.14, 0, -0.07, -0.11, matSecondary, 0.18, 0, 0); // Angled Super V magwell!
      addBox(g, 0.04, 0.21, 0.056, 0, -0.14, -0.15, matAccent, 0.18, 0, 0); // Extended 33rd Glock stick mag
      addBox(g, 0.038, 0.038, 0.18, 0, 0.012, -0.25, matDarkSteel); // Shrouded barrel
      addBox(g, 0.048, 0.135, 0.064, 0, -0.095, 0.095, matDarkSteel, -0.24, 0, 0); // High-mounted grip
      addBox(g, 0.05, 0.085, 0.23, 0, -0.005, 0.29, matSecondary); // Folding skeletal stock
      addBox(g, 0.042, 0.046, 0.09, 0, 0.094, -0.01, matDarkSteel); // Reflex holo optic
      addBox(g, 0.016, 0.016, 0.01, 0, 0.096, -0.05, matOpticGlass);
      break;
    }

    case 'mag7': {
      // Chunky boxy CQB MAG-7 shotgun with magazine inside grip
      addBox(g, 0.084, 0.105, 0.42, 0, 0.008, -0.02, matPrimary);
      addBox(g, 0.052, 0.048, 0.22, 0, 0.025, -0.32, matDarkSteel); // Heavy short barrel
      addBox(g, 0.072, 0.068, 0.2, 0, -0.02, -0.25, matSecondary); // Chunky pump forend
      addBox(g, 0.054, 0.155, 0.082, 0, -0.105, 0.095, matAccent, -0.16, 0, 0); // Wide box-mag grip!
      addBox(g, 0.038, 0.02, 0.34, 0, 0.068, -0.02, matDarkSteel); // Top rail
      addBox(g, 0.058, 0.095, 0.22, 0, -0.012, 0.29, matDarkSteel); // Stubby stock
      break;
    }

    case 'stiletto': {
      // Sleek Italian Stiletto switchblade: slim bolsters, slim wooden/skin scales & narrow stiletto blade
      addBox(g, 0.022, 0.032, 0.155, 0, 0, 0.082, matSecondary);
      addBox(g, 0.028, 0.038, 0.026, 0, 0, 0.165, matAccent); // Pommel bolster
      addBox(g, 0.034, 0.068, 0.018, 0, 0.004, 0.002, matDarkSteel); // S-guard bolster
      addBox(g, 0.01, 0.026, 0.28, 0, 0.012, -0.145, matPrimary); // Needle-point stiletto blade
      addBox(g, 0.008, 0.018, 0.075, 0, 0.014, -0.305, matAccent, -0.15, 0, 0); // Tapered tip
      break;
    }

    case 'usp': {
      addBox(g, 0.05, 0.066, 0.26, 0, 0.022, -0.02, matPrimary); // Slide
      addBox(g, 0.046, 0.046, 0.23, 0, 0.02, -0.25, matAccent); // Suppressor
      addBox(g, 0.044, 0.04, 0.2, 0, -0.018, 0.0, matSecondary); // Lower frame
      addBox(g, 0.044, 0.14, 0.066, 0, -0.1, 0.072, matDarkSteel, -0.2, 0, 0); // Grip
      addBox(g, 0.016, 0.036, 0.055, 0, -0.052, 0.005, matDarkSteel); // Trigger guard
      addBox(g, 0.024, 0.022, 0.018, 0, 0.062, -0.12, matDarkSteel); // Front sight
      addBox(g, 0.028, 0.022, 0.02, 0, 0.062, 0.09, matDarkSteel); // Rear sight
      break;
    }

    case 'glock':
    case 'fiveseven': {
      addBox(g, 0.048, 0.065, 0.26, 0, 0.022, -0.02, matPrimary); // Slide
      addBox(g, 0.044, 0.04, 0.22, 0, -0.018, -0.01, matSecondary); // Polymer frame
      addBox(g, 0.044, 0.14, 0.068, 0, -0.1, 0.07, matDarkSteel, -0.22, 0, 0);
      addBox(g, 0.016, 0.036, 0.055, 0, -0.05, 0.0, matDarkSteel);
      addBox(g, 0.018, 0.02, 0.02, 0, 0.064, -0.12, matAccent);
      addBox(g, 0.028, 0.02, 0.02, 0, 0.064, 0.09, matAccent);
      break;
    }

    case 'knife': {
      // Detailed curved Karambit voxel silhouette
      addBox(g, 0.028, 0.042, 0.14, 0, 0, 0.08, matSecondary); // Ergonomic handle
      addBox(g, 0.034, 0.054, 0.054, 0, -0.005, 0.175, matAccent); // Pommel ring
      addBox(g, 0.038, 0.024, 0.024, 0, -0.005, 0.175, matDarkSteel); // Ring core
      addBox(g, 0.018, 0.046, 0.12, 0, 0.015, -0.04, matPrimary, 0.22, 0, 0);
      addBox(g, 0.015, 0.04, 0.11, 0, 0.048, -0.13, matPrimary, 0.48, 0, 0);
      addBox(g, 0.012, 0.028, 0.09, 0, 0.092, -0.2, matAccent, 0.78, 0, 0);
      break;
    }

    case 'butterfly': {
      // Twin handles + centered tanto blade
      addBox(g, 0.016, 0.024, 0.17, -0.016, 0.016, 0.08, matSecondary);
      addBox(g, 0.016, 0.024, 0.17, 0.016, -0.016, 0.08, matAccent);
      addBox(g, 0.012, 0.044, 0.22, 0, 0.01, -0.1, matPrimary); // Main blade
      addBox(g, 0.01, 0.032, 0.07, 0, 0.016, -0.23, matAccent, -0.35, 0, 0); // Tanto tip
      addBox(g, 0.036, 0.03, 0.024, 0, 0, -0.005, matDarkSteel); // Pivot collar
      break;
    }

    case 'm9bayonet': {
      // Ribbed tactical handle + crossguard + sawback bayonet blade
      addBox(g, 0.032, 0.042, 0.15, 0, 0, 0.08, matSecondary);
      addBox(g, 0.038, 0.046, 0.03, 0, 0, 0.165, matDarkSteel); // Pommel
      addBox(g, 0.024, 0.082, 0.024, 0, 0.015, -0.005, matDarkSteel); // Crossguard
      addBox(g, 0.014, 0.048, 0.26, 0, 0.014, -0.145, matPrimary); // Main blade
      addBox(g, 0.016, 0.014, 0.18, 0, 0.034, -0.12, matAccent); // Sawback spine
      addBox(g, 0.012, 0.032, 0.075, 0, 0.02, -0.29, matPrimary, -0.32, 0, 0); // Clip-point tip
      break;
    }

    case 'talon': {
      // Ivory-handle curved Talon knife with serrated spine & pommel ring
      addBox(g, 0.03, 0.042, 0.145, 0, 0, 0.08, matSecondary);
      addBox(g, 0.036, 0.056, 0.056, 0, -0.005, 0.178, matAccent);
      addBox(g, 0.04, 0.024, 0.024, 0, -0.005, 0.178, matDarkSteel);
      addBox(g, 0.018, 0.048, 0.13, 0, 0.016, -0.045, matPrimary, 0.2, 0, 0);
      addBox(g, 0.015, 0.042, 0.115, 0, 0.048, -0.145, matPrimary, 0.45, 0, 0);
      addBox(g, 0.012, 0.026, 0.095, 0, 0.09, -0.22, matAccent, 0.72, 0, 0);
      // Spine teeth notches
      for (let i = 0; i < 3; i++) {
        addBox(g, 0.019, 0.012, 0.018, 0, 0.042 + i * 0.014, -0.06 - i * 0.04, matDarkSteel);
      }
      break;
    }

    case 'dualies': {
      const buildSingleBeretta = (ox: number) => {
        addBox(g, 0.046, 0.062, 0.27, ox, 0.022, -0.03, matPrimary); // Open-top slide
        addBox(g, 0.028, 0.028, 0.16, ox, 0.038, -0.09, matDarkSteel); // Exposed chrome/dark barrel
        addBox(g, 0.042, 0.038, 0.21, ox, -0.018, -0.01, matSecondary); // Frame
        addBox(g, 0.042, 0.135, 0.064, ox, -0.095, 0.068, matDarkSteel, -0.22, 0, 0); // Grip
        addBox(g, 0.016, 0.036, 0.055, ox, -0.05, 0.0, matDarkSteel); // Trigger guard
        addBox(g, 0.02, 0.018, 0.018, ox, 0.062, -0.13, matAccent);
      };
      if (firstPersonTeam) {
        buildSingleBeretta(0);
        buildSingleBeretta(-0.46);
      } else {
        buildSingleBeretta(0.11);
        buildSingleBeretta(-0.11);
      }
      break;
    }

    case 'cz75': {
      addBox(g, 0.046, 0.06, 0.24, 0, 0.022, -0.02, matPrimary); // Compact slide
      addBox(g, 0.042, 0.042, 0.22, 0, -0.018, -0.01, matSecondary); // Frame
      addBox(g, 0.044, 0.14, 0.064, 0, -0.095, 0.07, matDarkSteel, -0.22, 0, 0); // Main grip
      addBox(g, 0.036, 0.12, 0.046, 0, -0.085, -0.095, matAccent, 0.14, 0, 0); // Iconic front spare-mag foregrip!
      addBox(g, 0.024, 0.018, 0.018, 0, 0.06, -0.115, matRedDot);
      break;
    }

    case 'mp7': {
      addBox(g, 0.066, 0.094, 0.36, 0, 0.008, -0.01, matPrimary); // Compact PDW receiver
      addBox(g, 0.034, 0.02, 0.32, 0, 0.064, -0.02, matDarkSteel); // Full top rail
      addBox(g, 0.034, 0.034, 0.16, 0, 0.018, -0.24, matDarkSteel); // Barrel & flash hider
      addBox(g, 0.038, 0.09, 0.042, 0, -0.075, -0.14, matSecondary, 0.12, 0, 0); // Folding front grip
      addBox(g, 0.046, 0.145, 0.064, 0, -0.095, 0.07, matSecondary, -0.18, 0, 0); // Pistol grip
      addBox(g, 0.034, 0.14, 0.046, 0, -0.18, 0.085, matAccent, -0.18, 0, 0); // Extended 30rd grip mag
      addBox(g, 0.016, 0.016, 0.18, -0.026, 0.02, 0.25, matGunmetal); // Retractable stock bars
      addBox(g, 0.016, 0.016, 0.18, 0.026, 0.02, 0.25, matGunmetal);
      addBox(g, 0.056, 0.075, 0.028, 0, 0.0, 0.34, matDarkSteel);
      break;
    }

    case 'bizon': {
      addBox(g, 0.07, 0.092, 0.42, 0, 0.008, 0.01, matPrimary); // AK-derived receiver
      addBox(g, 0.062, 0.03, 0.32, 0, 0.06, 0.01, matDarkSteel); // Dust cover
      addBox(g, 0.032, 0.032, 0.24, 0, 0.022, -0.29, matDarkSteel); // Barrel
      // Iconic thick cylindrical 64-round helical drum magazine underneath!
      addBox(g, 0.074, 0.074, 0.31, 0, -0.062, -0.18, matAccent);
      addBox(g, 0.078, 0.04, 0.04, 0, -0.062, -0.32, matDarkSteel);
      // Side-folding wire stock + grip
      addBox(g, 0.046, 0.14, 0.064, 0, -0.1, 0.11, matSecondary, -0.22, 0, 0);
      addBox(g, 0.048, 0.082, 0.24, 0, -0.01, 0.33, matDarkSteel);
      break;
    }

    case 'negev': {
      addBox(g, 0.104, 0.125, 0.56, 0, 0.005, 0.0, matPrimary); // Heavy Negev chassis
      addBox(g, 0.08, 0.082, 0.32, 0, 0.018, -0.38, matDarkSteel); // Ventilated shroud
      addBox(g, 0.036, 0.036, 0.34, 0, 0.02, -0.64, matGunmetal); // Heavy barrel
      addBox(g, 0.05, 0.044, 0.07, 0, 0.02, -0.82, matAccent); // Muzzle brake
      // Huge 150-round box magazine + brass feed belt
      addBox(g, 0.145, 0.145, 0.17, 0, -0.12, -0.1, matSecondary);
      for (let i = 0; i < 5; i++) {
        addBox(g, 0.04, 0.016, 0.022, 0.064, -0.012 - i * 0.02, -0.1, matBrass);
      }
      addBox(g, 0.062, 0.095, 0.26, 0, -0.015, 0.4, matDarkSteel); // Heavy stock
      addBox(g, 0.05, 0.14, 0.068, 0, -0.105, 0.12, matDarkSteel, -0.2, 0, 0);
      addBox(g, 0.022, 0.022, 0.26, -0.055, -0.045, -0.46, matGunmetal);
      addBox(g, 0.022, 0.022, 0.26, 0.055, -0.045, -0.46, matGunmetal);
      break;
    }

    case 'gloves': {
      // Showcase pair of 3D CS2 tactical gloves side-by-side
      const buildDisplayGlove = (ox: number, rotY: number) => {
        const hg = new THREE.Group();
        hg.position.set(ox, 0, 0);
        hg.rotation.y = rotY;
        addBox(hg, 0.14, 0.075, 0.17, 0, 0, 0.02, matPrimary); // Palm & backhand
        addBox(hg, 0.146, 0.026, 0.06, 0, 0.036, -0.02, matAccent); // Carbon knuckle shell
        addBox(hg, 0.15, 0.08, 0.055, 0, -0.005, 0.125, matAccent); // Wrist strap & cuff
        addBox(hg, 0.135, 0.065, 0.07, 0, -0.005, 0.175, matSecondary); // Extended gauntlet cuff
        // 4 articulated voxel fingers + thumb
        for (let f = -1.5; f <= 1.5; f += 1) {
          addBox(hg, 0.026, 0.032, 0.095, f * 0.034, -0.004, -0.105, matSecondary, 0.22, 0, 0);
        }
        const thumbSign = ox < 0 ? 1 : -1;
        addBox(hg, 0.034, 0.038, 0.088, thumbSign * 0.078, 0.005, -0.04, matSecondary, 0.15, thumbSign * -0.35, 0);
        g.add(hg);
      };
      buildDisplayGlove(-0.14, 0.15);
      buildDisplayGlove(0.14, -0.15);
      break;
    }

    case 'he': {
      addBox(g, 0.11, 0.13, 0.11, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.6 }));
      addBox(g, 0.12, 0.028, 0.12, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
      addBox(g, 0.045, 0.05, 0.045, 0, 0.085, 0, matDarkSteel);
      addBox(g, 0.018, 0.08, 0.026, 0.04, 0.05, 0, matGunmetal, 0, 0, -0.25); // Spoon
      break;
    }

    case 'smoke': {
      addBox(g, 0.095, 0.17, 0.095, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 }));
      addBox(g, 0.102, 0.035, 0.102, 0, 0.025, 0, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }));
      addBox(g, 0.045, 0.04, 0.045, 0, 0.1, 0, matDarkSteel);
      addBox(g, 0.018, 0.08, 0.024, 0.04, 0.06, 0, matGunmetal, 0, 0, -0.2);
      break;
    }

    case 'flash': {
      addBox(g, 0.09, 0.16, 0.09, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 }));
      addBox(g, 0.096, 0.032, 0.096, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
      addBox(g, 0.096, 0.02, 0.096, 0, -0.03, 0, matDarkSteel);
      addBox(g, 0.042, 0.04, 0.042, 0, 0.095, 0, matDarkSteel);
      break;
    }
  }

  if (firstPersonTeam) {
    attachFirstPersonHands(g, firstPersonTeam, weaponId, gloveSkinId);
  }

  return g;
}

export interface PlayerAvatarRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArmGroup: THREE.Group;
  leftArm: THREE.Mesh;
  weaponMount: THREE.Group;
  currentWeaponId?: WeaponId;
  currentSkinId?: string;
}

/**
 * Detailed 18-part Block-Strike tactical operator rigged at bottom-center (y = 0).
 */
export function buildPlayerRig(team: Team): PlayerAvatarRig {
  const root = new THREE.Group();

  const bodyColor = team === 'CT' ? 0x1e3a8a : 0x7c2d12;
  const vestColor = team === 'CT' ? 0x1e293b : 0x451a03;
  const pouchColor = team === 'CT' ? 0x334155 : 0x292524;
  const accentColor = team === 'CT' ? 0x38bdf8 : 0xf59e0b;
  const skinColor = 0xd9a87e;

  const matBody = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.72, metalness: 0.12 });
  const matVest = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.5, metalness: 0.3 });
  const matPouch = new THREE.MeshStandardMaterial({ color: pouchColor, roughness: 0.65, metalness: 0.2 });
  const matAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.45,
    emissive: accentColor,
    emissiveIntensity: 0.25,
  });
  const matSkin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75 });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

  const legGeo = new THREE.BoxGeometry(0.25, 0.7, 0.26);
  legGeo.translate(0, -0.35, 0);
  const leftLeg = new THREE.Mesh(legGeo, matBody);
  leftLeg.position.set(-0.15, 0.7, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, matBody);
  rightLeg.position.set(0.15, 0.7, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Knee pads + heavy tread boots + thigh holster
  const kneeGeo = new THREE.BoxGeometry(0.27, 0.14, 0.08);
  const kneeL = new THREE.Mesh(kneeGeo, matVest);
  kneeL.position.set(0, -0.34, -0.12);
  leftLeg.add(kneeL);
  const kneeR = new THREE.Mesh(kneeGeo, matVest);
  kneeR.position.set(0, -0.34, -0.12);
  rightLeg.add(kneeR);

  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.16), matPouch);
  holster.position.set(0.14, -0.18, 0);
  rightLeg.add(holster);

  const bootGeo = new THREE.BoxGeometry(0.27, 0.17, 0.33);
  const bootL = new THREE.Mesh(bootGeo, matBoot);
  bootL.position.set(0, -0.62, -0.02);
  leftLeg.add(bootL);
  const bootR = new THREE.Mesh(bootGeo, matBoot);
  bootR.position.set(0, -0.62, -0.02);
  rightLeg.add(bootR);

  // Torso + tactical belt + plate carrier + front mag pouches + shoulder pauldrons
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), matBody);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;
  root.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.36), matBoot);
  belt.position.set(0, 0.74, 0);
  root.add(belt);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.38), matVest);
  vest.position.set(0, 1.09, 0);
  vest.castShadow = true;
  root.add(vest);

  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), matPouch);
    pouch.position.set(i * 0.18, 0.96, -0.21);
    root.add(pouch);
  }

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.09, 0.4), matAccent);
  stripe.position.set(0, 1.24, 0);
  root.add(stripe);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.4, 0);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), matSkin);
  head.position.set(0, 0.22, 0);
  head.castShadow = true;
  headGroup.add(head);

  // Balaclava/Mask + Tactical Helmet + NVG/Goggles
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.44), matPouch);
  mask.position.set(0, 0.12, 0);
  headGroup.add(mask);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.23, 0.48), matVest);
  helmet.position.set(0, 0.36, 0);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.07), matAccent);
  visor.position.set(0, 0.25, -0.22);
  headGroup.add(visor);

  if (team === 'CT') {
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.09), matBoot);
    nvgMount.position.set(0, 0.42, -0.26);
    headGroup.add(nvgMount);
  }

  const armGeo = new THREE.BoxGeometry(0.2, 0.56, 0.2);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, matBody);
  leftArm.position.set(-0.4, 1.32, -0.1);
  leftArm.rotation.x = 0.7;
  leftArm.castShadow = true;
  const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.21), matBoot);
  leftGlove.position.set(0, -0.48, 0);
  leftArm.add(leftGlove);
  root.add(leftArm);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.38, 1.3, 0);
  root.add(rightArmGroup);

  const rightArm = new THREE.Mesh(armGeo, matBody);
  rightArm.rotation.x = 1.25;
  rightArm.castShadow = true;
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.21), matBoot);
  rightGlove.position.set(0, -0.48, 0);
  rightArm.add(rightGlove);
  rightArmGroup.add(rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.08, -0.05, -0.42);
  rightArmGroup.add(weaponMount);

  return {
    root,
    headGroup,
    leftLeg,
    rightLeg,
    rightArmGroup,
    leftArm,
    weaponMount,
  };
}

export function buildC4BombMesh(): { group: THREE.Group; led: THREE.Mesh } {
  const group = new THREE.Group();
  addBox(group, 0.36, 0.13, 0.26, 0, 0.065, 0, new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55 }));
  addBox(group, 0.38, 0.03, 0.05, 0, 0.065, -0.06, matDarkSteel);
  addBox(group, 0.38, 0.03, 0.05, 0, 0.065, 0.06, matDarkSteel);
  addBox(group, 0.14, 0.03, 0.14, -0.07, 0.14, 0, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
  addBox(group, 0.1, 0.025, 0.06, 0.08, 0.14, -0.04, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.045, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  led.position.set(0.08, 0.16, 0.05);
  group.add(led);
  return { group, led };
}

export function buildThrownGrenadeMesh(kind: 'he' | 'smoke' | 'flash'): THREE.Group {
  const g = new THREE.Group();
  const bodyCol = kind === 'smoke' ? 0x475569 : kind === 'flash' ? 0x94a3b8 : 0x3f6212;
  const bandCol = kind === 'smoke' ? 0x38bdf8 : kind === 'flash' ? 0xfacc15 : 0xef4444;
  addBox(g, 0.18, 0.24, 0.18, 0, 0, 0, new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.45, metalness: 0.4 }));
  addBox(
    g,
    0.2,
    0.06,
    0.2,
    0,
    0.03,
    0,
    new THREE.MeshStandardMaterial({ color: bandCol, emissive: bandCol, emissiveIntensity: 0.45 })
  );
  addBox(g, 0.08, 0.07, 0.08, 0, 0.14, 0, matDarkSteel);
  return g;
}
