// EMBER CANYON RUN — audio.js
// One job: synthesized sound. No audio files: the engine hum, wind, ring
// chime, star sparkle, thud, warning beep and landing roll are all built
// from oscillators and filtered noise with the Web Audio API. Sound starts
// on the first key press or click (browser autoplay rules) and M mutes.

export class FlightAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windSource = null;
    this.windGain = null;
    this.windFilter = null;
    this.muted = false;
    this.started = false;
  }

  ensureStarted() {
    if (this.started) {
      if (this.context && this.context.state === "suspended") {
        this.context.resume();
      }
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startEngineHum();
    this.startWind();
    this.started = true;
  }

  startEngineHum() {
    const ctx = this.context;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 82;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 2.2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  startWind() {
    const ctx = this.context;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < channel.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      channel[i] = last * 1.6;
    }
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = buffer;
    this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 640;
    this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSource.start();
  }

  // Called every frame while flying: pitch and loudness follow throttle and
  // airspeed, so the pilot can hear a stall coming and overspeed arriving.
  updateFlightSound(throttle, speedKt, flying) {
    if (!this.started) return;
    const now = this.context.currentTime;
    const engineTarget = flying ? 0.028 + throttle * 0.05 : 0.0;
    const windTarget = flying ? Math.min(0.11, speedKt / 1900) : 0.0;
    this.engineGain.gain.setTargetAtTime(engineTarget, now, 0.12);
    this.engineOsc.frequency.setTargetAtTime(64 + throttle * 58, now, 0.1);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.18);
    this.windFilter.frequency.setTargetAtTime(420 + speedKt * 3.4, now, 0.2);
  }

  tone(freq, durationSec, type, volume, slideTo) {
    if (!this.started) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + durationSec);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  noiseBurst(durationSec, volume, filterFreq) {
    if (!this.started) return;
    const ctx = this.context;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * durationSec, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) {
      channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  playRingChime(combo) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.32, "sine", 0.16);
    this.tone(base * 1.5, 0.42, "sine", 0.11);
  }

  playStarSparkle() {
    this.tone(1180, 0.16, "triangle", 0.12, 1760);
    this.tone(1560, 0.22, "sine", 0.08, 2090);
  }

  playFuelPickup() {
    this.tone(392, 0.14, "triangle", 0.13);
    window.setTimeout(() => this.tone(587, 0.2, "triangle", 0.13), 90);
  }

  playThud() {
    this.noiseBurst(0.28, 0.3, 300);
    this.tone(88, 0.3, "sine", 0.22, 44);
  }

  playNearMiss() {
    this.noiseBurst(0.18, 0.1, 2400);
  }

  playWarningBeep() {
    this.tone(988, 0.11, "square", 0.045);
  }

  playLegComplete() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, index) => {
      window.setTimeout(() => this.tone(freq, 0.34, "triangle", 0.13), index * 115);
    });
  }

  playLanding() {
    this.noiseBurst(0.7, 0.16, 900);
    const notes = [392, 523, 659, 784, 1047];
    notes.forEach((freq, index) => {
      window.setTimeout(() => this.tone(freq, 0.45, "triangle", 0.12), 160 + index * 130);
    });
  }

  playCrash() {
    this.noiseBurst(0.9, 0.38, 420);
    this.tone(130, 0.9, "sawtooth", 0.14, 36);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : 0.5;
    }
    return this.muted;
  }
}
