import {
  ALL_MAP_IDS,
  CHARACTERS,
  MAPS,
  RANKS,
  SKINS,
  WEAPONS,
  getRankForMmr,
} from '../shared/gameData';
import type { PlayerProfile } from './firebaseService';

function safeJsonEmbed(data: unknown): string {
  return JSON.stringify(data).replace(/<\/script/gi, '<\\/script');
}

/**
 * CuboStrike Complete Standalone HTML Generator
 * Bundles the current game (all 10 redesigned maps, weapons & skins, characters,
 * 5-round Defusal with C4 + TDM, smart bots, radar, buy menu, PC & mobile controls)
 * into a single self-contained playable HTML file.
 */
export function generateOfflineHtmlGame(profile?: PlayerProfile): string {
  const rank = getRankForMmr(profile?.mmr ?? 0);
  const embeddedConfig = {
    playerName: profile?.username || 'Operador',
    clanTag: profile?.clanTag || '',
    numericUid: profile?.numericUid || (profile?.role === 'creator' ? 1 : 2),
    isCreator: profile?.role === 'creator',
    mmr: profile?.mmr ?? 0,
    rankName: rank.name,
    rankColor: rank.color,
    selectedCharacter: profile?.selectedCharacter || 'recruit',
    equippedSkins: profile?.equippedSkins || {},
    allMapIds: ALL_MAP_IDS,
    maps: MAPS,
    weapons: WEAPONS,
    skins: SKINS,
    characters: CHARACTERS,
    ranks: RANKS,
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>CuboStrike — Edición Completa Standalone</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #0B0E14; color: #F3F4F6; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; -webkit-user-select: none; }
    #canvas-container { position: fixed; inset: 0; width: 100%; height: 100%; }
    button, select { font-family: inherit; }

    /* Crosshair & Scope */
    #crosshair { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 18px; height: 18px; pointer-events: none; z-index: 15; }
    #crosshair .ch-h, #crosshair .ch-v { position: absolute; background: rgba(56, 189, 248, 0.95); box-shadow: 0 0 4px rgba(0,0,0,0.85); }
    #crosshair .ch-h { top: 8px; left: 0; width: 18px; height: 2px; }
    #crosshair .ch-v { left: 8px; top: 0; width: 2px; height: 18px; }
    #hitmarker { display: none; position: fixed; top: 50%; left: 50%; width: 20px; height: 20px; transform: translate(-50%, -50%) rotate(45deg); border: 2px solid #fff; pointer-events: none; z-index: 16; }
    #scope-overlay { display: none; position: fixed; inset: 0; z-index: 14; background: rgba(0,0,0,0.88); pointer-events: none; align-items: center; justify-content: center; }
    #scope-circle { width: 70vh; height: 70vh; border-radius: 50%; border: 4px solid #000; position: relative; background: transparent; box-shadow: 0 0 0 100vmax rgba(0,0,0,0.96); }
    #scope-circle::before { content: ''; position: absolute; inset: 50% 0 auto 0; height: 1.5px; background: #000; }
    #scope-circle::after { content: ''; position: absolute; inset: 0 auto 0 50%; width: 1.5px; background: #000; }
    #damage-flash { display: none; position: fixed; inset: 0; z-index: 18; pointer-events: none; border: 14px solid rgba(220, 38, 38, 0.45); background: rgba(220, 38, 38, 0.14); }

    /* HUD */
    #hud-top-left { position: fixed; top: 12px; left: 12px; z-index: 20; pointer-events: none; }
    .radar-wrap { background: rgba(11, 14, 20, 0.88); border: 1px solid rgba(255,255,255,0.16); border-radius: 8px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,0.5); }
    #radar-canvas { display: block; }
    .radar-bar { padding: 4px 8px; font-size: 11px; font-family: monospace; color: #cbd5e1; border-top: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; gap: 8px; }

    #hud-top-center { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 20; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .score-pill { display: flex; align-items: center; background: rgba(18, 23, 33, 0.92); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,0.45); }
    .score-ct { padding: 5px 14px; background: rgba(56, 189, 248, 0.18); border-right: 1px solid rgba(255,255,255,0.1); text-align: center; }
    .score-t { padding: 5px 14px; background: rgba(245, 158, 11, 0.18); border-left: 1px solid rgba(255,255,255,0.1); text-align: center; }
    .score-mid { padding: 5px 16px; text-align: center; min-width: 92px; }
    .score-num { font-size: 19px; font-weight: 800; font-family: monospace; line-height: 1.1; }
    .score-lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #94a3b8; }
    #round-banner { display: none; padding: 7px 16px; border-radius: 6px; background: rgba(11,14,20,0.95); border: 1px solid rgba(245,158,11,0.65); color: #fcd34d; font-size: 12px; font-weight: 800; letter-spacing: 0.5px; }
    #objective-hint { display: none; padding: 5px 12px; border-radius: 6px; background: #f59e0b; color: #000; font-size: 11px; font-weight: 800; }

    #hud-top-right { position: fixed; top: 12px; right: 12px; z-index: 25; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
    .top-btns { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .hud-btn { background: rgba(18, 23, 33, 0.92); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.16); border-radius: 6px; padding: 6px 10px; font-size: 11px; font-weight: 700; cursor: pointer; }
    .hud-btn:hover { border-color: #f59e0b; color: #fbbf24; }
    #killfeed { display: flex; flex-direction: column; gap: 4px; align-items: flex-end; pointer-events: none; }
    .kill-item { background: rgba(11,14,20,0.88); border: 1px solid rgba(255,255,255,0.12); padding: 4px 10px; border-radius: 5px; font-size: 11px; font-family: monospace; }

    #hud-bottom-left { position: fixed; bottom: 14px; left: 14px; z-index: 20; pointer-events: none; display: flex; align-items: center; gap: 12px; background: rgba(16, 21, 32, 0.94); border: 1px solid rgba(255,255,255,0.16); padding: 8px 14px; border-radius: 8px; }
    .stat-box { display: flex; flex-direction: column; }
    .stat-lbl { font-size: 9px; color: #94a3b8; font-weight: 700; letter-spacing: 0.7px; }
    .stat-val { font-size: 20px; font-weight: 800; font-family: monospace; line-height: 1.1; }
    .divider { width: 1px; height: 26px; background: rgba(255,255,255,0.12); }

    #hud-bottom-right { position: fixed; bottom: 14px; right: 14px; z-index: 20; pointer-events: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    #weapon-slots { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
    .w-slot { padding: 4px 8px; border-radius: 5px; font-size: 10px; font-weight: 700; background: rgba(16,21,32,0.9); border: 1px solid rgba(255,255,255,0.12); color: #cbd5e1; }
    .w-slot.active { background: #f59e0b; color: #000; border-color: #fbbf24; }
    #ammo-box { background: rgba(16, 21, 32, 0.94); border: 1px solid rgba(255,255,255,0.16); padding: 8px 14px; border-radius: 8px; display: flex; align-items: baseline; gap: 8px; }

    /* Modals */
    .overlay { position: fixed; inset: 0; z-index: 80; background: rgba(8, 11, 17, 0.86); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 16px; }
    .panel { width: 100%; max-width: 720px; max-height: 92vh; overflow-y: auto; background: #121721; border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 14px; padding: 22px; box-shadow: 0 24px 64px rgba(0,0,0,0.65); }
    .badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; border: 1px solid rgba(245,158,11,0.6); background: rgba(245,158,11,0.18); color: #fcd34d; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 14px 0; }
    .field label { display: block; font-size: 11px; color: #94a3b8; margin-bottom: 4px; font-weight: 600; }
    .field select { width: 100%; padding: 8px 10px; border-radius: 8px; background: #0B0E14; border: 1px solid rgba(255,255,255,0.14); color: #fff; font-size: 12px; font-weight: 600; }
    .btn-primary { background: linear-gradient(90deg, #f59e0b, #fbbf24); color: #000; border: none; padding: 11px 24px; border-radius: 8px; font-size: 13px; font-weight: 900; text-transform: uppercase; cursor: pointer; }
    .btn-secondary { background: #1e293b; color: #fff; border: 1px solid rgba(255,255,255,0.14); padding: 9px 16px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }

    /* Buy Menu */
    #buy-modal { display: none; }
    .buy-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0; }
    .buy-tab { padding: 6px 12px; border-radius: 6px; font-size: 11px; font-weight: 700; background: #0B0E14; border: 1px solid rgba(255,255,255,0.12); color: #cbd5e1; cursor: pointer; }
    .buy-tab.active { background: #f59e0b; color: #000; border-color: #fbbf24; }
    .buy-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 8px; }
    .buy-card { padding: 10px; border-radius: 8px; background: #0B0E14; border: 1px solid rgba(255,255,255,0.1); text-align: left; color: #fff; cursor: pointer; }
    .buy-card:hover:not(:disabled) { border-color: #f59e0b; }
    .buy-card:disabled { opacity: 0.45; cursor: not-allowed; }
    .buy-card.owned { border-color: rgba(245,158,11,0.7); background: rgba(245,158,11,0.12); }

    /* Scoreboard */
    #scoreboard-modal { display: none; }
    .sb-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
    @media (max-width: 640px) { .sb-grid { grid-template-columns: 1fr; } }
    .sb-box { background: #0B0E14; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 10px; }
    .sb-row { display: flex; justify-content: space-between; font-size: 11px; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.05); }

    /* Mobile Touch Controls */
    #mobile-controls { display: none; position: fixed; inset: 0; z-index: 22; pointer-events: none; }
    #joy-base { position: absolute; left: 16%; bottom: 16%; transform: translate(-50%, 50%); width: 112px; height: 112px; border-radius: 50%; background: rgba(15, 23, 42, 0.55); border: 2px solid rgba(255,255,255,0.25); pointer-events: auto; touch-action: none; display: flex; align-items: center; justify-content: center; }
    #joy-knob { width: 46px; height: 46px; border-radius: 50%; background: rgba(245, 158, 11, 0.85); border: 2px solid #fff; }
    .m-btn { position: absolute; border-radius: 50%; border: 2px solid rgba(255,255,255,0.3); background: rgba(15, 23, 42, 0.78); color: #fff; font-size: 10px; font-weight: 800; pointer-events: auto; touch-action: none; display: flex; align-items: center; justify-content: center; }
    #m-fire { right: 9%; bottom: 18%; width: 68px; height: 68px; background: rgba(245, 158, 11, 0.88); color: #000; border-color: #fff; }
    #m-aim { right: 20%; bottom: 32%; width: 48px; height: 48px; color: #7dd3fc; border-color: rgba(56,189,248,0.6); }
    #m-jump { right: 8%; bottom: 38%; width: 48px; height: 48px; }
    #m-reload { right: 22%; bottom: 15%; width: 48px; height: 48px; color: #fcd34d; }
    #m-c4 { right: 32%; bottom: 26%; width: 48px; height: 48px; background: rgba(220, 38, 38, 0.8); border-color: #fca5a5; }
    #m-switch { right: 32%; bottom: 11%; width: 46px; height: 46px; }
  </style>
  <script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js" onerror="window.__threeFallback=true"></script>
</head>
<body>
  <div id="canvas-container"></div>
  <div id="damage-flash"></div>
  <div id="scope-overlay"><div id="scope-circle"></div></div>
  <div id="crosshair"><div class="ch-h"></div><div class="ch-v"></div></div>
  <div id="hitmarker"></div>

  <!-- Top-Left Radar -->
  <div id="hud-top-left">
    <div class="radar-wrap">
      <canvas id="radar-canvas" width="144" height="144"></canvas>
      <div class="radar-bar">
        <span id="hud-map-name">VoxDust II</span>
        <span style="color:#34d399;">OFFLINE</span>
      </div>
    </div>
  </div>

  <!-- Top-Center Score & Round -->
  <div id="hud-top-center">
    <div class="score-pill">
      <div class="score-ct"><div class="score-lbl" style="color:#7dd3fc;">CT</div><div class="score-num" id="score-ct">0</div></div>
      <div class="score-mid">
        <div class="score-lbl" id="hud-mode-lbl">5 RONDAS</div>
        <div class="score-num" id="hud-timer" style="color:#f59e0b;">1:55</div>
      </div>
      <div class="score-t"><div class="score-lbl" style="color:#fcd34d;">T</div><div class="score-num" id="score-t">0</div></div>
    </div>
    <div id="round-banner"></div>
    <div id="objective-hint"></div>
  </div>

  <!-- Top-Right Buttons & Killfeed -->
  <div id="hud-top-right">
    <div class="top-btns">
      <button class="hud-btn" id="btn-buy">Tienda [B]</button>
      <button class="hud-btn" id="btn-sb">Marcador [Tab]</button>
      <button class="hud-btn" id="btn-mobile">Móvil: Auto</button>
      <button class="hud-btn" id="btn-menu">Menú / Mapas</button>
    </div>
    <div id="killfeed"></div>
  </div>

  <!-- Bottom-Left Health / Armor / Money -->
  <div id="hud-bottom-left">
    <div class="stat-box"><span class="stat-lbl">SALUD</span><span class="stat-val" id="hp-val">100</span></div>
    <div class="divider"></div>
    <div class="stat-box"><span class="stat-lbl">ARMADURA</span><span class="stat-val" id="armor-val" style="color:#cbd5e1;">0</span></div>
    <div class="divider"></div>
    <div class="stat-box"><span class="stat-lbl">FONDOS</span><span class="stat-val" id="money-val" style="color:#34d399;">$2600</span></div>
  </div>

  <!-- Bottom-Right Weapons & Ammo -->
  <div id="hud-bottom-right">
    <div id="weapon-slots"></div>
    <div id="ammo-box">
      <span id="wep-name" style="font-size:12px;font-weight:800;color:#f59e0b;">USP-S</span>
      <span id="ammo-val" style="font-size:21px;font-weight:900;font-family:monospace;">12 / 36</span>
    </div>
  </div>

  <!-- Mobile Controls -->
  <div id="mobile-controls">
    <div id="joy-base"><div id="joy-knob"></div></div>
    <button class="m-btn" id="m-fire">DISPARO</button>
    <button class="m-btn" id="m-aim">MIRA</button>
    <button class="m-btn" id="m-jump">SALTAR</button>
    <button class="m-btn" id="m-reload">RECARGA</button>
    <button class="m-btn" id="m-c4">C4 [E]</button>
    <button class="m-btn" id="m-switch">ARMA</button>
  </div>

  <!-- Main Lobby / Pause Menu -->
  <div class="overlay" id="menu-overlay">
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:12px;">
        <div>
          <h1 style="font-size:26px;font-weight:900;color:#f59e0b;letter-spacing:1px;">CUBOSTRIKE COMPLETO</h1>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px;">Versión Standalone con los 10 mapas, armas, skins y modos completos</div>
        </div>
        <div id="player-identity" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"></div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Mapa (10 Diseños Únicos)</label>
          <select id="sel-map"></select>
        </div>
        <div class="field">
          <label>Modo de Juego</label>
          <select id="sel-mode">
            <option value="defusal">Desactivar Bomba (5 Rondas)</option>
            <option value="tdm">Duelo por Equipos (TDM)</option>
            <option value="training">Entrenamiento Libre (Práctica)</option>
          </select>
        </div>
        <div class="field">
          <label>Equipo</label>
          <select id="sel-team">
            <option value="CT">Antiterroristas (CT)</option>
            <option value="T">Terroristas (T)</option>
          </select>
        </div>
        <div class="field">
          <label>Personaje (Habilidad Pasiva)</label>
          <select id="sel-char"></select>
        </div>
      </div>

      <div id="char-passive-box" style="padding:10px 12px;border-radius:8px;background:#0B0E14;border:1px solid rgba(255,255,255,0.1);font-size:12px;color:#cbd5e1;margin-bottom:16px;"></div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="font-size:11px;color:#94a3b8;font-family:monospace;">
          WASD: Mover · ESPACIO: Saltar · C: Agachar · B: Tienda · E: Plantar/Desactivar C4 · R: Recargar · 1-4: Armas
        </div>
        <button class="btn-primary" id="btn-start-match">DESPLEGAR / CONTINUAR</button>
      </div>
    </div>
  </div>

  <!-- Tactical Buy Menu -->
  <div class="overlay" id="buy-modal">
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px;">
        <div>
          <h2 style="font-size:18px;font-weight:900;">Armería Táctica de Partida</h2>
          <div style="font-size:12px;color:#94a3b8;">Fondos: <span id="buy-money" style="color:#34d399;font-weight:800;">$2600</span></div>
        </div>
        <button class="btn-secondary" id="btn-close-buy">Cerrar [B]</button>
      </div>
      <div class="buy-tabs" id="buy-tabs"></div>
      <div class="buy-grid" id="buy-grid"></div>
      <div style="display:flex;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.1);flex-wrap:wrap;">
        <button class="buy-card" style="flex:1;min-width:180px;" id="buy-kevlar"><strong>Chaleco Kevlar (100)</strong><div style="color:#34d399;font-size:11px;font-weight:800;">$650</div></button>
        <button class="buy-card" style="flex:1;min-width:180px;" id="buy-helmet"><strong>Kevlar + Casco Táctico</strong><div style="color:#34d399;font-size:11px;font-weight:800;">$1000</div></button>
      </div>
    </div>
  </div>

  <!-- Scoreboard Modal -->
  <div class="overlay" id="scoreboard-modal">
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px;">
        <h2 style="font-size:18px;font-weight:900;">Marcador de Partida</h2>
        <button class="btn-secondary" id="btn-close-sb">Cerrar [Tab]</button>
      </div>
      <div class="sb-grid">
        <div class="sb-box"><div style="font-size:12px;font-weight:800;color:#7dd3fc;margin-bottom:6px;">ANTITERRORISTAS (CT)</div><div id="sb-ct"></div></div>
        <div class="sb-box"><div style="font-size:12px;font-weight:800;color:#fcd34d;margin-bottom:6px;">TERRORISTAS (T)</div><div id="sb-t"></div></div>
      </div>
    </div>
  </div>

  <script>
    const CONFIG = ${safeJsonEmbed(embeddedConfig)};
  </script>
  <script>
    (function() {
      if (typeof THREE === 'undefined') {
        document.getElementById('menu-overlay').innerHTML = '<div class="panel"><h2 style="color:#ef4444;margin-bottom:8px;">Error cargando motor 3D</h2><p style="font-size:13px;color:#cbd5e1;">Se requiere acceso a CDN de Three.js al abrir el archivo HTML por primera vez o tener Three.js en caché.</p></div>';
        return;
      }

      // --- Web Audio Synthesizer ---
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const actx = AudioCtx ? new AudioCtx() : null;
      function playTone(freqStart, freqEnd, dur, type, vol) {
        if (!actx) return;
        if (actx.state === 'suspended') actx.resume();
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = type || 'sawtooth';
        o.frequency.setValueAtTime(freqStart, actx.currentTime);
        o.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), actx.currentTime + dur);
        g.gain.setValueAtTime(vol || 0.22, actx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(); o.stop(actx.currentTime + dur + 0.01);
      }
      function playShotFx(wId) {
        if (wId === 'awp' || wId === 'scout') playTone(160, 28, 0.25, 'sawtooth', 0.34);
        else if (wId === 'knife' || wId === 'stiletto' || wId === 'talon' || wId === 'butterfly' || wId === 'm9bayonet') playTone(480, 140, 0.09, 'triangle', 0.16);
        else if (wId === 'usp') playTone(380, 90, 0.07, 'triangle', 0.15);
        else playTone(260, 38, 0.13, 'sawtooth', 0.26);
      }

      // --- Identity & Selectors ---
      const idEl = document.getElementById('player-identity');
      idEl.innerHTML =
        (CONFIG.clanTag ? '<span class="badge">' + CONFIG.clanTag + '</span>' : '') +
        (CONFIG.isCreator ? '<span class="badge">CREATOR</span>' : '') +
        '<span style="font-weight:800;font-size:13px;">' + CONFIG.playerName + '</span>' +
        '<span style="font-family:monospace;font-size:11px;color:#38bdf8;">UID #' + CONFIG.numericUid + '</span>' +
        '<span style="font-size:11px;font-weight:700;color:' + CONFIG.rankColor + ';">' + CONFIG.rankName + '</span>';

      const selMap = document.getElementById('sel-map');
      CONFIG.allMapIds.forEach(function(mId) {
        const opt = document.createElement('option');
        opt.value = mId;
        opt.textContent = CONFIG.maps[mId].name + ' — ' + CONFIG.maps[mId].subtitle;
        selMap.appendChild(opt);
      });

      const selChar = document.getElementById('sel-char');
      CONFIG.characters.forEach(function(ch) {
        const opt = document.createElement('option');
        opt.value = ch.id;
        opt.textContent = ch.name + ' (' + ch.abilityName + ')';
        if (ch.id === CONFIG.selectedCharacter) opt.selected = true;
        selChar.appendChild(opt);
      });
      function updateCharPassiveBox() {
        const ch = CONFIG.characters.find(function(c) { return c.id === selChar.value; }) || CONFIG.characters[0];
        document.getElementById('char-passive-box').innerHTML =
          '<strong style="color:' + ch.color + ';">' + ch.name + ' — ' + ch.abilityName + ':</strong> ' + ch.abilityDesc;
      }
      selChar.addEventListener('change', updateCharPassiveBox);
      updateCharPassiveBox();

      // --- Scene & Materials ---
      const container = document.getElementById('canvas-container');
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 360);
      camera.rotation.order = 'YXZ';
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = true;
      container.appendChild(renderer.domElement);

      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.9);
      scene.add(hemiLight);
      const dirLight = new THREE.DirectionalLight(0xfff5ea, 1.15);
      dirLight.position.set(35, 65, 25);
      dirLight.castShadow = true;
      scene.add(dirLight);
      scene.add(camera);

      const mapGroup = new THREE.Group();
      const botsGroup = new THREE.Group();
      const fxGroup = new THREE.Group();
      scene.add(mapGroup);
      scene.add(botsGroup);
      scene.add(fxGroup);

      const MAT_COLORS = {
        sand: 0xd4a373, crate: 0x92400e, concrete: 0x64748b, brick: 0x9a3412,
        silo: 0x475569, terracotta: 0xb45309, cobble: 0x78716c, ice: 0x7dd3fc,
        snow: 0xe2e8f0, wood_dark: 0x451a03, moss_stone: 0x4d7c0f, grass_turf: 0x15803d,
        steel_yellow: 0xeab308, marble: 0xf1f5f9, ramp_metal: 0x334155, glass_wall: 0x38bdf8,
        floor_sand: 0xc29362, floor_concrete: 0x334155, floor_cobble: 0x57534e, floor_snow: 0xcbd5e1, floor_grass: 0x166534
      };
      const matCache = {};
      function getMat(type) {
        if (matCache[type]) return matCache[type];
        const isGlass = type === 'glass_wall';
        matCache[type] = new THREE.MeshStandardMaterial({
          color: MAT_COLORS[type] || 0x64748b,
          roughness: type === 'ice' || type === 'marble' ? 0.25 : 0.78,
          metalness: type === 'ramp_metal' || type === 'silo' ? 0.35 : 0.08,
          transparent: isGlass,
          opacity: isGlass ? 0.36 : 1.0,
        });
        return matCache[type];
      }

      // C4 Mesh
      const c4Mesh = new THREE.Group();
      const c4Body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.32), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      c4Body.position.y = 0.08;
      c4Mesh.add(c4Body);
      const c4Led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      c4Led.position.set(0, 0.18, 0);
      c4Mesh.add(c4Led);
      c4Mesh.visible = false;
      scene.add(c4Mesh);

      // --- State ---
      let curMapId = 'dust2';
      let curMode = 'defusal';
      let curTeam = 'CT';
      let solidBlocks = [];
      let wallMeshes = [];
      let roundCT = 0, roundT = 0;
      let phaseEndsAt = Date.now() + 115000;
      let bomb = { status: 'none', site: 'A', x: 0, y: 0, z: 0, explodeAt: 0 };
      let plantProgress = 0;
      let defuseProgress = 0;

      const player = {
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, crouch: false,
        hp: 100, maxHp: 100, armor: 0, helmet: false, money: 2600, alive: true,
        kills: 0, deaths: 0, activeWeapon: 'usp', ownedWeapons: ['usp', 'knife'],
        ammo: {}, reloadingUntil: 0, lastShotAt: 0, recoilPitch: 0, scoped: false,
      };

      function getActiveChar() {
        return CONFIG.characters.find(function(c) { return c.id === selChar.value; }) || CONFIG.characters[0];
      }

      function initWeaponAmmo(wId) {
        const w = CONFIG.weapons[wId];
        if (!w) return;
        player.ammo[wId] = { mag: w.magSize, reserve: w.reserveAmmo };
      }

      // --- 3D First-Person Viewmodel ---
      const weaponRoot = new THREE.Group();
      weaponRoot.position.set(0.24, -0.24, -0.46);
      camera.add(weaponRoot);
      let weaponRecoilZ = 0;

      function getSkinColors(wId) {
        const skinId = CONFIG.equippedSkins[wId] || (wId + '_default');
        const skin = CONFIG.skins.find(function(s) { return s.id === skinId; });
        return skin ? { p: skin.primaryColor, a: skin.accentColor } : { p: '#2b2f36', a: '#f59e0b' };
      }

      function rebuildViewmodel() {
        while (weaponRoot.children.length > 0) weaponRoot.remove(weaponRoot.children[0]);
        const wId = player.activeWeapon;
        const w = CONFIG.weapons[wId];
        const colors = getSkinColors(wId);
        const pMat = new THREE.MeshStandardMaterial({ color: colors.p, roughness: 0.45, metalness: 0.35 });
        const aMat = new THREE.MeshStandardMaterial({ color: colors.a, roughness: 0.35, metalness: 0.55 });
        const dMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 });
        const gColors = getSkinColors('gloves');
        const gloveMat = new THREE.MeshStandardMaterial({ color: gColors.p, roughness: 0.7 });

        if (w.slot === 3) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.28), aMat);
          blade.position.set(0, 0.02, -0.18);
          weaponRoot.add(blade);
          const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.14), pMat);
          hilt.position.set(0, -0.01, 0.02);
          weaponRoot.add(hilt);
          const handR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.11), gloveMat);
          handR.position.set(0.01, -0.04, 0.04);
          weaponRoot.add(handR);
        } else {
          const isPistol = w.slot === 2;
          const bodyLen = isPistol ? 0.24 : 0.48;
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, bodyLen), pMat);
          weaponRoot.add(body);
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.025, bodyLen * 0.75), aMat);
          strip.position.y = 0.035;
          weaponRoot.add(strip);
          const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, isPistol ? 0.12 : 0.34), dMat);
          barrel.position.set(0, 0.02, -bodyLen / 2 - (isPistol ? 0.04 : 0.15));
          weaponRoot.add(barrel);
          if (w.hasScope) {
            const scope = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.18), dMat);
            scope.position.set(0, 0.07, -0.05);
            weaponRoot.add(scope);
          }
          const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.07), aMat);
          mag.position.set(0, -0.1, -0.08);
          mag.rotation.x = 0.22;
          weaponRoot.add(mag);

          const handR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.1), gloveMat);
          handR.position.set(0, -0.09, 0.1);
          weaponRoot.add(handR);
          if (!isPistol) {
            const handL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.1), gloveMat);
            handL.position.set(-0.04, -0.04, -0.24);
            weaponRoot.add(handL);
          }
        }
      }

      function switchWeapon(wId) {
        if (!player.ownedWeapons.includes(wId)) return;
        player.activeWeapon = wId;
        player.reloadingUntil = 0;
        player.scoped = false;
        camera.fov = 75; camera.updateProjectionMatrix();
        document.getElementById('scope-overlay').style.display = 'none';
        if (!player.ammo[wId]) initWeaponAmmo(wId);
        rebuildViewmodel();
        updateHud();
      }

      // --- Map Builder ---
      function buildMap(mapId) {
        curMapId = mapId;
        const m = CONFIG.maps[mapId];
        document.getElementById('hud-map-name').textContent = m.name;
        scene.background = new THREE.Color(m.skyColor);
        scene.fog = new THREE.Fog(m.fogColor, 40, 195);
        hemiLight.color.set(m.ambientColor);
        dirLight.color.set(m.sunColor);

        while (mapGroup.children.length > 0) mapGroup.remove(mapGroup.children[0]);
        solidBlocks = [];
        wallMeshes = [];

        const spanX = m.bounds.maxX - m.bounds.minX + 12;
        const spanZ = m.bounds.maxZ - m.bounds.minZ + 12;
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(spanX, spanZ), getMat(m.floorMaterial));
        floor.rotation.x = -Math.PI / 2;
        floor.position.set((m.bounds.minX + m.bounds.maxX) / 2, 0, (m.bounds.minZ + m.bounds.maxZ) / 2);
        floor.receiveShadow = true;
        mapGroup.add(floor);

        // Site Rings
        [ { s: m.siteA, col: 0xef4444 }, { s: m.siteB, col: 0x38bdf8 } ].forEach(function(item) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(item.s.radius - 0.35, item.s.radius, 24),
            new THREE.MeshBasicMaterial({ color: item.col, side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(item.s.x, (item.s.y || 0) + 0.04, item.s.z);
          mapGroup.add(ring);
        });

        for (let i = 0; i < m.blocks.length; i++) {
          const b = m.blocks[i];
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), getMat(b.material));
          mesh.position.set(b.x, b.y + b.h / 2, b.z);
          mesh.castShadow = b.material !== 'glass_wall';
          mesh.receiveShadow = true;
          mapGroup.add(mesh);
          if (b.solid !== false) {
            solidBlocks.push(b);
            wallMeshes.push(mesh);
          }
        }
      }

      // --- Collision & Stair Step-Up Physics ---
      function resolveMove(px, py, pz, radius) {
        const b = CONFIG.maps[curMapId].bounds;
        let x = Math.max(b.minX + radius, Math.min(b.maxX - radius, px));
        let z = Math.max(b.minZ + radius, Math.min(b.maxZ - radius, pz));
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < solidBlocks.length; i++) {
            const blk = solidBlocks[i];
            const top = blk.y + blk.h;
            if (py + 1.65 <= blk.y || py + 0.05 >= top) continue;
            if (top - py <= 0.72) continue; // Allow climbing 0.55m stairs cleanly
            const hx = blk.w / 2, hz = blk.d / 2;
            const cx = Math.max(blk.x - hx, Math.min(blk.x + hx, x));
            const cz = Math.max(blk.z - hz, Math.min(blk.z + hz, z));
            const dx = x - cx, dz = z - cz;
            const distSq = dx * dx + dz * dz;
            if (distSq < radius * radius) {
              const dist = Math.sqrt(distSq) || 0.0001;
              const overlap = radius - dist;
              x += (dx / dist) * overlap;
              z += (dz / dist) * overlap;
            }
          }
        }
        return { x: x, z: z };
      }

      function getFloorHeight(px, py, pz) {
        let floorY = 0;
        const r = 0.28;
        for (let i = 0; i < solidBlocks.length; i++) {
          const blk = solidBlocks[i];
          const top = blk.y + blk.h;
          if (top <= py + 0.78 && Math.abs(px - blk.x) <= blk.w / 2 + r && Math.abs(pz - blk.z) <= blk.d / 2 + r) {
            if (top > floorY) floorY = top;
          }
        }
        return floorY;
      }

      // --- Bots ---
      let bots = [];
      const BOT_NAMES_CT = ['Bot Alpha', 'Bot Bravo', 'Bot Delta', 'Bot Viper'];
      const BOT_NAMES_T = ['Bot Lobo', 'Bot Sombra', 'Bot Toro', 'Bot Cobra'];
      function spawnBots() {
        while (botsGroup.children.length > 0) botsGroup.remove(botsGroup.children[0]);
        bots = [];
        const m = CONFIG.maps[curMapId];
        for (let i = 0; i < 4; i++) {
          if (i < 3) {
            const spA = m.spawnsCT[i % m.spawnsCT.length];
            if (curTeam !== 'CT') createBot(BOT_NAMES_CT[i], 'CT', spA);
            else if (i > 0) createBot(BOT_NAMES_CT[i], 'CT', spA);
          }
          const spT = m.spawnsT[i % m.spawnsT.length];
          if (curTeam !== 'T' || i > 0) createBot(BOT_NAMES_T[i], 'T', spT);
        }
      }

      function createBot(name, team, sp) {
        const g = new THREE.Group();
        const bodyCol = team === 'CT' ? 0x0284c7 : 0xb45309;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.38), new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.7 }));
        body.position.y = 1.15;
        body.castShadow = true;
        g.add(body);
        const legs = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.34), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));
        legs.position.y = 0.35;
        g.add(legs);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0xe2b89b, roughness: 0.6 }));
        head.position.y = 1.82;
        head.userData.isHead = true;
        g.add(head);
        g.position.set(sp.x, sp.y || 0, sp.z);
        botsGroup.add(g);
        bots.push({
          name: name, team: team, mesh: g, hp: 100, alive: true, kills: 0, deaths: 0,
          x: sp.x, y: sp.y || 0, z: sp.z, targetIdx: Math.floor(Math.random() * CONFIG.maps[curMapId].waypoints.length),
          lastShotAt: 0, respawnAt: 0
        });
      }

      let freezeEndsAt = 0;

      function startMatchOrRound(fullReset) {
        const m = CONFIG.maps[curMapId];
        const ch = getActiveChar();
        if (fullReset) {
          roundCT = 0; roundT = 0;
          player.kills = 0; player.deaths = 0;
          player.money = curMode === 'training' ? 16000 : 2600;
          const startPistol = curMode === 'training' ? (curTeam === 'CT' ? 'm4a1' : 'ak47') : (curTeam === 'CT' ? 'usp' : 'glock');
          player.ownedWeapons = curMode === 'training' ? [startPistol, curTeam === 'CT' ? 'usp' : 'glock', 'knife'] : [startPistol, 'knife'];
          player.activeWeapon = startPistol;
          initWeaponAmmo(startPistol);
          rebuildViewmodel();
        }
        player.maxHp = 100 + (ch.hpBonus || 0);
        player.hp = player.maxHp;
        player.armor = curMode === 'training' ? 100 : (ch.armorBonus || 0);
        player.alive = true;
        const sp = curTeam === 'CT' ? m.spawnsCT[0] : m.spawnsT[0];
        player.x = sp.x; player.y = sp.y || 0; player.z = sp.z;
        player.vx = 0; player.vy = 0; player.vz = 0; player.yaw = sp.yaw; player.pitch = 0;
        bomb = { status: 'none', site: 'A', x: 0, y: 0, z: 0, explodeAt: 0 };
        c4Mesh.visible = false;
        plantProgress = 0; defuseProgress = 0;
        freezeEndsAt = curMode === 'defusal' ? Date.now() + 20000 : 0;
        phaseEndsAt = curMode === 'defusal' ? freezeEndsAt + 115000 : Date.now() + 300000;
        if (curMode === 'defusal') showBanner('FASE DE COMPRA: 20s · Pulsa [B] para comprar armas', 4000);
        if (curMode === 'training') showBanner('ENTRENAMIENTO LIBRE · Pulsa [B] para probar cualquier arma gratis', 3500);
        spawnBots();
        updateHud();
      }

      function showBanner(msg, dur) {
        const b = document.getElementById('round-banner');
        b.textContent = msg;
        b.style.display = 'block';
        clearTimeout(b._t);
        b._t = setTimeout(function() { b.style.display = 'none'; }, dur || 3200);
      }

      function addKillFeed(att, wep, vic, hs, attTeam) {
        const kf = document.getElementById('killfeed');
        const el = document.createElement('div');
        el.className = 'kill-item';
        el.style.borderLeft = '3px solid ' + (attTeam === 'CT' ? '#38bdf8' : '#f59e0b');
        el.textContent = att + ' [' + wep + (hs ? ' HS' : '') + '] ' + vic;
        kf.prepend(el);
        while (kf.children.length > 5) kf.removeChild(kf.lastChild);
        setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 4500);
      }

      function endRound(winnerTeam, reason) {
        if (curMode === 'tdm') {
          startMatchOrRound(true);
          return;
        }
        if (winnerTeam === 'CT') roundCT++; else roundT++;
        player.money = Math.min(16000, player.money + (winnerTeam === curTeam ? 2900 : 1900));
        showBanner((winnerTeam === 'CT' ? 'CT' : 'T') + ' GANAN LA RONDA · ' + reason, 2800);
        if (roundCT >= 5 || roundT >= 5) {
          showBanner('¡PARTIDA FINALIZADA! ' + (roundCT >= 5 ? 'VICTORIA CT' : 'VICTORIA T') + ' (' + roundCT + '-' + roundT + ')', 4200);
          setTimeout(function() { startMatchOrRound(true); }, 3200);
        } else {
          setTimeout(function() { startMatchOrRound(false); }, 2500);
        }
      }

      function updateHud() {
        document.getElementById('hp-val').textContent = Math.max(0, Math.round(player.hp));
        document.getElementById('armor-val').textContent = Math.max(0, Math.round(player.armor));
        document.getElementById('money-val').textContent = '$' + player.money;
        document.getElementById('buy-money').textContent = '$' + player.money;
        document.getElementById('score-ct').textContent = roundCT;
        document.getElementById('score-t').textContent = roundT;
        document.getElementById('hud-mode-lbl').textContent = curMode === 'training' ? 'PRÁCTICA' : curMode === 'tdm' ? 'TDM' : '5 RONDAS';

        const w = CONFIG.weapons[player.activeWeapon];
        document.getElementById('wep-name').textContent = w.name;
        const a = player.ammo[player.activeWeapon] || { mag: 0, reserve: 0 };
        document.getElementById('ammo-val').textContent = w.slot === 3 ? '∞' : (player.reloadingUntil > Date.now() ? 'RECARGANDO' : a.mag + ' / ' + a.reserve);

        const slotsEl = document.getElementById('weapon-slots');
        slotsEl.innerHTML = '';
        player.ownedWeapons.forEach(function(wId) {
          const sp = document.createElement('span');
          sp.className = 'w-slot' + (wId === player.activeWeapon ? ' active' : '');
          sp.textContent = CONFIG.weapons[wId].slot + '. ' + CONFIG.weapons[wId].name;
          slotsEl.appendChild(sp);
        });
      }

      // --- Buy Menu Logic ---
      const BUY_CATS = [
        { id: 'rifles', label: 'Rifles y Snipers', items: ['ak47', 'm4a1', 'famas', 'galil', 'aug', 'sg553', 'scout', 'awp', 'scar20'] },
        { id: 'smg', label: 'SMG y Escopetas', items: ['mac10', 'mp5', 'mp7', 'ump45', 'p90', 'vector', 'nova', 'xm1014', 'mag7'] },
        { id: 'pistols', label: 'Pistolas', items: ['usp', 'glock', 'deagle', 'r8', 'dualies', 'fiveseven'] },
      ];
      let activeBuyCat = 'rifles';
      function renderBuyMenu() {
        const tabsEl = document.getElementById('buy-tabs');
        const gridEl = document.getElementById('buy-grid');
        tabsEl.innerHTML = '';
        gridEl.innerHTML = '';
        BUY_CATS.forEach(function(cat) {
          const btn = document.createElement('button');
          btn.className = 'buy-tab' + (cat.id === activeBuyCat ? ' active' : '');
          btn.textContent = cat.label;
          btn.onclick = function() { activeBuyCat = cat.id; renderBuyMenu(); };
          tabsEl.appendChild(btn);
        });
        const curCat = BUY_CATS.find(function(c) { return c.id === activeBuyCat; });
        curCat.items.forEach(function(wId) {
          const w = CONFIG.weapons[wId];
          const owned = player.ownedWeapons.includes(wId);
          const card = document.createElement('button');
          card.className = 'buy-card' + (owned ? ' owned' : '');
          card.disabled = owned || player.money < w.price;
          card.innerHTML = '<div style="display:flex;justify-content:space-between;"><strong>' + w.name + '</strong><span style="color:' + (owned ? '#fcd34d' : '#34d399') + ';font-weight:800;">' + (owned ? 'Equipada' : '$' + w.price) + '</span></div><div style="font-size:10px;color:#94a3b8;margin-top:4px;">Daño ' + w.damage + ' · ' + w.magSize + ' balas</div>';
          card.onclick = function() {
            if (curMode !== 'training' && (player.money < w.price || owned)) return;
            if (owned) return;
            if (curMode !== 'training') player.money -= w.price;
            // Replace same slot if primary or pistol
            player.ownedWeapons = player.ownedWeapons.filter(function(ow) { return CONFIG.weapons[ow].slot !== w.slot; });
            player.ownedWeapons.push(wId);
            initWeaponAmmo(wId);
            switchWeapon(wId);
            playTone(720, 1100, 0.08, 'sine', 0.14);
            renderBuyMenu();
          };
          gridEl.appendChild(card);
        });
        document.getElementById('buy-kevlar').disabled = player.money < 650 || player.armor >= 100;
        document.getElementById('buy-helmet').disabled = player.money < 1000 || (player.helmet && player.armor >= 100);
        updateHud();
      }
      document.getElementById('buy-kevlar').onclick = function() {
        if (player.money >= 650 && player.armor < 100) { player.money -= 650; player.armor = 100; renderBuyMenu(); }
      };
      document.getElementById('buy-helmet').onclick = function() {
        if (player.money >= 1000) { player.money -= 1000; player.armor = 100; player.helmet = true; renderBuyMenu(); }
      };

      function toggleBuyMenu(force) {
        const el = document.getElementById('buy-modal');
        const show = force !== undefined ? force : el.style.display !== 'flex';
        el.style.display = show ? 'flex' : 'none';
        if (show) {
          if (document.pointerLockElement) document.exitPointerLock();
          renderBuyMenu();
        }
      }

      function renderScoreboard() {
        const ctEl = document.getElementById('sb-ct');
        const tEl = document.getElementById('sb-t');
        ctEl.innerHTML = ''; tEl.innerHTML = '';
        const list = [{ name: CONFIG.playerName + ' (Tú)', team: curTeam, kills: player.kills, deaths: player.deaths, alive: player.alive }]
          .concat(bots.map(function(b) { return { name: b.name, team: b.team, kills: b.kills, deaths: b.deaths, alive: b.alive }; }));
        list.forEach(function(p) {
          const row = '<div class="sb-row"><span style="' + (!p.alive ? 'text-decoration:line-through;color:#64748b;' : '') + '">' + p.name + '</span><span style="font-family:monospace;">' + p.kills + ' / ' + p.deaths + '</span></div>';
          if (p.team === 'CT') ctEl.innerHTML += row; else tEl.innerHTML += row;
        });
      }

      // --- Controls & Input ---
      const keys = {};
      let menuOpen = true;
      let isLocked = false;
      let mobileForce = 'auto';
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const touchState = { moveX: 0, moveY: 0, joyId: null, joyCx: 0, joyCy: 0, lookId: null, lookX: 0, lookY: 0, c4Down: false };

      function syncMobileHud() {
        const show = mobileForce === 'on' || (mobileForce === 'auto' && isTouch);
        document.getElementById('mobile-controls').style.display = show && !menuOpen ? 'block' : 'none';
      }

      document.getElementById('btn-mobile').onclick = function() {
        mobileForce = mobileForce === 'auto' ? 'on' : mobileForce === 'on' ? 'off' : 'auto';
        this.textContent = 'Móvil: ' + (mobileForce === 'auto' ? 'Auto' : mobileForce === 'on' ? 'Sí' : 'No');
        syncMobileHud();
      };
      document.getElementById('btn-buy').onclick = function() { toggleBuyMenu(); };
      document.getElementById('btn-close-buy').onclick = function() { toggleBuyMenu(false); };
      document.getElementById('btn-sb').onclick = function() {
        const sb = document.getElementById('scoreboard-modal');
        const show = sb.style.display !== 'flex';
        sb.style.display = show ? 'flex' : 'none';
        if (show) renderScoreboard();
      };
      document.getElementById('btn-close-sb').onclick = function() { document.getElementById('scoreboard-modal').style.display = 'none'; };
      document.getElementById('btn-menu').onclick = function() {
        menuOpen = true;
        if (document.pointerLockElement) document.exitPointerLock();
        document.getElementById('menu-overlay').style.display = 'flex';
        syncMobileHud();
      };
      document.getElementById('btn-start-match').onclick = function() {
        const nextMap = selMap.value;
        const nextMode = document.getElementById('sel-mode').value;
        const nextTeam = document.getElementById('sel-team').value;
        const needRebuild = nextMap !== curMapId || nextMode !== curMode || nextTeam !== curTeam;
        curMode = nextMode; curTeam = nextTeam;
        if (needRebuild) {
          buildMap(nextMap);
          startMatchOrRound(true);
        }
        menuOpen = false;
        document.getElementById('menu-overlay').style.display = 'none';
        syncMobileHud();
        if (!isTouch && mobileForce !== 'on') {
          renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
        }
      };

      document.addEventListener('pointerlockchange', function() {
        isLocked = document.pointerLockElement === renderer.domElement;
      });
      renderer.domElement.addEventListener('click', function() {
        if (!menuOpen && !isTouch && mobileForce !== 'on' && !isLocked) {
          renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
        }
      });

      window.addEventListener('keydown', function(e) {
        keys[e.code] = true;
        if (menuOpen) return;
        if (e.code === 'KeyB') { e.preventDefault(); toggleBuyMenu(); }
        if (e.code === 'Tab') {
          e.preventDefault();
          const sb = document.getElementById('scoreboard-modal');
          sb.style.display = 'flex';
          renderScoreboard();
        }
        if (e.code === 'KeyC') player.crouch = !player.crouch;
        if (e.code === 'KeyR') triggerReload();
        if (e.code === 'Digit1') { const w1 = player.ownedWeapons.find(function(id) { return CONFIG.weapons[id].slot === 1; }); if (w1) switchWeapon(w1); }
        if (e.code === 'Digit2') { const w2 = player.ownedWeapons.find(function(id) { return CONFIG.weapons[id].slot === 2; }); if (w2) switchWeapon(w2); }
        if (e.code === 'Digit3') { const w3 = player.ownedWeapons.find(function(id) { return CONFIG.weapons[id].slot === 3; }); if (w3) switchWeapon(w3); }
      });
      window.addEventListener('keyup', function(e) {
        keys[e.code] = false;
        if (e.code === 'Tab') document.getElementById('scoreboard-modal').style.display = 'none';
      });
      document.addEventListener('mousemove', function(e) {
        if (!isLocked || menuOpen) return;
        const sens = player.scoped ? 0.001 : 0.0022;
        player.yaw -= e.movementX * sens;
        player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - e.movementY * sens));
      });
      let mouseDown = false;
      window.addEventListener('mousedown', function(e) {
        if (menuOpen) return;
        if (e.button === 0 && (isLocked || mobileForce === 'on')) { mouseDown = true; tryFire(); }
        if (e.button === 2) toggleScope();
      });
      window.addEventListener('mouseup', function(e) { if (e.button === 0) mouseDown = false; });
      window.addEventListener('contextmenu', function(e) { e.preventDefault(); });

      // Mobile Touch Listeners
      const joyBase = document.getElementById('joy-base');
      const joyKnob = document.getElementById('joy-knob');
      joyBase.addEventListener('touchstart', function(e) {
        e.stopPropagation();
        const t = e.changedTouches[0];
        const r = joyBase.getBoundingClientRect();
        touchState.joyId = t.identifier;
        touchState.joyCx = r.left + r.width / 2;
        touchState.joyCy = r.top + r.height / 2;
      });
      window.addEventListener('touchmove', function(e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === touchState.joyId) {
            const dx = t.clientX - touchState.joyCx;
            const dy = t.clientY - touchState.joyCy;
            const d = Math.min(38, Math.hypot(dx, dy));
            const ang = Math.atan2(dy, dx);
            touchState.moveX = (Math.cos(ang) * d) / 38;
            touchState.moveY = (Math.sin(ang) * d) / 38;
            joyKnob.style.transform = 'translate(' + (Math.cos(ang) * d) + 'px,' + (Math.sin(ang) * d) + 'px)';
          } else if (t.identifier === touchState.lookId) {
            const dx = t.clientX - touchState.lookX;
            const dy = t.clientY - touchState.lookY;
            touchState.lookX = t.clientX; touchState.lookY = t.clientY;
            player.yaw -= dx * 0.005;
            player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - dy * 0.0045));
          }
        }
      }, { passive: false });
      renderer.domElement.addEventListener('touchstart', function(e) {
        if (menuOpen) return;
        const t = e.changedTouches[0];
        touchState.lookId = t.identifier;
        touchState.lookX = t.clientX; touchState.lookY = t.clientY;
      });
      window.addEventListener('touchend', function(e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const id = e.changedTouches[i].identifier;
          if (id === touchState.joyId) {
            touchState.joyId = null; touchState.moveX = 0; touchState.moveY = 0;
            joyKnob.style.transform = 'translate(0,0)';
          }
          if (id === touchState.lookId) touchState.lookId = null;
        }
      });
      document.getElementById('m-fire').ontouchstart = function(e) { e.stopPropagation(); mouseDown = true; tryFire(); };
      document.getElementById('m-fire').ontouchend = function() { mouseDown = false; };
      document.getElementById('m-aim').onclick = function() { toggleScope(); };
      document.getElementById('m-jump').ontouchstart = function(e) { e.stopPropagation(); keys['Space'] = true; };
      document.getElementById('m-jump').ontouchend = function() { keys['Space'] = false; };
      document.getElementById('m-reload').onclick = function() { triggerReload(); };
      document.getElementById('m-c4').ontouchstart = function(e) { e.stopPropagation(); touchState.c4Down = true; };
      document.getElementById('m-c4').ontouchend = function() { touchState.c4Down = false; };
      document.getElementById('m-switch').onclick = function() {
        const idx = player.ownedWeapons.indexOf(player.activeWeapon);
        switchWeapon(player.ownedWeapons[(idx + 1) % player.ownedWeapons.length]);
      };

      function toggleScope() {
        const w = CONFIG.weapons[player.activeWeapon];
        if (!w.hasScope) return;
        player.scoped = !player.scoped;
        camera.fov = player.scoped ? (w.scopeFov || 24) : 75;
        camera.updateProjectionMatrix();
        document.getElementById('scope-overlay').style.display = player.scoped ? 'flex' : 'none';
      }

      function triggerReload() {
        const w = CONFIG.weapons[player.activeWeapon];
        const a = player.ammo[player.activeWeapon];
        if (!a || w.reloadTime <= 0 || a.mag >= w.magSize || a.reserve <= 0 || player.reloadingUntil > Date.now()) return;
        const ch = getActiveChar();
        player.reloadingUntil = Date.now() + w.reloadTime * 1000 * (ch.reloadMult || 1);
        playTone(300, 520, 0.14, 'triangle', 0.12);
        updateHud();
      }

      // --- Combat Raycasting ---
      const raycaster = new THREE.Raycaster();
      function tryFire() {
        if (!player.alive || menuOpen || player.reloadingUntil > Date.now()) return;
        const w = CONFIG.weapons[player.activeWeapon];
        const now = performance.now();
        if (now - player.lastShotAt < w.fireRate * 1000) return;

        const a = player.ammo[player.activeWeapon];
        if (w.slot !== 3) {
          if (!a || a.mag <= 0) { triggerReload(); return; }
          a.mag--;
        }
        player.lastShotAt = now;
        player.recoilPitch = Math.min(0.14, player.recoilPitch + w.recoilKick);
        weaponRecoilZ = 0.08;
        playShotFx(w.id);
        updateHud();

        const pellets = w.pellets || 1;
        for (let p = 0; p < pellets; p++) {
          const sx = (Math.random() - 0.5) * w.spread;
          const sy = (Math.random() - 0.5) * w.spread;
          raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
          raycaster.far = w.range;

          const wallHits = raycaster.intersectObjects(wallMeshes, false);
          const wallDist = wallHits.length > 0 ? wallHits[0].distance : w.range;

          const enemyTargets = [];
          bots.forEach(function(b) {
            if (b.alive && b.team !== curTeam) enemyTargets.push(b.mesh);
          });
          const botHits = raycaster.intersectObjects(enemyTargets, true);
          if (botHits.length > 0 && botHits[0].distance <= wallDist) {
            const hitObj = botHits[0].object;
            const isHead = Boolean(hitObj.userData.isHead);
            const hitBot = bots.find(function(b) { return b.mesh === hitObj.parent; });
            if (hitBot && hitBot.alive) {
              const dmg = Math.round(w.damage * (isHead ? w.headshotMult : 1));
              hitBot.hp -= dmg;
              playTone(isHead ? 1250 : 880, isHead ? 900 : 620, 0.06, 'sine', 0.16);
              const hm = document.getElementById('hitmarker');
              hm.style.display = 'block';
              hm.style.borderColor = isHead ? '#ef4444' : '#ffffff';
              setTimeout(function() { hm.style.display = 'none'; }, 100);

              if (hitBot.hp <= 0) {
                hitBot.alive = false;
                hitBot.mesh.visible = false;
                hitBot.deaths++;
                hitBot.respawnAt = Date.now() + 2800;
                player.kills++;
                player.money = Math.min(16000, player.money + (w.killReward || 300));
                const ch = getActiveChar();
                if (ch.killHeal) player.hp = Math.min(player.maxHp, player.hp + ch.killHeal);
                addKillFeed(CONFIG.playerName, w.name, hitBot.name, isHead, curTeam);
                updateHud();

                if (curMode === 'defusal') {
                  const aliveEnemies = bots.filter(function(b) { return b.team !== curTeam && b.alive; }).length;
                  if (aliveEnemies === 0 && (curTeam === 'CT' ? bomb.status !== 'planted' : true)) {
                    endRound(curTeam, 'Equipo enemigo eliminado');
                  }
                }
              }
            }
          }
        }
      }

      // --- Radar Renderer ---
      const radarCanvas = document.getElementById('radar-canvas');
      const rCtx = radarCanvas.getContext('2d');
      function drawRadar() {
        const m = CONFIG.maps[curMapId];
        const w = radarCanvas.width, h = radarCanvas.height;
        rCtx.fillStyle = '#090D14';
        rCtx.fillRect(0, 0, w, h);
        const spanX = m.bounds.maxX - m.bounds.minX;
        const spanZ = m.bounds.maxZ - m.bounds.minZ;
        const toX = function(wx) { return ((wx - m.bounds.minX) / spanX) * w; };
        const toY = function(wz) { return ((wz - m.bounds.minZ) / spanZ) * h; };

        for (let i = 0; i < m.blocks.length; i++) {
          const b = m.blocks[i];
          if (b.material === 'glass_wall') rCtx.fillStyle = 'rgba(56,189,248,0.28)';
          else if (b.y > 0.2 || b.h < 2) rCtx.fillStyle = 'rgba(148,163,184,0.24)';
          else rCtx.fillStyle = 'rgba(148,163,184,0.52)';
          rCtx.fillRect(toX(b.x - b.w / 2), toY(b.z - b.d / 2), Math.max(1, (b.w / spanX) * w), Math.max(1, (b.d / spanZ) * h));
        }

        // Sites A & B
        rCtx.font = 'bold 10px monospace'; rCtx.textAlign = 'center';
        rCtx.fillStyle = '#ef4444'; rCtx.fillText('A', toX(m.siteA.x), toY(m.siteA.z) + 3);
        rCtx.fillStyle = '#38bdf8'; rCtx.fillText('B', toX(m.siteB.x), toY(m.siteB.z) + 3);

        // Bots
        bots.forEach(function(b) {
          if (!b.alive) return;
          rCtx.fillStyle = b.team === curTeam ? '#38bdf8' : '#ef4444';
          rCtx.beginPath(); rCtx.arc(toX(b.x), toY(b.z), 3, 0, Math.PI * 2); rCtx.fill();
        });

        // Player arrow
        const px = toX(player.x), py = toY(player.z);
        rCtx.save();
        rCtx.translate(px, py);
        rCtx.rotate(-player.yaw);
        rCtx.fillStyle = '#22c55e';
        rCtx.beginPath(); rCtx.moveTo(0, -6); rCtx.lineTo(4.5, 4.5); rCtx.lineTo(-4.5, 4.5); rCtx.closePath(); rCtx.fill();
        rCtx.restore();
      }

      // --- Init & Main Loop ---
      buildMap('dust2');
      startMatchOrRound(true);

      let lastTime = performance.now();
      function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;

        // Finish reload
        if (player.reloadingUntil > 0 && Date.now() >= player.reloadingUntil) {
          const w = CONFIG.weapons[player.activeWeapon];
          const a = player.ammo[player.activeWeapon];
          if (a) {
            const need = w.magSize - a.mag;
            const take = Math.min(need, a.reserve);
            a.mag += take; a.reserve -= take;
          }
          player.reloadingUntil = 0;
          updateHud();
        }

        // Auto fire
        if (mouseDown && !menuOpen && CONFIG.weapons[player.activeWeapon].auto) {
          tryFire();
        }

        if (!menuOpen) {
          const ch = getActiveChar();
          const w = CONFIG.weapons[player.activeWeapon];
          const baseSpeed = 6.2 * (w.moveMult || 1) * (ch.speedMult || 1) * (player.crouch ? 0.58 : 1);

          let mx = touchState.moveX, mz = touchState.moveY;
          if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
          if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
          if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
          if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
          const len = Math.hypot(mx, mz);
          if (len > 0 && player.alive) {
            mx /= Math.max(1, len); mz /= Math.max(1, len);
            const cos = Math.cos(player.yaw), sin = Math.sin(player.yaw);
            player.vx = (mx * cos + mz * sin) * baseSpeed;
            player.vz = (-mx * sin + mz * cos) * baseSpeed;
          } else {
            player.vx *= 0.78; player.vz *= 0.78;
          }

          if (player.alive) {
            const moved = resolveMove(player.x + player.vx * dt, player.y, player.z + player.vz * dt, 0.42);
            player.x = moved.x; player.z = moved.z;
            const flY = getFloorHeight(player.x, player.y, player.z);
            if (keys['Space'] && player.y <= flY + 0.06) player.vy = 6.4;
            player.vy -= 18 * dt;
            player.y += player.vy * dt;
            if (player.y <= flY) { player.y = flY; player.vy = 0; }
          }

          // C4 Plant / Defuse Logic
          const m = CONFIG.maps[curMapId];
          const hintEl = document.getElementById('objective-hint');
          const nearA = Math.hypot(player.x - m.siteA.x, player.z - m.siteA.z) <= m.siteA.radius;
          const nearB = Math.hypot(player.x - m.siteB.x, player.z - m.siteB.z) <= m.siteB.radius;
          const ePressed = keys['KeyE'] || touchState.c4Down;
          if (curMode === 'defusal' && player.alive) {
            if (curTeam === 'T' && bomb.status === 'none' && (nearA || nearB)) {
              hintEl.style.display = 'block';
              if (ePressed) {
                plantProgress += dt / 2.2;
                hintEl.textContent = 'PLANTANDO C4... ' + Math.round(plantProgress * 100) + '%';
                if (plantProgress >= 1) {
                  bomb = { status: 'planted', site: nearA ? 'A' : 'B', x: player.x, y: player.y, z: player.z, explodeAt: Date.now() + 35000 };
                  c4Mesh.position.set(bomb.x, bomb.y, bomb.z);
                  c4Mesh.visible = true;
                  playTone(1200, 1200, 0.25, 'square', 0.2);
                  showBanner('¡BOMBA C4 PLANTADA EN PUNTO ' + bomb.site + '!', 3000);
                }
              } else {
                plantProgress = 0;
                hintEl.textContent = 'Mantén [E] para plantar C4 en Punto ' + (nearA ? 'A' : 'B');
              }
            } else if (curTeam === 'CT' && bomb.status === 'planted' && Math.hypot(player.x - bomb.x, player.z - bomb.z) <= 3.0) {
              hintEl.style.display = 'block';
              if (ePressed) {
                defuseProgress += dt / 2.6;
                hintEl.textContent = 'DESACTIVANDO C4... ' + Math.round(defuseProgress * 100) + '%';
                if (defuseProgress >= 1) {
                  bomb.status = 'defused';
                  endRound('CT', 'Bomba C4 Desactivada');
                }
              } else {
                defuseProgress = 0;
                hintEl.textContent = 'Mantén [E] para desactivar C4';
              }
            } else {
              plantProgress = 0; defuseProgress = 0;
              hintEl.style.display = 'none';
            }
          } else {
            hintEl.style.display = 'none';
          }

          // Timers
          const inFreeze = freezeEndsAt > Date.now();
          if (bomb.status === 'planted') {
            const left = Math.max(0, Math.ceil((bomb.explodeAt - Date.now()) / 1000));
            document.getElementById('hud-timer').textContent = 'C4 ' + left + 's';
            c4Led.visible = Math.floor(now / 300) % 2 === 0;
            if (Date.now() >= bomb.explodeAt) {
              bomb.status = 'exploded';
              playTone(90, 20, 0.55, 'sawtooth', 0.4);
              endRound('T', 'C4 Detonada');
            }
          } else if (inFreeze) {
            const fLeft = Math.max(0, Math.ceil((freezeEndsAt - Date.now()) / 1000));
            document.getElementById('hud-timer').textContent = 'COMPRA ' + fLeft + 's';
          } else {
            const secLeft = Math.max(0, Math.ceil((phaseEndsAt - Date.now()) / 1000));
            document.getElementById('hud-timer').textContent = curMode === 'training' ? 'LIBRE' : Math.floor(secLeft / 60) + ':' + String(secLeft % 60).padStart(2, '0');
            if (secLeft <= 0 && curMode !== 'training') {
              if (curMode === 'defusal') endRound('CT', 'Tiempo Agotado');
              else endRound(roundCT >= roundT ? 'CT' : 'T', 'Fin de TDM');
            }
          }

          // Bots AI
          for (let i = 0; i < bots.length; i++) {
            const b = bots[i];
            if (!b.alive) {
              if ((curMode === 'tdm' || curMode === 'training') && b.respawnAt > 0 && Date.now() >= b.respawnAt) {
                const sp = b.team === 'CT' ? m.spawnsCT[i % m.spawnsCT.length] : m.spawnsT[i % m.spawnsT.length];
                b.x = sp.x; b.y = sp.y || 0; b.z = sp.z; b.hp = 100; b.alive = true; b.mesh.visible = true;
              }
              continue;
            }
            if (inFreeze) continue;
            const wp = m.waypoints[b.targetIdx % m.waypoints.length];
            const distWp = Math.hypot(wp.x - b.x, wp.z - b.z);
            if (distWp < 2.2) b.targetIdx = Math.floor(Math.random() * m.waypoints.length);
            else {
              const step = resolveMove(b.x + ((wp.x - b.x) / distWp) * 3.1 * dt, b.y, b.z + ((wp.z - b.z) / distWp) * 3.1 * dt, 0.42);
              b.x = step.x; b.z = step.z;
              b.y = getFloorHeight(b.x, b.y, b.z);
            }
            b.mesh.position.set(b.x, b.y, b.z);

            // Check enemy target (player or opposite bots)
            if (b.team !== curTeam && player.alive) {
              const dx = player.x - b.x, dz = player.z - b.z, dy = (player.y + 1.4) - (b.y + 1.4);
              const distP = Math.hypot(dx, dy, dz);
              if (distP < 36) {
                b.mesh.lookAt(player.x, b.y + 1.2, player.z);
                if (now - b.lastShotAt > 1150) {
                  b.lastShotAt = now;
                  const dir = new THREE.Vector3(dx, dy, dz).normalize();
                  raycaster.set(new THREE.Vector3(b.x, b.y + 1.4, b.z), dir);
                  raycaster.far = distP;
                  const wHits = raycaster.intersectObjects(wallMeshes, false);
                  if (wHits.length === 0) {
                    playTone(220, 45, 0.11, 'sawtooth', 0.14);
                    if (Math.random() < 0.45) {
                      const rawDmg = 14;
                      const absorbed = player.armor > 0 ? Math.min(player.armor, Math.round(rawDmg * 0.4)) : 0;
                      player.armor -= absorbed;
                      player.hp -= (rawDmg - absorbed);
                      const fl = document.getElementById('damage-flash');
                      fl.style.display = 'block';
                      setTimeout(function() { fl.style.display = 'none'; }, 240);
                      updateHud();
                      if (player.hp <= 0) {
                        player.alive = false;
                        player.deaths++;
                        b.kills++;
                        addKillFeed(b.name, 'AK-47', CONFIG.playerName, false, b.team);
                        if (curMode === 'tdm') {
                          showBanner('Eliminado · Reapareciendo...', 1800);
                          setTimeout(function() {
                            const sp = curTeam === 'CT' ? m.spawnsCT[0] : m.spawnsT[0];
                            player.x = sp.x; player.y = sp.y || 0; player.z = sp.z;
                            player.hp = player.maxHp; player.alive = true;
                            updateHud();
                          }, 2000);
                        } else {
                          endRound(curTeam === 'CT' ? 'T' : 'CT', 'Fuiste eliminado');
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }

        // Camera & Weapon Animation
        const eyeH = player.crouch ? 1.05 : 1.62;
        camera.position.set(player.x, player.y + eyeH, player.z);
        player.recoilPitch *= 0.85;
        camera.rotation.y = player.yaw;
        camera.rotation.x = Math.max(-1.48, Math.min(1.48, player.pitch + player.recoilPitch));

        weaponRecoilZ *= 0.8;
        weaponRoot.position.z = -0.46 + weaponRecoilZ;
        weaponRoot.position.y = -0.24 + Math.sin(now * 0.005) * 0.003;

        drawRadar();
        renderer.render(scene, camera);
      }
      requestAnimationFrame(animate);

      window.addEventListener('resize', function() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      });
    })();
  </script>
</body>
</html>`;
}
