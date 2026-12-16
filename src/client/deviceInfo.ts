import { useEffect, useState } from 'react';

export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';
export type DeviceOS =
  | 'Android'
  | 'iOS'
  | 'iPadOS'
  | 'Windows'
  | 'macOS'
  | 'Linux'
  | 'ChromeOS'
  | 'Desconocido';
export type DevicePerformanceTier = 'high' | 'balanced' | 'low';

export interface DeviceProfile {
  formFactor: DeviceFormFactor;
  os: DeviceOS;
  browser: string;
  hasTouch: boolean;
  hasFinePointer: boolean;
  activeInput: 'touch' | 'mouse';
  orientation: 'landscape' | 'portrait';
  viewportWidth: number;
  viewportHeight: number;
  performanceTier: DevicePerformanceTier;
  isHybridTouchPC: boolean;
  isNativeAndroidApp: boolean;
  label: string;
}

export function triggerAndroidHaptic(ms: number = 35) {
  if (typeof window === 'undefined') return;
  try {
    const androidBridge = (window as unknown as { AndroidApp?: { vibrate?: (d: number) => void } }).AndroidApp;
    if (androidBridge?.vibrate) {
      androidBridge.vibrate(ms);
      return;
    }
    if (navigator.vibrate) {
      navigator.vibrate(ms);
    }
  } catch {}
}

function detectOS(ua: string, platform: string, maxTouchPoints: number): DeviceOS {
  if (/Android/i.test(ua)) return 'Android';
  if (/iPad/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'iPadOS';
  if (/iPhone|iPod/i.test(ua)) return 'iOS';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Win/i.test(platform) || /Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(platform) || /Linux/i.test(ua)) return 'Linux';
  return 'Desconocido';
}

function detectBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return 'Opera';
  if (/Firefox\//i.test(ua) || /FxiOS/i.test(ua)) return 'Firefox';
  if (/Chrome\//i.test(ua) || /CriOS/i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Navegador';
}

export function detectDeviceProfile(lastPointerInput?: 'touch' | 'mouse'): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      formFactor: 'desktop',
      os: 'Desconocido',
      browser: 'Navegador',
      hasTouch: false,
      hasFinePointer: true,
      activeInput: 'mouse',
      orientation: 'landscape',
      viewportWidth: 1280,
      viewportHeight: 720,
      performanceTier: 'high',
      isHybridTouchPC: false,
      isNativeAndroidApp: false,
      label: 'PC · Escritorio',
    };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const hasTouch = 'ontouchstart' in window || maxTouchPoints > 0;
  const hasFinePointer =
    window.matchMedia?.('(pointer: fine)').matches ||
    window.matchMedia?.('(any-pointer: fine)').matches ||
    false;
  const hasCoarsePrimary = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const minSide = Math.min(vw, vh);
  const maxSide = Math.max(vw, vh);
  const orientation: 'landscape' | 'portrait' = vw >= vh ? 'landscape' : 'portrait';

  const os = detectOS(ua, platform, maxTouchPoints);
  const browser = detectBrowser(ua);

  const isMobileUa = /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry|Mobile/i.test(ua);
  const isTabletUa = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));

  let formFactor: DeviceFormFactor = 'desktop';
  if (os === 'iOS' || isMobileUa || (hasTouch && hasCoarsePrimary && !hasFinePointer && minSide < 600)) {
    formFactor = 'mobile';
  } else if (
    os === 'iPadOS' ||
    isTabletUa ||
    (hasTouch && hasCoarsePrimary && !hasFinePointer && maxSide >= 600)
  ) {
    formFactor = 'tablet';
  } else if (hasTouch && !hasFinePointer && minSide < 900) {
    formFactor = minSide < 560 ? 'mobile' : 'tablet';
  }

  const isHybridTouchPC = formFactor === 'desktop' && hasTouch && hasFinePointer;

  const activeInput: 'touch' | 'mouse' =
    lastPointerInput ?? (formFactor === 'mobile' || formFactor === 'tablet' ? 'touch' : 'mouse');

  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
  let performanceTier: DevicePerformanceTier = 'high';
  if (formFactor === 'mobile' && (cores <= 4 || mem <= 3)) {
    performanceTier = 'low';
  } else if (formFactor !== 'desktop' || cores <= 4 || mem <= 4) {
    performanceTier = 'balanced';
  }

  const isNativeAndroidApp =
    Boolean((window as unknown as { AndroidApp?: unknown }).AndroidApp) ||
    /CuboStrikeAndroidApp/i.test(ua);

  const formLabel =
    isNativeAndroidApp
      ? 'Android App'
      : formFactor === 'mobile'
      ? 'Móvil'
      : formFactor === 'tablet'
      ? 'Tablet'
      : isHybridTouchPC
      ? 'PC Táctil'
      : 'PC';

  return {
    formFactor,
    os,
    browser,
    hasTouch,
    hasFinePointer,
    activeInput,
    orientation,
    viewportWidth: vw,
    viewportHeight: vh,
    performanceTier,
    isHybridTouchPC,
    isNativeAndroidApp,
    label: isNativeAndroidApp ? 'CuboStrike · Android APK' : os === 'Desconocido' ? formLabel : `${formLabel} · ${os}`,
  };
}

export function shouldShowMobileHud(
  mobileMode: 'auto' | 'always' | 'off',
  device: DeviceProfile
): boolean {
  if (mobileMode === 'always') return true;
  if (mobileMode === 'off') return false;
  if (device.formFactor === 'mobile' || device.formFactor === 'tablet') {
    return device.activeInput === 'touch' || !device.hasFinePointer;
  }
  return device.isHybridTouchPC && device.activeInput === 'touch';
}

export function useDeviceProfile(): DeviceProfile {
  const [lastInput, setLastInput] = useState<'touch' | 'mouse' | undefined>(undefined);
  const [profile, setProfile] = useState<DeviceProfile>(() => detectDeviceProfile());

  useEffect(() => {
    const sync = (nextInput?: 'touch' | 'mouse') => {
      setProfile(detectDeviceProfile(nextInput));
    };

    const onResize = () => sync(lastInput);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setLastInput('touch');
        sync('touch');
      } else if (e.pointerType === 'mouse') {
        setLastInput('mouse');
        sync('mouse');
      }
    };

    const mqFine = window.matchMedia?.('(pointer: fine)');
    const onMqChange = () => sync(lastInput);

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    mqFine?.addEventListener?.('change', onMqChange);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointerdown', onPointerDown);
      mqFine?.removeEventListener?.('change', onMqChange);
    };
  }, [lastInput]);

  return profile;
}
