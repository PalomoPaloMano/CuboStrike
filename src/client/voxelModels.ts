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
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function findSkin(weaponId: WeaponId, skinId?: string): WeaponSkin {
  return (
    SKINS.find((s) => s.id === skinId && s.weaponId === weaponId) ??
    SKINS.find((s) => s.weaponId === weaponId) ??
    SKINS[0]
  );
}

/**
 * Composite 5–10 part voxel weapon model facing -Z (barrel forward).
 */
export function buildWeaponMesh(weaponId: WeaponId, skinId?: string): THREE.Group {
  const skin = findSkin(weaponId, skinId);
  const matPrimary = getSkinMaterial(skin, 'primary');
  const matSecondary = getSkinMaterial(skin, 'secondary');
  const matAccent = getSkinMaterial(skin, 'accent');

  const g = new THREE.Group();

  switch (weaponId) {
    case 'ak47': {
      addBox(g, 0.08, 0.11, 0.56, 0, 0, 0, matPrimary); // Receiver
      addBox(g, 0.045, 0.045, 0.42, 0, 0.02, -0.45, matAccent); // Barrel
      addBox(g, 0.07, 0.08, 0.24, 0, -0.01, -0.22, matSecondary); // Handguard
      addBox(g, 0.06, 0.09, 0.28, 0, -0.02, 0.38, matSecondary); // Stock
      addBox(g, 0.055, 0.16, 0.075, 0, -0.12, 0.08, matSecondary); // Grip
      const mag = addBox(g, 0.05, 0.24, 0.08, 0, -0.17, -0.1, matAccent); // Curved Mag
      mag.rotation.x = 0.24;
      addBox(g, 0.02, 0.04, 0.03, 0, 0.07, -0.58, matAccent); // Front sight
      break;
    }

    case 'm4a1': {
      addBox(g, 0.08, 0.1, 0.52, 0, 0, 0, matPrimary); // Upper/Lower
      addBox(g, 0.065, 0.08, 0.28, 0, 0.005, -0.32, matSecondary); // Rail shroud
      addBox(g, 0.055, 0.055, 0.26, 0, 0.01, -0.56, matAccent); // Suppressor
      addBox(g, 0.06, 0.085, 0.26, 0, -0.01, 0.36, matSecondary); // Stock
      addBox(g, 0.05, 0.15, 0.07, 0, -0.11, 0.1, matSecondary); // Grip
      addBox(g, 0.045, 0.2, 0.07, 0, -0.15, -0.09, matPrimary); // Mag
      addBox(g, 0.04, 0.05, 0.14, 0, 0.075, -0.02, matAccent); // Holo optic
      break;
    }

    case 'awp': {
      addBox(g, 0.085, 0.11, 0.72, 0, 0, 0.02, matPrimary); // Chassis
      addBox(g, 0.04, 0.04, 0.56, 0, 0.03, -0.56, matAccent); // Long fluted barrel
      addBox(g, 0.07, 0.11, 0.3, 0, -0.02, 0.48, matPrimary); // Heavy stock
      addBox(g, 0.055, 0.14, 0.07, 0, -0.11, 0.14, matSecondary); // Grip
      addBox(g, 0.045, 0.12, 0.09, 0, -0.11, -0.06, matSecondary); // Mag
      addBox(g, 0.06, 0.06, 0.32, 0, 0.1, -0.04, matAccent); // Scope tube
      addBox(g, 0.075, 0.075, 0.06, 0, 0.1, -0.2, matSecondary); // Scope objective
      break;
    }

    case 'mp5': {
      addBox(g, 0.07, 0.095, 0.42, 0, 0, 0, matPrimary);
      addBox(g, 0.055, 0.055, 0.22, 0, 0.01, -0.3, matAccent); // Integrated suppressor
      addBox(g, 0.05, 0.14, 0.065, 0, -0.1, 0.12, matSecondary);
      const mag = addBox(g, 0.04, 0.2, 0.06, 0, -0.14, -0.07, matAccent);
      mag.rotation.x = 0.2;
      addBox(g, 0.055, 0.07, 0.18, 0, 0, 0.28, matSecondary);
      break;
    }

    case 'p90': {
      addBox(g, 0.08, 0.12, 0.5, 0, 0, 0.04, matPrimary); // Bullpup body
      addBox(g, 0.06, 0.035, 0.36, 0, 0.075, -0.04, matAccent); // Top P90 magazine
      addBox(g, 0.04, 0.04, 0.14, 0, 0.02, -0.26, matSecondary); // Barrel tip
      addBox(g, 0.055, 0.13, 0.08, 0, -0.08, -0.1, matSecondary); // Foregrip loop
      addBox(g, 0.05, 0.05, 0.1, 0, 0.11, -0.06, matSecondary); // Red dot
      break;
    }

    case 'deagle': {
      addBox(g, 0.06, 0.08, 0.32, 0, 0.02, -0.06, matPrimary); // Heavy slide
      addBox(g, 0.05, 0.05, 0.24, 0, -0.02, -0.02, matSecondary); // Frame
      const grip = addBox(g, 0.048, 0.15, 0.075, 0, -0.1, 0.08, matSecondary);
      grip.rotation.x = -0.22;
      addBox(g, 0.02, 0.025, 0.02, 0, 0.07, -0.2, matAccent); // Front sight
      break;
    }

    case 'usp': {
      addBox(g, 0.052, 0.07, 0.26, 0, 0.02, -0.02, matPrimary); // Slide
      addBox(g, 0.046, 0.046, 0.22, 0, 0.02, -0.24, matAccent); // Suppressor
      addBox(g, 0.045, 0.04, 0.2, 0, -0.02, 0.0, matSecondary); // Frame
      const grip = addBox(g, 0.044, 0.14, 0.068, 0, -0.1, 0.07, matSecondary);
      grip.rotation.x = -0.2;
      break;
    }

    case 'glock': {
      addBox(g, 0.05, 0.068, 0.25, 0, 0.02, -0.02, matPrimary);
      addBox(g, 0.046, 0.042, 0.22, 0, -0.02, -0.01, matSecondary);
      const grip = addBox(g, 0.045, 0.14, 0.07, 0, -0.1, 0.07, matSecondary);
      grip.rotation.x = -0.22;
      addBox(g, 0.018, 0.02, 0.02, 0, 0.065, -0.12, matAccent);
      break;
    }

    case 'knife': {
      // Karambit voxel silhouette
      addBox(g, 0.032, 0.045, 0.15, 0, 0, 0.08, matSecondary); // Handle
      addBox(g, 0.03, 0.05, 0.05, 0, -0.01, 0.17, matAccent); // Finger ring block
      const blade1 = addBox(g, 0.018, 0.048, 0.14, 0, 0.02, -0.06, matPrimary);
      blade1.rotation.x = 0.25;
      const blade2 = addBox(g, 0.014, 0.038, 0.11, 0, 0.06, -0.16, matPrimary);
      blade2.rotation.x = 0.55;
      break;
    }

    case 'he': {
      addBox(g, 0.12, 0.14, 0.12, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.6 }));
      addBox(g, 0.13, 0.03, 0.13, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
      addBox(g, 0.05, 0.05, 0.05, 0, 0.09, 0, new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.8 }));
      break;
    }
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
 * 8-part composite voxel tactical operator rigged at bottom-center (y = 0).
 */
export function buildPlayerRig(team: Team): PlayerAvatarRig {
  const root = new THREE.Group();

  const bodyColor = team === 'CT' ? 0x1e3a8a : 0x7c2d12;
  const vestColor = team === 'CT' ? 0x334155 : 0x451a03;
  const accentColor = team === 'CT' ? 0x38bdf8 : 0xf59e0b;
  const skinColor = 0xd9a87e;

  const matBody = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.72, metalness: 0.1 });
  const matVest = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.55, metalness: 0.25 });
  const matAccent = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4, metalness: 0.35, emissive: accentColor, emissiveIntensity: 0.15 });
  const matSkin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75 });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });

  // Legs (pivoted at hip y = 0.7)
  const legGeo = new THREE.BoxGeometry(0.26, 0.7, 0.26);
  legGeo.translate(0, -0.35, 0);
  const leftLeg = new THREE.Mesh(legGeo, matBody);
  leftLeg.position.set(-0.15, 0.7, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, matBody);
  rightLeg.position.set(0.15, 0.7, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Boots
  const bootGeo = new THREE.BoxGeometry(0.28, 0.16, 0.32);
  const bootL = new THREE.Mesh(bootGeo, matBoot);
  bootL.position.set(0, -0.62, -0.02);
  leftLeg.add(bootL);
  const bootR = new THREE.Mesh(bootGeo, matBoot);
  bootR.position.set(0, -0.62, -0.02);
  rightLeg.add(bootR);

  // Torso + Tactical Vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.32), matBody);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;
  root.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.38), matVest);
  vest.position.set(0, 1.08, 0);
  vest.castShadow = true;
  root.add(vest);

  // Team shoulder/chest stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.4), matAccent);
  stripe.position.set(0, 1.2, 0);
  root.add(stripe);

  // Head + Helmet + Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.4, 0);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), matSkin);
  head.position.set(0, 0.22, 0);
  head.castShadow = true;
  headGroup.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.22, 0.47), matVest);
  helmet.position.set(0, 0.36, 0);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.06), matAccent);
  visor.position.set(0, 0.24, -0.22);
  headGroup.add(visor);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.56, 0.2);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, matBody);
  leftArm.position.set(-0.4, 1.32, -0.1);
  leftArm.rotation.x = 0.7;
  leftArm.castShadow = true;
  root.add(leftArm);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.38, 1.3, 0);
  root.add(rightArmGroup);

  const rightArm = new THREE.Mesh(armGeo, matBody);
  rightArm.rotation.x = 1.25;
  rightArm.castShadow = true;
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
