import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { WeaponId } from '../shared/gameData';
import { buildWeaponMesh } from '../client/voxelModels';

interface WeaponPreview3DProps {
  weaponId: WeaponId;
  skinId?: string;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export function WeaponPreview3D({ weaponId, skinId }: WeaponPreview3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const weaponGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 280;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 50);
    camera.position.set(0.68, 0.28, 0.88);
    camera.lookAt(0, 0, 0);

    const key = new THREE.DirectionalLight(0xfff3d6, 2.2);
    key.position.set(2, 3, 2);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.3);
    rim.position.set(-2, 1, -2);
    scene.add(rim);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.8));

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
    );
    pedestal.position.y = -0.26;
    scene.add(pedestal);

    const holder = new THREE.Group();
    scene.add(holder);
    weaponGroupRef.current = holder;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let userYaw = 0.55;
    let userPitch = 0.06;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      userYaw += (e.clientX - lastX) * 0.012;
      userPitch = Math.max(-0.7, Math.min(0.7, userPitch + (e.clientY - lastY) * 0.009));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = clock.getDelta();
      if (!dragging) {
        userYaw += dt * 0.55;
      }
      holder.rotation.y = userYaw;
      holder.rotation.x = userPitch;
      holder.position.y = Math.sin(clock.elapsedTime * 1.8) * 0.015;
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', handleResize);
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const holder = weaponGroupRef.current;
    if (!holder) return;
    while (holder.children.length > 0) {
      holder.remove(holder.children[0]);
    }
    const mesh = buildWeaponMesh(weaponId, skinId);
    const scale =
      weaponId === 'awp' || weaponId === 'scout' || weaponId === 'scar20' || weaponId === 'm249' || weaponId === 'negev'
        ? 0.85
        : weaponId === 'knife' || weaponId === 'butterfly' || weaponId === 'm9bayonet' || weaponId === 'talon'
        ? 1.75
        : weaponId === 'gloves'
        ? 1.35
        : weaponId === 'deagle' ||
          weaponId === 'usp' ||
          weaponId === 'glock' ||
          weaponId === 'dualies' ||
          weaponId === 'cz75' ||
          weaponId === 'fiveseven' ||
          weaponId === 'mac10' ||
          weaponId === 'mp7'
        ? 1.48
        : 1.12;
    mesh.scale.setScalar(scale);
    holder.add(mesh);
  }, [weaponId, skinId]);

  return <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />;
}
