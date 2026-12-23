// ============================================================
// Ant Guardians V2 — Studio Layered Web Audio Synth, Dynamic BGM & Haptics
// Separate SFX / BGM toggles, pre-baked noise buffer, lookahead BGM scheduler
// ============================================================

class V2Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this._noiseBuf = null;
    this.sfxMuted = false;
    this.bgmMuted = false;
    this._lastPlayed = {};

    // Lookahead BGM scheduler state
    this._bgmTheme = null;      // "lobby" | "battle" | "boss" | null
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._nextNoteTime = 0;
    this._appHidden = false;
    this._adMuted = false;
    this._platformMuted = false;
  }

  _isSuspended() {
    return !!(this._appHidden || this._adMuted || this._platformMuted);
  }

  _syncSuspendState() {
    const suspended = this._isSuspended();
    if (suspended) {
      this._stopBgmTimer();
      if (this.master && this.ctx) {
        try { this.master.gain.setValueAtTime(0, this.ctx.currentTime); } catch (_) {}
      }
      if (this.ctx && this.ctx.state === "running") {
        try { this.ctx.suspend(); } catch (_) {}
      }
    } else {
      if (this.master && this.ctx) {
        try { this.master.gain.setValueAtTime(0.85, this.ctx.currentTime); } catch (_) {}
      }
      if (this.ctx && this.ctx.state === "suspended") {
        try { this.ctx.resume(); } catch (_) {}
      }
      if (!this.bgmMuted && this._bgmTheme && this.ctx) {
        this._nextNoteTime = this.ctx.currentTime + 0.06;
        this._startBgmTimer();
      }
    }
  }

  // Backwards-compatible alias for save.muted / legacy tests
  get muted() { return this.sfxMuted; }
  set muted(val) {
    this.sfxMuted = !!val;
    if (this.sfxGain && this.ctx) {
      try { this.sfxGain.gain.setValueAtTime(this.sfxMuted ? 0 : 0.85, this.ctx.currentTime); } catch (_) {}
    }
  }

  setBgmMuted(val) {
    this.bgmMuted = !!val;
    if (this.bgmGain && this.ctx) {
      try { this.bgmGain.gain.setValueAtTime(this.bgmMuted ? 0 : 0.34, this.ctx.currentTime); } catch (_) {}
    }
    if (this.bgmMuted) {
      this._stopBgmTimer();
    } else if (this._bgmTheme && !this._isSuspended()) {
      this.unlock();
      this._startBgmTimer();
    }
  }

  setAppHidden(hidden) {
    this._appHidden = !!hidden;
    this._syncSuspendState();
  }

  setAdMuted(muted) {
    this._adMuted = !!muted;
    this._syncSuspendState();
  }

  setPlatformMuted(muted) {
    this._platformMuted = !!muted;
    this._syncSuspendState();
  }

  unlock() {
    if (this.sfxMuted && this.bgmMuted) return;
    if (typeof window === "undefined") return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const suspended = this._isSuspended();
      if (!this.ctx) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(suspended ? 0 : 0.85, this.ctx.currentTime);
        this.master.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.setValueAtTime(this.sfxMuted ? 0 : 0.85, this.ctx.currentTime);
        this.sfxGain.connect(this.master);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(this.bgmMuted ? 0 : 0.34, this.ctx.currentTime);
        this.bgmGain.connect(this.master);

        // Pre-bake 0.35s white noise buffer once (zero per-frame allocations!)
        const sampleRate = this.ctx.sampleRate || 44100;
        const len = Math.floor(sampleRate * 0.35);
        const buf = this.ctx.createBuffer(1, len, sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        this._noiseBuf = buf;
      }
      if (suspended) {
        if (this.master) {
          try { this.master.gain.setValueAtTime(0, this.ctx.currentTime); } catch (_) {}
        }
        if (this.ctx.state === "running") {
          try { this.ctx.suspend(); } catch (_) {}
        }
        return;
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      if (!this.bgmMuted && this._bgmTheme && !this._bgmTimer) {
        this._startBgmTimer();
      }
    } catch (_) {}
  }

  throttle(key, ms = 55) {
    const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (this._lastPlayed[key] && now - this._lastPlayed[key] < ms) return false;
    this._lastPlayed[key] = now;
    return true;
  }

  // ---- Core Multi-Voice Synth Primitives ----
  _voice(freq, opts = {}) {
    if (!this.ctx || !this.sfxGain || this._isSuspended()) return;
    const {
      dest = this.sfxGain,
      type = "triangle",
      dur = 0.12,
      vol = 0.14,
      pitchEnd = null,
      delay = 0,
      attack = 0.008,
      detune = 0
    } = opts;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(35, freq), t);
      if (detune) osc.detune.setValueAtTime(detune, t);
      if (pitchEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(35, pitchEnd), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + Math.min(attack, dur * 0.3));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    } catch (_) {}
  }

  _noise(opts = {}) {
    if (!this.ctx || !this.sfxGain || !this._noiseBuf || this._isSuspended()) return;
    const { dur = 0.08, vol = 0.10, filterFreq = 1800, filterType = "bandpass", delay = 0 } = opts;
    try {
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterFreq, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.001, vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + Math.min(0.34, dur + 0.01));
    } catch (_) {}
  }

  // ---- Layered Studio SFX ----
  playTap() {
    if (this.sfxMuted) return;
    this.unlock();
    if (!this.throttle("tap", 40)) return;
    this._voice(540, { type: "triangle", dur: 0.045, vol: 0.09, pitchEnd: 740 });
    this._noise({ dur: 0.025, vol: 0.03, filterFreq: 2600 });
  }

  playSummon(rarity = "common") {
    this.unlock();
    if (this.sfxMuted || this._isSuspended()) { this.haptic(rarity === "epic" || rarity === "legendary" ? "build" : "tap"); return; }
    // Warm woody marimba pop base
    this._voice(220, { type: "sine", dur: 0.08, vol: 0.14, pitchEnd: 340 });
    if (rarity === "legendary") {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
        this._voice(f, { type: "triangle", dur: 0.22, vol: 0.16, delay: 0.02 + i * 0.045 });
        this._voice(f * 2, { type: "sine", dur: 0.16, vol: 0.06, delay: 0.04 + i * 0.045 });
      });
      this._noise({ dur: 0.10, vol: 0.06, filterFreq: 3800, filterType: "highpass", delay: 0.05 });
      this.haptic("build");
    } else if (rarity === "epic") {
      this._voice(523.25, { type: "triangle", dur: 0.16, vol: 0.16, delay: 0.02 });
      this._voice(659.25, { type: "triangle", dur: 0.18, vol: 0.15, delay: 0.07 });
      this._voice(1046.5, { type: "sine", dur: 0.24, vol: 0.14, delay: 0.12 });
      this._noise({ dur: 0.09, vol: 0.06, filterFreq: 3400, filterType: "highpass", delay: 0.05 });
      this.haptic("build");
    } else if (rarity === "rare") {
      this._voice(440, { type: "triangle", dur: 0.11, vol: 0.13, pitchEnd: 660, delay: 0.02 });
      this._voice(660, { type: "sine", dur: 0.14, vol: 0.11, delay: 0.06 });
      this.haptic("tap");
    } else {
      this._voice(392, { type: "triangle", dur: 0.075, vol: 0.11, pitchEnd: 523 });
      this.haptic("tap");
    }
  }

  playDig(comboIdx = 0) {
    this.unlock();
    if (!this.sfxMuted && !this._isSuspended()) {
      const pitchMul = 1 + Math.min(8, Math.max(0, comboIdx | 0)) * 0.04;
      this._noise({ dur: 0.065, vol: 0.10, filterFreq: 900 * pitchMul, filterType: "lowpass" });
      this._voice(260 * pitchMul, { type: "triangle", dur: 0.06, vol: 0.11, pitchEnd: 410 * pitchMul });
    }
    this.haptic("tap");
  }

  playFill() {
    this.unlock();
    if (!this.sfxMuted && !this._isSuspended()) {
      this._noise({ dur: 0.06, vol: 0.08, filterFreq: 520, filterType: "lowpass" });
      this._voice(160, { type: "sine", dur: 0.075, vol: 0.12, pitchEnd: 95 });
    }
    this.haptic("tap");
  }

  playMerge(rarity = "rare") {
    this.unlock();
    if (!this.sfxMuted && !this._isSuspended()) {
      const chords = {
        rare:      [523.25, 659.25, 783.99],          // C major triad
        epic:      [659.25, 830.61, 987.77],          // E major triad
        legendary: [783.99, 987.77, 1174.66, 1567.98] // G major + high bell
      };
      const notes = chords[rarity] || chords.rare;
      this._voice(360, { type: "triangle", dur: 0.08, vol: 0.13, pitchEnd: notes[0] });
      notes.forEach((f, i) => {
        this._voice(f, { type: i === notes.length - 1 ? "sine" : "triangle", dur: 0.18, vol: 0.15, delay: 0.05 + i * 0.055 });
      });
      this._noise({ dur: 0.08, vol: 0.05, filterFreq: 4200, filterType: "highpass", delay: 0.09 });
    }
    this.haptic("build");
  }

  playBossKill() {
    this.unlock();
    if (!this.sfxMuted && !this._isSuspended()) {
      this._voice(98, { type: "sawtooth", dur: 0.36, vol: 0.20, pitchEnd: 48 });
      this._noise({ dur: 0.22, vol: 0.12, filterFreq: 950, filterType: "lowpass" });
      [1174.66, 1396.91, 1567.98].forEach((f, i) => {
        this._voice(f, { type: "sine", dur: 0.12, vol: 0.11, delay: 0.09 + i * 0.075 });
      });
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._voice(f, { type: "triangle", dur: 0.26, vol: 0.13, delay: 0.14 + i * 0.065 });
      });
    }
    this.haptic("jackpot");
  }

  playRevive() {
    this.unlock();
    if (!this.sfxMuted && !this._isSuspended()) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this._voice(f, { type: "sine", dur: 0.34, vol: 0.14, delay: i * 0.07 });
        this._voice(f * 0.5, { type: "triangle", dur: 0.30, vol: 0.07, delay: i * 0.07 });
      });
    }
    this.haptic("jackpot");
  }

  playQueenHit() {
    if (!this.sfxMuted && !this._isSuspended() && this.ctx) {
      this._voice(135, { type: "sawtooth", dur: 0.16, vol: 0.16, pitchEnd: 70 });
      this._noise({ dur: 0.09, vol: 0.08, filterFreq: 480, filterType: "lowpass" });
    }
    this.haptic("error");
  }

  playMythic() {
    this.unlock();
    if (!this.sfxMuted) {
      // Sub-bass impact + brass chord + shimmering arpeggio
      this._voice(110, { type: "sawtooth", dur: 0.55, vol: 0.20, pitchEnd: 65 });
      this._voice(220, { type: "triangle", dur: 0.50, vol: 0.16, detune: 8 });
      this._noise({ dur: 0.24, vol: 0.12, filterFreq: 1200, filterType: "bandpass" });
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        this._voice(f, { type: "triangle", dur: 0.36, vol: 0.15, delay: 0.05 + i * 0.06 });
        this._voice(f * 2, { type: "sine", dur: 0.24, vol: 0.06, delay: 0.07 + i * 0.06 });
      });
    }
    this.haptic("jackpot");
  }

  playHit(isCrit = false) {
    if (this.sfxMuted || !this.ctx) return;
    if (!this.throttle(isCrit ? "crit" : "hit", isCrit ? 75 : 110)) return;
    if (isCrit) {
      this._voice(780, { type: "triangle", dur: 0.07, vol: 0.11, pitchEnd: 1180 });
      this._noise({ dur: 0.04, vol: 0.05, filterFreq: 3000 });
    } else {
      this._voice(190, { type: "sine", dur: 0.045, vol: 0.055, pitchEnd: 110 });
    }
  }

  playCoin() {
    if (this.sfxMuted || !this.ctx) return;
    if (!this.throttle("coin", 90)) return;
    this._voice(1174.66, { type: "sine", dur: 0.06, vol: 0.08 });
    this._voice(1567.98, { type: "sine", dur: 0.11, vol: 0.08, delay: 0.045 });
  }

  playClaim() {
    this.unlock();
    if (!this.sfxMuted) {
      [659.25, 880, 1046.5, 1318.5].forEach((f, i) => {
        this._voice(f, { type: "triangle", dur: 0.18, vol: 0.14, delay: i * 0.06 });
      });
    }
    this.haptic("success");
  }

  playBossAlert() {
    this.unlock();
    if (!this.sfxMuted) {
      // Detuned war-horn double blast
      [0, 0.26].forEach((d) => {
        this._voice(146.83, { type: "sawtooth", dur: 0.24, vol: 0.16, pitchEnd: 110, delay: d });
        this._voice(146.83, { type: "sawtooth", dur: 0.24, vol: 0.12, pitchEnd: 110, delay: d, detune: 14 });
        this._voice(220, { type: "triangle", dur: 0.22, vol: 0.10, pitchEnd: 165, delay: d });
      });
    }
    this.haptic("error");
  }

  playError() {
    if (!this.sfxMuted && this.ctx) {
      this._voice(195, { type: "sawtooth", dur: 0.09, vol: 0.11, pitchEnd: 135 });
      this._voice(155, { type: "triangle", dur: 0.11, vol: 0.09, pitchEnd: 115, delay: 0.05 });
    }
    this.haptic("error");
  }

  playVictory() {
    this.unlock();
    if (!this.sfxMuted) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        this._voice(f, { type: "triangle", dur: 0.34, vol: 0.16, delay: i * 0.095 });
        this._voice(f * 0.5, { type: "sine", dur: 0.36, vol: 0.10, delay: i * 0.095 });
      });
    }
    this.haptic("success");
  }

  playDefeat() {
    if (!this.sfxMuted && this.ctx) {
      [330, 293.66, 246.94, 196].forEach((f, i) => {
        this._voice(f, { type: "sawtooth", dur: 0.28, vol: 0.12, pitchEnd: f * 0.88, delay: i * 0.13 });
      });
    }
    this.haptic("error");
  }

  // ---- Dynamic Lookahead BGM Sequencer (Lobby / Battle / Boss) ----
  setBgmTheme(theme) {
    const next = (theme === "lobby" || theme === "battle" || theme === "boss") ? theme : null;
    if (next === this._bgmTheme) return;
    this._bgmTheme = next;
    this._bgmStep = 0;
    this._stopBgmTimer();
    if (!next || this.bgmMuted || this._isSuspended()) return;
    if (typeof window === "undefined" || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      try { this.ctx.resume(); } catch (_) {}
    }
    this._nextNoteTime = this.ctx.currentTime + 0.05;
    this._startBgmTimer();
  }

  stopBgm() {
    this._bgmTheme = null;
    this._stopBgmTimer();
  }

  _stopBgmTimer() {
    if (this._bgmTimer !== null) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _startBgmTimer() {
    if (this._bgmTimer !== null || !this.ctx || typeof window === "undefined") return;
    if (this.bgmMuted || this._isSuspended() || !this._bgmTheme) return;
    this._nextNoteTime = Math.max(this._nextNoteTime, this.ctx.currentTime + 0.04);
    this._bgmTimer = setInterval(() => this._tickBgm(), 90);
  }

  _tickBgm() {
    if (!this.ctx || !this.bgmGain || this.bgmMuted || this._isSuspended() || !this._bgmTheme) {
      this._stopBgmTimer();
      return;
    }
    if (this.ctx.state !== "running") return;

    // Prevent backlog oscillator burst after tab suspend / OS sleep!
    if (this._nextNoteTime < this.ctx.currentTime) {
      this._nextNoteTime = this.ctx.currentTime + 0.02;
    }

    const theme = this._bgmTheme;
    const stepDur = theme === "lobby" ? 0.26 : (theme === "boss" ? 0.165 : 0.195);
    const lookahead = 0.16;

    while (this._nextNoteTime < this.ctx.currentTime + lookahead) {
      this._scheduleBgmStep(theme, this._bgmStep, this._nextNoteTime, stepDur);
      this._nextNoteTime += stepDur;
      this._bgmStep = (this._bgmStep + 1) % 16;
    }
  }

  _scheduleBgmStep(theme, step, time, dur) {
    const playAt = (freq, type, length, vol) => {
      if (!freq || !this.ctx || !this.bgmGain) return;
      try {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, time);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(vol, time + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, time + length);
        osc.connect(g);
        g.connect(this.bgmGain);
        osc.start(time);
        osc.stop(time + length + 0.01);
      } catch (_) {}
    };

    if (theme === "lobby") {
      // Whimsical Forest Kalimba / Marimba (C major pentatonic)
      const mel = [523.25, 0, 659.25, 587.33, 783.99, 0, 659.25, 0, 587.33, 0, 659.25, 523.25, 440, 0, 392, 0];
      const bass = [130.81, 0, 0, 0, 196.00, 0, 0, 0, 146.83, 0, 0, 0, 196.00, 0, 0, 0];
      if (mel[step]) playAt(mel[step], "sine", dur * 1.4, 0.16);
      if (bass[step]) playAt(bass[step], "triangle", dur * 2.2, 0.14);
    } else if (theme === "battle") {
      // Upbeat Ant Colony March (D minor / Dorian heroic)
      const mel = [587.33, 0, 698.46, 880, 783.99, 0, 698.46, 659.25, 587.33, 0, 659.25, 698.46, 880, 0, 783.99, 0];
      const bass = [146.83, 0, 146.83, 0, 174.61, 0, 174.61, 0, 130.81, 0, 130.81, 0, 164.81, 0, 196.00, 0];
      if (mel[step]) playAt(mel[step], "triangle", dur * 0.85, 0.14);
      if (bass[step]) playAt(bass[step], "sine", dur * 1.1, 0.18);
    } else if (theme === "boss") {
      // Tense Boss Time-Attack Pulse (D minor phrygian drive)
      const mel = [293.66, 311.13, 293.66, 440, 293.66, 311.13, 466.16, 440, 349.23, 311.13, 293.66, 261.63, 293.66, 440, 466.16, 523.25];
      const bass = [73.42, 0, 73.42, 73.42, 87.31, 0, 87.31, 0, 77.78, 0, 77.78, 77.78, 82.41, 0, 110.0, 0];
      if (mel[step]) playAt(mel[step], "sawtooth", dur * 0.72, 0.08);
      if (bass[step]) playAt(bass[step], "triangle", dur * 0.95, 0.22);
    }
  }

  haptic(type = "tap") {
    if (typeof window !== "undefined" && window.NativeAntBridge && typeof window.NativeAntBridge.triggerHaptic === "function") {
      try { window.NativeAntBridge.triggerHaptic(type); } catch (_) {}
      return;
    }
    if (typeof navigator === "undefined" || !navigator.vibrate) return;
    try {
      if (type === "tap") navigator.vibrate(10);
      else if (type === "build") navigator.vibrate(22);
      else if (type === "success") navigator.vibrate([25, 20, 45]);
      else if (type === "jackpot") navigator.vibrate([45, 25, 80, 25, 110]);
      else if (type === "error") navigator.vibrate([35, 25, 35]);
    } catch (_) {}
  }
}

const v2Audio = new V2Audio();
