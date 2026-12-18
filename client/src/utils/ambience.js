class AmbienceEngine {
  constructor() {
    this.ctx = null;
    this.rainGain = null;
    this.vinylGain = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    // --- 1. Soft Rain (Filtered Pink/Brown Noise) ---
    const rainLen = this.ctx.sampleRate * 4;
    const rainBuf = this.ctx.createBuffer(2, rainLen, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = rainBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < rainLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
    }

    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1400;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    rainSrc.start();

    // --- 2. Warm Vinyl Crackle ---
    const vinylLen = this.ctx.sampleRate * 5;
    const vinylBuf = this.ctx.createBuffer(2, vinylLen, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = vinylBuf.getChannelData(ch);
      for (let i = 0; i < vinylLen; i++) {
        let sample = (Math.random() * 2 - 1) * 0.008;
        const r = Math.random();
        if (r > 0.9993) sample += (Math.random() * 2 - 1) * 0.42;
        else if (r > 0.997) sample += (Math.random() * 2 - 1) * 0.12;
        out[i] = sample;
      }
    }

    const vinylSrc = this.ctx.createBufferSource();
    vinylSrc.buffer = vinylBuf;
    vinylSrc.loop = true;

    const vinylBand = this.ctx.createBiquadFilter();
    vinylBand.type = 'bandpass';
    vinylBand.frequency.value = 2600;
    vinylBand.Q.value = 0.7;

    this.vinylGain = this.ctx.createGain();
    this.vinylGain.gain.value = 0;

    vinylSrc.connect(vinylBand);
    vinylBand.connect(this.vinylGain);
    this.vinylGain.connect(this.ctx.destination);
    vinylSrc.start();

    this.initialized = true;
  }

  setRain(level0to100) {
    if (level0to100 > 0) this.init();
    if (!this.rainGain || !this.ctx) return;
    const gain = (level0to100 / 100) * 0.55;
    this.rainGain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.12);
  }

  setVinyl(level0to100) {
    if (level0to100 > 0) this.init();
    if (!this.vinylGain || !this.ctx) return;
    const gain = (level0to100 / 100) * 0.5;
    this.vinylGain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.12);
  }
}

export const ambienceEngine = new AmbienceEngine();
