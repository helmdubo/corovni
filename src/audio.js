// Pitch arrays are continuous sweeps in Hz. Times are in AudioContext seconds.
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const clamp = (x, lo = 0) => Number.isFinite(x) ? Math.max(lo, Math.min(1, x)) : 0;
const MAX_VOICES = 14;
const VOLUME = 0.52;
const UI = new Set(['hover', 'click', 'select']);
const IMPORTANT = new Set(['start', 'bank', 'ko', 'respawn', 'checkpoint', 'win', 'lose']);
const COOLDOWN = { hover: 0.065, click: 0.025, hit: 0.032, boom: 0.12, ping: 0.15, win: 0.8, lose: 0.8 };

// A voice owns all the layers of one event. They share space, variation and release.
class Voice {
  constructor(audio, pan, level, priority, dry) {
    this.ctx = audio.ctx;
    this.noiseBuffer = audio.noiseBuffer;
    // Give all layers one render quantum to reach the audio thread together.
    this.time = this.ctx.currentTime + 128 / this.ctx.sampleRate;
    this.pitch = random(0.945, 1.055);
    this.priority = priority;
    this.sources = new Set();
    this.bus = this.ctx.createGain();
    this.bus.gain.value = level * random(0.94, 1);
    this.out = this.bus;
    if (this.ctx.createStereoPanner) {
      this.out = this.ctx.createStereoPanner();
      this.out.pan.value = clamp(pan, -1);
      this.bus.connect(this.out);
    }
    this.out.connect(dry ? audio.mix : audio.world);
    this.active = audio.voices;
    this.active.add(this);
  }

  tone(hz, duration, level, options = {}) {
    const osc = this.ctx.createOscillator();
    osc.type = options.wave || 'sine';
    this.layer(osc, osc, hz, duration, level, options);
  }

  noise(hz, duration, level, options = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = options.q ?? 0.85;
    src.connect(filter);
    this.layer(src, filter, hz, duration, level, options);
  }

  layer(source, node, hz, duration, level, { delay = 0, attack = 0.003, sweep = duration, soft = false }) {
    const start = this.time + delay;
    const end = start + duration;
    const path = Array.isArray(hz) ? hz : [hz];
    node.frequency.setValueAtTime(path[0] * this.pitch, start);
    for (let i = 1; i < path.length; ++i) {
      node.frequency.exponentialRampToValueAtTime(path[i] * this.pitch, start + sweep * i / (path.length - 1));
    }

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level, start + attack);
    if (!soft) env.gain.exponentialRampToValueAtTime(level * 0.006, end);
    env.gain.linearRampToValueAtTime(0, end + 0.004);
    node.connect(env);
    env.connect(this.bus);
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      if (!this.sources.size) {
        this.out.disconnect();
        this.active.delete(this);
      }
    };
    if (source.buffer) source.start(start, random(0, source.buffer.duration));
    else source.start(start);
    source.stop(end + 0.005);
  }

  release(now) {
    this.active.delete(this);
    this.bus.gain.setTargetAtTime(0, now, 0.004);
    for (const source of this.sources) source.stop(now + 0.02);
  }
}

// Shared materials. Metal has inharmonic partials, wood has a short hollow knock.
function metal(v, hz, duration, level, delay = 0) {
  v.tone(hz, duration, level, { delay });
  v.tone(hz * random(2.28, 2.41), duration * 0.53, level * 0.41, { delay });
  v.noise([5100, 2300], 0.065, level * 2, { delay });
}

function wood(v, hz, level, delay = 0) {
  v.tone([hz * 1.45, hz], 0.155, level, { delay, sweep: 0.028, wave: 'triangle' });
  v.noise([1900, 530], 0.105, level * 2.4, { delay, q: 1.45 });
}

const effects = {
  hover(v) {
    v.tone([1170, 830], 0.06, 0.055);
    v.noise(3700, 0.041, 0.081);
  },
  click(v) {
    wood(v, 305, 0.117);
    v.noise(3300, 0.041, 0.125, { delay: 0.024 });
  },
  select(v) {
    v.tone([625, 1030], 0.18, 0.092, { sweep: 0.045 });
    metal(v, 1680, 0.235, 0.044, 0.016);
  },
  join(v) {
    v.noise([560, 3500, 1100], 0.38, 0.18, { attack: 0.128 });
    v.tone([280, 610], 0.34, 0.078, { attack: 0.106, sweep: 0.19 });
    wood(v, 190, 0.118, 0.145);
  },
  start(v) {
    // A wooden gate unlatches and swings open.
    metal(v, 870, 0.29, 0.085);
    wood(v, 140, 0.18, 0.044);
    v.noise([320, 2450, 460], 0.66, 0.27, { attack: 0.21, soft: true });
    v.tone([182, 54], 0.64, 0.216, { delay: 0.18, sweep: 0.13 });
  },
  hit(v) {
    v.tone([195, 66], 0.21, 0.249, { sweep: 0.062 });
    v.noise([3200, 680], 0.135, 0.54);
    v.tone([530, 175], 0.084, 0.101, { wave: 'triangle' });
  },
  swing(v) {
    v.noise([410, 2550, 490], 0.255, 0.32, { attack: 0.105, soft: true });
    v.noise([4850, 1750], 0.175, 0.11, { delay: 0.047, q: 2.6, attack: 0.05 });
  },
  shot(v) {
    // Bowstring and the passing arrow.
    v.tone([410, 159], 0.245, 0.16, { wave: 'triangle', sweep: 0.081 });
    v.noise(3430, 0.07, 0.32);
    v.noise([1480, 5800, 2300], 0.225, 0.221, { delay: 0.014, attack: 0.06, q: 2.1 });
  },
  heal(v) {
    v.noise([900, 4400], 0.63, 0.088, { attack: 0.19, soft: true });
    v.tone([570, 1670], 0.088, 0.056, { attack: 0.015, sweep: 0.054 });
    v.tone([420, 930, 1080], 0.49, 0.066, { attack: 0.137 });
    v.tone([1270, 2100], 0.52, 0.029, { delay: 0.075, attack: 0.19 });
  },
  shield(v) {
    v.noise([740, 210], 0.29, 0.42);
    metal(v, 534, 0.68, 0.126);
    v.tone([1870, 1740], 0.38, 0.043, { sweep: 0.05 });
  },
  dash(v) {
    v.tone([286, 52], 0.26, 0.18, { attack: 0.021, sweep: 0.154 });
    v.noise([5200, 270], 0.31, 0.37, { attack: 0.028, soft: true });
    v.noise([440, 3100], 0.18, 0.161, { attack: 0.09, q: 1.8 });
  },
  boom(v) {
    v.noise([4500, 470], 0.21, 0.61);
    v.tone([135, 47], 0.73, 0.31, { sweep: 0.161 });
    v.noise([760, 135], 0.97, 0.84, { attack: 0.036, q: 0.54 });
    v.noise([2400, 370], 0.77, 0.247, { delay: 0.083, attack: 0.062 });
  },
  stun(v) {
    wood(v, 206, 0.143);
    // Slightly detuned partials beat against one another.
    const f = random(1310, 1430);
    for (const offset of [-5, 5]) {
      v.tone([f + offset, f * 0.78 + offset], 0.86, 0.047, { delay: 0.018, attack: 0.053 });
    }
  },
  trap(v) {
    v.noise([5100, 1720], 0.117, 0.229, { q: 2.8 });
    v.noise(2400, 0.064, 0.18, { delay: 0.041 });
    metal(v, 985, 0.27, 0.106, 0.091);
    wood(v, 181, 0.2, 0.092);
  },
  repair(v) {
    wood(v, 248, 0.135);
    const second = random(0.108, 0.156);
    wood(v, 201, 0.183, second);
    v.noise([630, 1540], 0.21, 0.18, { delay: second, q: 3 });
  },
  craft(v) {
    v.noise([1250, 4900], 0.29, 0.209, { attack: 0.095, soft: true });
    metal(v, 763, 0.463, 0.097, 0.132);
    v.noise([6500, 2210], 0.41, 0.201, { delay: 0.137 });
  },
  steal(v) {
    v.noise([680, 4300, 1120], 0.235, 0.252, { attack: 0.092, q: 1.63, soft: true });
    metal(v, 2130, 0.19, 0.055, 0.084);
    v.tone([1910, 940], 0.144, 0.037, { delay: 0.114 });
  },
  drop(v) {
    wood(v, 131, 0.205);
    v.tone([136, 59], 0.31, 0.183, { sweep: 0.062 });
    metal(v, 1180, 0.189, 0.058, random(0.069, 0.104));
  },
  return(v) {
    v.noise([2900, 430], 0.341, 0.356, { attack: 0.25 });
    v.tone([1180, 301], 0.298, 0.091, { attack: 0.19, wave: 'triangle' });
    wood(v, 224, 0.162, 0.246);
  },
  bank(v) {
    wood(v, 161, 0.18);
    metal(v, 1350, 0.36, 0.084, 0.056);
    for (let i = 0; i < 3; ++i) {
      v.tone(random(1780, 2930), 0.236, 0.046, { delay: 0.09 + i * random(0.032, 0.059) });
    }
  },
  ko(v) {
    v.tone([335, 138, 52], 0.511, 0.137, { attack: 0.022, soft: true, wave: 'triangle' });
    v.noise([2430, 360], 0.553, 0.219, { attack: 0.191 });
    wood(v, 113, 0.18, 0.355);
  },
  respawn(v) {
    v.noise([315, 3300], 0.529, 0.23, { attack: 0.317 });
    v.tone([124, 770], 0.48, 0.103, { attack: 0.251, sweep: 0.339 });
    v.noise([4300, 590], 0.66, 0.156, { delay: 0.306, attack: 0.044 });
    metal(v, 1500, 0.63, 0.047, 0.318);
  },
  checkpoint(v) {
    wood(v, 290, 0.088);
    metal(v, 693, 1.12, 0.119);
    v.tone(699, 0.96, 0.05, { attack: 0.07 });
  },
  ping(v) {
    v.tone([1660, 1290], 0.241, 0.103, { sweep: 0.026 });
    v.tone(1290, 0.221, 0.037, { delay: 0.128 });
  },
  win(v) {
    // Firework leaving a trail of sparks.
    v.noise([580, 3920], 0.434, 0.267, { attack: 0.242, q: 1.6 });
    v.tone([550, 2240], 0.322, 0.052, { attack: 0.147 });
    v.tone([190, 62], 0.606, 0.235, { delay: 0.307, sweep: 0.117 });
    v.noise([2320, 620], 0.836, 0.56, { delay: 0.307 });
    for (let i = 0; i < 4; ++i) {
      v.noise(random(3100, 6200), 0.234, 0.175, { delay: 0.37 + i * 0.113 + random(0, 0.054), q: 4 });
    }
  },
  lose(v) {
    v.noise([880, 180], 1.17, 0.52, { attack: 0.285, q: 0.62 });
    v.tone([124, 43], 0.911, 0.201, { wave: 'triangle', attack: 0.08, soft: true });
    wood(v, 118, 0.224, 0.362);
    v.noise([1830, 290], 0.83, 0.356, { delay: 0.374 });
  },
};

function breeze(v) {
  v.noise([random(320, 610), random(370, 650)], 1.94, 0.046, { attack: random(0.68, 1.1), soft: true, q: 0.66 });
  v.noise([random(1000, 2400), random(1200, 3100)], 1.72, 0.012, { attack: random(0.51, 1.14), soft: true });
  if (Math.random() < 0.34) {
    v.noise([1900, 4100, 2200], random(0.48, 0.93), 0.014, { delay: random(0, 0.48), attack: 0.22, soft: true, q: 1.6 });
  }
}

function bird(v) {
  const f = random(2050, 3000);
  const duration = random(0.12, 0.23);
  v.tone([f * 0.78, f * 1.21, f, f * 0.92], duration, 0.014, { attack: 0.035, soft: true });
  v.noise(f * 1.7, duration, 0.022, { attack: 0.028, q: 4 });
  if (Math.random() < 0.45) {
    v.tone([f, f * 1.14, f * 0.79], 0.112, 0.011, { delay: duration + 0.041, attack: 0.027, soft: true });
  }
}

function step(v) {
  v.tone([random(114, 155), 70], 0.128, random(0.021, 0.033), { sweep: 0.069 });
  v.noise([random(470, 860), 235], 0.14, random(0.082, 0.135), { q: 0.64 });
  v.noise([random(1650, 3350), 970], random(0.102, 0.18), random(0.036, 0.065), {
    delay: random(0.012, 0.04), attack: random(0.012, 0.035),
  });
}

function wheel(v) {
  v.noise([280, random(350, 590), 250], random(0.37, 0.55), 0.083, { attack: 0.083, soft: true });
  wood(v, random(105, 152), random(0.019, 0.034), random(0.019, 0.124));
}

function creak(v) {
  // Stick-slip friction changes faster than the motion of the axle.
  const f = random(287, 465);
  const drift = random(-0.24, 0.36);
  const scrape = Array.from({ length: 15 }, (_, i) => f * (1 + drift * i / 14) * random(0.92, 1.08));
  const length = random(0.156, 0.346);
  const shape = { attack: length * 0.28, soft: true };
  v.tone(scrape, length, 0.012, { ...shape, wave: 'triangle' });
  v.noise(scrape, length, 0.135, { ...shape, q: 13 });
  v.noise(scrape.map(x => x * 2.16), length, 0.078, { ...shape, q: 17 });
}

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.disposed = false;
    this.voices = new Set();
    this.cooldowns = new Map();
    this.lastUpdate = -Infinity;
    this.foot = 1;
    this.windSide = 1;
  }

  /** Call directly in a pointer/keyboard gesture. Safe to call again after interruption. */
  async unlock() {
    if (this.disposed) return false;
    let ctx = this.ctx;
    try {
      if (!ctx) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return false;
        ctx = new Context({ latencyHint: 'interactive' });
        this._init(ctx);
      }
      if (ctx.state !== 'running') {
        const ready = ctx.resume();
        // Let unlock(); play(...) share this gesture without queuing later
        // network events while the tab or audio device is suspended.
        this.inGesture = true;
        queueMicrotask(() => { this.inGesture = false; });
        await ready;
      }
      return !this.disposed && ctx.state === 'running';
    } catch {
      if (ctx && !this.ctx && !this.disposed) await ctx.close().catch(() => {});
      // Autoplay policies can reject resume(). A later gesture may succeed.
      return false;
    }
  }

  _init(ctx) {
    this.noiseBuffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; ++i) samples[i] = random(-1, 1);

    this.mix = ctx.createBiquadFilter();
    this.mix.type = 'highpass';
    this.mix.frequency.value = 32;
    this.mix.Q.value = -3;
    this.world = ctx.createGain();
    this.world.connect(this.mix);

    // One quiet, damped reflection for the world. Interface sounds stay dry.
    const reflection = ctx.createDelay(0.1);
    reflection.delayTime.value = 0.058;
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 2950;
    const wet = ctx.createGain();
    wet.gain.value = 0.106;
    this.world.connect(reflection).connect(air).connect(wet).connect(this.mix);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 9;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.145;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : VOLUME;
    this.mix.connect(limiter).connect(this.master).connect(ctx.destination);
    this.ctx = ctx;
  }

  setMuted(muted) {
    if (this.disposed || this.muted === Boolean(muted)) return;
    this.muted = Boolean(muted);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : VOLUME, now, 0.006);
    if (this.muted) {
      for (const v of this.voices) v.release(now);
      this.cooldowns.clear();
      this.lastUpdate = -Infinity;
    }
  }

  _emit(render, pan, level, priority, dry = false) {
    if (this.voices.size >= MAX_VOICES) {
      // Prefer the oldest voice of the lowest priority. Never replace a peer.
      let victim;
      for (const v of this.voices) {
        if (v.priority < (victim?.priority ?? priority)) victim = v;
      }
      if (!victim) return;
      victim.release(this.ctx.currentTime);
    }
    render(new Voice(this, pan, level, priority, dry));
  }

  play(kind, pan = 0, intensity = 1) {
    if (!this.ctx || this.muted || (this.ctx.state !== 'running' && !this.inGesture)) return;
    if (typeof kind !== 'string' || !Object.hasOwn(effects, kind)) return;
    const level = clamp(intensity);
    const now = this.ctx.currentTime;
    if (!level || now < (this.cooldowns.get(kind) ?? 0)) return;
    this.cooldowns.set(kind, now + (COOLDOWN[kind] ?? 0.052));
    this._emit(effects[kind], pan, level, IMPORTANT.has(kind) ? 2 : 1, UI.has(kind));
  }

  /** Call only in matches. Player speed and cart movement are independent. */
  update({ speed = 0, cart = 0, combat = 0 } = {}) {
    if (this.ctx?.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    speed = clamp(speed);
    cart = clamp(cart);
    combat = clamp(combat);
    if (now - this.lastUpdate > 1) {
      this.nextWind = this.nextStep = this.nextWheel = now;
      this.nextCreak = now + random(0.14, 0.41);
      this.nextBird = now + random(4, 10);
    }
    this.lastUpdate = now;

    // Finite overlapping gusts let the forest die away if updates cease.
    if (now >= this.nextWind) {
      this.windSide *= -1;
      this._emit(breeze, this.windSide * random(0.24, 0.58), 1 - 0.64 * combat, 0);
      this.nextWind = now + random(0.54, 0.73);
    }
    if (now >= this.nextBird) {
      if (combat < 0.35) this._emit(bird, random(-0.87, 0.87), 1 - combat, 0);
      this.nextBird = now + random(9, 23);
    }
    if (speed > 0.025 && now >= this.nextStep) {
      this.foot *= -1;
      this._emit(step, this.foot * 0.14, Math.sqrt(speed) * (1 - 0.42 * combat), 0);
      this.nextStep = now + (0.465 - speed * 0.246) * random(0.94, 1.06);
    }
    if (cart > 0.025) {
      const level = Math.sqrt(cart) * (1 - 0.36 * combat);
      if (now >= this.nextWheel) {
        this._emit(wheel, random(-0.27, 0.27), level, 0);
        this.nextWheel = now + (0.96 - cart * 0.51) * random(0.82, 1.18);
      }
      if (now >= this.nextCreak) {
        this._emit(creak, random(-0.23, 0.23), level, 0);
        this.nextCreak = now + random(0.74, 1.95) / (0.5 + 0.5 * cart);
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const ctx = this.ctx;
    this.voices.clear();
    this.cooldowns.clear();
    this.ctx = this.mix = this.world = this.master = this.noiseBuffer = null;
    if (ctx && ctx.state !== 'closed') return ctx.close();
  }
}
