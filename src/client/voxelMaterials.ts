import * as THREE from 'three';
import type { VoxelBlock, WeaponSkin } from '../shared/gameData';

const blockMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const skinMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();

function createPixelTexture(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  return tex;
}

export function getBlockMaterial(type: VoxelBlock['material'], anisotropy = 4): THREE.MeshStandardMaterial {
  if (blockMaterialCache.has(type)) {
    return blockMaterialCache.get(type)!;
  }

  let tex: THREE.CanvasTexture;
  let roughness = 0.85;
  let metalness = 0.05;

  switch (type) {
    case 'sandstone':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#D4B483';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            const offset = (y / 16) % 2 === 0 ? 0 : 16;
            for (let x = -16; x < s; x += 32) {
              ctx.fillStyle = (x + y) % 3 === 0 ? '#C7A26D' : '#DFC092';
              ctx.fillRect(x + offset + 1, y + 1, 30, 14);
              ctx.fillStyle = '#AD8958';
              ctx.fillRect(x + offset, y, 32, 1);
            }
          }
          // Pixel noise grain
          for (let i = 0; i < 180; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)';
            ctx.fillRect((i * 17) % s, (i * 29) % s, 2, 2);
          }
        },
        1,
        anisotropy
      );
      roughness = 0.9;
      break;

    case 'crate':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#9C6B3B';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#6E4620';
          ctx.lineWidth = 6;
          ctx.strokeRect(3, 3, s - 6, s - 6);
          ctx.beginPath();
          ctx.moveTo(6, 6);
          ctx.lineTo(s - 6, s - 6);
          ctx.stroke();
          ctx.fillStyle = '#85582C';
          for (let y = 10; y < s - 10; y += 8) {
            ctx.fillRect(8, y, s - 16, 2);
          }
        },
        1,
        anisotropy
      );
      roughness = 0.82;
      break;

    case 'metal_blue':
    case 'metal_orange':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          const base = type === 'metal_blue' ? '#1D4ED8' : '#EA580C';
          const dark = type === 'metal_blue' ? '#1E3A8A' : '#9A3412';
          const light = type === 'metal_blue' ? '#3B82F6' : '#FB923C';
          ctx.fillStyle = base;
          ctx.fillRect(0, 0, s, s);
          for (let x = 0; x < s; x += 8) {
            ctx.fillStyle = dark;
            ctx.fillRect(x, 0, 2, s);
            ctx.fillStyle = light;
            ctx.fillRect(x + 2, 0, 2, s);
          }
          ctx.strokeStyle = dark;
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        1,
        anisotropy
      );
      roughness = 0.42;
      metalness = 0.68;
      break;

    case 'hazard':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#18181B';
          for (let i = -s; i < s * 2; i += 16) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + 8, 0);
            ctx.lineTo(i - 24, s);
            ctx.lineTo(i - 32, s);
            ctx.closePath();
            ctx.fill();
          }
        },
        1,
        anisotropy
      );
      roughness = 0.55;
      metalness = 0.25;
      break;

    case 'silo':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#475569';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#334155';
          ctx.fillRect(0, 0, s, 8);
          ctx.fillRect(0, s - 8, s, 8);
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(0, 28, s, 6);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(8, 28, 8, 6);
          ctx.fillRect(24, 28, 8, 6);
          ctx.fillRect(40, 28, 8, 6);
          ctx.fillRect(56, 28, 8, 6);
        },
        1,
        anisotropy
      );
      roughness = 0.45;
      metalness = 0.65;
      break;

    case 'brick':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#7F3F32';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            const off = (y / 16) % 2 === 0 ? 0 : 16;
            for (let x = -16; x < s; x += 32) {
              ctx.fillStyle = (x + y) % 5 === 0 ? '#6D3429' : '#8C483A';
              ctx.fillRect(x + off + 1, y + 1, 30, 14);
            }
          }
        },
        1,
        anisotropy
      );
      roughness = 0.88;
      break;

    case 'floor_sand':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#C9A875';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 240; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#BE9B64' : '#D6B787';
            ctx.fillRect((i * 19) % s, (i * 37) % s, 4, 4);
          }
        },
        18,
        anisotropy
      );
      roughness = 0.94;
      break;

    case 'floor_concrete':
    case 'concrete':
    default:
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = type === 'floor_concrete' ? '#334155' : '#475569';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#1E293B';
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, s - 2, s - 2);
          for (let i = 0; i < 120; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
            ctx.fillRect((i * 13) % s, (i * 23) % s, 3, 3);
          }
        },
        type === 'floor_concrete' ? 16 : 1,
        anisotropy
      );
      roughness = 0.8;
      metalness = 0.1;
      break;
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness,
  });
  blockMaterialCache.set(type, mat);
  return mat;
}

export function getSkinMaterial(skin: WeaponSkin, slotType: 'primary' | 'secondary' | 'accent'): THREE.MeshPhysicalMaterial {
  const key = `${skin.id}_${slotType}`;
  if (skinMaterialCache.has(key)) {
    return skinMaterialCache.get(key)!;
  }

  const baseHex =
    slotType === 'primary' ? skin.primaryColor : slotType === 'secondary' ? skin.secondaryColor : skin.accentColor;

  let map: THREE.CanvasTexture | undefined;

  if (slotType === 'primary' && skin.pattern !== 'solid') {
    map = createPixelTexture(64, (ctx, s) => {
      ctx.fillStyle = skin.primaryColor;
      ctx.fillRect(0, 0, s, s);

      if (skin.pattern === 'stripe') {
        ctx.fillStyle = skin.secondaryColor;
        for (let i = -s; i < s * 2; i += 16) {
          ctx.fillRect(i, 0, 8, s);
        }
        ctx.fillStyle = skin.accentColor;
        ctx.fillRect(0, s / 2 - 4, s, 8);
      } else if (skin.pattern === 'hazard') {
        ctx.fillStyle = skin.secondaryColor;
        for (let i = -s; i < s * 2; i += 16) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 8, 0);
          ctx.lineTo(i - 24, s);
          ctx.lineTo(i - 32, s);
          ctx.closePath();
          ctx.fill();
        }
      } else if (skin.pattern === 'neon') {
        ctx.strokeStyle = skin.secondaryColor;
        ctx.lineWidth = 3;
        for (let y = 8; y < s; y += 16) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s / 2, y + 6);
          ctx.lineTo(s, y);
          ctx.stroke();
        }
        ctx.fillStyle = skin.accentColor;
        ctx.fillRect(10, 10, 10, 4);
        ctx.fillRect(38, 42, 14, 4);
      } else if (skin.pattern === 'carbon') {
        for (let y = 0; y < s; y += 4) {
          for (let x = 0; x < s; x += 4) {
            ctx.fillStyle = (x + y) % 8 === 0 ? skin.secondaryColor : skin.primaryColor;
            ctx.fillRect(x, y, 4, 4);
          }
        }
        ctx.fillStyle = skin.accentColor;
        ctx.fillRect(0, s * 0.45, s, 6);
      } else if (skin.pattern === 'fade') {
        const grad = ctx.createLinearGradient(0, 0, s, s);
        grad.addColorStop(0, skin.primaryColor);
        grad.addColorStop(0.5, skin.secondaryColor);
        grad.addColorStop(1, skin.accentColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
      } else if (skin.pattern === 'gold') {
        const grad = ctx.createLinearGradient(0, 0, s, s);
        grad.addColorStop(0, skin.primaryColor);
        grad.addColorStop(0.5, skin.accentColor);
        grad.addColorStop(1, skin.primaryColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
      } else if (skin.pattern === 'camo') {
        const colors = [skin.primaryColor, skin.secondaryColor, skin.accentColor];
        for (let i = 0; i < 24; i++) {
          ctx.fillStyle = colors[i % 3];
          ctx.fillRect((i * 17) % s, (i * 23) % s, 14, 10);
        }
      }
    });
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : baseHex,
    map: map ?? null,
    metalness: slotType === 'accent' ? Math.min(0.95, skin.metalness + 0.1) : skin.metalness,
    roughness: skin.roughness,
    clearcoat: skin.pattern === 'fade' || skin.pattern === 'gold' || skin.pattern === 'neon' ? 0.85 : 0.25,
    clearcoatRoughness: 0.15,
    emissive: skin.emissive && slotType !== 'secondary' ? new THREE.Color(skin.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: skin.emissive ? 0.65 : 0,
  });

  skinMaterialCache.set(key, mat);
  return mat;
}

export function createSiteDecalTexture(label: 'A' | 'B'): THREE.CanvasTexture {
  return createPixelTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = label === 'A' ? 'rgba(245, 158, 11, 0.85)' : 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, s - 16, s - 16);
    ctx.fillStyle = label === 'A' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(56, 189, 248, 0.2)';
    ctx.fillRect(8, 8, s - 16, s - 16);
    ctx.fillStyle = label === 'A' ? '#F59E0B' : '#38BDF8';
    ctx.font = 'bold 72px Chakra Petch, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, s / 2, s / 2 + 4);
  });
}
