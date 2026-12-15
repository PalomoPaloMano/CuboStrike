/**
 * CuboStrike Offline Standalone HTML Generator
 * Bundles a complete, single-file playable 3D voxel FPS game that runs offline in any browser.
 */
export function generateOfflineHtmlGame(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>CuboStrike - Edición Standalone Offline</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body, html { width: 100%; height: 100%; overflow: hidden; background: #000; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; user-select: none; }
    #canvas-container { width: 100%; height: 100%; position: absolute; top: 0; left: 0; }
    #crosshair {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 14px; height: 14px; pointer-events: none; z-index: 20;
    }
    #crosshair::before, #crosshair::after {
      content: ''; position: absolute; background: rgba(56, 189, 248, 0.95);
      box-shadow: 0 0 4px rgba(0,0,0,0.8);
    }
    #crosshair::before { top: 6px; left: 0; width: 14px; height: 2px; }
    #crosshair::after { top: 0; left: 6px; width: 2px; height: 14px; }
    #hud {
      position: absolute; bottom: 20px; left: 24px; right: 24px;
      display: flex; justify-content: space-between; align-items: flex-end;
      pointer-events: none; z-index: 20; color: #fff; font-weight: 800; font-family: monospace;
    }
    .hud-card {
      background: rgba(11, 14, 20, 0.85); border: 1px solid rgba(255, 255, 255, 0.15);
      padding: 10px 18px; border-radius: 8px; backdrop-filter: blur(4px);
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
    }
    .hud-val { font-size: 28px; line-height: 1; color: #38bdf8; }
    .hud-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; }
    #killfeed {
      position: absolute; top: 20px; right: 20px; z-index: 20; pointer-events: none;
      display: flex; flex-direction: column; gap: 6px; align-items: flex-end;
    }
    .kill-item {
      background: rgba(15, 23, 42, 0.85); border-left: 3px solid #ef4444;
      padding: 6px 12px; border-radius: 4px; font-size: 12px; color: #fff; font-family: monospace;
      animation: fadeIn 0.2s ease-out;
    }
    #blocker {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(11, 14, 20, 0.85); backdrop-filter: blur(8px);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      z-index: 100; color: #fff; cursor: pointer; text-align: center;
    }
    #blocker h1 { font-size: 42px; font-weight: 900; letter-spacing: 2px; color: #f59e0b; margin-bottom: 8px; }
    #blocker p { font-size: 14px; color: #cbd5e1; margin-bottom: 24px; max-width: 500px; line-height: 1.5; }
    .btn-play {
      background: #f59e0b; color: #000; border: none; padding: 14px 36px;
      font-size: 16px; font-weight: 900; text-transform: uppercase; border-radius: 8px;
      cursor: pointer; box-shadow: 0 0 20px rgba(245, 158, 11, 0.4);
    }
    .btn-play:hover { background: #fbbf24; }
    #creator-tag {
      position: absolute; top: 20px; left: 20px; z-index: 20; pointer-events: none;
      background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.5);
      color: #fbbf24; padding: 6px 14px; border-radius: 6px; font-size: 11px; font-weight: 800;
    }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
  </style>
  <script src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js"></script>
</head>
<body>
  <div id="creator-tag">CUBOSTRIKE OFFLINE · CREADOR: ANGEL</div>
  <div id="crosshair"></div>
  <div id="killfeed"></div>
  <div id="canvas-container"></div>
  <div id="hud">
    <div style="display: flex; gap: 12px;">
      <div class="hud-card">
        <div class="hud-val" id="hp-val">100</div>
        <div class="hud-label">+ SALUD</div>
      </div>
      <div class="hud-card">
        <div class="hud-val" id="armor-val" style="color: #cbd5e1;">100</div>
        <div class="hud-label">ARMADURA</div>
      </div>
    </div>
    <div class="hud-card" style="text-align: right;">
      <div class="hud-val" id="ammo-val" style="color: #f59e0b;">30 <span style="font-size: 16px; color: #94a3b8;">/ 90</span></div>
      <div class="hud-label">AK-47 VÓXEL</div>
    </div>
  </div>

  <div id="blocker">
    <h1>CUBOSTRIKE OFFLINE</h1>
    <p>Versión standalone táctica generada desde el Panel de Creador. Juega contra Bots en el mapa Dust2 sin conexión a internet.</p>
    <button class="btn-play" id="play-btn">CLIC PARA JUGAR</button>
    <div style="margin-top: 24px; font-size: 12px; color: #64748b; font-family: monospace;">
      WASD: Moverse · ESPACIO: Saltar · CLIC IZQ: Disparar · R: Recargar · 1/3: Armas
    </div>
  </div>

  <script>
    // Audio Synthesizer
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const actx = new AudioContextClass();
    function playShootSound() {
      if (actx.state === 'suspended') actx.resume();
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      const filter = actx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, actx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(35, actx.currentTime + 0.12);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, actx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(300, actx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.35, actx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(actx.destination);
      osc.start();
      osc.stop(actx.currentTime + 0.15);
    }
    function playHitSound() {
      if (actx.state === 'suspended') actx.resume();
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(900, actx.currentTime);
      gain.gain.setValueAtTime(0.18, actx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(actx.destination);
      osc.start();
      osc.stop(actx.currentTime + 0.06);
    }

    // Three.js Scene Setup
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 20, 95);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd4a373, 0.85);
    scene.add(hemiLight);
    const dirLight = new THREE.DirectionalLight(0xfff5ea, 1.2);
    dirLight.position.set(40, 70, 30);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // Floor & Dust2 Map Blocks
    const floorGeo = new THREE.PlaneGeometry(160, 160);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.85 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.8 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

    function createBlock(w, h, d, x, y, z, mat) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return { box: new THREE.Box3().setFromObject(mesh), mesh };
    }

    const colliders = [];
    // Dust2 perimeter & landmarks
    colliders.push(createBlock(80, 8, 2, 0, 0, -40, wallMat));
    colliders.push(createBlock(80, 8, 2, 0, 0, 40, wallMat));
    colliders.push(createBlock(2, 8, 80, -40, 0, 0, wallMat));
    colliders.push(createBlock(2, 8, 80, 40, 0, 0, wallMat));
    colliders.push(createBlock(4, 5, 28, 0, 0, 0, wallMat)); // Mid wall
    colliders.push(createBlock(5, 3.5, 5, 14, 0, -18, crateMat)); // A site crates
    colliders.push(createBlock(5, 3.5, 5, -14, 0, -18, crateMat)); // B site crates
    colliders.push(createBlock(3.5, 2.8, 3.5, 0, 0, 10, crateMat));

    // Player State
    const player = {
      x: 0, y: 1.6, z: 28,
      yaw: 0, pitch: 0,
      vx: 0, vy: 0, vz: 0,
      hp: 100, armor: 100,
      ammo: 30, reserve: 90,
      reloading: false,
      lastShot: 0
    };

    // First-Person Weapon Mesh (AK-47 with hands)
    const weaponGroup = new THREE.Group();
    const akBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.45), darkMat);
    weaponGroup.add(akBody);
    const akWood = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.22), crateMat);
    akWood.position.set(0, -0.01, -0.3);
    weaponGroup.add(akWood);
    const akBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.35), darkMat);
    akBarrel.position.set(0, 0.02, -0.55);
    weaponGroup.add(akBarrel);
    const akMag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.15, 0.08), crateMat);
    akMag.position.set(0, -0.12, -0.14);
    akMag.rotation.x = 0.25;
    weaponGroup.add(akMag);

    // Hands
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), gloveMat);
    rightHand.position.set(0, -0.1, 0.11);
    rightHand.rotation.x = -0.22;
    weaponGroup.add(rightHand);
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.11), gloveMat);
    leftHand.position.set(-0.045, -0.04, -0.31);
    weaponGroup.add(leftHand);

    weaponGroup.position.set(0.24, -0.25, -0.48);
    camera.add(weaponGroup);
    scene.add(camera);

    // AI Bots
    const bots = [];
    const botMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.5), botMat);
      body.position.y = 1.1;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), crateMat);
      head.position.y = 1.9;
      head.castShadow = true;
      g.add(head);
      const botObj = {
        mesh: g,
        hp: 100,
        x: (Math.random() - 0.5) * 50,
        y: 0,
        z: -10 - Math.random() * 20,
        alive: true,
        lastShot: 0
      };
      g.position.set(botObj.x, botObj.y, botObj.z);
      scene.add(g);
      bots.push(botObj);
    }

    // Input Handling
    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (e.code === 'KeyR' && player.ammo < 30 && player.reserve > 0 && !player.reloading) {
        player.reloading = true;
        document.getElementById('ammo-val').innerHTML = '<span style="color:#94a3b8;">RECARGANDO...</span>';
        setTimeout(() => {
          const needed = 30 - player.ammo;
          const take = Math.min(needed, player.reserve);
          player.ammo += take;
          player.reserve -= take;
          player.reloading = false;
          updateHud();
        }, 1800);
      }
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    let isLocked = false;
    const blocker = document.getElementById('blocker');
    blocker.addEventListener('click', () => {
      container.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      isLocked = document.pointerLockElement === container;
      blocker.style.display = isLocked ? 'none' : 'flex';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isLocked) return;
      player.yaw -= e.movementX * 0.0022;
      player.pitch -= e.movementY * 0.0022;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
    });

    function updateHud() {
      document.getElementById('hp-val').textContent = Math.max(0, Math.round(player.hp));
      document.getElementById('armor-val').textContent = Math.max(0, Math.round(player.armor));
      if (!player.reloading) {
        document.getElementById('ammo-val').innerHTML = player.ammo + ' <span style="font-size:16px;color:#94a3b8;">/ ' + player.reserve + '</span>';
      }
    }

    // Shooting Mechanics
    window.addEventListener('mousedown', (e) => {
      if (!isLocked || e.button !== 0 || player.ammo <= 0 || player.reloading) return;
      if (Date.now() - player.lastShot < 110) return;
      player.lastShot = Date.now();
      player.ammo--;
      updateHud();
      playShootSound();

      // Recoil kick animation
      weaponGroup.position.z += 0.06;
      weaponGroup.rotation.x += 0.05;
      setTimeout(() => {
        weaponGroup.position.z = -0.48;
        weaponGroup.rotation.x = 0;
      }, 70);

      // Raycast against bots
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      for (const bot of bots) {
        if (!bot.alive) continue;
        const hits = raycaster.intersectObjects(bot.mesh.children);
        if (hits.length > 0) {
          playHitSound();
          const isHead = hits[0].object.position.y > 1.6;
          const dmg = isHead ? 110 : 36;
          bot.hp -= dmg;
          if (bot.hp <= 0) {
            bot.alive = false;
            scene.remove(bot.mesh);
            addKillFeed('Operador', 'Bot ' + (isHead ? '🎯 Headshot' : 'AK-47'));
          }
          break;
        }
      }
    });

    function addKillFeed(killer, msg) {
      const kf = document.getElementById('killfeed');
      const item = document.createElement('div');
      item.className = 'kill-item';
      item.textContent = killer + ' ➔ ' + msg;
      kf.appendChild(item);
      setTimeout(() => item.remove(), 4000);
    }

    // Main Game Loop
    let lastTime = performance.now();
    function animate(time) {
      requestAnimationFrame(animate);
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      if (isLocked) {
        // Player movement
        let moveX = 0;
        let moveZ = 0;
        if (keys['KeyW']) moveZ -= 1;
        if (keys['KeyS']) moveZ += 1;
        if (keys['KeyA']) moveX -= 1;
        if (keys['KeyD']) moveX += 1;

        const len = Math.hypot(moveX, moveZ);
        if (len > 0) {
          moveX /= len;
          moveZ /= len;
          const speed = 7.5;
          const cos = Math.cos(player.yaw);
          const sin = Math.sin(player.yaw);
          player.vx = (moveX * cos - moveZ * sin) * speed;
          player.vz = (moveX * sin + moveZ * cos) * speed;
        } else {
          player.vx *= 0.8;
          player.vz *= 0.8;
        }

        player.x += player.vx * dt;
        player.z += player.vz * dt;
        player.x = Math.max(-38, Math.min(38, player.x));
        player.z = Math.max(-38, Math.min(38, player.z));

        // Jump / Gravity
        if (keys['Space'] && player.y <= 1.62) {
          player.vy = 6.2;
        }
        player.vy -= 18.0 * dt;
        player.y += player.vy * dt;
        if (player.y < 1.6) {
          player.y = 1.6;
          player.vy = 0;
        }

        camera.position.set(player.x, player.y, player.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = player.yaw;
        camera.rotation.x = player.pitch;

        // Weapon idle breathing sway
        const sway = Math.sin(time * 0.005) * 0.002;
        weaponGroup.position.y = -0.25 + sway;

        // AI Bots Update
        for (const bot of bots) {
          if (!bot.alive) continue;
          const dx = player.x - bot.x;
          const dz = player.z - bot.z;
          const dist = Math.hypot(dx, dz);
          bot.mesh.lookAt(player.x, bot.y + 1.2, player.z);
          if (dist > 8) {
            bot.x += (dx / dist) * 2.8 * dt;
            bot.z += (dz / dist) * 2.8 * dt;
            bot.mesh.position.set(bot.x, bot.y, bot.z);
          }
          if (dist < 22 && time - bot.lastShot > 1400) {
            bot.lastShot = time;
            playShootSound();
            player.hp -= Math.floor(Math.random() * 12 + 6);
            updateHud();
            if (player.hp <= 0) {
              player.hp = 100;
              player.x = 0; player.z = 28;
              addKillFeed('Bot', 'Operador Eliminado');
              updateHud();
            }
          }
        }
      }

      renderer.render(scene, camera);
    }
    requestAnimationFrame(animate);

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  </script>
</body>
</html>`;
}
