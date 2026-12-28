export class SoundEngine {
  constructor(muted = false) {
    this.muted = muted;
    this.ctx = null;
    this.coinCombo = 0;
    this.lastCoinTime = 0;
    this.beatTimer = null;
    this.beatStep = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) {
      this.stopGroove();
    }
  }

  playTone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, gain = 0.15, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise({ duration = 0.14, gain = 0.12, highpass = 600 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start();
  }

  playCoin() {
    const now = performance.now();
    if (now - this.lastCoinTime < 450) {
      this.coinCombo = Math.min(this.coinCombo + 1, 10);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinTime = now;

    const base = 740 + this.coinCombo * 38;
    this.playTone({ freq: base, endFreq: base * 1.48, type: 'triangle', duration: 0.09, gain: 0.12 });
  }

  playJump(superJump = false) {
    this.playTone({
      freq: superJump ? 280 : 230,
      endFreq: superJump ? 760 : 540,
      type: 'sine',
      duration: superJump ? 0.2 : 0.14,
      gain: 0.14,
    });
  }

  playRoll() {
    this.playNoise({ duration: 0.14, gain: 0.1, highpass: 900 });
    this.playTone({ freq: 260, endFreq: 110, type: 'triangle', duration: 0.11, gain: 0.08 });
  }

  playLaneSwitch() {
    this.playTone({ freq: 310, endFreq: 420, type: 'sine', duration: 0.055, gain: 0.07 });
  }

  playPowerup() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'triangle', duration: 0.14, gain: 0.11, delay: idx * 0.05 });
    });
  }

  playBoardOn() {
    this.playTone({ freq: 240, endFreq: 680, type: 'sawtooth', duration: 0.18, gain: 0.09 });
    this.playTone({ freq: 480, endFreq: 960, type: 'triangle', duration: 0.2, gain: 0.1, delay: 0.06 });
  }

  playBoardBreak() {
    this.playNoise({ duration: 0.24, gain: 0.18, highpass: 350 });
    this.playTone({ freq: 520, endFreq: 130, type: 'sawtooth', duration: 0.24, gain: 0.14 });
  }

  playNearMiss() {
    this.playTone({ freq: 580, endFreq: 940, type: 'sine', duration: 0.1, gain: 0.09 });
    this.playTone({ freq: 880, endFreq: 1220, type: 'triangle', duration: 0.11, gain: 0.08, delay: 0.05 });
  }

  playMystery() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'sine', duration: 0.13, gain: 0.11, delay: idx * 0.045 });
    });
  }

  playStumble() {
    this.playNoise({ duration: 0.18, gain: 0.16, highpass: 240 });
    this.playTone({ freq: 220, endFreq: 95, type: 'sawtooth', duration: 0.18, gain: 0.12 });
    // Guard whistle chirp
    this.playTone({ freq: 1650, endFreq: 1920, type: 'sine', duration: 0.1, gain: 0.07, delay: 0.09 });
  }

  playCrash() {
    this.stopGroove();
    this.playNoise({ duration: 0.35, gain: 0.24, highpass: 120 });
    this.playTone({ freq: 180, endFreq: 48, type: 'sawtooth', duration: 0.35, gain: 0.18 });
    this.playTone({ freq: 1550, endFreq: 1380, type: 'sine', duration: 0.18, gain: 0.08, delay: 0.14 });
    this.playTone({ freq: 1550, endFreq: 1280, type: 'sine', duration: 0.22, gain: 0.08, delay: 0.36 });
  }

  startGroove() {
    if (this.muted || this.beatTimer) return;
    this.ensureContext();
    const bassNotes = [110, 110, 146.83, 130.81, 98, 98, 130.81, 164.81];
    this.beatTimer = window.setInterval(() => {
      if (this.muted) return;
      const step = this.beatStep % 16;
      this.beatStep++;

      // Kick on 0, 4, 8, 12
      if (step % 4 === 0) {
        this.playTone({ freq: 135, endFreq: 46, type: 'sine', duration: 0.11, gain: 0.08 });
      }
      // Hi-hat on offbeats
      if (step % 2 === 1) {
        this.playNoise({ duration: 0.04, gain: 0.025, highpass: 4800 });
      }
      // Bassline groove
      if (step % 2 === 0) {
        const note = bassNotes[(step / 2) % bassNotes.length];
        this.playTone({ freq: note, type: 'triangle', duration: 0.13, gain: 0.045 });
      }
    }, 155);
  }

  stopGroove() {
    if (this.beatTimer) {
      clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
  }
}
