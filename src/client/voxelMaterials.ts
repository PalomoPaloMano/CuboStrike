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

    case 'terracotta':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#C98A5B';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            const off = (y / 16) % 2 === 0 ? 0 : 16;
            for (let x = -16; x < s; x += 32) {
              ctx.fillStyle = (x + y) % 4 === 0 ? '#B77647' : '#D59B6D';
              ctx.fillRect(x + off + 1, y + 1, 30, 14);
            }
          }
          ctx.fillStyle = '#9A5B32';
          ctx.fillRect(0, 0, s, 4);
          ctx.fillRect(0, s - 4, s, 4);
        },
        1,
        anisotropy
      );
      roughness = 0.88;
      break;

    case 'cobble':
    case 'floor_cobble':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#52525B';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            const off = (y / 16) % 2 === 0 ? 0 : 8;
            for (let x = -8; x < s; x += 16) {
              ctx.fillStyle = (x + y) % 3 === 0 ? '#64748B' : '#71717A';
              ctx.fillRect(x + off + 1, y + 1, 14, 14);
              ctx.fillStyle = '#3F3F46';
              ctx.fillRect(x + off, y, 16, 1);
            }
          }
        },
        type === 'floor_cobble' ? 18 : 1,
        anisotropy
      );
      roughness = 0.88;
      break;

    case 'ice':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          const grad = ctx.createLinearGradient(0, 0, s, s);
          grad.addColorStop(0, '#7DD3FC');
          grad.addColorStop(1, '#38BDF8');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 2;
          ctx.strokeRect(2, 2, s - 4, s - 4);
          ctx.beginPath();
          ctx.moveTo(8, 52);
          ctx.lineTo(28, 30);
          ctx.lineTo(50, 12);
          ctx.stroke();
        },
        1,
        anisotropy
      );
      roughness = 0.16;
      metalness = 0.18;
      break;

    case 'snow':
    case 'floor_snow':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#F1F5F9';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 160; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#E2E8F0' : '#FFFFFF';
            ctx.fillRect((i * 19) % s, (i * 29) % s, 4, 4);
          }
        },
        type === 'floor_snow' ? 16 : 1,
        anisotropy
      );
      roughness = 0.92;
      break;

    case 'wood_dark':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#5C3A21';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 8) {
            ctx.fillStyle = y % 16 === 0 ? '#4A2E19' : '#6B4427';
            ctx.fillRect(0, y, s, 6);
          }
          ctx.strokeStyle = '#382110';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        1,
        anisotropy
      );
      roughness = 0.8;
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

    case 'moss_stone':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#4B5563';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            const off = (y / 16) % 2 === 0 ? 0 : 16;
            for (let x = -16; x < s; x += 32) {
              ctx.fillStyle = (x + y) % 3 === 0 ? '#6B7280' : '#52525B';
              ctx.fillRect(x + off + 1, y + 1, 30, 14);
            }
          }
          ctx.fillStyle = '#3F6212';
          for (let i = 0; i < 42; i++) {
            ctx.fillRect((i * 19) % s, (i * 23) % s, 6, 4);
          }
          ctx.fillStyle = '#4D7C0F';
          ctx.fillRect(0, 0, s, 6);
        },
        1,
        anisotropy
      );
      roughness = 0.92;
      break;

    case 'grass_turf':
    case 'floor_grass':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#3F6212';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 220; i++) {
            ctx.fillStyle = i % 3 === 0 ? '#4D7C0F' : i % 2 === 0 ? '#65A30D' : '#365314';
            ctx.fillRect((i * 17) % s, (i * 31) % s, 4, 4);
          }
        },
        type === 'floor_grass' ? 18 : 1,
        anisotropy
      );
      roughness = 0.94;
      break;

    case 'steel_yellow':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#EAB308';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#CA8A04';
          ctx.fillRect(0, 0, s, 8);
          ctx.fillRect(0, s - 8, s, 8);
          ctx.strokeStyle = '#713F12';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        1,
        anisotropy
      );
      roughness = 0.42;
      metalness = 0.68;
      break;

    case 'marble':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, s - 2, s - 2);
          ctx.strokeStyle = 'rgba(100,116,139,0.35)';
          ctx.beginPath();
          ctx.moveTo(4, 14);
          ctx.lineTo(28, 30);
          ctx.lineTo(58, 20);
          ctx.moveTo(10, 52);
          ctx.lineTo(42, 42);
          ctx.stroke();
        },
        1,
        anisotropy
      );
      roughness = 0.28;
      metalness = 0.14;
      break;

    case 'ramp_metal':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#334155';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#475569';
          for (let y = 0; y < s; y += 8) {
            ctx.fillRect(0, y, s, 3);
          }
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(0, 0, 6, s);
          ctx.fillRect(s - 6, 0, 6, s);
        },
        1,
        anisotropy
      );
      roughness = 0.48;
      metalness = 0.72;
      break;

    case 'glass_wall':
      tex = createPixelTexture(
        64,
        (ctx, s) => {
          ctx.fillStyle = '#BAE6FD';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
          ctx.beginPath();
          ctx.moveTo(10, 50);
          ctx.lineTo(28, 18);
          ctx.moveTo(22, 54);
          ctx.lineTo(42, 20);
          ctx.stroke();
        },
        1,
        anisotropy
      );
      roughness = 0.08;
      metalness = 0.22;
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
    transparent: type === 'glass_wall',
    opacity: type === 'glass_wall' ? 0.36 : 1,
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

  if (slotType === 'primary') {
    if (skin.pattern === 'solid') {
      map = createPixelTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = skin.primaryColor;
          ctx.fillRect(0, 0, s, s);
          // Subtle brushed metal / machined receiver micro-grain & panel seams
          for (let y = 0; y < s; y += 4) {
            ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
            ctx.fillRect(0, y, s, 2);
          }
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 2;
          ctx.strokeRect(4, 4, s - 8, s - 8);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          for (const rx of [12, s - 12]) {
            for (const ry of [12, s - 12]) {
              ctx.fillRect(rx - 2, ry - 2, 4, 4);
            }
          }
        },
        1,
        8
      );
    } else {
      map = createPixelTexture(
        256,
        (ctx, s) => {
          ctx.fillStyle = skin.primaryColor;
          ctx.fillRect(0, 0, s, s);

          if (skin.pattern === 'asiimov') {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#F97316';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(s * 0.64, 0);
            ctx.lineTo(s * 0.24, s);
            ctx.lineTo(0, s);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(s * 0.78, s * 0.62);
            ctx.lineTo(s, s * 0.42);
            ctx.lineTo(s, s);
            ctx.lineTo(s * 0.56, s);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, s * 0.44, s, 16);
            ctx.fillRect(s * 0.65, 0, 12, s);
            ctx.fillStyle = '#64748B';
            ctx.fillRect(s * 0.76, s * 0.16, 44, 14);
          } else if (skin.pattern === 'vulcan') {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, s * 0.34, s, s * 0.32);
            ctx.fillStyle = '#0284C7';
            for (let i = -s; i < s * 2; i += 44) {
              ctx.beginPath();
              ctx.moveTo(i, 0);
              ctx.lineTo(i + 20, 0);
              ctx.lineTo(i - 36, s);
              ctx.lineTo(i - 56, s);
              ctx.closePath();
              ctx.fill();
            }
            ctx.fillStyle = '#38BDF8';
            ctx.fillRect(0, s * 0.48, s, 10);
          } else if (skin.pattern === 'dragon_lore') {
            const grad = ctx.createLinearGradient(0, 0, s, 0);
            grad.addColorStop(0, '#92400E');
            grad.addColorStop(0.5, '#F59E0B');
            grad.addColorStop(1, '#B45309');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#365314';
            ctx.fillRect(0, 0, s, 26);
            ctx.fillRect(0, s - 26, s, 26);
            ctx.fillStyle = '#DC2626';
            for (let i = 20; i < s - 20; i += 42) {
              ctx.beginPath();
              ctx.moveTo(i, s * 0.5);
              ctx.lineTo(i + 20, s * 0.25);
              ctx.lineTo(i + 38, s * 0.5);
              ctx.lineTo(i + 20, s * 0.75);
              ctx.closePath();
              ctx.fill();
            }
            ctx.fillStyle = '#FEF08A';
            ctx.fillRect(14, 8, s - 28, 6);
            ctx.fillRect(14, s - 14, s - 28, 6);
          } else if (skin.pattern === 'case_hardened') {
            ctx.fillStyle = '#94A3B8';
            ctx.fillRect(0, 0, s, s);
            const blobs = [
              { x: 44, y: 52, r: 68, c: '#2563EB' },
              { x: 168, y: 80, r: 74, c: '#1D4ED8' },
              { x: 100, y: 174, r: 62, c: '#3B82F6' },
              { x: 204, y: 196, r: 48, c: '#F59E0B' },
              { x: 36, y: 188, r: 46, c: '#A855F7' },
              { x: 128, y: 36, r: 44, c: '#FBBF24' },
            ];
            for (const b of blobs) {
              ctx.fillStyle = b.c;
              ctx.beginPath();
              ctx.arc(b.x, b.y, b.r * 0.6, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (skin.pattern === 'crimson_web') {
            ctx.fillStyle = '#991B1B';
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 4;
            for (let a = 0; a < 10; a++) {
              const ang = (a / 10) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(s * 0.5, s * 0.5);
              ctx.lineTo(s * 0.5 + Math.cos(ang) * s, s * 0.5 + Math.sin(ang) * s);
              ctx.stroke();
            }
            for (const r of [32, 64, 96, 124]) {
              ctx.beginPath();
              ctx.arc(s * 0.5, s * 0.5, r, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else if (skin.pattern === 'tiger_tooth') {
            const grad = ctx.createLinearGradient(0, 0, s, s);
            grad.addColorStop(0, '#F59E0B');
            grad.addColorStop(0.5, '#FDE047');
            grad.addColorStop(1, '#D97706');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#78350F';
            for (let i = -s; i < s * 2; i += 32) {
              ctx.beginPath();
              ctx.moveTo(i, 0);
              ctx.lineTo(i + 12, 0);
              ctx.lineTo(i - 48, s);
              ctx.lineTo(i - 60, s);
              ctx.closePath();
              ctx.fill();
            }
          } else if (skin.pattern === 'printstream') {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, s * 0.56, s, s * 0.44);
            ctx.fillStyle = '#F472B6';
            ctx.fillRect(24, 34, 36, 10);
            ctx.fillStyle = '#38BDF8';
            ctx.fillRect(136, 52, 48, 10);
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(36, 82);
            ctx.lineTo(68, 114);
            ctx.moveTo(68, 82);
            ctx.lineTo(36, 114);
            ctx.stroke();
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 4;
            ctx.strokeRect(160, 170, 56, 36);
          } else if (skin.pattern === 'blaze') {
            ctx.fillStyle = '#111827';
            ctx.fillRect(0, 0, s, s);
            const grad = ctx.createLinearGradient(0, 0, s, 0);
            grad.addColorStop(0, '#111827');
            grad.addColorStop(0.45, '#DC2626');
            grad.addColorStop(0.75, '#F97316');
            grad.addColorStop(1, '#FDE047');
            ctx.fillStyle = grad;
            ctx.fillRect(s * 0.35, 0, s * 0.65, s);
          } else if (skin.pattern === 'howl') {
            ctx.fillStyle = '#7F1D1D';
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#F97316';
            for (let i = 0; i < s; i += 44) {
              ctx.beginPath();
              ctx.moveTo(0, i);
              ctx.lineTo(s * 0.72, i + 18);
              ctx.lineTo(s * 0.32, i + 40);
              ctx.closePath();
              ctx.fill();
            }
            ctx.fillStyle = '#FDE047';
            ctx.fillRect(s * 0.6, s * 0.25, 28, 18);
          } else if (skin.pattern === 'cyrex') {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, s * 0.5, s, s * 0.5);
            ctx.fillStyle = '#DC2626';
            ctx.beginPath();
            ctx.moveTo(0, s * 0.42);
            ctx.lineTo(s, s * 0.16);
            ctx.lineTo(s, s * 0.32);
            ctx.lineTo(0, s * 0.58);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#EF4444';
            ctx.fillRect(28, 32, 44, 10);
          } else if (skin.pattern === 'lore') {
            const grad = ctx.createLinearGradient(0, 0, s, 0);
            grad.addColorStop(0, '#B45309');
            grad.addColorStop(0.5, '#FACC15');
            grad.addColorStop(1, '#D97706');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = '#78350F';
            ctx.lineWidth = 6;
            for (let i = 16; i < s; i += 40) {
              ctx.strokeRect(i, 22, 28, s - 44);
            }
            ctx.fillStyle = '#365314';
            ctx.fillRect(0, 0, s, 18);
            ctx.fillRect(0, s - 18, s, 18);
          } else if (skin.pattern === 'marble_fade') {
            const grad = ctx.createLinearGradient(0, 0, s, s);
            grad.addColorStop(0, '#EF4444');
            grad.addColorStop(0.35, '#FACC15');
            grad.addColorStop(0.68, '#2563EB');
            grad.addColorStop(1, '#DC2626');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
          } else if (skin.pattern === 'cyber_hex') {
            ctx.fillStyle = skin.primaryColor;
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = skin.secondaryColor;
            ctx.lineWidth = 3;
            const step = 36;
            for (let y = 0; y < s + step; y += step) {
              for (let x = 0; x < s + step; x += step) {
                const ox = (Math.round(y / step) % 2) * (step / 2);
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                  const ang = (k / 6) * Math.PI * 2;
                  const px = x + ox + Math.cos(ang) * 14;
                  const py = y + Math.sin(ang) * 14;
                  if (k === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.stroke();
              }
            }
            ctx.fillStyle = skin.accentColor;
            ctx.fillRect(0, s * 0.48, s, 8);
          } else if (skin.pattern === 'emerald_circuit') {
            ctx.fillStyle = skin.primaryColor;
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = skin.secondaryColor;
            ctx.lineWidth = 4;
            for (let i = 20; i < s; i += 36) {
              ctx.beginPath();
              ctx.moveTo(0, i);
              ctx.lineTo(s * 0.45, i);
              ctx.lineTo(s * 0.65, i + 18);
              ctx.lineTo(s, i + 18);
              ctx.stroke();
              ctx.fillStyle = skin.accentColor;
              ctx.beginPath();
              ctx.arc(s * 0.45, i, 5, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (skin.pattern === 'fade_holo') {
            const grad = ctx.createLinearGradient(0, 0, s, s);
            grad.addColorStop(0, '#9333EA');
            grad.addColorStop(0.28, '#EC4899');
            grad.addColorStop(0.56, '#F59E0B');
            grad.addColorStop(0.82, '#22D3EE');
            grad.addColorStop(1, '#3B82F6');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            for (let i = -s; i < s * 2; i += 28) {
              ctx.fillRect(i, 0, 6, s);
            }
          } else if (skin.pattern === 'cobalt_gem') {
            const grad = ctx.createRadialGradient(s * 0.4, s * 0.4, 12, s * 0.5, s * 0.5, s * 0.8);
            grad.addColorStop(0, '#60A5FA');
            grad.addColorStop(0.45, '#1D4ED8');
            grad.addColorStop(1, '#0F172A');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
            ctx.lineWidth = 3;
            for (let i = 0; i < 12; i++) {
              ctx.beginPath();
              ctx.moveTo((i * 47) % s, (i * 19) % s);
              ctx.lineTo(((i + 3) * 61) % s, ((i + 5) * 43) % s);
              ctx.stroke();
            }
          } else if (skin.pattern === 'stripe') {
            ctx.fillStyle = skin.secondaryColor;
            for (let i = -s; i < s * 2; i += 44) {
              ctx.fillRect(i, 0, 20, s);
            }
            ctx.fillStyle = skin.accentColor;
            ctx.fillRect(0, s / 2 - 10, s, 20);
          } else if (skin.pattern === 'hazard') {
            ctx.fillStyle = skin.secondaryColor;
            for (let i = -s; i < s * 2; i += 44) {
              ctx.beginPath();
              ctx.moveTo(i, 0);
              ctx.lineTo(i + 20, 0);
              ctx.lineTo(i - 56, s);
              ctx.lineTo(i - 76, s);
              ctx.closePath();
              ctx.fill();
            }
          } else if (skin.pattern === 'neon') {
            ctx.strokeStyle = skin.secondaryColor;
            ctx.lineWidth = 6;
            for (let y = 20; y < s; y += 38) {
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(s / 2, y + 16);
              ctx.lineTo(s, y);
              ctx.stroke();
            }
            ctx.fillStyle = skin.accentColor;
            ctx.fillRect(28, 28, 36, 10);
            ctx.fillRect(140, 160, 48, 10);
          } else if (skin.pattern === 'carbon') {
            for (let y = 0; y < s; y += 10) {
              for (let x = 0; x < s; x += 10) {
                ctx.fillStyle = (x + y) % 20 === 0 ? skin.secondaryColor : skin.primaryColor;
                ctx.fillRect(x, y, 10, 10);
              }
            }
            ctx.fillStyle = skin.accentColor;
            ctx.fillRect(0, s * 0.44, s, 16);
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
            ctx.strokeStyle = 'rgba(120,53,15,0.35)';
            ctx.lineWidth = 4;
            ctx.strokeRect(12, 12, s - 24, s - 24);
          } else if (skin.pattern === 'vip_imperial') {
            const grad = ctx.createLinearGradient(0, 0, s, s);
            grad.addColorStop(0, '#0D061A');
            grad.addColorStop(0.5, '#1E1038');
            grad.addColorStop(1, '#0B0514');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 4;
            for (let y = 0; y < s; y += 32) {
              for (let x = 0; x < s; x += 32) {
                ctx.beginPath();
                ctx.moveTo(x + 16, y + 4);
                ctx.lineTo(x + 28, y + 16);
                ctx.lineTo(x + 16, y + 28);
                ctx.lineTo(x + 4, y + 16);
                ctx.closePath();
                ctx.stroke();
              }
            }
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(0, s * 0.45, s, 10);
            ctx.fillStyle = '#E879F9';
            ctx.fillRect(0, s * 0.45 + 12, s, 4);
            ctx.fillRect(0, s * 0.45 - 6, s, 4);
          } else if (skin.pattern === 'camo') {
            const colors = [skin.primaryColor, skin.secondaryColor, skin.accentColor];
            for (let i = 0; i < 42; i++) {
              ctx.fillStyle = colors[i % 3];
              ctx.fillRect((i * 53) % s, (i * 71) % s, 44, 28);
            }
          }

          // Subtle receiver bevel highlight + edge seam for sharper metallic silhouette
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 3;
          ctx.strokeRect(3, 3, s - 6, s - 6);
        },
        1,
        8
      );
    }
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : baseHex,
    map: map ?? null,
    metalness: slotType === 'accent' ? Math.min(0.95, skin.metalness + 0.1) : skin.metalness,
    roughness: skin.roughness,
    clearcoat:
      skin.pattern === 'fade' ||
      skin.pattern === 'fade_holo' ||
      skin.pattern === 'cobalt_gem' ||
      skin.pattern === 'cyber_hex' ||
      skin.pattern === 'emerald_circuit' ||
      skin.pattern === 'vip_imperial' ||
      skin.pattern === 'gold' ||
      skin.pattern === 'neon' ||
      skin.pattern === 'printstream' ||
      skin.pattern === 'tiger_tooth' ||
      skin.pattern === 'marble_fade' ||
      skin.pattern === 'lore' ||
      skin.pattern === 'cyrex'
        ? 0.94
        : 0.35,
    clearcoatRoughness: 0.12,
    emissive: skin.emissive && slotType !== 'secondary' ? new THREE.Color(skin.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: skin.emissive ? 0.58 : 0,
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
