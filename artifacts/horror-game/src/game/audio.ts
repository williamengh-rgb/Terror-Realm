class AudioEngine {
  private ctx: AudioContext | null = null;
  private ambientStarted = false;
  private masterGain: GainNode | null = null;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  private getMaster(): GainNode {
    const ctx = this.getCtx();
    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterGain.connect(ctx.destination);
    }
    return this.masterGain;
  }

  startAmbient() {
    if (this.ambientStarted) return;
    this.ambientStarted = true;
    const ctx = this.getCtx();
    const master = this.getMaster();

    // Deep rumble drone
    const droneOsc = ctx.createOscillator();
    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = 40;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.04;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 120;
    droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    droneOsc.start();

    // White noise for hiss
    const bufSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const nd = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) nd[i] = (Math.random() * 2 - 1) * 0.15;
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 300;
    noiseFilter.Q.value = 0.5;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.02;
    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSource.start();

    // Occasional low metallic scrape
    const scrapeInterval = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(60 + Math.random() * 40, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 1.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 400;
      f.Q.value = 8;
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t); o.stop(t + 1.5);
      setTimeout(scrapeInterval, 8000 + Math.random() * 12000);
    };
    setTimeout(scrapeInterval, 3000);

    // Distant whisper
    const whisperInterval = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      const bufSz = ctx.sampleRate * 1.5;
      const buf = ctx.createBuffer(1, bufSz, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufSz; i++) d[i] = (Math.random() * 2 - 1) * 0.3;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.value = 800; filt.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      src.connect(filt); filt.connect(g); g.connect(master);
      src.start(t);
      setTimeout(whisperInterval, 15000 + Math.random() * 20000);
    };
    setTimeout(whisperInterval, 5000);
  }

  playGunshot() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const dur = 0.2;
    const bufSz = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSz, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSz; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSz * 0.08));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    src.connect(g); g.connect(comp); comp.connect(master);
    src.start();
  }

  playEmptyClick() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ctx.currentTime + 0.05);
  }

  playMonsterGrowl() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(80 + Math.random() * 50, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 180; f.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.8);
  }

  playJumpScare() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const t = ctx.currentTime;

    // High pitch screech
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    const comp = ctx.createDynamicsCompressor();
    o.connect(g); g.connect(comp); comp.connect(master);
    o.start(t); o.stop(t + 0.6);

    // White noise burst
    const bufSz = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, bufSz, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSz; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSz * 0.15));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const ng = ctx.createGain(); ng.gain.value = 0.7;
    src.connect(ng); ng.connect(comp);
    src.start(t);
  }

  playHeartbeat() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const beat = (delay: number) => {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 70;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.2);
    };
    beat(0); beat(0.25);
  }

  playPickup() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(440, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.3);
  }

  playDescend() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 2.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + 2.5);
  }

  playFootstep() {
    const ctx = this.getCtx();
    const master = this.getMaster();
    const t = ctx.currentTime;
    const bufSz = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, bufSz, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSz; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSz * 0.3));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = ctx.createGain(); g.gain.value = 0.08;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }
}

export const audioEngine = new AudioEngine();
