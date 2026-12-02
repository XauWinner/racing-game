// Sound, all generated in code with WebAudio: an engine hum tied to speed, skid
// noise, countdown beeps and a finish fanfare. No audio files, no network.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.started = false;
  }

  /** Create the context on the first user gesture (autoplay policy). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    const master = this.ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.16;
    master.connect(this.ctx.destination);
    this.master = master;
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(master);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Skid: looped noise through a bandpass.
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 800;
    band.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(master);
    noise.start();
    this.started = true;
  }

  /** Engine pitch and volume from speed (0..1) and throttle (0..1). */
  setEngine(speed01, throttle) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speed01 * 165 + throttle * 18;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.06 + speed01 * 0.03, t, 0.1);
  }

  /** Skid noise on (0..1) while drifting or scraping. */
  setSkid(amount) {
    if (!this.started) return;
    this.skidGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), this.ctx.currentTime, 0.08);
  }

  /** A short beep: countdown ticks and the go signal. */
  beep(freq, seconds = 0.14, volume = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  /** Finish fanfare: a rising arpeggio. */
  fanfare() {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => this.beep(freq, 0.22, 0.5), i * 130);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
    return this.muted;
  }
}
