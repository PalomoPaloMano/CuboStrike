import type { WeaponId } from '../shared/gameData';

class TacticalAudio {
  private ctx: AudioContext | null = null;
  public masterVolume = 0.45;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private noiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playGunshot(weaponId: WeaponId, distance = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const attenuation = Math.max(0.06, 1 - distance / 65);
    const vol = this.masterVolume * attenuation;
    if (vol < 0.02) return;

    const now = ctx.currentTime;

    if (weaponId === 'knife' || weaponId === 'butterfly' || weaponId === 'm9bayonet' || weaponId === 'talon' || weaponId === 'stiletto') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(
        weaponId === 'stiletto' ? 680 : weaponId === 'butterfly' ? 620 : weaponId === 'talon' ? 560 : weaponId === 'm9bayonet' ? 420 : 480,
        now
      );
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
      return;
    }

    const isSuppressed = weaponId === 'usp' || weaponId === 'm4a1' || weaponId === 'mp5';
    const isSniper = weaponId === 'awp' || weaponId === 'scout' || weaponId === 'scar20';
    const isShotgun = weaponId === 'nova' || weaponId === 'xm1014' || weaponId === 'mag7';

    const dur = isSniper ? 0.34 : isShotgun ? 0.28 : isSuppressed ? 0.11 : 0.18;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx, dur);

    const filter = ctx.createBiquadFilter();
    filter.type = isSuppressed ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      weaponId === 'awp'
        ? 1400
        : isShotgun
        ? 1800
        : weaponId === 'ak47' || weaponId === 'galil' || weaponId === 'm249' || weaponId === 'negev'
        ? 2200
        : isSuppressed
        ? 1600
        : weaponId === 'mp7' || weaponId === 'bizon' || weaponId === 'cz75' || weaponId === 'vector'
        ? 3100
        : 2800,
      now
    );
    filter.frequency.exponentialRampToValueAtTime(200, now + dur);

    const nGain = ctx.createGain();
    const peak =
      weaponId === 'awp'
        ? 0.95
        : isShotgun
        ? 0.85
        : isSuppressed
        ? 0.35
        : weaponId === 'negev'
        ? 0.72
        : 0.65;
    nGain.gain.setValueAtTime(vol * peak, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);

    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = isSniper ? 'sawtooth' : 'sine';
    punch.frequency.setValueAtTime(
      weaponId === 'awp'
        ? 130
        : weaponId === 'scar20'
        ? 150
        : isShotgun
        ? 110
        : weaponId === 'deagle' || weaponId === 'r8'
        ? 195
        : weaponId === 'dualies' || weaponId === 'cz75' || weaponId === 'vector'
        ? 180
        : weaponId === 'm249' || weaponId === 'negev'
        ? 145
        : 160,
      now
    );
    punch.frequency.exponentialRampToValueAtTime(38, now + dur * 0.8);
    pGain.gain.setValueAtTime(vol * (isSniper || isShotgun ? 0.72 : 0.4), now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    punch.connect(pGain).connect(ctx.destination);
    punch.start(now);
    punch.stop(now + dur);
  }

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = headshot ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1650 : 950, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2300 : 620, now + 0.06);
    gain.gain.setValueAtTime(this.masterVolume * (headshot ? 0.55 : 0.32), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playReload() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 520 : 760, now + offset);
      gain.gain.setValueAtTime(this.masterVolume * 0.18, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.04);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    });
  }

  public playBombBeep() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    gain.gain.setValueAtTime(this.masterVolume * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playExplosion() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx, 0.75);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 0.75);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.masterVolume * 0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playSmokeHiss() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx, 1.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.masterVolume * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playFlashbang(intensity = 1) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx, 0.25);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(this.masterVolume * 0.65, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(nGain).connect(ctx.destination);
    noise.start(now);

    if (intensity > 0.25) {
      const ring = ctx.createOscillator();
      const rGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(3600, now);
      rGain.gain.setValueAtTime(this.masterVolume * 0.16 * intensity, now);
      rGain.gain.exponentialRampToValueAtTime(0.0005, now + 2.2 * intensity);
      ring.connect(rGain).connect(ctx.destination);
      ring.start(now);
      ring.stop(now + 2.25);
    }
  }

  public playFootstep() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx, 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.masterVolume * 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playUiTick(pitch = 880) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    gain.gain.setValueAtTime(this.masterVolume * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }
}

export const audioFX = new TacticalAudio();
