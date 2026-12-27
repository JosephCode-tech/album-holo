/* ==========================================================================
   WAIFU HOLO GRIMOIRE — Procedural Web Audio Sound Engine
   Zero external audio dependencies: crisp paper flips, hardcover leather
   thuds, anime holographic crystal chimes, and UI feedback.
   ========================================================================== */

(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.volume = 0.65;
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
      if (!this.noiseBuffer && this.ctx) {
        const sampleRate = this.ctx.sampleRate;
        const length = sampleRate * 1.2;
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        // Warm pink-ish noise for realistic paper fiber friction
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.18) * 1.4;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    /**
     * Realistic glossy artbook page-flip swoosh + crisp paper settle
     */
    playPageFlip(forward = true) {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const vol = this.volume * 0.72;

      // Layer 1: Sweeping paper air friction
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.value = 1.6;
      const startFreq = forward ? 950 : 1450;
      const peakFreq = forward ? 2600 : 1900;
      const endFreq = forward ? 780 : 620;

      bandpass.frequency.setValueAtTime(startFreq, now);
      bandpass.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.14);
      bandpass.frequency.exponentialRampToValueAtTime(endFreq, now + 0.42);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * 0.65, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(vol * 0.35, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      noise.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + 0.48);

      // Layer 2: Soft glossy paper snap/settle near the end of turn
      const snap = ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(2200, now + 0.24);

      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.0001, now + 0.22);
      snapGain.gain.linearRampToValueAtTime(vol * 0.24, now + 0.28);
      snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);

      snap.connect(highpass);
      highpass.connect(snapGain);
      snapGain.connect(ctx.destination);

      snap.start(now + 0.21);
      snap.stop(now + 0.42);
    }

    /**
     * Warm leather-bound hardcover open / close thud + subtle sparkle
     */
    playHardcover(opening = true) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const vol = this.volume * 0.6;

      // Low resonant leather thud
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(opening ? 125 : 155, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

      const thudGain = ctx.createGain();
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(vol * 0.7, now + 0.015);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(thudGain);
      thudGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);

      // Pair with soft page whoosh
      this.playPageFlip(opening);

      // If opening, add a delicate magical anime shimmer note
      if (opening) {
        this._tone(880, now + 0.12, 0.42, vol * 0.14, 'sine');
        this._tone(1318.5, now + 0.18, 0.48, vol * 0.11, 'sine');
      }
    }

    /**
     * Crystalline anime holo sparkle chime (entering 360° 3D studio / switching holo)
     */
    playHoloSparkle() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const vol = this.volume * 0.24;
      const notes = [1046.5, 1318.5, 1567.98, 2093.0];

      notes.forEach((freq, idx) => {
        this._tone(freq, now + idx * 0.045, 0.38, vol * (1 - idx * 0.14), 'sine');
      });
    }

    /**
     * Celebratory gacha UR reveal chord when saving a new artwork
     */
    playRarityReveal() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const vol = this.volume * 0.32;
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];

      chord.forEach((freq, i) => {
        this._tone(freq, now + i * 0.055, 0.65, vol * 0.42, i % 2 === 0 ? 'sine' : 'triangle');
      });
    }

    /**
     * Soft tactile anime UI click
     */
    playClick() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      this._tone(740, now, 0.055, this.volume * 0.14, 'sine');
      this._tone(1180, now + 0.012, 0.05, this.volume * 0.09, 'triangle');
    }

    _tone(freq, startTime, duration, peakGain, type = 'sine') {
      const ctx = this.ctx;
      if (!ctx) return;

      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Sound = new SoundEngine();
})(window);
