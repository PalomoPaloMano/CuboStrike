import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Smartphone, RotateCcw, Eye, EyeOff, Move, Monitor, Tablet, Wand2 } from 'lucide-react';
import {
  DEFAULT_MOBILE_LAYOUT,
  DEFAULT_PC_KEYS,
  MOBILE_CONTROL_LABELS,
  PC_ACTION_LABELS,
  formatKeyCode,
  getRecommendedMobileLayout,
  type ControlsSettings,
  type MobileControlId,
  type PcKeyAction,
} from '../client/controlsConfig';
import { useDeviceProfile } from '../client/deviceInfo';
import { audioFX } from '../client/audio';

interface ControlsEditorProps {
  settings: ControlsSettings;
  onChange: (next: ControlsSettings) => void;
  onClose?: () => void;
}

const PC_ACTIONS = Object.keys(PC_ACTION_LABELS) as PcKeyAction[];
const MOBILE_IDS = Object.keys(MOBILE_CONTROL_LABELS) as MobileControlId[];

export function ControlsEditor({ settings, onChange, onClose }: ControlsEditorProps) {
  const device = useDeviceProfile();
  const [subTab, setSubTab] = useState<'pc' | 'mobile'>(() =>
    device.formFactor === 'mobile' || device.formFactor === 'tablet' ? 'mobile' : 'pc'
  );
  const [listeningAction, setListeningAction] = useState<PcKeyAction | null>(null);
  const [selectedMobileId, setSelectedMobileId] = useState<MobileControlId>('fire');
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<MobileControlId | null>(null);

  useEffect(() => {
    if (!listeningAction) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }
      const nextKeys = { ...settings.pcKeys };
      // Swap if already bound
      for (const act of PC_ACTIONS) {
        if (nextKeys[act] === e.code && act !== listeningAction) {
          nextKeys[act] = nextKeys[listeningAction];
        }
      }
      nextKeys[listeningAction] = e.code;
      onChange({ ...settings, pcKeys: nextKeys });
      setListeningAction(null);
      audioFX.playUiTick(960);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [listeningAction, settings, onChange]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const id = draggingRef.current;
    const stage = stageRef.current;
    if (!id || !stage) return;
    const rect = stage.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(93, ((e.clientY - rect.top) / rect.height) * 100));
    onChange({
      ...settings,
      mobileLayout: {
        ...settings.mobileLayout,
        [id]: {
          ...settings.mobileLayout[id],
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
        },
      },
    });
  };

  const handleStagePointerUp = () => {
    draggingRef.current = null;
  };

  const selectedCtrl = settings.mobileLayout[selectedMobileId];

  const updateSelectedMobile = (patch: Partial<ControlsSettings['mobileLayout'][MobileControlId]>) => {
    onChange({
      ...settings,
      mobileLayout: {
        ...settings.mobileLayout,
        [selectedMobileId]: { ...selectedCtrl, ...patch },
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl font-display font-bold text-white">Personalizar Controles (PC y Móvil)</h2>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
            <span>Reasigna teclas de teclado o arrastra y redimensiona los botones táctiles.</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 font-semibold">
              {device.formFactor === 'mobile' ? (
                <Smartphone className="w-3 h-3" />
              ) : device.formFactor === 'tablet' ? (
                <Tablet className="w-3 h-3" />
              ) : (
                <Monitor className="w-3 h-3" />
              )}
              Detectado: {device.label} · {device.viewportWidth}×{device.viewportHeight}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-[#0B0E14] p-1 rounded-lg border border-white/10">
            <button
              onClick={() => setSubTab('pc')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                subTab === 'pc' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" /> Controles PC
            </button>
            <button
              onClick={() => setSubTab('mobile')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                subTab === 'mobile' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> HUD Móvil (Mover)
            </button>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              Listo
            </button>
          )}
        </div>
      </div>

      {subTab === 'pc' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Keybinds Grid */}
          <div className="lg:col-span-8 bg-[#121721] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-display font-bold text-white">Asignación de Teclas</h3>
              <button
                onClick={() => {
                  onChange({ ...settings, pcKeys: { ...DEFAULT_PC_KEYS } });
                  audioFX.playUiTick(720);
                }}
                className="text-xs text-slate-400 hover:text-amber-400 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restablecer teclas
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PC_ACTIONS.map((action) => {
                const isListening = listeningAction === action;
                return (
                  <div
                    key={action}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#0B0E14] border border-white/10"
                  >
                    <span className="text-xs font-medium text-slate-200">{PC_ACTION_LABELS[action]}</span>
                    <button
                      onClick={() => setListeningAction(isListening ? null : action)}
                      className={`min-w-[82px] px-3 py-1 rounded text-xs font-mono-num font-bold transition-colors ${
                        isListening
                          ? 'bg-amber-500 text-black'
                          : 'bg-[#1A2130] text-amber-400 border border-white/10 hover:border-amber-500/60'
                      }`}
                    >
                      {isListening ? 'Pulsa tecla...' : formatKeyCode(settings.pcKeys[action])}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mouse & Crosshair Panel */}
          <div className="lg:col-span-4 bg-[#121721] border border-white/10 rounded-xl p-5 space-y-5">
            <h3 className="text-sm font-display font-bold text-white">Ratón y Mira</h3>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Sensibilidad Ratón</span>
                <span className="font-mono-num text-amber-400">{settings.mouseSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.25"
                max="3.0"
                step="0.05"
                value={settings.mouseSensitivity}
                onChange={(e) => onChange({ ...settings, mouseSensitivity: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Tamaño de Mira</span>
                <span className="font-mono-num text-amber-400">{settings.crosshairSize}px</span>
              </div>
              <input
                type="range"
                min="6"
                max="18"
                step="1"
                value={settings.crosshairSize}
                onChange={(e) => onChange({ ...settings, crosshairSize: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-2">Color de Mira</label>
              <div className="flex items-center gap-2">
                {['#22D3EE', '#22C55E', '#F59E0B', '#EF4444', '#EC4899', '#FFFFFF'].map((c) => (
                  <button
                    key={c}
                    onClick={() => onChange({ ...settings, crosshairColor: c })}
                    className={`w-7 h-7 rounded border-2 ${
                      settings.crosshairColor === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between pt-2 border-t border-white/10 cursor-pointer">
              <span className="text-xs text-slate-200">Invertir Eje Y</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => onChange({ ...settings, invertY: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Draggable Mobile Layout Canvas */}
          <div className="lg:col-span-8 bg-[#121721] border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300 flex items-center gap-1.5">
                <Move className="w-4 h-4 text-amber-400" />
                <span>Arrastra cualquier botón o joystick para reubicarlo en pantalla</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    onChange({
                      ...settings,
                      mobileMode: 'auto',
                      touchLookSensitivity: device.formFactor === 'tablet' ? 1.0 : 1.15,
                      mobileLayout: getRecommendedMobileLayout(device.formFactor),
                    });
                    audioFX.playUiTick(920);
                  }}
                  className="text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1 font-semibold"
                >
                  <Wand2 className="w-3.5 h-3.5" /> Ajustar a {device.formFactor === 'tablet' ? 'Tablet' : device.formFactor === 'mobile' ? 'Móvil' : 'Dispositivo'}
                </button>
                <button
                  onClick={() => {
                    onChange({
                      ...settings,
                      mobileLayout: JSON.parse(JSON.stringify(DEFAULT_MOBILE_LAYOUT)),
                    });
                    audioFX.playUiTick(720);
                  }}
                  className="text-xs text-slate-400 hover:text-amber-400 flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restablecer
                </button>
              </div>
            </div>

            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={handleStagePointerUp}
              className="relative w-full aspect-video bg-[#0B0E14] rounded-xl border border-white/15 overflow-hidden touch-none select-none"
            >
              {/* Mock tactical horizon grid */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }}
              />
              {/* Center crosshair indicator */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-cyan-400/60 pointer-events-none" />

              {MOBILE_IDS.map((id) => {
                const cfg = settings.mobileLayout[id];
                const isSelected = selectedMobileId === id;
                const isJoy = id === 'joystick';
                return (
                  <button
                    key={id}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                      setSelectedMobileId(id);
                      draggingRef.current = id;
                    }}
                    style={{
                      left: `${cfg.x}%`,
                      top: `${cfg.y}%`,
                      transform: `translate(-50%, -50%) scale(${cfg.scale})`,
                      opacity: cfg.visible ? cfg.opacity : 0.25,
                    }}
                    className={`absolute flex items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
                      isJoy
                        ? 'w-20 h-20 rounded-full border-2 bg-slate-800/60'
                        : id === 'fire'
                        ? 'w-14 h-14 rounded-full border-2 bg-amber-500/30'
                        : 'w-11 h-11 rounded-full border bg-slate-900/80'
                    } ${isSelected ? 'border-amber-400 ring-2 ring-amber-400/50 z-20' : 'border-white/30 z-10'}`}
                  >
                    <span className="text-[10px] font-bold text-white text-center leading-tight px-1">
                      {isJoy ? 'MOVER' : MOBILE_CONTROL_LABELS[id].split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Selected Button Properties & Mode */}
          <div className="lg:col-span-4 bg-[#121721] border border-white/10 rounded-xl p-5 space-y-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Modo de Botones Táctiles</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'auto' as const, label: 'Auto' },
                  { id: 'always' as const, label: 'Siempre' },
                  { id: 'off' as const, label: 'Solo PC' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onChange({ ...settings, mobileMode: opt.id })}
                    className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      settings.mobileMode === opt.id
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Sensibilidad Cámara Táctil</span>
                <span className="font-mono-num text-amber-400">{settings.touchLookSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.4"
                max="2.5"
                step="0.1"
                value={settings.touchLookSensitivity}
                onChange={(e) => onChange({ ...settings, touchLookSensitivity: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Botón: {MOBILE_CONTROL_LABELS[selectedMobileId]}
                </span>
                <button
                  onClick={() => updateSelectedMobile({ visible: !selectedCtrl.visible })}
                  className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 ${
                    selectedCtrl.visible
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {selectedCtrl.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {selectedCtrl.visible ? 'Visible' : 'Oculto'}
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Tamaño</span>
                  <span className="font-mono-num text-amber-400">{Math.round(selectedCtrl.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.65"
                  max="1.5"
                  step="0.05"
                  value={selectedCtrl.scale}
                  onChange={(e) => updateSelectedMobile({ scale: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Opacidad</span>
                  <span className="font-mono-num text-amber-400">{Math.round(selectedCtrl.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.3"
                  max="1.0"
                  step="0.05"
                  value={selectedCtrl.opacity}
                  onChange={(e) => updateSelectedMobile({ opacity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="text-[11px] text-slate-500 font-mono-num">
                Posición: X {selectedCtrl.x}% · Y {selectedCtrl.y}%
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
