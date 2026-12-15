export type PcKeyAction =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'walk'
  | 'reload'
  | 'inspect'
  | 'interact'
  | 'buy'
  | 'voice'
  | 'slot1'
  | 'slot2'
  | 'slot3'
  | 'slot4'
  | 'slot5'
  | 'slot6';

export type MobileControlId =
  | 'joystick'
  | 'fire'
  | 'aim'
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'knife'
  | 'switchWeapon'
  | 'grenade'
  | 'interact'
  | 'buy';

export interface MobileControlLayout {
  x: number; // percentage 0-100 from left
  y: number; // percentage 0-100 from top
  scale: number; // 0.65 - 1.5
  opacity: number; // 0.3 - 1.0
  visible: boolean;
}

export interface ControlsSettings {
  pcKeys: Record<PcKeyAction, string>;
  mouseSensitivity: number;
  touchLookSensitivity: number;
  invertY: boolean;
  crosshairColor: string;
  crosshairSize: number;
  mobileMode: 'auto' | 'always' | 'off';
  mobileLayout: Record<MobileControlId, MobileControlLayout>;
}

export const PC_ACTION_LABELS: Record<PcKeyAction, string> = {
  forward: 'Avanzar',
  backward: 'Retroceder',
  left: 'Mover Izquierda',
  right: 'Mover Derecha',
  jump: 'Saltar',
  crouch: 'Agacharse',
  walk: 'Caminar Sigilo',
  reload: 'Recargar Arma',
  inspect: 'Inspeccionar Skin',
  interact: 'Plantar / Desactivar C4',
  buy: 'Abrir Tienda de Compra',
  voice: 'Hablar por Micrófono',
  slot1: 'Arma Principal',
  slot2: 'Pistola',
  slot3: 'Cuchillo',
  slot4: 'Granada HE',
  slot5: 'Granada de Humo',
  slot6: 'Granada Flashbang',
};

export const MOBILE_CONTROL_LABELS: Record<MobileControlId, string> = {
  joystick: 'Joystick Movimiento',
  fire: 'Disparar',
  aim: 'Mira / Zoom',
  jump: 'Saltar',
  crouch: 'Agacharse',
  reload: 'Recargar',
  knife: 'Cuchillo',
  switchWeapon: 'Cambiar Arma',
  grenade: 'Lanzar Granada',
  interact: 'Plantar / Desactivar',
  buy: 'Tienda',
};

export const DEFAULT_PC_KEYS: Record<PcKeyAction, string> = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  walk: 'ShiftLeft',
  reload: 'KeyR',
  inspect: 'KeyF',
  interact: 'KeyE',
  buy: 'KeyB',
  voice: 'KeyV',
  slot1: 'Digit1',
  slot2: 'Digit2',
  slot3: 'Digit3',
  slot4: 'Digit4',
  slot5: 'Digit5',
  slot6: 'Digit6',
};

export const DEFAULT_MOBILE_LAYOUT: Record<MobileControlId, MobileControlLayout> = {
  joystick: { x: 14, y: 74, scale: 1.05, opacity: 0.85, visible: true },
  fire: { x: 86, y: 68, scale: 1.15, opacity: 0.9, visible: true },
  aim: { x: 74, y: 56, scale: 0.95, opacity: 0.85, visible: true },
  jump: { x: 91, y: 46, scale: 0.95, opacity: 0.85, visible: true },
  crouch: { x: 74, y: 78, scale: 0.9, opacity: 0.85, visible: true },
  reload: { x: 87, y: 86, scale: 0.9, opacity: 0.85, visible: true },
  knife: { x: 64, y: 86, scale: 0.85, opacity: 0.8, visible: true },
  switchWeapon: { x: 52, y: 86, scale: 0.85, opacity: 0.85, visible: true },
  grenade: { x: 64, y: 68, scale: 0.85, opacity: 0.85, visible: true },
  interact: { x: 50, y: 66, scale: 0.95, opacity: 0.9, visible: true },
  buy: { x: 26, y: 54, scale: 0.85, opacity: 0.85, visible: true },
};

const STORAGE_KEY = 'cubostrike_controls_v2';

export function getDefaultControlsSettings(): ControlsSettings {
  return {
    pcKeys: { ...DEFAULT_PC_KEYS },
    mouseSensitivity: 1.0,
    touchLookSensitivity: 1.1,
    invertY: false,
    crosshairColor: '#22D3EE',
    crosshairSize: 10,
    mobileMode: 'auto',
    mobileLayout: JSON.parse(JSON.stringify(DEFAULT_MOBILE_LAYOUT)),
  };
}

export function loadControlsSettings(): ControlsSettings {
  const def = getDefaultControlsSettings();
  if (typeof window === 'undefined') return def;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<ControlsSettings>;
    return {
      ...def,
      ...parsed,
      pcKeys: { ...def.pcKeys, ...(parsed.pcKeys || {}) },
      mobileLayout: { ...def.mobileLayout, ...(parsed.mobileLayout || {}) },
    };
  } catch {
    return def;
  }
}

export function saveControlsSettings(settings: ControlsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Espacio',
    ControlLeft: 'Ctrl Izq',
    ControlRight: 'Ctrl Der',
    ShiftLeft: 'Shift Izq',
    ShiftRight: 'Shift Der',
    AltLeft: 'Alt Izq',
    Tab: 'Tab',
    Enter: 'Enter',
  };
  return map[code] || code;
}

export function getRecommendedMobileLayout(
  formFactor: 'mobile' | 'tablet' | 'desktop'
): Record<MobileControlId, MobileControlLayout> {
  const base: Record<MobileControlId, MobileControlLayout> = JSON.parse(
    JSON.stringify(DEFAULT_MOBILE_LAYOUT)
  );
  if (formFactor === 'tablet') {
    base.joystick.scale = 1.15;
    base.joystick.x = 12;
    base.joystick.y = 76;
    base.fire.scale = 1.2;
    base.fire.x = 88;
    base.fire.y = 72;
  } else if (formFactor === 'mobile') {
    base.joystick.scale = 1.0;
    base.fire.scale = 1.12;
  }
  return base;
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const hasFine = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return hasTouch && !hasFine;
}
