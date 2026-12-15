import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Crosshair, ChevronRight, Shield, Mic, Sparkles } from 'lucide-react';
import { audioFX } from '../client/audio';

interface IntroSplashProps {
  onFinish: () => void;
}

const INTRO_DURATION_MS = 4800;

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    let finishTimer = 0;

    const step = (now: number) => {
      const pct = Math.min(100, ((now - start) / INTRO_DURATION_MS) * 100);
      setProgress(pct);
      if (pct < 100) {
        raf = requestAnimationFrame(step);
      } else {
        setExiting(true);
        finishTimer = window.setTimeout(() => onFinishRef.current(), 480);
      }
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(finishTimer);
    };
  }, []);

  const handleSkip = () => {
    audioFX.playUiTick(920);
    setExiting(true);
    setTimeout(() => onFinishRef.current(), 240);
  };

  const statusText =
    progress < 25
      ? 'Inicializando motor 3D voxel...'
      : progress < 55
      ? 'Cargando 10 mapas tácticos al azar...'
      : progress < 84
      ? 'Sincronizando skins, armas y chat de voz...'
      : 'Escuadrón listo · Entrando a CuboStrike';

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 bg-[#07090D] flex flex-col items-center justify-center overflow-hidden select-none px-6"
        >
          {/* Animated radial tactical glow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: [0.18, 0.36, 0.24], scale: [0.85, 1.08, 1] }}
            transition={{ duration: 3.6, ease: 'easeInOut' }}
            className="absolute w-[540px] h-[540px] rounded-full bg-amber-500/20 blur-3xl pointer-events-none"
          />

          {/* Animated voxel grid backdrop */}
          <motion.div
            initial={{ opacity: 0, scale: 1.18 }}
            animate={{ opacity: 0.2, scale: 1 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(245,158,11,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,158,11,0.18) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />

          {/* Horizontal tactical laser sweep */}
          <motion.div
            initial={{ y: '-50vh', opacity: 0 }}
            animate={{ y: '50vh', opacity: [0, 0.7, 0] }}
            transition={{ duration: 2.2, delay: 0.25, ease: 'easeInOut' }}
            className="absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent pointer-events-none"
          />

          {/* Center Emblem & Sweep */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-xl w-full">
            <div className="relative mb-6">
              <motion.div
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: [0.7, 1.15, 1], opacity: [0, 0.6, 0.25], rotate: 180 }}
                transition={{ duration: 2.8, ease: 'easeOut' }}
                className="absolute -inset-4 rounded-3xl border border-amber-500/40 pointer-events-none"
              />
              <motion.div
                initial={{ scale: 0.5, rotate: -65, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                className="w-24 h-24 rounded-2xl bg-[#121721] border-2 border-amber-500/80 flex items-center justify-center shadow-2xl shadow-amber-500/25"
              >
                <Crosshair className="w-12 h-12 text-amber-400" />
              </motion.div>
            </div>

            <motion.div
              initial={{ y: 28, opacity: 0, letterSpacing: '0.18em' }}
              animate={{ y: 0, opacity: 1, letterSpacing: '-0.02em' }}
              transition={{ delay: 0.35, duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-baseline justify-center gap-1.5"
            >
              <span className="text-5xl sm:text-7xl font-display font-bold text-white">
                CUBO
              </span>
              <span className="text-5xl sm:text-7xl font-display font-bold text-amber-500">
                STRIKE
              </span>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.85, duration: 0.7 }}
              className="text-sm sm:text-base text-slate-300 mt-3 max-w-md"
            >
              Combate táctico voxel multijugador, skins clásicas y despliegue automático en 10 mapas.
            </motion.p>

            {/* Feature highlights staged reveal */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.45, duration: 0.65 }}
              className="mt-6 grid grid-cols-3 gap-2.5 w-full max-w-md text-[11px]"
            >
              <div className="px-3 py-2 rounded-lg bg-[#121721]/90 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>10 Mapas al Azar</span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-[#121721]/90 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Rangos y Clanes</span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-[#121721]/90 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Chat de Voz</span>
              </div>
            </motion.div>

            {/* Progress Bar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.65 }}
              className="w-full max-w-sm mt-8"
            >
              <div className="h-2 bg-[#121721] rounded-full overflow-hidden border border-white/10">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(progress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-num mt-2">
                <span>{statusText}</span>
                <span className="text-amber-400 font-bold">{Math.round(progress)}%</span>
              </div>
            </motion.div>
          </div>

          <button
            onClick={handleSkip}
            className="absolute bottom-8 right-8 px-4 py-2 rounded-lg bg-[#121721] hover:bg-[#1A2130] border border-white/15 text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-colors"
          >
            <span>Saltar intro</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
