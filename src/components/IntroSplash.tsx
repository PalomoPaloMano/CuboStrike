import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import { audioFX } from '../client/audio';

interface IntroSplashProps {
  onFinish: () => void;
}

const INTRO_DURATION_MS = 3200;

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
        finishTimer = window.setTimeout(() => onFinishRef.current(), 380);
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
    setTimeout(() => onFinishRef.current(), 220);
  };

  const statusText =
    progress < 30
      ? 'Inicializando motor táctico voxel 3D...'
      : progress < 65
      ? 'Cargando 10 mapas ampliados y Modo Entrenamiento...'
      : progress < 90
      ? 'Sincronizando Ranking Global y 22 rangos...'
      : 'Escuadrón desplegado · Listo para combatir';

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 bg-[#07090D] flex flex-col items-center justify-center overflow-hidden select-none px-6"
        >
          {/* Controlled ambient radial depth */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: [0.15, 0.28, 0.2], scale: [0.9, 1.06, 1] }}
            transition={{ duration: 2.8, ease: 'easeInOut' }}
            className="absolute w-[620px] h-[620px] rounded-full bg-amber-500/15 blur-3xl pointer-events-none"
          />

          {/* Architectural voxel grid */}
          <motion.div
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 0.16, scale: 1 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(245,158,11,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,158,11,0.22) 1px, transparent 1px)',
              backgroundSize: '52px 52px',
            }}
          />

          {/* Precision laser scan sweep */}
          <motion.div
            initial={{ y: '-48vh', opacity: 0 }}
            animate={{ y: '48vh', opacity: [0, 0.75, 0] }}
            transition={{ duration: 1.8, delay: 0.15, ease: 'easeInOut' }}
            className="absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400 to-transparent pointer-events-none"
          />

          {/* Center Emblem & Title */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-2xl w-full">
            <motion.div
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative mb-6 w-20 h-20 flex items-center justify-center"
            >
              <motion.svg
                viewBox="0 0 80 80"
                className="w-20 h-20 text-amber-400"
                initial={{ rotate: -45 }}
                animate={{ rotate: 0 }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              >
                <rect
                  x="8"
                  y="8"
                  width="64"
                  height="64"
                  rx="8"
                  fill="#121721"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeOpacity="0.7"
                />
                <path
                  d="M40 18V28M40 52V62M18 40H28M52 40H62"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="square"
                />
                <rect x="36" y="36" width="8" height="8" fill="#F59E0B" />
              </motion.svg>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.5 }}
              className="text-[11px] uppercase tracking-[0.28em] text-amber-400 font-semibold mb-2"
            >
              Edición Táctica Ampliada · Temporada 2026
            </motion.div>

            <motion.h1
              initial={{ y: 20, opacity: 0, letterSpacing: '0.14em' }}
              animate={{ y: 0, opacity: 1, letterSpacing: '-0.02em' }}
              transition={{ delay: 0.25, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="text-5xl sm:text-7xl font-display font-bold leading-none text-balance"
            >
              <span className="text-white">CUBO</span>
              <span className="text-amber-500">STRIKE</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.55 }}
              className="text-sm sm:text-base text-slate-300 mt-3 max-w-lg text-balance"
            >
              Escenarios 50% más grandes, fase de compra táctica de 20 segundos, entrenamiento libre y clasificación mundial en 22 rangos.
            </motion.p>

            {/* Clean architectural divider metrics */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.85, duration: 0.5 }}
              className="mt-7 grid grid-cols-3 divide-x divide-white/10 w-full max-w-lg border-y border-white/10 py-3 text-xs"
            >
              <div className="px-3">
                <div className="font-mono-num font-bold text-amber-400 text-sm">10 Mapas +50%</div>
                <div className="text-slate-400 text-[11px]">Escala Ampliada</div>
              </div>
              <div className="px-3">
                <div className="font-mono-num font-bold text-white text-sm">22 Rangos</div>
                <div className="text-slate-400 text-[11px]">Ranking Mundial</div>
              </div>
              <div className="px-3">
                <div className="font-mono-num font-bold text-emerald-400 text-sm">20s Compra</div>
                <div className="text-slate-400 text-[11px]">Entrenamiento Libre</div>
              </div>
            </motion.div>

            {/* Progress Bar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45 }}
              className="w-full max-w-md mt-8"
            >
              <div className="h-1.5 bg-[#121721] rounded-full overflow-hidden">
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
            className="absolute bottom-7 right-7 px-4 py-2 rounded-lg bg-[#121721] hover:bg-[#1A2130] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <span>Saltar intro</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
