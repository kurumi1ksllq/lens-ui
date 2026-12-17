// packages/react/src/components.js
import { Children, createElement as createElement2, isValidElement } from "react";

// packages/core/tokens.js
var freezeTokens = (value) => {
  for (const item of Object.values(value)) if (item && typeof item === "object") freezeTokens(item);
  return Object.freeze(value);
};
var tokens = freezeTokens({
  version: "1.1.0-showcase.1",
  color: { text: "#22252b", muted: "#6b7079", accent: "#2875ed", focus: "#2576e8", page: "#f7f8fa", success: "#236442" },
  type: { family: '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif', body: 16, control: 14, caption: 12 },
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { chrome: 14, panel: 34, lens: 60, pill: 999 },
  surface: { fallback: "rgba(245,250,255,.30)", solid: "#eef2f8", shadow: "inset 0 1px 0 #fff9,inset 1px 0 0 #fff3,0 12px 24px -12px #2135524d" },
  motion: { elasticity: 0.7, spring: "cubic-bezier(.2,.9,.25,1.22)", fast: 160, normal: 240, feedback: 520 },
  optics: { gold: "#e2b54e", green: "#52bb83", light: "#90e8fa", flowDuration: 1100, settleDuration: 280, magnification: 1.8 },
  audio: { enabled: true, volume: 0.28, maxVoices: 6, cooldown: 70, storageKey: "lens.sound.v1" },
  materials: { clear: { refraction: 0.65, blur: 0.12, dispersion: 0.35 }, soft: { refraction: 0.38, blur: 0.64, dispersion: 0.12 }, thick: { refraction: 0.9, blur: 0.24, dispersion: 0.65 } }
});
var materialPresets = tokens.materials;
function resolveMaterial(value = "thick") {
  const source = typeof value === "string" ? materialPresets[value] : value;
  if (!source || typeof source !== "object") throw new TypeError("Unknown glass material");
  const result = { ...materialPresets.thick };
  for (const key of ["refraction", "blur", "dispersion"]) if (key in source) {
    if (!Number.isFinite(source[key])) throw new TypeError(`${key} must be finite`);
    result[key] = Math.max(0, Math.min(1, source[key]));
  }
  return result;
}

// packages/core/sound.js
var soundCues = Object.freeze({
  press: { duration: 0.07, tones: [[260, 190, 0.17]], noise: 0.015 },
  grab: { duration: 0.12, tones: [[210, 340, 0.21], [520, 430, 0.045]] },
  release: { duration: 0.15, tones: [[370, 240, 0.17], [740, 480, 0.025]] },
  select: { duration: 0.105, tones: [[760, 620, 0.17], [1140, 960, 0.035]] },
  switchOn: { duration: 0.15, tones: [[420, 660, 0.2], [840, 990, 0.035]] },
  switchOff: { duration: 0.14, tones: [[570, 330, 0.18]] },
  tick: { duration: 0.045, tones: [[840, 660, 0.1]], noise: 0.018, cooldown: 90 },
  type: { duration: 0.035, tones: [[440, 310, 0.065]], noise: 0.035, cooldown: 100 },
  success: { duration: 0.28, tones: [[660, 660, 0.15], [990, 990, 0.085, 0.085]] },
  favorite: { duration: 0.21, tones: [[590, 740, 0.16], [1180, 1480, 0.04, 0.035]] },
  dismiss: { duration: 0.15, tones: [[420, 185, 0.14]], noise: 0.012 },
  restore: { duration: 0.18, tones: [[330, 590, 0.16]] },
  reset: { duration: 0.18, tones: [[540, 290, 0.13], [270, 400, 0.06, 0.05]] }
});
function synthesizeCue(definition, sampleRate = 48e3) {
  const d = typeof definition === "string" ? soundCues[definition] : definition;
  if (!d || !Number.isFinite(d.duration) || d.duration <= 0 || d.duration > 1 || !Array.isArray(d.tones) || !d.tones.length) throw new TypeError("Invalid sound cue");
  if (!Number.isFinite(sampleRate) || sampleRate < 8e3 || sampleRate > 192e3) throw new TypeError("Invalid sample rate");
  for (const tone of d.tones) if (tone.length < 3 || tone.some((v) => !Number.isFinite(v)) || tone[0] <= 0 || tone[1] <= 0 || tone[2] < 0 || tone[2] > 1 || (tone[3] ?? 0) < 0 || (tone[3] ?? 0) >= d.duration) throw new TypeError("Invalid tone");
  if (d.noise !== void 0 && (!Number.isFinite(d.noise) || d.noise < 0 || d.noise > 1)) throw new TypeError("Invalid noise");
  const data = new Float32Array(Math.ceil(d.duration * sampleRate));
  let random = 1709, filtered = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / sampleRate, tail = Math.min(1, (data.length - 1 - i) / Math.max(1, sampleRate * 0.012));
    let sample = 0;
    for (const [from, to, gain, delay = 0] of d.tones) {
      const u = t - delay;
      if (u < 0) continue;
      const length = d.duration - delay, phase = 2 * Math.PI * (from * u + (to - from) * u * u / (2 * length));
      sample += Math.sin(phase) * gain * Math.min(1, u / 4e-3) * Math.exp(-u * 7 / length);
    }
    random = Math.imul(random, 1664525) + 1013904223 >>> 0;
    filtered = 0.58 * filtered + 0.42 * (random / 4294967295 * 2 - 1);
    sample += filtered * (d.noise || 0) * Math.min(1, t / 3e-3) * Math.exp(-t * 12 / d.duration);
    data[i] = Math.max(-0.8, Math.min(0.8, sample)) * tail;
  }
  return data;
}
function synthesizeFriction(sampleRate = 48e3) {
  if (!Number.isFinite(sampleRate) || sampleRate < 8e3 || sampleRate > 192e3) throw new TypeError("Invalid sample rate");
  const data = new Float32Array(Math.round(sampleRate * 2));
  let random = 4217, low = 0, grain = 0;
  for (let i = 0; i < data.length; i++) {
    random = Math.imul(random, 1664525) + 1013904223 >>> 0;
    const white = random / 4294967295 * 2 - 1, t = i / sampleRate;
    low += 0.035 * (white - low);
    grain += 0.32 * (white - grain);
    const texture = (grain - low) * 0.72 + white * 0.1;
    const envelope = 0.78 + 0.13 * Math.sin(2 * Math.PI * 37 * t) + 0.09 * Math.sin(2 * Math.PI * 83 * t);
    const seam = Math.min(1, i / (sampleRate * 6e-3), (data.length - 1 - i) / (sampleRate * 6e-3));
    data[i] = texture * envelope * seam;
  }
  return data;
}
var GlassSound = class {
  constructor({ enabled = tokens.audio.enabled, volume = tokens.audio.volume, storageKey = tokens.audio.storageKey, storage, contextFactory, now = () => performance.now(), onChange } = {}) {
    this.storageKey = storageKey;
    this.now = now;
    this.onChange = onChange;
    this.destroyed = false;
    this.context = null;
    this.voices = /* @__PURE__ */ new Set();
    this.cache = /* @__PURE__ */ new Map();
    this.cues = new Map(Object.entries(soundCues));
    this.last = /* @__PURE__ */ new Map();
    this.revision = 0;
    this.played = 0;
    this.friction = null;
    this.frictionIntent = false;
    this.frictionGeneration = 0;
    this.frictionSpeed = 0;
    this.frictionTimer = 0;
    this.contextFactory = contextFactory || (() => {
      const Constructor = globalThis.AudioContext || globalThis.webkitAudioContext;
      return Constructor ? new Constructor() : null;
    });
    try {
      this.storage = storage === void 0 ? globalThis.localStorage : storage;
      const saved = JSON.parse(this.storage?.getItem(storageKey) || "null");
      if (saved && typeof saved.enabled === "boolean") enabled = saved.enabled;
      if (saved && Number.isFinite(saved.volume)) volume = saved.volume;
    } catch {
    }
    this.enabled = Boolean(enabled);
    this.volume = this.clampVolume(volume);
    this.status = "idle";
  }
  clampVolume(value) {
    if (!Number.isFinite(value)) throw new TypeError("Volume must be finite");
    return Math.max(0, Math.min(1, value));
  }
  snapshot() {
    return { enabled: this.enabled, volume: this.volume, status: this.status, played: this.played, activeVoices: this.voices.size, frictionActive: Boolean(this.friction && this.frictionIntent && this.frictionSpeed > 0) };
  }
  ensureContext() {
    if (!this.context) {
      this.context = this.contextFactory();
      if (!this.context) {
        this.status = "unavailable";
        this.onChange?.(this.snapshot());
        return false;
      }
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
    }
    return true;
  }
  set({ enabled = this.enabled, volume = this.volume } = {}) {
    this.volume = this.clampVolume(volume);
    this.enabled = Boolean(enabled);
    this.revision++;
    if (!this.enabled || !this.volume) this.stop();
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, 0.012);
    try {
      this.storage?.setItem(this.storageKey, JSON.stringify({ enabled: this.enabled, volume: this.volume }));
    } catch {
    }
    this.onChange?.(this.snapshot());
  }
  register(name, definition) {
    if (!name || this.cues.has(name)) throw new Error("Sound cue name must be new");
    synthesizeCue(definition, 8e3);
    this.cues.set(name, structuredClone(definition));
    return this;
  }
  async play(name = "select") {
    if (this.destroyed || !this.enabled || this.volume === 0) return false;
    const cue = this.cues.get(name);
    if (!cue) return false;
    const started = this.now(), last = this.last.get(name) ?? -Infinity;
    if (started - last < (cue.cooldown ?? tokens.audio.cooldown)) return false;
    this.last.set(name, started);
    const revision = this.revision;
    try {
      if (!this.ensureContext()) return false;
      if (this.context.state !== "running") await this.context.resume();
      if (this.destroyed || !this.enabled || revision !== this.revision || this.now() - started > 220 || this.context.state !== "running") return false;
      if (!this.cache.has(name)) {
        const pcm = synthesizeCue(cue, this.context.sampleRate), buffer = this.context.createBuffer(1, pcm.length, this.context.sampleRate);
        buffer.copyToChannel(pcm, 0);
        this.cache.set(name, buffer);
      }
      if (this.voices.size >= tokens.audio.maxVoices) {
        const oldest = this.voices.values().next().value;
        oldest.stop();
        oldest.disconnect();
        this.voices.delete(oldest);
      }
      const source = this.context.createBufferSource();
      source.buffer = this.cache.get(name);
      source.connect(this.master);
      this.voices.add(source);
      source.onended = () => {
        source.disconnect();
        this.voices.delete(source);
      };
      source.start();
      this.status = "ready";
      this.played++;
      this.onChange?.(this.snapshot());
      return true;
    } catch {
      this.status = "unavailable";
      this.onChange?.(this.snapshot());
      return false;
    }
  }
  async startFriction() {
    this.endFriction(true);
    if (this.destroyed || !this.enabled || !this.volume) return false;
    this.frictionIntent = true;
    const generation = ++this.frictionGeneration;
    try {
      if (!this.ensureContext()) {
        this.frictionIntent = false;
        return false;
      }
      if (this.context.state !== "running") await this.context.resume();
      if (this.destroyed || !this.enabled || !this.frictionIntent || generation !== this.frictionGeneration || this.context.state !== "running") return false;
      if (!this.cache.has("@friction")) {
        const pcm = synthesizeFriction(this.context.sampleRate), buffer = this.context.createBuffer(1, pcm.length, this.context.sampleRate);
        buffer.copyToChannel(pcm, 0);
        this.cache.set("@friction", buffer);
      }
      const source = this.context.createBufferSource(), filter = this.context.createBiquadFilter(), gain = this.context.createGain();
      source.buffer = this.cache.get("@friction");
      source.loop = true;
      filter.type = "bandpass";
      filter.Q.value = 0.65;
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      const voice = { source, filter, gain };
      this.friction = voice;
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
        if (this.friction === voice) this.friction = null;
      };
      source.start();
      this.status = "ready";
      this.updateFriction(this.frictionSpeed);
      this.onChange?.(this.snapshot());
      return true;
    } catch {
      this.endFriction(true);
      this.status = "unavailable";
      this.onChange?.(this.snapshot());
      return false;
    }
  }
  updateFriction(speed = 0) {
    if (!this.frictionIntent) return;
    this.frictionSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    const amount = Math.min(1, Math.max(0, (this.frictionSpeed - 8) / 1100));
    if (this.friction) {
      const { source, filter, gain } = this.friction, time = this.context.currentTime;
      gain.gain.setTargetAtTime(Math.pow(amount, 0.55) * 0.42, time, 0.025);
      filter.frequency.setTargetAtTime(650 + amount * 1900, time, 0.035);
      source.playbackRate.setTargetAtTime(0.82 + amount * 0.45, time, 0.035);
    }
    clearTimeout(this.frictionTimer);
    if (this.frictionSpeed > 0) this.frictionTimer = setTimeout(() => this.updateFriction(0), 90);
  }
  endFriction(immediate = false) {
    this.frictionIntent = false;
    this.frictionSpeed = 0;
    this.frictionGeneration++;
    clearTimeout(this.frictionTimer);
    const voice = this.friction;
    if (!voice) return;
    this.friction = null;
    try {
      voice.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.018);
      voice.source.stop(this.context.currentTime + (immediate ? 0 : 0.09));
      if (immediate) {
        voice.source.disconnect();
        voice.filter.disconnect();
        voice.gain.disconnect();
      }
    } catch {
    }
  }
  stop() {
    this.revision++;
    this.endFriction(true);
    for (const source of this.voices) {
      try {
        source.stop();
        source.disconnect();
      } catch {
      }
    }
    this.voices.clear();
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.cache.clear();
    this.master?.disconnect();
    this.context?.close().catch(() => {
    });
    this.onChange = null;
  }
};
function bindControlSounds(root, sound) {
  const abort = new AbortController(), signal = abort.signal, lastRange = /* @__PURE__ */ new WeakMap();
  const valid = (element) => element && !element.disabled && element.getAttribute("aria-disabled") !== "true" && !element.closest("[inert]");
  const playFor = (element) => {
    if (!valid(element)) return;
    let cue = element.dataset.lgSound;
    if (cue === "toggle") cue = element.checked ?? (element.getAttribute("aria-checked") === "true" || element.getAttribute("aria-pressed") === "true") ? "switchOn" : "switchOff";
    if (cue === "favorite") cue = element.getAttribute("aria-pressed") === "true" ? "favorite" : "switchOff";
    if (cue) {
      const played = sound.play(cue);
      played?.catch?.(() => {
      });
    }
  };
  root.addEventListener("click", (event) => {
    const element = event.target.closest("[data-lg-sound]");
    if (root.contains(element) && element?.type !== "checkbox" && element?.type !== "range") playFor(element);
  }, { signal });
  root.addEventListener("change", (event) => {
    if (event.target.type === "checkbox") playFor(event.target);
  }, { signal });
  root.addEventListener("input", (event) => {
    const input = event.target;
    if (!valid(input)) return;
    if (input.matches("input[type=range][data-lg-sound]")) {
      const value = Number(input.value), previous = lastRange.get(input);
      lastRange.set(input, value);
      if (previous !== value) sound.play("tick");
    }
    if (input.dataset.lgSound === "type" && !event.isComposing) sound.play("type");
  }, { signal });
  root.addEventListener("keydown", (event) => {
    if (event.target.dataset.lgSoundKey && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) sound.play(event.target.dataset.lgSoundKey);
  }, { signal });
  root.addEventListener("lg:gesture", (event) => {
    const { phase, mode, moved } = event.detail;
    if (phase === "drag" && ["free", "tether"].includes(mode)) sound.play("grab");
    if (phase === "end" && moved) {
      if (mode === "toggle") sound.play(event.target.getAttribute("aria-checked") === "true" ? "switchOn" : "switchOff");
      else sound.play(mode === "segment" ? "select" : "release");
    }
  }, { signal });
  root.addEventListener("lg:commit", (event) => sound.play(event.detail.cue), { signal });
  let frictionDrag = null;
  const finishFriction = (event) => {
    if (frictionDrag && (!event || event.pointerId === void 0 || event.pointerId === frictionDrag.id)) {
      frictionDrag = null;
      sound.endFriction();
    }
  };
  root.addEventListener("pointerdown", (event) => {
    const lens = event.target.closest("[data-glass=free],.lg-drop-selector,.lg-xy-pad,[data-lg-friction]");
    if (event.button !== 0 || !event.isPrimary || !valid(lens) || !root.contains(lens) || lens.matches(".lg-xy-pad") && lens.parentElement.dataset.variant !== "lens") return;
    frictionDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    sound.startFriction();
  }, { signal, passive: true });
  root.addEventListener("pointermove", (event) => {
    if (frictionDrag?.id !== event.pointerId) return;
    const dt = Math.max(8, event.timeStamp - frictionDrag.time), speed = Math.hypot(event.clientX - frictionDrag.x, event.clientY - frictionDrag.y) * 1e3 / dt;
    frictionDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    sound.updateFriction(speed);
  }, { signal, passive: true });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) root.addEventListener(type, finishFriction, { signal });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") finishFriction();
  }, { signal });
  const document2 = root.ownerDocument || root;
  document2.addEventListener("visibilitychange", () => {
    if (document2.hidden) {
      finishFriction();
      sound.stop();
    }
  }, { signal });
  document2.defaultView?.addEventListener("blur", () => {
    finishFriction();
    sound.stop();
  }, { signal });
  return () => {
    finishFriction();
    abort.abort();
  };
}

// packages/core/internal/jelly-physics.js
var clamp = (value, min, max) => {
  const v = Number(value);
  if (Number.isNaN(v)) return Number.isFinite(min) ? min : 0;
  return Math.max(min, Math.min(max, v));
};
var warned = /* @__PURE__ */ new Set();
function requireFinite(value, label) {
  if (Number.isFinite(value)) return true;
  if (!warned.has(label)) {
    warned.add(label);
    console.warn(`[@lens/core] ${label} \u6536\u5230\u975E\u6709\u9650\u503C ${String(value)}\uFF0C\u5DF2\u5FFD\u7565`);
  }
  return false;
}
var Spring = class {
  constructor(value = 0) {
    this.value = value;
    this.velocity = 0;
    this.target = value;
  }
  step(dt, stiffness = 220, damping = 20) {
    if (!Number.isFinite(dt) || !Number.isFinite(stiffness) || !Number.isFinite(damping)) return this.value;
    let remaining = Math.min(Math.max(dt, 0), 0.08);
    while (remaining > 0) {
      const h = Math.min(remaining, 1 / 180);
      this.velocity += ((this.target - this.value) * stiffness - this.velocity * damping) * h;
      this.value += this.velocity * h;
      remaining -= h;
    }
    if (Math.abs(this.velocity) < 0.025 && Math.abs(this.target - this.value) < 5e-3) {
      this.value = this.target;
      this.velocity = 0;
    }
    return this.value;
  }
  snap(value = this.target) {
    if (!Number.isFinite(value)) value = this.target;
    this.value = this.target = value;
    this.velocity = 0;
  }
  get moving() {
    return Math.abs(this.velocity) > 0.025 || Math.abs(this.target - this.value) > 5e-3;
  }
};
function jellyMatrix(stretch, angle, lift = 1) {
  if (!Number.isFinite(stretch)) stretch = 0;
  if (!Number.isFinite(angle)) angle = 0;
  if (!Number.isFinite(lift) || lift <= 0) lift = 1;
  const along = 1 + clamp(stretch, -0.2, 0.34), across = 1 / along;
  const c = Math.cos(angle), s = Math.sin(angle);
  return [
    (along * c * c + across * s * s) * lift,
    (along - across) * c * s * lift,
    (along - across) * c * s * lift,
    (along * s * s + across * c * c) * lift
  ];
}
function boundDrag(x, y, box, viewport, padding = 16) {
  return {
    x: clamp(x, padding - box.left, viewport.width - padding - box.right),
    y: clamp(y, padding - box.top, viewport.height - padding - box.bottom)
  };
}
function togglePose(position, travel, size, pressure = 0, stretch = 0) {
  const scaleX = 1 + clamp(pressure * 0.1 + stretch, 0, Math.min(0.18, travel / Math.max(size, 1)));
  const extra = (scaleX - 1) * size / 2;
  return { x: clamp(position, extra, Math.max(extra, travel - extra)), scaleX, scaleY: 1 / scaleX };
}

// packages/core/internal/optical-motion.js
var OpticalDragMotion = class {
  constructor({ intensity = 0.7, reduced = false } = {}) {
    this.intensity = intensity;
    this.reduced = reduced;
    this.held = false;
    this.angle = 0;
    for (const key of ["x", "y", "press", "stretch", "bendX", "bendY"]) this[key] = new Spring();
    this.optical = { bend: [0, 0], pressure: 0, energy: 0 };
  }
  target(x, y, { snap = false } = {}) {
    this.x.target = x;
    this.y.target = y;
    if (snap) {
      this.x.snap();
      this.y.snap();
      this.press.snap(this.held ? 1 : 0);
      this.stretch.snap(0);
      this.bendX.snap(0);
      this.bendY.snap(0);
    }
  }
  hold(held) {
    this.held = held;
    this.press.target = held ? 1 : 0;
  }
  step(dt) {
    const amount = this.intensity * (this.reduced ? 0.65 : 1);
    const damping = this.reduced ? 34 : this.held ? 22 : 17;
    this.x.step(dt, 260, damping);
    this.y.step(dt, 260, damping);
    this.press.step(dt, 310, this.reduced ? 32 : 18);
    const speed = Math.hypot(this.x.velocity, this.y.velocity);
    if (speed > 16) this.angle = Math.atan2(this.y.velocity, this.x.velocity);
    this.stretch.target = Math.min(speed / 2400, 0.25) * amount;
    this.stretch.step(dt, 230, this.reduced ? 30 : 15);
    this.bendX.target = clamp((this.x.target - this.x.value) * 0.12, -11, 11) * amount;
    this.bendY.target = clamp((this.y.target - this.y.value) * 0.12, -11, 11) * amount;
    this.bendX.step(dt, 190, this.reduced ? 28 : 14);
    this.bendY.step(dt, 190, this.reduced ? 28 : 14);
    const pressure = clamp(this.press.value, 0, 1.16);
    this.optical.bend[0] = this.bendX.value;
    this.optical.bend[1] = this.bendY.value;
    this.optical.pressure = pressure;
    this.optical.energy = Math.abs(this.stretch.value) + Math.hypot(this.bendX.value, this.bendY.value) * 0.015;
    return { x: this.x.value, y: this.y.value, matrix: jellyMatrix(this.stretch.value, this.angle, 1 + pressure * amount * 0.035) };
  }
  get moving() {
    return ["x", "y", "press", "stretch", "bendX", "bendY"].some((key) => this[key].moving);
  }
};

// packages/core/internal/optics.js
var opticalRecords = /* @__PURE__ */ new WeakMap();
var opticClamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
function opticRange(value, min, max, step = 1) {
  if (![value, min, max, step].every(Number.isFinite) || max <= min || step <= 0) throw new TypeError("Invalid optical control range");
  return Number(opticClamp(min + Math.round((value - min) / step) * step, min, max).toFixed(8));
}
function opticXY(value, min, max, step) {
  return { x: opticRange(value.x, min, max, step), y: opticRange(value.y, min, max, step) };
}
function opticPoint(clientX, clientY, rect, inset = 0) {
  return { x: opticClamp((clientX - rect.left - inset) / Math.max(1, rect.width - inset * 2)), y: 1 - opticClamp((clientY - rect.top - inset) / Math.max(1, rect.height - inset * 2)) };
}
function opticDropTarget(point, targets) {
  let nearest = null, distance = Infinity;
  for (const target of targets) {
    if (target.disabled) continue;
    const next = (point.x - target.x) ** 2 + (point.y - target.y) ** 2;
    if (next < distance) {
      nearest = target.value;
      distance = next;
    }
  }
  return nearest;
}
function opticColor(name = "green") {
  if (!["green", "gold"].includes(name)) throw new TypeError("Completion color must be green or gold");
  const hex = tokens.optics[name];
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
}
function sampleOpticalTransition(record, now, reduced = false) {
  const duration = record.duration || 0;
  const position = reduced || !duration ? 1 : opticClamp((now - record.start) / duration);
  const eased = 1 - (1 - position) ** 3;
  const result = { ...record.to };
  for (const key of ["fill", "complete", "selected", "hover"]) {
    const end = record.to[key] || 0, start = record.from[key] || 0;
    const t = key === "complete" && end > start ? opticClamp((position - 0.12) / 0.88) : eased;
    result[key] = t === 1 ? end : start + (end - start) * t;
  }
  if (typeof record.to.opacity === "number") result.opacity = position === 1 ? record.to.opacity : (record.from.opacity ?? record.to.opacity) + (record.to.opacity - (record.from.opacity ?? record.to.opacity)) * eased;
  const elapsed = now - record.flowStart;
  result.flow = !reduced && record.flowStart !== null && elapsed >= 0 && elapsed < tokens.optics.flowDuration ? elapsed / tokens.optics.flowDuration : -1;
  return result;
}
function readOpticalState(element, now = performance.now(), reduced = false) {
  const record = opticalRecords.get(element);
  return record ? sampleOpticalTransition(record, now, reduced && !record.to.forceMotion) : null;
}
function setOpticalState(element, patch, { animate = true, pulse = false, duration: requestedDuration } = {}) {
  const now = performance.now(), prior = opticalRecords.get(element);
  const reduced = !(patch.forceMotion ?? prior?.to.forceMotion) && typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const from = prior ? sampleOpticalTransition(prior, now, reduced) : { fill: 0, complete: 0, selected: 0, hover: 0 };
  const to = { ...prior?.to || from, ...patch };
  const duration = !animate || reduced ? 0 : requestedDuration ?? (pulse ? tokens.optics.flowDuration : tokens.optics.settleDuration);
  const sameSelection = to.selected === prior?.to.selected && to.complete === prior?.to.complete;
  const record = { from, to, start: now, duration, flowStart: animate && !reduced ? pulse ? now : sameSelection ? prior?.flowStart ?? null : null : null };
  opticalRecords.set(element, record);
  element.dispatchEvent(new CustomEvent("lg:optics", { bubbles: true, detail: { duration: Math.max(duration, animate && !reduced && pulse ? tokens.optics.flowDuration : 0) } }));
  return record;
}
function clearOpticalState(element) {
  opticalRecords.delete(element);
}
function opticalSelection(element, selected, color = "green", animate = true) {
  const wasSelected = (opticalRecords.get(element)?.to.selected || 0) > 0.5;
  element.style.setProperty("--lg-optical-color", tokens.optics[color] || tokens.optics.green);
  setOpticalState(element, { selected: selected ? 1 : 0, color: opticColor(color) }, { animate, pulse: selected && !wasSelected });
  const beam = element.querySelector(".lg-optic-beam");
  if (beam) {
    beam.getAnimations().forEach((animation) => animation.cancel());
    if (selected && !wasSelected && animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) beam.animate([{ transform: "rotate(-100deg)", opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: "rotate(260deg)", opacity: 0 }], { duration: tokens.optics.flowDuration, easing: "ease-out" });
  }
}

// packages/core/optical-components.js
var opticalId = 0;
var opticalNode = (tag, className, text) => {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== void 0) element.textContent = text;
  return element;
};
var opticalLabel = (value) => {
  if (typeof value !== "string" || !value.trim()) throw new TypeError("A non-empty accessible label is required");
  return value;
};
var opticalSurface = (element, kind) => {
  element.classList.add("lg-surface");
  element.dataset.glass = kind;
  return element;
};
var opticalSignal = (element, cue) => element.dispatchEvent(new CustomEvent("lg:commit", { bubbles: true, detail: { cue } }));
var opticalSync = (element) => element.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
function opticalIcon(name = "focus") {
  const paths = {
    focus: "M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 12h8m-4-4v8",
    sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    moon: "M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4Z",
    leaf: "M5 19C1 9 10 3 21 3c0 11-6 20-16 16Zm0 0L16 8m-6 7v-5m0 5h5",
    heart: "M12 20 3.8 12a5 5 0 0 1 7.1-7.1L12 6l1.1-1.1a5 5 0 0 1 7.1 7.1Z",
    check: "m5 12 4 4L19 6",
    crosshair: "M12 4v5m0 6v5M4 12h5m6 0h5",
    plus: "M12 5v14M5 12h14",
    wifi: "M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0m-9 3a4 4 0 0 1 6 0m-3 3h.01",
    bluetooth: "M12 2v20l6-6L6 6m0 12L18 6l-6-4",
    home: "m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7",
    layers: "m12 3 10 5-10 5L2 8l10-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
    adjust: "M4 5h16M4 12h16M4 19h16M8 2v6m8 1v6m-7 1v6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    reset: "M4 10a8 8 0 1 1 0 5M4 3v7h7"
  };
  if (!(name in paths)) throw new TypeError(`Unknown optical icon: ${name}`);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("lg-icon", "lg-optical-icon");
  for (const className of ["lg-icon-relief", "lg-icon-face"]) {
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", paths[name]);
    path.setAttribute("class", className);
    svg.append(path);
  }
  return svg;
}
function addOpticalRim(element) {
  if (element.querySelector(".lg-optic-rim")) return;
  const rim = opticalNode("span", "lg-optic-rim"), beam = opticalNode("span", "lg-optic-beam");
  rim.setAttribute("aria-hidden", "true");
  rim.append(beam);
  element.append(rim);
}
function opticalPulse(element, color, forceMotion = false) {
  const beam = element.querySelector(".lg-optic-beam");
  beam?.getAnimations().forEach((animation) => animation.cancel());
  if (forceMotion || !(element.ownerDocument?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)") ?? globalThis.matchMedia("(prefers-reduced-motion: reduce)")).matches) beam?.animate([{ transform: "rotate(-100deg)", opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: "rotate(260deg)", opacity: 0 }], { duration: tokens.optics.flowDuration, easing: "ease-out" });
  element.style.setProperty("--lg-optical-color", tokens.optics[color]);
}
function createOpticalProgress({ label, value = 0, max = 100, completionColor = "green", completeLabel = "Complete", wave = true, motion = "system", onChange = () => {
}, onComplete = () => {
} } = {}) {
  opticalLabel(label);
  opticalLabel(completeLabel);
  opticColor(completionColor);
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(value)) throw new TypeError("Invalid progress range");
  if (!["system", "on", "off"].includes(motion)) throw new TypeError("Invalid progress motion preference");
  const element = opticalNode("div", "lg-progress"), head = opticalNode("div", "lg-progress-heading"), output = opticalNode("output", "lg-progress-value");
  const track = opticalSurface(opticalNode("div", "lg-progress-track"), "optical-progress");
  const fill = opticalNode("span", "lg-progress-fill"), emitter = opticalNode("span", "lg-progress-emitter");
  const fiber = document.createElementNS("http://www.w3.org/2000/svg", "svg"), fiberPath = document.createElementNS(fiber.namespaceURI, "path");
  fiber.setAttribute("viewBox", "0 0 600 46");
  fiber.setAttribute("preserveAspectRatio", "none");
  fiber.setAttribute("aria-hidden", "true");
  fiber.classList.add("lg-progress-fiber");
  fiberPath.setAttribute("d", "M-240 23 Q-180 17 -120 23 T0 23 T120 23 T240 23 T360 23 T480 23 T600 23 T720 23 T840 23");
  fiber.append(fiberPath);
  const status = opticalNode("span", "lg-visually-hidden");
  status.setAttribute("role", "status");
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", label);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", String(max));
  fill.setAttribute("aria-hidden", "true");
  emitter.setAttribute("aria-hidden", "true");
  head.append(opticalNode("span", "", label), output);
  track.append(fill, fiber, emitter);
  addOpticalRim(track);
  element.append(head, track, status);
  let current = 0, initialized = false, destroyed = false, color = completionColor, isDisabled = false;
  const setValue = (next, { emit = false, animate = true } = {}) => {
    if (destroyed) return;
    if (!Number.isFinite(next)) throw new TypeError("Progress value must be finite");
    const previous = current;
    current = opticClamp(next, 0, max);
    const complete = current === max, crossed = initialized && previous < max && complete;
    element.dataset.complete = String(complete);
    element.style.setProperty("--lg-progress", String(current / max));
    element.dataset.motion = motion;
    element.dataset.wave = String(Boolean(wave) && motion !== "off" && current > 0);
    element.style.setProperty("--lg-optical-color", tokens.optics[color]);
    output.value = `${Math.round(current / max * 100)}%${complete ? ` \xB7 ${completeLabel}` : ""}`;
    track.setAttribute("aria-valuenow", String(current));
    track.setAttribute("aria-valuetext", output.value);
    status.textContent = complete ? completeLabel : "";
    setOpticalState(track, { kind: 1, fill: current / max, complete: complete ? 1 : 0, color: opticColor(color), wave: Boolean(wave) && motion !== "off", forceMotion: motion === "on" }, { animate: initialized && animate && motion !== "off", pulse: crossed });
    if (crossed && animate && motion !== "off") opticalPulse(track, color, motion === "on");
    if (!complete) track.querySelector(".lg-optic-beam").getAnimations().forEach((animation) => animation.cancel());
    if (emit && previous !== current) onChange(current);
    if (crossed && emit) {
      onComplete(current);
      opticalSignal(element, "success");
    }
    initialized = true;
  };
  setValue(value, { animate: false });
  const setDisabled = (next) => {
    isDisabled = Boolean(next);
    element.setAttribute("aria-disabled", String(isDisabled));
    element.dataset.disabled = String(isDisabled);
    track.setAttribute("aria-disabled", String(isDisabled));
  };
  return { element, get value() {
    return current;
  }, setValue, setDisabled, setCompletionColor(next) {
    opticColor(next);
    color = next;
    setValue(current, { animate: false });
  }, setMotion(next) {
    if (!["system", "on", "off"].includes(next)) throw new TypeError("Invalid progress motion preference");
    motion = next;
    setValue(current, { animate: false });
  }, destroy() {
    destroyed = true;
    element.dataset.wave = "false";
    track.querySelector(".lg-optic-beam").getAnimations().forEach((animation) => animation.cancel());
    clearOpticalState(track);
  } };
}
function createDropSelect({ label, options = [], value, variant = "lens", selectionColor = "green", disabled = false, dragLabel = "Drag to a glowing well, or use arrow keys", onChange = () => {
} } = {}) {
  opticalLabel(label);
  opticalLabel(dragLabel);
  opticColor(selectionColor);
  if (!["lens", "capsule"].includes(variant) || options.length < 2 || options.length > 6 || new Set(options.map((option) => option.value)).size !== options.length || options.some((option) => typeof option.value !== "string")) throw new TypeError("Use 2\u20136 unique drop options and a lens or capsule");
  options.forEach((option) => {
    opticalLabel(option.label);
    if (option.icon) opticalIcon(option.icon);
  });
  const enabled = () => options.filter((option) => !option.disabled);
  if (!enabled().length) throw new TypeError("A drop selector needs an enabled option");
  let current = value ?? enabled()[0].value;
  if (!enabled().some((option) => option.value === current)) throw new TypeError("Invalid initial drop selection");
  const element = opticalNode("div", "lg-drop-select"), field = opticalNode("div", "lg-drop-field"), wells = opticalNode("div", "lg-drop-wells");
  const selector = opticalSurface(opticalNode("button", "lg-drop-selector"), "optical-lens");
  const hint = opticalNode("p", "lg-drop-hint", dragLabel), status = opticalNode("output", "lg-drop-status");
  const abort = new AbortController(), signal = abort.signal, records = [];
  let gesture = null, destroyed = false, isDisabled = Boolean(disabled), initialized = false;
  const win = element.ownerDocument?.defaultView ?? globalThis, doc = element.ownerDocument ?? globalThis.document;
  const motionPreference = win.matchMedia("(prefers-reduced-motion: reduce)");
  const motion = new OpticalDragMotion({ intensity: tokens.motion.elasticity, reduced: motionPreference.matches });
  let motionFrame = 0, motionLast = 0, phase = "rest", appearanceUntil = 0, mergeUntil = 0, pendingPulse = false;
  const setPhase = (next) => {
    phase = next;
    element.dataset.phase = next;
    selector.dataset.active = String(next !== "rest");
  };
  const paintMotion = (dt, now = win.performance.now()) => {
    const pose = motion.step(dt);
    selector.style.left = "0";
    selector.style.top = "0";
    selector.style.transform = `translate(${pose.x.toFixed(3)}px,${pose.y.toFixed(3)}px) translate(-50%,-50%) matrix(${pose.matrix.map((value2) => value2.toFixed(5)).join(",")},0,0)`;
    selector.style.setProperty("--lg-drop-visibility", String(readOpticalState(selector, now, motion.reduced)?.opacity ?? 0));
    opticalSync(selector);
  };
  const tickMotion = (now) => {
    motionFrame = 0;
    if (destroyed) return;
    const dt = motionLast ? Math.min((now - motionLast) / 1e3, 0.05) : 1 / 60;
    motionLast = now;
    paintMotion(dt, now);
    if (phase === "travelling" && Math.hypot(motion.x.target - motion.x.value, motion.y.target - motion.y.value) < 5 && Math.hypot(motion.x.velocity, motion.y.velocity) < 90) merge(now);
    if (phase === "merging" && now >= mergeUntil) {
      setPhase("rest");
      selector.style.setProperty("--lg-drop-visibility", "0");
    }
    if (motion.moving || phase === "travelling" || phase === "merging" || now < appearanceUntil) wakeMotion();
    else motionLast = 0;
  };
  const wakeMotion = () => {
    if (!motionFrame && !destroyed) motionFrame = win.requestAnimationFrame(tickMotion);
  };
  motionPreference.addEventListener("change", (event) => {
    motion.reduced = event.matches;
    wakeMotion();
  }, { signal });
  element.dataset.variant = variant;
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", label);
  element.style.setProperty("--lg-optical-color", tokens.optics[selectionColor]);
  hint.id = `lg-drop-hint-${++opticalId}`;
  selector.type = "button";
  selector.setAttribute("aria-describedby", hint.id);
  selector.dataset.opticalDrag = "true";
  wells.setAttribute("role", "radiogroup");
  wells.setAttribute("aria-label", label);
  wells.style.setProperty("--lg-option-count", String(options.length));
  for (const option of options) {
    const button = opticalNode("button", "lg-drop-option"), well = opticalSurface(opticalNode("span", "lg-drop-well"), "optical-well");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.dataset.value = option.value;
    button.setAttribute("aria-label", option.label);
    well.append(opticalIcon(option.icon || "focus"));
    addOpticalRim(well);
    const caption = opticalNode("span", "lg-drop-caption", option.label);
    caption.append(opticalIcon("check"));
    button.append(well, caption);
    wells.append(button);
    records.push({ option, button, well });
    setOpticalState(well, { kind: 2, color: opticColor(selectionColor) }, { animate: false });
    button.addEventListener("click", () => {
      if (!isDisabled && !option.disabled) setValue(option.value, { emit: true });
    }, { signal });
  }
  addOpticalRim(selector);
  field.append(wells, selector);
  status.setAttribute("aria-live", "polite");
  element.append(hint, field, status);
  const targets = () => {
    const root = field.getBoundingClientRect();
    return records.map(({ option, well }) => {
      const rect = well.getBoundingClientRect();
      return { value: option.value, disabled: isDisabled || option.disabled, x: rect.left - root.left + rect.width / 2, y: rect.top - root.top + rect.height / 2, rx: rect.width / 2, ry: rect.height / 2 };
    });
  };
  const place = (x, y, snap = false) => {
    motion.target(x, y, { snap });
    if (snap) paintMotion(0);
    else wakeMotion();
  };
  const dock = (snap = false) => {
    const target = targets().find((item) => item.value === current);
    if (!target) return;
    selector.style.width = `${target.rx * 2}px`;
    selector.style.height = `${target.ry * 2}px`;
    place(target.x, target.y, snap);
  };
  const illuminate = (hit, animate = true, pulse = false) => records.forEach(({ option, well }) => {
    const active = gesture && !isDisabled && !option.disabled;
    well.dataset.dropActive = String(Boolean(active));
    well.dataset.dropHit = String(Boolean(active && option.value === hit));
    const selected = !gesture && ["rest", "merging"].includes(phase) && option.value === current;
    well.dataset.selected = String(selected);
    setOpticalState(well, { hover: active ? option.value === hit ? 1 : 0.4 : 0, selected: selected ? 1 : 0 }, { animate, pulse: pulse && selected, duration: tokens.optics.settleDuration });
    if (pulse && selected && animate) opticalPulse(well, selectionColor);
  });
  const showCursor = (opacity, animate = true) => {
    setOpticalState(selector, { kind: 4, zoom: 1, opacity, selected: 1, color: opticColor(selectionColor), deformation: motion.optical }, { animate });
    appearanceUntil = performance.now() + tokens.optics.settleDuration;
    wakeMotion();
  };
  const merge = (now) => {
    setPhase("merging");
    mergeUntil = now + (motion.reduced ? 80 : tokens.optics.settleDuration);
    showCursor(0);
    illuminate(null, true, pendingPulse);
    pendingPulse = false;
  };
  const travel = (pulse = false) => {
    setPhase("travelling");
    pendingPulse = pulse;
    showCursor(1);
    illuminate(null);
    dock();
  };
  const setValue = (next, { emit = false, animate = true } = {}) => {
    if (destroyed) return false;
    const choice = enabled().find((option) => option.value === next);
    if (!choice) return false;
    const changed = current !== next;
    current = next;
    for (const { option, button, well } of records) {
      const selected = option.value === current;
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex = selected ? 0 : -1;
      button.disabled = isDisabled || Boolean(option.disabled);
      well.style.setProperty("--lg-optical-color", tokens.optics[selectionColor]);
    }
    selector.disabled = isDisabled;
    selector.setAttribute("aria-label", `${label}: ${choice.label}`);
    status.value = choice.label;
    if (!initialized || !animate) {
      setPhase("rest");
      dock(true);
      showCursor(0, false);
      illuminate(null, false);
    } else if (changed || phase !== "rest") travel(changed || pendingPulse);
    if (emit && changed) {
      onChange(current);
      opticalSignal(element, "select");
    }
    initialized = true;
    return true;
  };
  const end = (event, cancel = false) => {
    if (!gesture || event?.pointerId !== void 0 && gesture.id !== event.pointerId) return;
    const active = gesture;
    gesture = null;
    selector.dataset.dragging = "false";
    motion.hold(false);
    wakeMotion();
    if (selector.hasPointerCapture(active.id)) selector.releasePointerCapture(active.id);
    pendingPulse = !cancel && active.moved;
    const target = !cancel && active.moved ? opticDropTarget({ x: motion.x.target, y: motion.y.target }, targets()) : current;
    setValue(target ?? current, { emit: !cancel });
  };
  selector.addEventListener("pointerdown", (event) => {
    if (destroyed || isDisabled || gesture || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    selector.focus({ preventScroll: true });
    gesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: motion.x.value, y: motion.y.value, moved: false, hit: null };
    motion.hold(true);
    setPhase("held");
    pendingPulse = false;
    wakeMotion();
    selector.setPointerCapture(event.pointerId);
    selector.dataset.dragging = "true";
    illuminate(null);
    showCursor(1);
  }, { signal });
  const movePointer = (event) => {
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - gesture.startX, dy = event.clientY - gesture.startY;
    gesture.moved ||= Math.hypot(dx, dy) > 5;
    const x = opticClamp(gesture.x + dx, selector.offsetWidth / 2, field.clientWidth - selector.offsetWidth / 2), y = opticClamp(gesture.y + dy, selector.offsetHeight / 2, field.clientHeight - selector.offsetHeight / 2);
    place(x, y);
    const hit = opticDropTarget({ x, y }, targets());
    if (hit !== gesture.hit) {
      gesture.hit = hit;
      illuminate(hit);
      if (hit) opticalSignal(element, "tick");
    }
  };
  selector.addEventListener("pointermove", movePointer, { signal });
  selector.addEventListener("pointerup", (event) => {
    movePointer(event);
    end(event);
  }, { signal });
  selector.addEventListener("pointercancel", (event) => end(event, true), { signal });
  selector.addEventListener("lostpointercapture", (event) => end(event, true), { signal });
  selector.addEventListener("click", (event) => {
    event.preventDefault();
  }, { signal });
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && gesture) {
      event.preventDefault();
      end(null, true);
      return;
    }
    if (isDisabled || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    end(null, true);
    const available = enabled(), index = available.findIndex((option) => option.value === current);
    const next = event.key === "Home" ? 0 : event.key === "End" ? available.length - 1 : (index + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + available.length) % available.length;
    setValue(available[next].value, { emit: true });
    if (event.target !== selector) records.find((record) => record.option.value === current).button.focus();
  }, { signal });
  win.addEventListener("blur", () => end(null, true), { signal });
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) {
      end(null, true);
      setValue(current, { animate: false });
      win.cancelAnimationFrame(motionFrame);
      motionFrame = motionLast = 0;
    } else wakeMotion();
  }, { signal });
  const observer = new ResizeObserver(() => {
    if (gesture) end(null, true);
    dock(phase === "rest");
  });
  observer.observe(field);
  setValue(current, { animate: false });
  return { element, get value() {
    return current;
  }, setValue, setVariant(next) {
    if (!["lens", "capsule"].includes(next)) throw new TypeError("Invalid drop variant");
    end(null, true);
    element.dataset.variant = next;
    dock(phase === "rest");
    opticalSync(element);
  }, setDisabled(next) {
    isDisabled = Boolean(next);
    end(null, true);
    setValue(current, { animate: false });
  }, destroy() {
    if (destroyed) return;
    end(null, true);
    destroyed = true;
    cancelAnimationFrame(motionFrame);
    abort.abort();
    observer.disconnect();
    selector.querySelector(".lg-optic-beam").getAnimations().forEach((animation) => animation.cancel());
    clearOpticalState(selector);
    records.forEach(({ well }) => {
      well.querySelector(".lg-optic-beam").getAnimations().forEach((animation) => animation.cancel());
      clearOpticalState(well);
    });
  } };
}
function createXYSlider({ label, xLabel = "Warmth", yLabel = "Tone", min = -100, max = 100, step = 1, value = { x: 0, y: 0 }, variant = "point", magnification = tokens.optics.magnification, disabled = false, instruction = "Drag in two dimensions. Arrow keys adjust; Home resets.", onChange = () => {
}, onCommit = () => {
} } = {}) {
  opticalLabel(label);
  opticalLabel(xLabel);
  opticalLabel(yLabel);
  opticalLabel(instruction);
  if (!["point", "lens"].includes(variant) || !Number.isFinite(magnification) || magnification < 1 || magnification > 3) throw new TypeError("Invalid XY variant or magnification");
  let current = opticXY(value, min, max, step), isDisabled = Boolean(disabled), destroyed = false, gesture = null;
  const initial = { ...current }, element = opticalNode("div", "lg-xy-slider"), pad = opticalSurface(opticalNode("div", "lg-xy-pad"), "xy-field");
  const thumb = opticalNode("span", "lg-xy-thumb"), readout = opticalNode("output", "lg-xy-readout"), axes = opticalNode("div", "lg-xy-axes"), hint = opticalNode("p", "lg-xy-hint", instruction);
  const abort = new AbortController(), signal = abort.signal, inputs = {};
  const win = element.ownerDocument?.defaultView ?? globalThis, doc = element.ownerDocument ?? globalThis.document;
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", label);
  element.dataset.variant = variant;
  pad.tabIndex = 0;
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", label);
  hint.id = `lg-xy-hint-${++opticalId}`;
  pad.setAttribute("aria-describedby", hint.id);
  pad.dataset.opticalDrag = "true";
  thumb.setAttribute("aria-hidden", "true");
  thumb.append(opticalIcon("crosshair"));
  pad.append(thumb);
  setOpticalState(pad, { kind: 3 }, { animate: false });
  const applyVariant = (next) => {
    if (!["point", "lens"].includes(next)) throw new TypeError("Invalid XY variant");
    variant = next;
    element.dataset.variant = next;
    if (next === "lens") {
      opticalSurface(thumb, "optical-lens");
      setOpticalState(thumb, { kind: 4, zoom: magnification }, { animate: false });
    } else {
      thumb.classList.remove("lg-surface");
      delete thumb.dataset.glass;
      clearOpticalState(thumb);
    }
    opticalSync(pad);
  };
  for (const [axis, name] of [["x", xLabel], ["y", yLabel]]) {
    const row = opticalNode("label", "lg-xy-axis"), input = opticalNode("input", "");
    input.type = "range";
    input.min = min;
    input.max = max;
    input.step = step;
    input.setAttribute("aria-label", name);
    row.append(opticalNode("span", "", name), input);
    axes.append(row);
    inputs[axis] = input;
    input.addEventListener("input", () => {
      if (!isDisabled) setValue({ ...current, [axis]: Number(input.value) }, { emit: true });
    }, { signal });
    input.addEventListener("change", () => {
      if (!isDisabled) commit();
    }, { signal });
  }
  element.append(pad, readout, axes, hint);
  const setValue = (next, { emit = false } = {}) => {
    if (destroyed) return;
    const updated = opticXY(next, min, max, step), changed = updated.x !== current.x || updated.y !== current.y;
    current = updated;
    const x = (current.x - min) / (max - min), y = (current.y - min) / (max - min);
    thumb.style.left = `calc(40px + (100% - 80px) * ${x})`;
    thumb.style.top = `calc(40px + (100% - 80px) * ${1 - y})`;
    inputs.x.value = current.x;
    inputs.y.value = current.y;
    readout.value = `${xLabel} ${current.x > 0 ? "+" : ""}${current.x} \xB7 ${yLabel} ${current.y > 0 ? "+" : ""}${current.y}`;
    pad.setAttribute("aria-description", readout.value);
    opticalSync(pad);
    if (changed && emit) onChange({ ...current });
  };
  const commit = () => {
    onCommit({ ...current });
    opticalSignal(element, "tick");
  };
  const updatePointer = (event) => {
    const point = opticPoint(event.clientX, event.clientY, pad.getBoundingClientRect(), 40);
    setValue({ x: min + point.x * (max - min), y: min + point.y * (max - min) }, { emit: true });
  };
  const end = (event, cancelled = false) => {
    if (!gesture || event?.pointerId !== void 0 && gesture.id !== event.pointerId) return;
    const active = gesture;
    gesture = null;
    pad.dataset.dragging = "false";
    if (pad.hasPointerCapture(active.id)) pad.releasePointerCapture(active.id);
    if (cancelled) setValue(active.start, { emit: true });
    else commit();
  };
  pad.addEventListener("pointerdown", (event) => {
    if (isDisabled || destroyed || gesture || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    pad.focus({ preventScroll: true });
    gesture = { id: event.pointerId, start: { ...current } };
    pad.setPointerCapture(event.pointerId);
    pad.dataset.dragging = "true";
    updatePointer(event);
  }, { signal });
  pad.addEventListener("pointermove", (event) => {
    if (gesture?.id === event.pointerId) {
      event.preventDefault();
      updatePointer(event);
    }
  }, { signal });
  pad.addEventListener("pointerup", (event) => {
    if (gesture?.id === event.pointerId) updatePointer(event);
    end(event);
  }, { signal });
  pad.addEventListener("pointercancel", (event) => end(event, true), { signal });
  pad.addEventListener("lostpointercapture", (event) => end(event, true), { signal });
  pad.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && gesture) {
      event.preventDefault();
      end(null, true);
      return;
    }
    if (isDisabled) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!delta && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const amount = step * (event.shiftKey ? 10 : 1);
    setValue(event.key === "Home" ? initial : event.key === "End" ? { x: max, y: max } : { x: current.x + delta[0] * amount, y: current.y + delta[1] * amount }, { emit: true });
    commit();
  }, { signal });
  win.addEventListener("blur", () => end(null, true), { signal });
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) end(null, true);
  }, { signal });
  const setDisabled = (next) => {
    isDisabled = Boolean(next);
    end(null, true);
    element.dataset.disabled = String(isDisabled);
    pad.tabIndex = isDisabled ? -1 : 0;
    pad.setAttribute("aria-disabled", String(isDisabled));
    Object.values(inputs).forEach((input) => {
      input.disabled = isDisabled;
    });
  };
  applyVariant(variant);
  setValue(current);
  setDisabled(disabled);
  return { element, get value() {
    return { ...current };
  }, setValue, setDisabled, setVariant(next) {
    end(null, true);
    applyVariant(next);
  }, destroy() {
    if (destroyed) return;
    end(null, true);
    destroyed = true;
    abort.abort();
    clearOpticalState(pad);
    clearOpticalState(thumb);
  } };
}

// packages/core/component-patterns.js
var patternId = 0;
var patternNode = (tag, className, text) => {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== void 0) el.textContent = text;
  return el;
};
var patternSync = (el) => el.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
var patternLabel = (value) => {
  if (typeof value !== "string" || !value.trim()) throw new TypeError("A non-empty accessible label is required");
  return value;
};
var patternOptions = (options) => {
  if (!options?.length || new Set(options.map((item) => item.value)).size !== options.length || options.some((item) => typeof item.value !== "string")) throw new TypeError("Use unique string option values");
  options.forEach((item) => patternLabel(item.label));
};
function registerPatternComponents(defineComponent2, createComponent2) {
  defineComponent2("icon-button", ({ label, icon = "heart", pressed, disabled = false, onChange = () => {
  }, onPress = () => {
  } } = {}) => {
    let current = Boolean(pressed), toggle = typeof pressed === "boolean", initialized = false;
    const control = createComponent2("button", { label: patternLabel(label), disabled, sound: icon === "heart" ? "favorite" : "select", onPress: (event) => {
      if (toggle) setValue(!current, { emit: true });
      onPress(event);
    } }), el = control.element;
    el.classList.add("lg-icon-button");
    el.setAttribute("aria-label", label);
    el.replaceChildren(opticalIcon(icon));
    addOpticalRim(el);
    const setValue = (next, { emit = false } = {}) => {
      const changed = current !== Boolean(next);
      current = Boolean(next);
      if (toggle) el.setAttribute("aria-pressed", String(current));
      opticalSelection(el, current, "green", initialized);
      initialized = true;
      if (changed && emit) onChange(current);
    };
    setValue(current);
    return { ...control, get value() {
      return current;
    }, setValue, destroy() {
      control.destroy();
      clearOpticalState(el);
      el.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    } };
  });
  defineComponent2("toggle-tile", ({ label, icon = "wifi", checked = false, onLabel = "On", offLabel = "Off", disabled = false, onChange = () => {
  } } = {}) => {
    let current = Boolean(checked), initialized = false;
    const control = createComponent2("button", { label: patternLabel(label), disabled, sound: "toggle", onPress: () => setValue(!current, { emit: true }) }), el = control.element, copy = patternNode("span", "lg-tile-copy"), status = patternNode("span", "lg-tile-status");
    el.classList.add("lg-toggle-tile");
    el.setAttribute("role", "switch");
    el.setAttribute("aria-label", label);
    copy.append(patternNode("strong", "", label), status);
    el.replaceChildren(opticalIcon(icon), copy);
    addOpticalRim(el);
    const setValue = (value, { emit = false } = {}) => {
      const changed = current !== Boolean(value);
      current = Boolean(value);
      el.setAttribute("aria-checked", String(current));
      status.textContent = current ? onLabel : offLabel;
      opticalSelection(el, current, "green", initialized);
      initialized = true;
      if (changed && emit) onChange(current);
    };
    setValue(current);
    return { ...control, get value() {
      return current;
    }, setValue, destroy() {
      control.destroy();
      clearOpticalState(el);
      el.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    } };
  });
  const segmented = (kind, { label, options = [], value, onChange = () => {
  } } = {}) => {
    patternLabel(label);
    patternOptions(options);
    const enabled = options.filter((item) => !item.disabled);
    if (!enabled.length) throw new TypeError("At least one option must be enabled");
    let current = value ?? enabled[0].value, isDisabled = false;
    if (!enabled.some((item) => item.value === current)) throw new TypeError("Invalid selection");
    const abort = new AbortController(), signal = abort.signal, id = ++patternId, el = patternNode("div", `lg-${kind}`), bar = patternNode(kind === "tabs" ? "div" : "nav", "lg-segment-bar"), indicator = patternNode("span", "lg-segment-indicator lg-surface"), entries = [];
    el.dataset.lgSegments = "true";
    bar.setAttribute("aria-label", label);
    bar.setAttribute("role", kind === "tabs" ? "tablist" : "navigation");
    indicator.dataset.glass = "tab";
    indicator.setAttribute("aria-hidden", "true");
    bar.append(indicator);
    el.append(bar);
    const align = () => {
      const button = entries.find((item) => item.option.value === current)?.button;
      if (!button) return;
      indicator.style.width = `${button.offsetWidth}px`;
      indicator.style.setProperty("--lg-segment-x", `${button.offsetLeft}px`);
      patternSync(el);
    };
    for (const option of options) {
      const button = patternNode("button", "lg-segment-option"), panel = kind === "tabs" ? patternNode("div", "lg-tab-panel") : null;
      button.type = "button";
      button.dataset.value = option.value;
      button.disabled = Boolean(option.disabled);
      button.dataset.lgOptionDisabled = String(Boolean(option.disabled));
      button.dataset.lgSound = "select";
      if (kind === "dock") button.append(opticalIcon(option.icon || "focus"));
      button.append(patternNode("span", "", option.label));
      if (panel) {
        button.setAttribute("role", "tab");
        button.id = `lg-tab-${id}-${entries.length}`;
        panel.id = `lg-tab-panel-${id}-${entries.length}`;
        button.setAttribute("aria-controls", panel.id);
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", button.id);
        panel.tabIndex = 0;
        if (option.content !== void 0) panel.append(typeof option.content === "string" ? document.createTextNode(option.content) : option.content);
        el.append(panel);
      }
      button.addEventListener("click", () => setValue(option.value, { emit: true }), { signal });
      bar.append(button);
      entries.push({ option, button, panel });
    }
    const setValue = (next, { emit = false } = {}) => {
      if (!enabled.some((item) => item.value === next)) return false;
      const changed = current !== next;
      current = next;
      for (const { option, button, panel } of entries) {
        const selected = option.value === current;
        button.tabIndex = selected ? 0 : -1;
        if (panel) {
          button.setAttribute("aria-selected", String(selected));
          panel.hidden = !selected;
        } else if (selected) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
      align();
      if (changed && emit) onChange(current);
      return true;
    };
    bar.addEventListener("keydown", (event) => {
      if (isDisabled) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const index = enabled.findIndex((item) => item.value === current), next = event.key === "Home" ? 0 : event.key === "End" ? enabled.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length;
      setValue(enabled[next].value, { emit: true });
      entries.find((item) => item.option.value === current).button.focus();
    }, { signal });
    el.addEventListener("lg:set", (event) => {
      if (event.target === el) setValue(event.detail.value, { emit: Boolean(event.detail.emit) });
    }, { signal });
    const observer = new ResizeObserver(align);
    observer.observe(bar);
    setValue(current);
    const setDisabled = (value2) => {
      isDisabled = Boolean(value2);
      el.setAttribute("aria-disabled", String(isDisabled));
      el.dataset.disabled = String(isDisabled);
      for (const { option, button } of entries) button.disabled = isDisabled || Boolean(option.disabled);
    };
    return { element: el, get value() {
      return current;
    }, setValue, setDisabled, destroy() {
      abort.abort();
      observer.disconnect();
    } };
  };
  defineComponent2("tabs", (props) => segmented("tabs", props));
  defineComponent2("dock", (props) => segmented("dock", props));
  defineComponent2("menu", ({ label, options = [], onAction = () => {
  } } = {}) => {
    patternOptions(options);
    const abort = new AbortController(), signal = abort.signal, id = ++patternId, el = patternNode("div", "lg-menu-control"), panel = patternNode("div", "lg-menu-popover lg-surface"), buttons = [];
    let opened = false, animation = null, destroyed = false, isDisabled = false;
    const control = createComponent2("button", { label: patternLabel(label), onPress: () => setOpen(!opened) }), trigger = control.element;
    trigger.removeAttribute("data-lg-drag");
    trigger.prepend(opticalIcon("more"));
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-controls", `lg-menu-${id}`);
    trigger.setAttribute("aria-expanded", "false");
    panel.id = `lg-menu-${id}`;
    panel.dataset.glass = "menu";
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-label", label);
    panel.hidden = true;
    el.append(trigger, panel);
    for (const option of options) {
      const button = patternNode("button", "lg-menu-item", option.label);
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.disabled = Boolean(option.disabled);
      button.dataset.lgOptionDisabled = String(Boolean(option.disabled));
      button.tabIndex = -1;
      button.dataset.lgSound = "select";
      if (option.icon) button.prepend(opticalIcon(option.icon));
      button.addEventListener("click", () => {
        if (button.disabled) return;
        setOpen(false, true);
        onAction(option.value);
      }, { signal });
      panel.append(button);
      buttons.push(button);
    }
    const available = () => buttons.filter((button) => !button.disabled);
    let outsideDoc = null, outsideHandler = null;
    const bindOutside = () => {
      const doc = el.ownerDocument ?? globalThis.document;
      if (doc === outsideDoc) return;
      if (outsideDoc && outsideHandler) outsideDoc.removeEventListener("pointerdown", outsideHandler);
      outsideDoc = doc;
      outsideHandler = (event) => {
        if (!el.contains(event.target)) setOpen(false);
      };
      outsideDoc.addEventListener("pointerdown", outsideHandler, { signal });
    };
    const activeElement = () => (el.ownerDocument ?? globalThis.document).activeElement;
    const setOpen = (next, returnFocus = false, last = false) => {
      if (destroyed || next === opened || isDisabled && next) return;
      opened = next;
      trigger.setAttribute("aria-expanded", String(next));
      animation?.cancel();
      panel.hidden = false;
      if (next) bindOutside();
      if (!(el.ownerDocument?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)") ?? globalThis.matchMedia("(prefers-reduced-motion: reduce)")).matches) {
        animation = panel.animate(next ? [{ opacity: 0, transform: "translateY(-7px) scale(.97)" }, { opacity: 1, transform: "none" }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-5px) scale(.98)" }], { duration: next ? 220 : 150, easing: "cubic-bezier(.16,1,.3,1)" });
        if (!next) animation.onfinish = () => {
          panel.hidden = true;
          patternSync(el);
        };
      } else panel.hidden = !next;
      if (next) (last ? available().at(-1) : available()[0])?.focus();
      else if (returnFocus) trigger.focus();
      patternSync(el);
    };
    trigger.addEventListener("keydown", (event) => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        setOpen(true, false, event.key === "ArrowUp");
      }
    }, { signal });
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false, true);
      } else if (event.key === "Tab") setOpen(false);
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const all = available(), index = all.indexOf(activeElement()), next = event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
        all[next]?.focus();
      }
    }, { signal });
    el.addEventListener("focusout", () => queueMicrotask(() => {
      if (!destroyed && !el.contains(activeElement())) setOpen(false);
    }), { signal });
    const setDisabled = (value) => {
      isDisabled = Boolean(value);
      el.setAttribute("aria-disabled", String(isDisabled));
      el.dataset.disabled = String(isDisabled);
      control.setDisabled(isDisabled);
      for (const button of buttons) button.disabled = isDisabled || button.dataset.lgOptionDisabled === "true";
      if (isDisabled) setOpen(false);
    };
    return { element: el, open: () => setOpen(true), close: () => setOpen(false, true), setDisabled, destroy() {
      destroyed = true;
      animation?.cancel();
      abort.abort();
      control.destroy();
    } };
  });
}

// packages/core/internal/lens-surface.js
function createLensSurface({ tag = "div", className = "", kind = "panel", motion = "none" } = {}) {
  const element = document.createElement(tag);
  element.className = `lg-surface ${className}`.trim();
  element.dataset.glass = kind;
  element.dataset.lgLens = kind;
  if (motion !== "none") element.dataset.lgDrag = motion;
  return { element, destroy() {
  } };
}

// packages/core/card-list.js
var cardListId = 0;
var cardListNode = (tag, className, text) => {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== void 0) element.textContent = text;
  return element;
};
var cardListLabel = (text) => {
  if (typeof text !== "string" || !text.trim()) throw new TypeError("Card lists require non-empty labels and IDs");
  return text;
};
function registerCardList(defineComponent2, createComponent2) {
  defineComponent2("card-list", ({ label, items = [], previousLabel = "Previous cards", nextLabel = "Next cards", emptyLabel = "No cards", autoScroll = false, pauseLabel = "Pause scrolling", playLabel = "Play scrolling" } = {}) => {
    cardListLabel(label);
    cardListLabel(previousLabel);
    cardListLabel(nextLabel);
    cardListLabel(emptyLabel);
    cardListLabel(pauseLabel);
    cardListLabel(playLabel);
    if (typeof autoScroll !== "boolean" && !(typeof autoScroll === "number" && Number.isFinite(autoScroll) && autoScroll > 0)) throw new TypeError("autoScroll must be a boolean or a positive speed");
    if (!Array.isArray(items)) throw new TypeError("Card list items must be an array");
    const ids = /* @__PURE__ */ new Set(), nodes = /* @__PURE__ */ new Set();
    const claimNode = (value) => {
      if (!(value instanceof Node) || nodes.has(value)) throw new TypeError("Each card content node must have a single owner");
      nodes.add(value);
    };
    for (const item of items) {
      if (!item || typeof item !== "object") throw new TypeError("Invalid card item");
      cardListLabel(item.id);
      cardListLabel(item.label);
      if (ids.has(item.id)) throw new TypeError("Card IDs must be unique");
      ids.add(item.id);
      if (item.description !== void 0 && typeof item.description !== "string") throw new TypeError("Card description must be text");
      if (item.title !== void 0 && typeof item.title !== "string") throw new TypeError("Card title must be text");
      if (item.icon !== void 0) claimNode(item.icon);
      if (item.children !== void 0 && !Array.isArray(item.children)) throw new TypeError("Card children must be an array");
      for (const child of item.children || []) {
        if (typeof child === "string") continue;
        if (child?.element instanceof HTMLElement && typeof child.destroy === "function") claimNode(child.element);
        else claimNode(child);
      }
    }
    const abort = new AbortController(), { signal } = abort, owned = [], cards = /* @__PURE__ */ new Map();
    let destroyed = false, isDisabled = false, frame = 0, motionFrame = 0, wakeTimer = 0, lastTime = 0, coast = 0, remainder = 0, drag = null, interaction = false;
    let wanted = !!autoScroll, motionOptIn = false, visible = false, hovered = false, focused = false, holdUntil = 0, stride = 0, loopEdge = 0, looping = false;
    const speed = typeof autoScroll === "number" ? autoScroll : 24;
    const element = cardListNode("section", "lg-card-list");
    const win = element.ownerDocument?.defaultView ?? globalThis, doc = element.ownerDocument ?? globalThis.document;
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) wanted = false;
    element.setAttribute("aria-label", label);
    const viewport = cardListNode("div", "lg-card-list-viewport");
    viewport.id = `lg-card-list-${++cardListId}`;
    viewport.dataset.lgClip = "true";
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-label", label);
    viewport.tabIndex = 0;
    const list = cardListNode("ul", "lg-card-list-items");
    list.setAttribute("role", "list");
    viewport.append(list);
    for (const item of items) {
      const slot = cardListNode("li", "lg-card-list-item");
      slot.setAttribute("aria-posinset", String(cards.size + 1));
      slot.setAttribute("aria-setsize", String(items.length));
      const header = cardListNode("div", "lg-lens-card-header");
      if (item.icon) {
        const icon = cardListNode("span", "lg-lens-card-icon");
        icon.setAttribute("aria-hidden", "true");
        icon.append(item.icon);
        header.append(icon);
      }
      const copy = cardListNode("div", "lg-lens-card-copy");
      const title = cardListNode("h3", "lg-lens-card-title", item.title ?? item.label);
      title.hidden = !title.textContent.trim();
      title.id = `${viewport.id}-title-${cards.size}`;
      copy.append(title);
      if (item.description) copy.append(cardListNode("p", "lg-lens-card-description", item.description));
      header.append(copy);
      header.hidden = !item.icon && title.hidden && !item.description;
      const content = cardListNode("div", "lg-lens-card-content");
      for (const child of item.children || []) {
        if (child?.element instanceof HTMLElement && typeof child.destroy === "function") {
          owned.push(child);
          content.append(child.element);
        } else content.append(typeof child === "string" ? cardListNode("p", "lg-lens-card-text", child) : child);
      }
      const card = createComponent2("panel", { label: item.label, motion: "press", children: [header, ...content.childNodes.length ? [content] : []] });
      owned.push(card);
      card.element.classList.add("lg-lens-card");
      if (!title.hidden) card.element.setAttribute("aria-labelledby", title.id);
      card.element.dataset.cardId = item.id;
      card.element.style.setProperty("--lg-optical-color", tokens.optics.gold);
      const reflect = () => {
        if (destroyed) return;
        const active = card.element.matches(":hover,:focus-within");
        card.element.dataset.lgReflect = String(active);
        setOpticalState(card.element, { selected: active ? 0.65 : 0, color: opticColor("gold") });
      };
      card.element.addEventListener("pointerenter", reflect, { signal });
      card.element.addEventListener("pointerleave", reflect, { signal });
      card.element.addEventListener("focusin", reflect, { signal });
      card.element.addEventListener("focusout", () => queueMicrotask(reflect), { signal });
      slot.append(card.element);
      list.append(slot);
      cards.set(item.id, card.element);
    }
    const empty = cardListNode("p", "lg-card-list-empty", emptyLabel);
    empty.hidden = items.length > 0;
    viewport.hidden = !items.length;
    const navigation = cardListNode("div", "lg-card-list-navigation");
    const previous = createComponent2("button", { label: previousLabel, onPress: () => step(-1) });
    const next = createComponent2("button", { label: nextLabel, onPress: () => step(1) });
    owned.push(previous, next);
    for (const button of [previous, next]) button.element.setAttribute("aria-controls", viewport.id);
    navigation.append(previous.element, next.element);
    element.append(viewport, empty, navigation);
    const playback = createComponent2("button", { label: pauseLabel, onPress: () => setPlaying(!wanted) });
    playback.element.classList.add("lg-card-list-playback");
    playback.element.setAttribute("aria-controls", viewport.id);
    navigation.prepend(playback.element);
    owned.push(playback);
    const stopMotion = () => {
      win.cancelAnimationFrame(motionFrame);
      clearTimeout(wakeTimer);
      wakeTimer = 0;
      motionFrame = 0;
      lastTime = 0;
    };
    const allowsMotion = () => !reduced.matches || motionOptIn;
    const canAuto = () => wanted && looping && allowsMotion() && visible && !doc.hidden && !hovered && !focused && !interaction && !drag;
    const wake = () => {
      if (destroyed || motionFrame || wakeTimer || !visible || doc.hidden || !allowsMotion() || !coast && !canAuto()) return;
      const delay = holdUntil - win.performance.now();
      if (!coast && delay > 0) {
        wakeTimer = setTimeout(() => {
          wakeTimer = 0;
          wake();
        }, delay);
        return;
      }
      motionFrame = win.requestAnimationFrame(animate);
    };
    function setPlaying(value) {
      if (destroyed) return;
      wanted = value;
      if (wanted && reduced.matches) motionOptIn = true;
      playback.element.textContent = wanted ? pauseLabel : playLabel;
      element.dataset.autoScroll = wanted ? "playing" : "paused";
      if (!wanted) stopMotion();
      else wake();
    }
    const moveBy = (delta) => {
      let left = viewport.scrollLeft + delta + remainder;
      if (looping && !viewport.querySelector(":focus")) {
        while (left >= loopEdge) {
          list.append(list.firstElementChild);
          left -= stride;
        }
        while (left < 0) {
          list.prepend(list.lastElementChild);
          left += stride;
        }
      }
      left = Math.max(0, Math.min(viewport.scrollWidth - viewport.clientWidth, left));
      viewport.scrollLeft = left;
      remainder = left - viewport.scrollLeft;
    };
    function animate(now) {
      motionFrame = 0;
      const dt = lastTime ? Math.min(now - lastTime, 40) : 0;
      lastTime = now;
      if (!visible || doc.hidden || !allowsMotion()) {
        coast = 0;
        lastTime = 0;
        return;
      }
      if (coast) {
        moveBy(coast * dt);
        coast *= Math.exp(-dt / 170);
        if (Math.abs(coast) < 0.015) coast = 0;
      } else if (canAuto() && now >= holdUntil) moveBy(speed * dt / 1e3);
      if (coast || canAuto()) wake();
      else lastTime = 0;
    }
    const interrupt = () => {
      coast = 0;
      remainder = 0;
      holdUntil = win.performance.now() + 1800;
      stopMotion();
    };
    const behavior = () => win.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const scrollTo = (id, options = {}) => {
      const card = cards.get(id);
      if (destroyed || !card) return false;
      interrupt();
      const bounds = viewport.getBoundingClientRect(), rect = card.parentElement.getBoundingClientRect();
      const padding = parseFloat(win.getComputedStyle(viewport).paddingLeft) || 0;
      viewport.scrollTo({ left: viewport.scrollLeft + rect.left - bounds.left - padding, behavior: behavior() === "auto" ? "auto" : options.behavior || "smooth" });
      wake();
      return true;
    };
    function step(direction) {
      interrupt();
      if (looping && direction < 0 && viewport.scrollLeft <= 2) moveBy(-1);
      if (looping && direction > 0 && viewport.scrollLeft >= viewport.scrollWidth - viewport.clientWidth - 2) moveBy(1);
      const all = [...list.children].map((slot) => slot.firstElementChild);
      if (!all.length) return;
      const edge = viewport.getBoundingClientRect().left + (parseFloat(win.getComputedStyle(viewport).paddingLeft) || 0);
      const positions = all.map((card) => card.parentElement.getBoundingClientRect().left - edge);
      const index = direction > 0 ? positions.findIndex((x) => x > 2) : positions.findLastIndex((x) => x < -2);
      scrollTo(all[index < 0 ? direction > 0 ? all.length - 1 : 0 : index].dataset.cardId);
    }
    const sync = () => {
      if (destroyed) return;
      const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      navigation.hidden = !items.length || max <= 2;
      previous.setDisabled(!looping && viewport.scrollLeft <= 2);
      next.setDisabled(!looping && viewport.scrollLeft >= max - 2);
      element.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
    };
    viewport.addEventListener("scroll", () => {
      if (!frame) frame = win.requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    }, { signal, passive: true });
    viewport.addEventListener("keydown", (event) => {
      if (event.target !== viewport || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "Home" || event.key === "End") scrollTo(items[event.key === "Home" ? 0 : items.length - 1]?.id);
      else step(event.key === "ArrowRight" ? 1 : -1);
    }, { signal });
    element.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") {
        hovered = true;
        stopMotion();
      }
    }, { signal });
    element.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "touch") {
        hovered = false;
        wake();
      }
    }, { signal });
    element.addEventListener("focusin", () => {
      focused = true;
      interrupt();
    }, { signal });
    element.addEventListener("focusout", () => queueMicrotask(() => {
      if (!destroyed) {
        focused = element.contains(doc.activeElement);
        wake();
      }
    }), { signal });
    viewport.addEventListener("wheel", () => {
      interrupt();
      wake();
    }, { signal, passive: true });
    viewport.addEventListener("pointerdown", (event) => {
      if (isDisabled || event.button !== 0 || !event.isPrimary) return;
      interrupt();
      interaction = true;
      if (event.pointerType === "touch") return;
      const card = event.target.closest(".lg-lens-card");
      const control = event.target.closest("button,input,select,textarea,a,summary,[role=button],[role=slider],[contenteditable]:not([contenteditable=false]),[data-jelly],[data-optical-drag]");
      if (!card || control && control !== card) return;
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, time: win.performance.now(), velocity: 0, moved: false };
      try {
        viewport.setPointerCapture(event.pointerId);
      } catch {
      }
    }, { signal });
    win.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) < 5) return;
      if (!drag.moved && Math.abs(dy) > Math.abs(dx)) {
        release(event, true);
        return;
      }
      if (!drag.moved) {
        drag.moved = true;
        element.dataset.dragging = "true";
      }
      event.preventDefault();
      const now = win.performance.now(), delta = drag.x - event.clientX;
      drag.velocity = Math.max(-2, Math.min(2, delta / Math.max(8, now - drag.time)));
      moveBy(delta);
      drag.x = event.clientX;
      drag.time = now;
    }, { signal, passive: false });
    const release = (event, cancelled = false) => {
      if (drag && event && event.pointerId !== drag.id) return;
      const previousDrag = drag;
      drag = null;
      interaction = false;
      delete element.dataset.dragging;
      if (previousDrag && viewport.hasPointerCapture?.(previousDrag.id)) viewport.releasePointerCapture(previousDrag.id);
      if (previousDrag?.moved && !cancelled && !reduced.matches && win.performance.now() - previousDrag.time < 100) coast = previousDrag.velocity;
      holdUntil = win.performance.now() + 1800;
      wake();
    };
    win.addEventListener("pointerup", (event) => release(event), { signal });
    win.addEventListener("pointercancel", (event) => release(event, true), { signal });
    viewport.addEventListener("lostpointercapture", (event) => {
      if (drag?.id === event.pointerId) release(event, true);
    }, { signal });
    const suspend = () => {
      release(null, true);
      coast = 0;
      stopMotion();
    };
    win.addEventListener("blur", suspend, { signal });
    doc.addEventListener("visibilitychange", () => {
      if (doc.hidden) suspend();
      else wake();
    }, { signal });
    const measure = () => {
      const first = list.firstElementChild, second = first?.nextElementSibling;
      stride = second ? second.offsetLeft - first.offsetLeft : 0;
      loopEdge = stride + (parseFloat(win.getComputedStyle(viewport).paddingLeft) || 0) + 24;
      looping = !!autoScroll && stride > 0 && viewport.scrollWidth - viewport.clientWidth > loopEdge + 2;
      element.dataset.loop = String(looping);
      playback.element.hidden = !looping;
      sync();
      wake();
    };
    reduced.addEventListener("change", () => {
      suspend();
      motionOptIn = false;
      if (reduced.matches) setPlaying(false);
      measure();
    }, { signal });
    const resize = new ResizeObserver(measure);
    resize.observe(viewport);
    resize.observe(list);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (!visible) suspend();
      else wake();
    });
    intersection.observe(element);
    setPlaying(wanted);
    measure();
    const setDisabled = (value) => {
      const off = Boolean(value);
      isDisabled = off;
      element.setAttribute("aria-disabled", String(off));
      element.dataset.disabled = String(off);
      previous.setDisabled?.(off);
      next.setDisabled?.(off);
      playback.setDisabled?.(off);
      if (off) {
        autoScroll = false;
        setPlaying(false);
        suspend();
      }
    };
    return { element, scrollTo, pause: () => setPlaying(false), play: () => {
      autoScroll ||= true;
      measure();
      setPlaying(true);
    }, get playing() {
      return wanted;
    }, setDisabled, destroy() {
      if (destroyed) return;
      suspend();
      destroyed = true;
      abort.abort();
      resize.disconnect();
      intersection.disconnect();
      win.cancelAnimationFrame(frame);
      cards.forEach((card) => clearOpticalState(card));
      owned.forEach((handle) => handle.destroy());
    } };
  });
}

// packages/core/components.js
var componentId = 0;
var definitions = /* @__PURE__ */ new Map();
var node = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== void 0) el.textContent = text;
  return el;
};
var accessibleLabel = (label) => {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("A non-empty accessible label is required");
  return label;
};
var surface = (el, kind) => {
  el.classList.add("lg-surface");
  el.dataset.glass = kind;
  return el;
};
var listenScope = () => new AbortController();
function componentIcon(name) {
  const paths = { check: "m5 12 4 4L19 6", plus: "M12 5v14M5 12h14", minus: "M5 12h14", close: "m6 6 12 12M18 6 6 18", drag: "m9 5 3-3 3 3M12 2v20m-3-3 3 3 3-3M5 9l-3 3 3 3M2 12h20m-3-3 3 3-3 3" };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("lg-icon");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}
function bindSwitch(element, { checked = element.getAttribute("aria-checked") === "true", onChange = () => {
} } = {}) {
  const abort = listenScope();
  element.setAttribute("role", "switch");
  element.dataset.lgSound = "toggle";
  const setValue = (value, { emit = false } = {}) => {
    const previous = element.getAttribute("aria-checked") === "true";
    element.setAttribute("aria-checked", String(Boolean(value)));
    if (emit && previous !== Boolean(value)) onChange(Boolean(value));
    element.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
  };
  setValue(checked);
  element.addEventListener("lg:set", (event) => setValue(event.detail.value, { emit: Boolean(event.detail.emit) }), { signal: abort.signal });
  element.addEventListener("click", () => {
    if (!element.disabled) setValue(element.getAttribute("aria-checked") !== "true", { emit: true });
  }, { signal: abort.signal });
  element.addEventListener("keydown", (event) => {
    if (!element.disabled && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      setValue(event.key === "ArrowRight" || event.key === "End", { emit: true });
      element.dispatchEvent(new CustomEvent("lg:commit", { bubbles: true, detail: { cue: element.getAttribute("aria-checked") === "true" ? "switchOn" : "switchOff" } }));
    }
  }, { signal: abort.signal });
  return { element, get value() {
    return element.getAttribute("aria-checked") === "true";
  }, setValue, destroy: () => abort.abort() };
}
function bindChoiceGroup(element, { value, selectionColor = "green", onChange = () => {
} } = {}) {
  opticColor(selectionColor);
  let initialized = false, isDisabled = false;
  const abort = listenScope(), buttons = () => [...element.querySelectorAll("button[data-choice]")];
  element.setAttribute("role", "group");
  const setValue = (next, { emit = false } = {}) => {
    const all = buttons(), target = all.find((b) => b.dataset.choice === next && !b.disabled);
    if (!target) return false;
    const old = all.find((b) => b.getAttribute("aria-pressed") === "true")?.dataset.choice;
    for (const button of all) {
      const selected = button === target;
      button.setAttribute("aria-pressed", String(selected));
      button.tabIndex = selected ? 0 : -1;
      button.style.setProperty("--glass-selection", selected ? "1" : "0");
      button.dataset.lgSound = "select";
      addOpticalRim(button);
      opticalSelection(button, selected, selectionColor, initialized);
    }
    initialized = true;
    if (emit && old !== next) onChange(next, target);
    return true;
  };
  setValue(value ?? buttons().find((button) => !button.disabled)?.dataset.choice);
  element.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-choice]");
    if (button && element.contains(button) && !button.disabled) setValue(button.dataset.choice, { emit: true });
  }, { signal: abort.signal });
  element.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const all = buttons().filter((b) => !b.disabled);
    if (!all.length) return;
    event.preventDefault();
    const index = all.indexOf(event.target), next = event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + all.length) % all.length;
    setValue(all[next].dataset.choice, { emit: true });
    all[next].focus();
    element.dispatchEvent(new CustomEvent("lg:commit", { bubbles: true, detail: { cue: "select" } }));
  }, { signal: abort.signal });
  const setDisabled = (next) => {
    isDisabled = Boolean(next);
    element.setAttribute("aria-disabled", String(isDisabled));
    element.dataset.disabled = String(isDisabled);
    for (const button of buttons()) button.disabled = isDisabled || button.dataset.lgOptionDisabled === "true";
  };
  return { element, get value() {
    return buttons().find((b) => b.getAttribute("aria-pressed") === "true")?.dataset.choice;
  }, setValue, setDisabled, destroy() {
    abort.abort();
    buttons().forEach((button) => {
      clearOpticalState(button);
      button.querySelector(".lg-optic-beam")?.getAnimations().forEach((animation) => animation.cancel());
    });
  } };
}
function defineComponent(name, factory) {
  if (!/^[a-z][a-z0-9-]*$/.test(name) || typeof factory !== "function" || definitions.has(name)) throw new TypeError("Use a new component name and a factory");
  definitions.set(name, factory);
}
function createComponent(name, props = {}) {
  const factory = definitions.get(name);
  if (!factory) throw new Error(`Unknown component: ${name}`);
  return factory(props);
}
function listComponents() {
  return [...definitions.keys()];
}
defineComponent("button", ({ label, variant = "default", disabled = false, onPress = () => {
}, sound = "select" } = {}) => {
  const el = createLensSurface({ tag: "button", className: "lg-button", kind: "button", motion: "tether" }).element, abort = listenScope();
  el.textContent = accessibleLabel(label);
  el.type = "button";
  el.disabled = disabled;
  el.dataset.variant = variant;
  el.dataset.lgSound = sound;
  el.addEventListener("click", (event) => {
    if (!el.disabled) onPress(event);
  }, { signal: abort.signal });
  return { element: el, setDisabled: (value) => {
    el.disabled = Boolean(value);
  }, destroy: () => abort.abort() };
});
defineComponent("switch", ({ label, checked = false, onChange } = {}) => {
  const el = node("button", "lg-switch");
  el.type = "button";
  el.setAttribute("aria-label", accessibleLabel(label));
  el.dataset.lgComponent = "switch";
  el.append(surface(node("span", "lg-switch-track"), "switch-track"));
  const thumb = surface(node("span", "lg-switch-thumb"), "thumb");
  thumb.append(componentIcon("check"));
  el.append(thumb);
  return bindSwitch(el, { checked, onChange });
});
defineComponent("choices", ({ label, options = [], value, selectionColor, onChange } = {}) => {
  const el = node("div", "lg-choices");
  el.setAttribute("aria-label", accessibleLabel(label));
  if (!options.length) throw new TypeError("Choices require options");
  if (new Set(options.map((o) => o.value)).size !== options.length) throw new TypeError("Choice values must be unique");
  for (const option of options) {
    const button = surface(node("button", "lg-choice"), "chip");
    button.type = "button";
    button.dataset.choice = option.value;
    button.dataset.lgDrag = "tether";
    button.disabled = Boolean(option.disabled);
    button.dataset.lgOptionDisabled = String(Boolean(option.disabled));
    button.append(componentIcon("check"), node("span", "", accessibleLabel(option.label)));
    el.append(button);
  }
  return bindChoiceGroup(el, { value, selectionColor, onChange });
});
defineComponent("slider", ({ label, min = 0, max = 100, step = 1, value = 50, onChange = () => {
} } = {}) => {
  if (![min, max, step, value].every(Number.isFinite) || max <= min || step <= 0) throw new TypeError("Invalid slider range");
  const el = node("label", "lg-slider"), head = node("span", "lg-slider-heading"), output = node("output"), wrap = node("span", "lg-slider-wrap"), input = node("input");
  head.append(node("span", "", accessibleLabel(label)), output);
  input.type = "range";
  input.setAttribute("aria-label", label);
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = value;
  input.id = `lg-range-${++componentId}`;
  input.dataset.lgSound = "tick";
  output.htmlFor = input.id;
  wrap.append(input, createLensSurface({ tag: "span", className: "lg-slider-thumb", kind: "thumb" }).element);
  el.append(head, wrap);
  el.dataset.lgComponent = "slider";
  const abort = listenScope(), setValue = (next, { emit = false } = {}) => {
    if (!Number.isFinite(Number(next))) return;
    input.value = next;
    output.value = input.value;
    if (emit) onChange(Number(input.value));
    input.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
  };
  setValue(value);
  input.addEventListener("input", () => setValue(input.value, { emit: true }), { signal: abort.signal });
  const setDisabled = (next) => {
    const off = Boolean(next);
    el.setAttribute("aria-disabled", String(off));
    el.dataset.disabled = String(off);
    input.disabled = off;
  };
  return { element: el, get value() {
    return Number(input.value);
  }, setValue, setDisabled, destroy: () => abort.abort() };
});
defineComponent("stepper", ({ label, min = 5, max = 60, step = 5, value = 25, unit = "", decreaseLabel = "Decrease", increaseLabel = "Increase", onChange = () => {
} } = {}) => {
  if (![min, max, step, value].every(Number.isFinite) || max < min || step <= 0) throw new TypeError("Invalid stepper range");
  const el = surface(node("div", "lg-stepper"), "stepper"), minus = node("button"), plus = node("button"), output = node("output"), abort = listenScope();
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", accessibleLabel(label));
  for (const [button, text, icon] of [[minus, decreaseLabel, "minus"], [plus, increaseLabel, "plus"]]) {
    button.type = "button";
    button.setAttribute("aria-label", accessibleLabel(text));
    button.dataset.lgSound = "tick";
    button.append(componentIcon(icon));
  }
  output.setAttribute("aria-live", "polite");
  el.append(minus, output, plus);
  let current = value, isDisabled = false;
  const paint = () => {
    minus.disabled = isDisabled || current <= min;
    plus.disabled = isDisabled || current >= max;
  };
  const setValue = (next, { emit = false } = {}) => {
    if (!Number.isFinite(Number(next))) return;
    const old = current;
    current = Math.min(max, Math.max(min, Number(next)));
    output.textContent = `${current}${unit ? " " + unit : ""}`;
    paint();
    if (emit && old !== current) onChange(current);
  };
  setValue(value);
  minus.addEventListener("click", () => setValue(current - step, { emit: true }), { signal: abort.signal });
  plus.addEventListener("click", () => setValue(current + step, { emit: true }), { signal: abort.signal });
  const setDisabled = (next) => {
    isDisabled = Boolean(next);
    el.setAttribute("aria-disabled", String(isDisabled));
    el.dataset.disabled = String(isDisabled);
    paint();
  };
  return { element: el, get value() {
    return current;
  }, setValue, setDisabled, destroy: () => abort.abort() };
});
defineComponent("notification", ({ title, description = "", dismissLabel = "Dismiss notification", onDismiss = () => {
} } = {}) => {
  const el = surface(node("section", "lg-notification"), "notification"), close = node("button", "lg-notification-close"), abort = listenScope();
  el.dataset.lgDrag = "tether";
  el.setAttribute("aria-label", accessibleLabel(title));
  el.append(node("strong", "", title), node("p", "", description));
  close.type = "button";
  close.setAttribute("aria-label", accessibleLabel(dismissLabel));
  close.dataset.lgSound = "dismiss";
  close.append(componentIcon("close"));
  el.append(close);
  close.addEventListener("click", () => {
    el.hidden = true;
    onDismiss();
    el.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
  }, { signal: abort.signal });
  const setDisabled = (next) => {
    const off = Boolean(next);
    el.setAttribute("aria-disabled", String(off));
    el.dataset.disabled = String(off);
    close.disabled = off;
  };
  return { element: el, show: () => {
    el.hidden = false;
    el.dispatchEvent(new CustomEvent("lg:sync", { bubbles: true }));
  }, setDisabled, destroy: () => abort.abort() };
});
defineComponent("search", ({ label, placeholder = "", onChange = () => {
} } = {}) => {
  const el = surface(node("label", "lg-search"), "search"), input = node("input"), abort = listenScope();
  input.type = "search";
  input.setAttribute("aria-label", accessibleLabel(label));
  input.placeholder = placeholder;
  input.dataset.lgSound = "type";
  el.append(input);
  input.addEventListener("input", () => onChange(input.value), { signal: abort.signal });
  const setDisabled = (next) => {
    const off = Boolean(next);
    el.setAttribute("aria-disabled", String(off));
    el.dataset.disabled = String(off);
    input.disabled = off;
  };
  return { element: el, get value() {
    return input.value;
  }, setValue: (value) => {
    input.value = String(value);
  }, setDisabled, destroy: () => abort.abort() };
});
defineComponent("lens", ({ label, caption = "Hold and drag" } = {}) => {
  const lens = createLensSurface({ className: "lg-lens", kind: "free", motion: "free" }), el = lens.element;
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  el.setAttribute("aria-label", accessibleLabel(label));
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  el.setAttribute("aria-valuenow", "50");
  el.dataset.lgSoundKey = "tick";
  el.append(componentIcon("drag"), node("span", "", caption));
  const setDisabled = (next) => {
    const off = Boolean(next);
    el.setAttribute("aria-disabled", String(off));
    el.dataset.disabled = String(off);
    el.tabIndex = off ? -1 : 0;
  };
  return { ...lens, setDisabled };
});
defineComponent("panel", ({ label, children = [], motion = "tether" } = {}) => {
  if (!["tether", "press", "none"].includes(motion)) throw new TypeError("Invalid panel motion");
  const lens = createLensSurface({ tag: "section", className: "lg-panel", kind: "panel", motion }), el = lens.element;
  el.setAttribute("aria-label", accessibleLabel(label));
  for (const child of children) el.append(typeof child === "string" ? document.createTextNode(child) : child);
  const setDisabled = (next) => {
    const off = Boolean(next);
    el.setAttribute("aria-disabled", String(off));
    el.dataset.disabled = String(off);
  };
  return { ...lens, setDisabled };
});
defineComponent("progress", createOpticalProgress);
defineComponent("drop-select", createDropSelect);
defineComponent("xy-slider", createXYSlider);
registerPatternComponents(defineComponent, createComponent);
registerCardList(defineComponent, createComponent);

// packages/core/component-catalog.js
var pascal = (name) => name.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
var REACT_NAME_OVERRIDES = Object.freeze({
  lens: "LensDragSurface",
  "xy-slider": "LensXYSlider"
});
var componentCatalog = Object.freeze([
  ["button", "\u73BB\u7483\u6309\u94AE", "Glass button", "{label:'Save',onPress:()=>console.log('Saved')}"],
  ["icon-button", "\u56FE\u6807\u6309\u94AE", "Icon button", "{label:'Favorite',icon:'heart',pressed:false,onChange:console.log}"],
  ["switch", "\u6ED1\u52A8\u5F00\u5173", "Sliding switch", "{label:'Focus',checked:false,onChange:console.log}"],
  ["toggle-tile", "\u8FDE\u63A5\u5F00\u5173", "Connection tile", "{label:'Wi-Fi',icon:'wifi',checked:true,onLabel:'Connected',offLabel:'Off'}"],
  ["choices", "\u9009\u9879\u80F6\u56CA", "Choice capsules", "{label:'Scene',options:[{value:'day',label:'Day'},{value:'night',label:'Night'}]}"],
  ["tabs", "\u5206\u6BB5\u6807\u7B7E", "Segmented tabs", "{label:'View',options:[{value:'a',label:'Overview',content:'Overview content'},{value:'b',label:'Details',content:'Detail content'}]}"],
  ["dock", "\u6D6E\u52A8\u5BFC\u822A", "Floating dock", "{label:'Navigation',options:[{value:'home',label:'Home',icon:'home'},{value:'saved',label:'Saved',icon:'heart'}],onChange:console.log}"],
  ["slider", "\u5149\u5B66\u6ED1\u6746", "Optical slider", "{label:'Brightness',min:0,max:100,value:70,onChange:console.log}"],
  ["stepper", "\u6570\u503C\u6B65\u8FDB\u5668", "Numeric stepper", "{label:'Duration',min:5,max:60,step:5,value:25,unit:'min'}"],
  ["notification", "\u73BB\u7483\u901A\u77E5", "Glass notification", "{title:'Ready to focus',description:'Make room for an idea.',onDismiss:()=>console.log('Dismissed')}"],
  ["menu", "\u64CD\u4F5C\u83DC\u5355", "Action menu", "{label:'More actions',options:[{value:'save',label:'Save',icon:'heart'},{value:'reset',label:'Reset',icon:'reset'}],onAction:console.log}"],
  ["search", "\u6298\u5C04\u641C\u7D22\u6846", "Refractive search", "{label:'Search',placeholder:'Find a record',onChange:console.log}"],
  ["panel", "\u5F39\u6027\u9762\u677F", "Elastic panel", "{label:'Drag panel',children:['Your content']}"],
  ["lens", "\u81EA\u7531\u900F\u955C", "Free lens", "{label:'Move the lens',caption:'Hold and drag'}"],
  ["card-list", "\u900F\u955C\u5361\u7247\u5217\u8868", "Lens card list", "{label:'Featured tools',items:[{id:'notes',label:'Notes',description:'Capture a thought'},{id:'focus',label:'Focus',children:['25 min']}]}"],
  ["progress", "\u5149\u5BFC\u8FDB\u5EA6\u6761", "Light-guided progress", "{label:'Progress',value:38,completionColor:'green'}"],
  ["drop-select", "\u51F9\u69FD\u5438\u9644\u9009\u62E9", "Magnetic well selector", "{label:'Choose a scene',variant:'lens',options:[{value:'day',label:'Day',icon:'sun'},{value:'night',label:'Night',icon:'moon'}]}"],
  ["xy-slider", "\u4E8C\u7EF4\u6EE4\u955C\u6ED1\u5757", "Two-dimensional filter", "{label:'Filter',xLabel:'Warmth',yLabel:'Tone',variant:'lens',value:{x:0,y:0}}"]
].map(([name, zh, en, props]) => Object.freeze({ name, zh, en, props, reactName: REACT_NAME_OVERRIDES[name] ?? `Lens${pascal(name)}`, kind: "component" })));
var showcasePatterns = Object.freeze([
  { name: "line-chart", zh: "\u73BB\u7483\u5149\u5BFC\u6298\u7EBF", en: "Glass line chart" },
  { name: "bar-chart", zh: "\u6DB2\u4F53\u67F1\u72B6\u56FE", en: "Liquid bar chart" },
  { name: "ring-chart", zh: "\u5F69\u8272\u73BB\u7483\u73AF\u56FE", en: "Colored glass ring" },
  { name: "records-table", zh: "\u5149\u5B66\u8BB0\u5F55\u8868", en: "Optical records table" }
].map((item) => Object.freeze({ ...item, kind: "composition" })));

// packages/core/internal/context-budget.js
var ContextBudget = class {
  constructor(limit = 6) {
    this.limit = limit;
    this.clients = /* @__PURE__ */ new Set();
  }
  add(client) {
    const entry = { ...client, active: false, denied: false };
    this.clients.add(entry);
    entry.destroy = () => {
      this.clients.delete(entry);
      if (entry.active) {
        entry.active = false;
        entry.suspend();
      }
    };
    return entry;
  }
  /**
   * 重新分配槽位。
   *
   * @param {'viewport'|'insertion'|Function} [eviction='viewport'] 淘汰策略（C3）：
   *   'viewport'  —— 默认，按可见面积比 − 距视口中心距离排序（保持既有行为）
   *   'insertion' —— 先到先得：可见的客户端按注册顺序拿槽位。长页里新插入的舞台
   *                  不会再把已经在用的舞台挤掉（代价是新舞台自己先 idle）
   *   function    —— 自定义比较器 (a, b) => number，参数是内部 lease（含 priority()）
   */
  update(eviction = "viewport") {
    const scored = [...this.clients].map((entry) => ({ entry, rank: entry.priority() }));
    const visible = scored.filter(({ rank }) => Number.isFinite(rank));
    let ranked = visible.slice().sort((a, b) => b.rank - a.rank);
    if (eviction === "insertion") ranked = visible;
    else if (typeof eviction === "function") {
      try {
        ranked = visible.slice().sort((a, b) => eviction(a.entry, b.entry));
      } catch (error) {
        console.warn("Lens eviction comparator failed, falling back to viewport order", error);
        ranked = visible.slice().sort((a, b) => b.rank - a.rank);
      }
    }
    const wanted = new Set(ranked.slice(0, this.limit).map(({ entry }) => entry));
    for (const entry of this.clients) if (entry.active && !wanted.has(entry)) {
      entry.active = false;
      entry.suspend();
    }
    for (const entry of wanted) if (!entry.active) {
      entry.active = true;
      entry.activate();
    }
    const rankOf = new Map(ranked.map(({ entry, rank }) => [entry, rank]));
    for (const entry of this.clients) {
      const denied = !entry.active && rankOf.has(entry) && ranked.length > this.limit;
      if (denied && !entry.denied) {
        entry.denied = true;
        entry.onChange?.("denied", { limit: this.limit, visible: ranked.length });
      } else if (!denied && entry.denied) {
        entry.denied = false;
        entry.onChange?.(entry.active ? "granted" : "released", { limit: this.limit, visible: ranked.length });
      }
    }
  }
};
function viewportPriority(host) {
  const doc = host.ownerDocument, win = doc.defaultView;
  if (!host.isConnected || doc.hidden || !host.getClientRects().length) return -Infinity;
  const style = win.getComputedStyle(host);
  if (style.visibility === "hidden") return -Infinity;
  let rect = host.getBoundingClientRect(), left = Math.max(0, rect.left), top = Math.max(0, rect.top), right = Math.min(win.innerWidth, rect.right), bottom = Math.min(win.innerHeight, rect.bottom);
  if (right <= left || bottom <= top) return -Infinity;
  for (let current = win; current.frameElement; current = current.parent) {
    const frame = current.frameElement, r = frame.getBoundingClientRect();
    if (!frame.getClientRects().length || current.parent.document.hidden || r.bottom <= 0 || r.top >= current.parent.innerHeight || r.right <= 0 || r.left >= current.parent.innerWidth) return -Infinity;
  }
  return (right - left) * (bottom - top) / Math.max(1, rect.width * rect.height) - Math.abs((top + bottom) / 2 - win.innerHeight / 2) / Math.max(1, win.innerHeight) * 0.01;
}
function observeGPU(host, activate, suspend, onChange, eviction) {
  const win = host.ownerDocument.defaultView;
  let owner = win;
  try {
    while (owner.parent !== owner && owner.parent.document) owner = owner.parent;
  } catch {
  }
  const key = Symbol.for("lens.viewport-gpu-budget.v1");
  if (!owner[key]) {
    const budget = new ContextBudget(6), documents = /* @__PURE__ */ new Map();
    let frame = 0;
    const schedule = () => {
      if (!frame) frame = owner.requestAnimationFrame(() => {
        frame = 0;
        budget.update(shared.eviction);
      });
    };
    owner[key] = { budget, documents, schedule, eviction: "viewport" };
  }
  const shared = owner[key], doc = host.ownerDocument;
  if (!("eviction" in shared)) shared.eviction = "viewport";
  if (eviction) shared.eviction = eviction;
  if (!shared.documents.has(doc)) {
    const abort = new win.AbortController(), signal = abort.signal;
    doc.addEventListener("scroll", shared.schedule, { capture: true, passive: true, signal });
    doc.addEventListener("visibilitychange", shared.schedule, { signal });
    win.addEventListener("resize", shared.schedule, { passive: true, signal });
    shared.documents.set(doc, { count: 0, abort });
  }
  const connection = shared.documents.get(doc);
  connection.count++;
  const lease = shared.budget.add({ priority: () => viewportPriority(host), activate, suspend, onChange });
  const resize = new win.ResizeObserver(shared.schedule);
  resize.observe(host);
  const intersection = new win.IntersectionObserver(shared.schedule);
  intersection.observe(host);
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    resize.disconnect();
    intersection.disconnect();
    lease.destroy();
    win.removeEventListener("pagehide", pagehide);
    if (!--connection.count) {
      connection.abort.abort();
      shared.documents.delete(doc);
    }
    shared.schedule();
  };
  const pagehide = (event) => {
    if (!event.persisted) destroy();
  };
  win.addEventListener("pagehide", pagehide);
  shared.schedule();
  return { get active() {
    return lease.active;
  }, destroy, update: shared.schedule };
}

// packages/core/internal/renderer.js
var canvasOwners = /* @__PURE__ */ new WeakMap();
var VERTEX = `#version 300 es
in vec2 aPosition;
uniform vec2 uResolution;
uniform vec4 uQuad;
out vec2 vPixel;
void main(){
  vPixel = uQuad.xy + (aPosition * .5 + .5) * uQuad.zw;
  gl_Position = vec4(vPixel / uResolution * 2. - 1., 0., 1.);
}`;
var BACKGROUND = `#version 300 es
precision highp float;
in vec2 vPixel;
out vec4 outColor;
uniform sampler2D uArtwork;
uniform vec2 uResolution;
uniform float uTime;
uniform float uAnimate;
uniform float uBrightness;
uniform float uGrid;
void main(){
  vec2 uv = vPixel / uResolution;
  float movement = uAnimate * (1. - uGrid);
  uv.x += sin(uv.y * 5.8 + uTime * .21) * .012 * movement;
  uv.y += sin(uv.x * 5. + uTime * .16) * .010 * movement;
  vec3 c = texture(uArtwork, clamp(uv, .001, .999)).rgb;
  c *= uBrightness;
  outColor = vec4(c, 1.);
}`;
var COPY = `#version 300 es
precision highp float;
in vec2 vPixel;
out vec4 outColor;
uniform sampler2D uScene;
uniform vec2 uResolution;
void main(){ outColor = texture(uScene, vPixel / uResolution); }
`;
var LENS = `#version 300 es
precision highp float;
in vec2 vPixel;
out vec4 outColor;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec4 uBox;
uniform vec2 uLocalSize;
uniform mat2 uInverse;
uniform vec2 uBend;
uniform float uPressure;
uniform float uEnergy;
uniform vec2 uPointer;
uniform float uRadius;
uniform float uScale;
uniform float uRefraction;
uniform float uBlur;
uniform float uDispersion;
uniform float uTint;
uniform float uDark;
uniform float uCompare;
uniform float uHover;
uniform vec4 uAccent;
uniform float uOpacity;
uniform float uOpticKind;
uniform vec4 uOptic;
uniform vec3 uEmission;
uniform float uFlow;
uniform float uZoom;
uniform float uWaveTime;

float roundedBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x,q.y),0.) + length(max(q,0.)) - r;
}
float surfaceDistance(vec2 world){
  vec2 p=uInverse*world;
  vec2 halfSize=uLocalSize*.5;
  vec2 q=clamp(p/max(halfSize,vec2(1.)),vec2(-1.3),vec2(1.3));
  // A dragged surface bows between its corners, then settles with the spring.
  // This same shape drives silhouette, refraction normals and specular light.
  p -= uBend * vec2(1.-q.y*q.y,1.-q.x*q.x)*.7;
  float r=min(uRadius*(1.+uPressure*.15),min(halfSize.x,halfSize.y));
  return roundedBox(p,halfSize,r);
}
vec3 sampleScene(vec2 px){
  return texture(uScene,clamp(px/uResolution,vec2(.001),vec2(.999))).rgb;
}
vec3 blurred(vec2 px, float blur){
  vec3 c = sampleScene(px) * .24;
  c += sampleScene(px + vec2(blur,0.)) * .12;
  c += sampleScene(px - vec2(blur,0.)) * .12;
  c += sampleScene(px + vec2(0.,blur)) * .12;
  c += sampleScene(px - vec2(0.,blur)) * .12;
  c += sampleScene(px + vec2(blur,blur)*.707) * .07;
  c += sampleScene(px - vec2(blur,blur)*.707) * .07;
  c += sampleScene(px + vec2(blur,-blur)*.707) * .07;
  c += sampleScene(px + vec2(-blur,blur)*.707) * .07;
  return c;
}
void main(){
  vec2 center = uBox.xy + uBox.zw * .5;
  vec2 p = vPixel - center;
  vec2 b = uLocalSize * .5;
  vec2 local = uInverse*p;
  vec2 opticalUV = clamp(local/max(uLocalSize,vec2(1.))+.5,0.,1.);
  float d = surfaceDistance(p);
  vec3 base = sampleScene(vPixel);
  bool progressGlass = uOpticKind > .5 && uOpticKind < 1.5;
  bool wellGlass = uOpticKind > 1.5 && uOpticKind < 2.5;
  bool fieldGlass = uOpticKind > 2.5 && uOpticKind < 3.5;
  bool magnifier = uOpticKind > 3.5;
  float filled = progressGlass ? (1.-smoothstep(uOptic.x-.007,uOptic.x+.007,opticalUV.x))*step(.0001,uOptic.x) : 0.;
  vec3 sourceColor = mix(vec3(.42,.86,1.),uEmission,uOptic.y);
  vec2 emitter = vec2(-b.x+uLocalSize.x*uOptic.x,0.);
  float sourceGlow = exp(-length((local-emitter)/vec2(23.,15.)/uScale)*1.6)*step(.0001,uOptic.x);
  float halo = exp(-max(d,0.)/(7.*uScale));
  if(progressGlass) base += sourceColor*(sourceGlow*.23+halo*uOptic.y*.075)*uOpacity;
  if(wellGlass) base += vec3(.37,.8,1.)*halo*uOptic.w*.14*uOpacity;
  if(uOptic.z>0.) base += uEmission*halo*uOptic.z*.055*uOpacity;
  float shadowD = surfaceDistance(p+vec2(0.,(5.+uPressure*3.)*uScale));
  float shadow = exp(-max(shadowD,0.)/((7.+uPressure*2.)*uScale))*.078;
  base *= 1. - shadow * uOpacity * smoothstep(-.5*uScale,1.5*uScale,d);
  if(d > 1.5*uScale){outColor=vec4(base,1.);return;}

  float e = .7 * uScale;
  vec2 n2 = normalize(vec2(
    surfaceDistance(p+vec2(e,0.))-surfaceDistance(p-vec2(e,0.)),
    surfaceDistance(p+vec2(0.,e))-surfaceDistance(p-vec2(0.,e))
  )+vec2(.00001));
  float bevel = min(min(b.x,b.y)*.48,19.*uScale);
  float edge = clamp(1.+d/bevel,0.,1.);
  float slope = pow(edge,1.65)*.94;
  vec2 faceNormal=clamp(p/max(b,vec2(1.)),vec2(-1.),vec2(1.))*.045*(1.-edge);
  vec2 normalXY=n2*slope+faceNormal;
  if(wellGlass) normalXY *= mix(-1.,1.,uOptic.z);
  vec3 normal = vec3(normalXY,sqrt(max(1.-dot(normalXY,normalXY),.001)));
  // Snell's law: air (1.0) -> a glass-like medium (1.45).
  vec3 ray = refract(vec3(0.,0.,-1.),normal,1./1.45);
  float thickness = (18.+uRefraction*57.)*uScale*(1.+uPressure*.13+uEnergy*.12);
  vec2 offset = ray.xy/max(-ray.z,.05)*thickness*uRefraction;
  offset -= p * .016 * uRefraction;
  offset *= 1.+filled*.85;
  if(progressGlass) offset.y += sin(opticalUV.x*24.-uWaveTime*2.2)*filled*2.4*uScale;
  offset *= 1.-uCompare;
  vec2 at = vPixel + offset;
  if(magnifier) at = center+p/max(uZoom,1.)+offset*.18;
  float blur = uBlur * 10. * uScale + uCompare * 5. * uScale;
  blur *= magnifier ? .12 : 1.-filled*.65;
  vec3 c = blurred(at,blur);
  vec2 split = n2*pow(edge,2.8)*uDispersion*2.6*uScale*(1.-uCompare);
  c.r += (sampleScene(at+split).r-sampleScene(at).r)*.8;
  c.b += (sampleScene(at-split).b-sampleScene(at).b)*.8;
  // Very slight saturation lift plus an adaptive, readable material tint.
  float luma = dot(c,vec3(.2126,.7152,.0722));
  c = mix(vec3(luma),c,1.035);
  vec3 tint = mix(vec3(.97,.985,1.),vec3(.16,.24,.34),uDark);
  c = mix(c,tint,uTint+uBlur*.12+uCompare*.11+uDark*.10);
  c = mix(c,uAccent.rgb,uAccent.a);
  if(fieldGlass){
    vec2 q=clamp((local+b-vec2(40.*uScale))/max(uLocalSize-vec2(80.*uScale),vec2(1.)),0.,1.);
    vec3 low=mix(vec3(.50,.66,.82),vec3(.89,.69,.47),q.x);
    vec3 high=mix(vec3(.60,.55,.69),vec3(.83,.58,.59),q.x);
    c=mix(low,high,q.y);
    vec2 lines=abs(fract(q*8.+.5)-.5)/max(fwidth(q*8.),vec2(.001));
    float grid=1.-smoothstep(.2,.9,min(lines.x,lines.y));
    float axes=1.-smoothstep(.002,.006,min(abs(q.x-.5),abs(q.y-.5)));
    c=mix(c,vec3(.97),grid*.18+axes*.26);
  }

  vec2 light = normalize(uPointer-center+vec2(-80.,150.)*uScale);
  float directional = pow(max(dot(n2,light),0.),7.);
  float opposite = pow(max(dot(n2,-light),0.),7.)*.52;
  float fresnel = .04+.96*pow(1.-normal.z,5.);
  float outline = 1.-smoothstep(.12*uScale,1.1*uScale,abs(d+.65*uScale));
  float edgeLight = (directional+opposite)*pow(edge,4.);
  float spec = edgeLight*.065 + outline*(.018+directional*.35+opposite*.15);
  spec += fresnel*.035;
  spec *= 1.-uCompare;
  vec3 environment=sampleScene(vPixel+n2*34.*uScale);
  c=mix(c,environment,fresnel*.12*(1.-uCompare));
  c += mix(vec3(1.),environment,.18)*spec;
  float caustic=exp(-pow((d+3.*uScale)/(1.65*uScale),2.));
  c += caustic*opposite*.038*(1.-uCompare);
  // A broad, quiet reflection follows the pointer inside the material.
  float glint = exp(-length((vPixel-uPointer)/vec2(180.,150.)/uScale)*2.);
  c += glint*.024*(.4+uHover)*(1.-uCompare);
  vec2 face=p/max(b,vec2(1.));
  float broadReflection=exp(-pow((face.x*.55+face.y*.8-light.x*.4)*1.6,2.));
  vec3 ambient=sampleScene(center+vec2(-b.x*.6,b.y*.55));
  c=mix(c,clamp(ambient+vec3(.15),0.,1.),broadReflection*(.045+uPressure*.035)*(1.-uCompare));
  c -= pow(edge,8.)*max(dot(n2,vec2(.45,-.89)),0.)*.085*(1.-uCompare);
  if(wellGlass){
    // Reverse the bevel and occlusion: the receiver sits below the glass plane.
    c -= pow(edge,2.)*max(dot(n2,normalize(vec2(-.4,.9))),0.)*.24*(1.-uOptic.z);
    c += pow(edge,4.)*max(dot(n2,normalize(vec2(.4,-.9))),0.)*.19*(1.-uOptic.z);
    c += vec3(.3,.76,1.)*uOptic.w*(pow(edge,3.)*.35+.04);
    c=mix(c,c*vec3(.89,1.04,.95)+uEmission*.045,uOptic.z*.55);
  }
  float phase=fract(atan(local.y/max(b.y,1.),local.x/max(b.x,1.))/6.2831853+.5);
  float travel=fract(phase-uFlow*1.15+1.);
  float flow=uFlow>=0. ? exp(-pow(travel/.105,2.))*sin(3.14159265*clamp(uFlow,0.,1.)) : 0.;
  float lightEdge=exp(-pow((d+1.4*uScale)/(1.25*uScale),2.));
  float innerEdge=exp(-pow((d+4.*uScale)/(3.*uScale),2.));
  if(progressGlass){
    float fiberY=local.y/uScale-sin(opticalUV.x*16.-uWaveTime*2.8)*1.5-sin(opticalUV.x*31.-uWaveTime*4.1)*.35;
    float fiber=exp(-pow(fiberY/1.0,2.))*.24+exp(-pow((fiberY-5.)/.65,2.))*.11;
    float spark=exp(-pow((fract(opticalUV.x-uWaveTime*.12)-.08)/.065,2.));
    c += sourceColor*(filled*(fiber*(1.+spark*.42)+innerEdge*.10)+sourceGlow*.42+lightEdge*uOptic.y*.26);
    c += mix(vec3(.8,.98,1.),uEmission,uOptic.y)*(lightEdge*.75+innerEdge*.15)*flow;
  }
  c += uEmission*uOptic.z*(lightEdge*.28+innerEdge*.045);
  if(!progressGlass) c += mix(uEmission,vec3(1.),.45)*uOptic.z*(lightEdge*.8+innerEdge*.18)*flow;
  float aa=max(fwidth(d)*.7,.5*uScale);
  float mask = 1.-smoothstep(-aa,aa,d);
  outColor=vec4(mix(base,c,mask*uOpacity),1.);
}`;
function shader(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(message);
  }
  return s;
}
function program(gl, fragment) {
  const p = gl.createProgram();
  let vs, fs;
  try {
    vs = shader(gl, gl.VERTEX_SHADER, VERTEX);
    fs = shader(gl, gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  } catch (error) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    gl.deleteProgram(p);
    throw error;
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(p, i);
    uniforms[u.name] = gl.getUniformLocation(p, u.name);
  }
  return { p, uniforms };
}
var GlassRenderer = class {
  constructor(canvas, stage, options = {}) {
    const owner = canvasOwners.get(canvas);
    if (owner && !owner.destroyed) {
      throw new TypeError("This canvas already belongs to another glass system: use one canvas per system, or destroy the previous system first");
    }
    canvasOwners.set(canvas, this);
    this.canvas = canvas;
    this.stage = stage;
    const doc = stage.ownerDocument ?? globalThis.document, win = doc?.defaultView ?? globalThis;
    this.doc = doc;
    this.win = win;
    this.artwork = typeof options.artwork === "function" ? options.artwork : null;
    this.settings = { ...tokens.materials.thick, brightness: 0.95, motion: true, opaque: false, compare: false, scene: "aurora", ...options };
    this.pointer = { x: 0, y: 0 };
    this.smoothPointer = { x: 0, y: 0 };
    this.time = 0;
    this.lastTime = 0;
    this.frame = 0;
    this.dirty = true;
    this.rectDirty = true;
    this.geometry = [];
    this.visible = true;
    this.destroyed = false;
    this.animatingUntil = 0;
    this.reducedMotion = (() => {
      try {
        return this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
      } catch {
        return false;
      }
    })();
    this.gl = null;
    this.suspended = true;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.onState = options.onState;
    canvas.hidden = true;
    canvas.dataset.gpuState = "idle";
    stage.classList.add("fallback");
    this.resizeObserver = new this.win.ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(stage);
    this.mutationObserver = new this.win.MutationObserver((records) => {
      let rebuild = false;
      for (const record of records) {
        if (record.type === "attributes" && record.attributeName === "style" && record.target.hasAttribute?.("data-jelly")) continue;
        rebuild = true;
        break;
      }
      this.invalidate(600, rebuild);
    });
    this.mutationObserver.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "aria-selected", "aria-pressed", "aria-checked"] });
    this.intersectionObserver = new this.win.IntersectionObserver((entries) => {
      this.visible = entries[0].isIntersecting;
      if (this.visible) this.invalidate();
    });
    this.intersectionObserver.observe(stage);
    this.abort = new AbortController();
    const signal = this.abort.signal;
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * this.dpr;
      this.pointer.y = (r.height - e.clientY + r.top) * this.dpr;
      this.invalidate(this.reducedMotion ? 0 : 220, false);
    }, { signal, passive: true });
    stage.addEventListener("pointerdown", () => this.invalidate(650), { signal, passive: true });
    stage.addEventListener("pointerup", () => this.invalidate(650), { signal, passive: true });
    stage.addEventListener("pointerover", () => this.invalidate(220), { signal, passive: true });
    stage.addEventListener("pointerout", () => this.invalidate(220), { signal, passive: true });
    stage.addEventListener("lg:optics", (event) => this.invalidate(event.detail.duration, false), { signal });
    stage.addEventListener("scroll", () => this.invalidate(), { capture: true, signal, passive: true });
    this.win.addEventListener("resize", () => this.invalidate(300), { signal, passive: true });
    this.doc.addEventListener("visibilitychange", () => {
      this.lastTime = 0;
      if (!this.doc.hidden) this.invalidate();
    }, { signal });
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lossObserved = true;
      this.lost = true;
      this.craf(this.frame);
      this.frame = 0;
      canvas.hidden = true;
      stage.classList.remove("webgl-ready");
      stage.classList.add("fallback");
      if (!this.suspended) options.onState?.("lost");
      if (this.gpuLease?.active) this.resumeGPU();
    }, { signal });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lossObserved = false;
      if (this.destroyed || !this.gpuLease?.active) {
        this.contextExtension?.loseContext();
        return;
      }
      this.startGPU();
    }, { signal });
    this.onBudget = options.onBudget;
    this.gpuLease = observeGPU(stage, () => this.resumeGPU(), () => this.suspendGPU(), (state, detail) => {
      this.onBudget?.(state, detail);
    }, options.eviction);
  }
  /* ---- realm 帮助器（M-18）：全部走 stage 自己的 window/document ---- */
  raf(callback) {
    return this.win.requestAnimationFrame(callback);
  }
  craf(id) {
    this.win.cancelAnimationFrame(id);
  }
  now() {
    return this.win.performance.now();
  }
  cs(element) {
    return this.win.getComputedStyle(element);
  }
  /**
   * ResizeObserver 回调体（M-20）。`resize()` 里的 `checkFramebufferStatus`
   * 不完整时会抛 —— 以前这个异常直接从 RO 回调冒到全局，宿主收不到任何状态。
   * 现在降级到 suspend + onState('lost')，可由下一次 lease 激活重试。
   */
  handleResize() {
    try {
      this.resize();
      this.invalidate(150);
    } catch (error) {
      console.warn("Glass resize failed", error);
      this.suspendGPU();
      this.onState?.("lost");
    }
  }
  resumeGPU() {
    if (this.destroyed) return;
    if (this.gl?.isContextLost()) {
      if (this.lossObserved) {
        this.canvas.dataset.gpuState = "restoring";
        this.contextExtension?.restoreContext();
      }
      return;
    }
    this.startGPU();
  }
  startGPU() {
    try {
      this.gl ||= this.canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "low-power" });
      if (!this.gl) throw new Error("WebGL2 unavailable");
      this.contextExtension = this.gl.getExtension("WEBGL_lose_context");
      if (this.gl.isContextLost()) {
        this.lossObserved = true;
        this.canvas.dataset.gpuState = "restoring";
        this.contextExtension?.restoreContext?.();
        return;
      }
      this.suspended = false;
      this.lost = false;
      this.initGL();
      this.resize();
      if (!this.hasPointer) {
        this.pointer = { x: this.width * 0.25, y: this.height * 0.85 };
        this.smoothPointer = { ...this.pointer };
        this.hasPointer = true;
      }
      this.canvas.hidden = false;
      this.canvas.dataset.gpuState = "active";
      this.stage.classList.add("webgl-ready");
      this.stage.classList.remove("fallback");
      this.onState?.("ready");
      this.lastTime = 0;
      this.invalidate(150);
    } catch (error) {
      this.releaseGL();
      this.suspendGPU();
      this.onState?.("lost");
      console.warn("Glass initialization failed", error);
    }
  }
  suspendGPU() {
    this.suspended = true;
    this.craf(this.frame);
    this.frame = 0;
    this.canvas.hidden = true;
    this.canvas.dataset.gpuState = "suspended";
    this.stage.classList.remove("webgl-ready");
    this.stage.classList.add("fallback");
    if (!this.destroyed && this.gl && !this.gl.isContextLost()) this.contextExtension?.loseContext();
  }
  initGL() {
    const gl = this.gl;
    this.releaseGL();
    this.programs = {};
    this.programs.background = program(gl, BACKGROUND);
    this.programs.copy = program(gl, COPY);
    this.programs.lens = program(gl, LENS);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.textures = { art: this.makeTexture(), scene: this.makeTexture(), composite: this.makeTexture() };
    this.targets = ["scene", "composite"].map((name) => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[name], 0);
      return { framebuffer, texture: this.textures[name] };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.width = 0;
    this.height = 0;
  }
  makeTexture() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  resize() {
    if (this.destroyed || this.suspended || this.lost || !this.gl || this.gl.isContextLost?.()) return;
    const rect = this.stage.getBoundingClientRect();
    this.dpr = Math.min(this.win.devicePixelRatio || 1, 1.75);
    const width = Math.max(1, Math.round(rect.width * this.dpr)), height = Math.max(1, Math.round(rect.height * this.dpr));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    const gl = this.gl;
    for (const target of this.targets) {
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Incomplete scene framebuffer");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.setScene(this.settings.scene);
    this.rectDirty = true;
  }
  setScene(name) {
    this.settings.scene = name;
    if (this.suspended || !this.gl || this.gl.isContextLost?.()) return;
    const art = this.doc.createElement("canvas");
    art.width = this.width;
    art.height = this.height;
    const ctx = art.getContext("2d"), w = art.width, h = art.height;
    if (this.artwork) {
      this.artwork(ctx, { width: w, height: h, dpr: this.dpr, scene: name });
    } else {
      const palettes = { aurora: ["#d3e8e3", "#badde8", "#9db7dc", "#929ee0", "#d3b4d2", "#eccbc1"], sunset: ["#f2dfbd", "#f5cdaf", "#e7a59c", "#c387a2", "#9f89b2", "#dcb9c3"], ocean: ["#326975", "#286d85", "#225879", "#293e68", "#4a5486", "#7184a3"] };
      if (name === "grid") {
        ctx.fillStyle = "#e8ebef";
        ctx.fillRect(0, 0, w, h);
        ctx.lineWidth = this.dpr;
        const step = 34 * this.dpr;
        for (let x = 0; x < w; x += step) {
          ctx.strokeStyle = Math.round(x / step) % 4 === 0 ? "#a1acbb" : "#c4cbd5";
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += step) {
          ctx.strokeStyle = Math.round(y / step) % 4 === 0 ? "#a1acbb" : "#c4cbd5";
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      } else {
        const p = palettes[name] || palettes.aurora;
        const gradient = ctx.createLinearGradient(0, 0, w, h);
        gradient.addColorStop(0, p[0]);
        gradient.addColorStop(0.5, p[1]);
        gradient.addColorStop(1, p[5]);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);
        const ribbon = (offset, color1, color2) => {
          const contour = new Path2D();
          contour.moveTo(-w * 0.1, h * (0.98 + offset));
          contour.bezierCurveTo(w * 0.13, h * (0.39 + offset), w * 0.48, h * (0.86 + offset), w * 1.1, h * (-0.32 + offset));
          const shape = new Path2D(contour);
          shape.lineTo(w * 1.15, h * 1.4);
          shape.lineTo(-w * 0.1, h * 1.4);
          shape.closePath();
          const g = ctx.createLinearGradient(w * 0.05, h * 0.1, w * 0.87, h * 0.92);
          g.addColorStop(0, color1);
          g.addColorStop(0.48, color2);
          g.addColorStop(1, p[5]);
          ctx.save();
          ctx.shadowColor = name === "ocean" ? "#0b23484a" : "#38486830";
          ctx.shadowBlur = 27 * this.dpr;
          ctx.shadowOffsetY = -7 * this.dpr;
          ctx.fillStyle = g;
          ctx.fill(shape);
          ctx.restore();
          ctx.save();
          ctx.clip(shape);
          ctx.filter = `blur(${15 * this.dpr}px)`;
          ctx.strokeStyle = name === "ocean" ? "#bce9ff24" : "#ffffff45";
          ctx.lineWidth = 37 * this.dpr;
          ctx.stroke(contour);
          ctx.filter = "none";
          ctx.strokeStyle = "#ffffff25";
          ctx.lineWidth = 1.2 * this.dpr;
          ctx.stroke(contour);
          const roll = ctx.createLinearGradient(0, h * (0.25 + offset), w * 0.7, h * (1.08 + offset));
          roll.addColorStop(0, "#ffffff00");
          roll.addColorStop(0.45, "#ffffff00");
          roll.addColorStop(0.72, "#324e7e13");
          roll.addColorStop(1, "#ffffff1c");
          ctx.fillStyle = roll;
          ctx.fill(shape);
          ctx.restore();
        };
        ribbon(-0.31, p[1], p[2]);
        ribbon(-0.1, p[2], p[3]);
        ribbon(0.18, p[3], p[4]);
        ribbon(0.44, p[4], p[5]);
        const glow = ctx.createRadialGradient(w * 0.12, h * 0.08, 0, w * 0.12, h * 0.08, w * 0.85);
        glow.addColorStop(0, "#ffffff55");
        glow.addColorStop(1, "#ffffff00");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }
      const size = Math.min(w * 0.265, h * 0.3);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `300 ${size}px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`;
      ctx.fillStyle = name === "grid" ? "#596578" : "#ffffff75";
      ctx.fillText("hello.", w * 0.47, h * 0.49);
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.textures.art);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.invalidate();
  }
  set(next) {
    const previousScene = this.settings.scene;
    Object.assign(this.settings, next);
    if (next.scene && (next.scene !== previousScene || this.artwork)) this.setScene(next.scene);
    this.invalidate(400);
  }
  setMotionSource(source) {
    this.motionSource = source;
    this.invalidate();
  }
  invalidate(duration = 0, geometry = true) {
    if (this.destroyed || this.suspended || this.lost) return;
    this.dirty = true;
    if (geometry) this.rectDirty = true;
    this.animatingUntil = Math.max(this.animatingUntil, this.now() + duration);
    if (!this.frame) this.frame = this.raf((t) => this.render(t));
  }
  /**
   * 重建几何缓存（M-22）。
   *
   * 这是唯一读 getComputedStyle、走祖先链的地方。动画窗口内改用
   * `refreshMovingGeometry()`，只重测「抖动矩阵变了」的那几个元素；
   * 其余元素复用这里的缓存。失效点：DOM 变更 / stage 尺寸变化 / 滚动 /
   * hover 进出 / resize —— 都会触发 invalidate(..., geometry=true)。
   */
  readGeometry() {
    const stage = this.stage.getBoundingClientRect(), s = this.dpr;
    this.stageRect = stage;
    const matrices = /* @__PURE__ */ new Map();
    const transformFor = (el) => {
      if (!el || el === this.stage) return new this.win.DOMMatrix();
      if (matrices.has(el)) return matrices.get(el);
      const transform = this.cs(el).transform;
      const own = transform === "none" ? new this.win.DOMMatrix() : new this.win.DOMMatrix(transform);
      own.e = 0;
      own.f = 0;
      const total = transformFor(el.parentElement).multiply(own);
      matrices.set(el, total);
      return total;
    };
    const rank = { "xy-field": -1, "optical-well": 0, tab: 0, note: 1, panel: 2, dock: 3, small: 4, "switch-track": 4, thumb: 5, "slider-thumb": 5, selected: 6, free: 7, "optical-lens": 7, menu: 8 };
    const depth = (el) => {
      let value = 0;
      for (let parent = el.parentElement; parent && parent !== this.stage; parent = parent.parentElement) if (parent.dataset.glass) value++;
      return value;
    };
    const clipFor = (el) => {
      let left = stage.left, top = stage.top, right = stage.right, bottom = stage.bottom;
      for (let parent = el.parentElement; parent && parent !== this.stage; parent = parent.parentElement) {
        const cs = this.cs(parent), explicit = parent.dataset.lgClip === "true";
        const clipX = explicit || /^(auto|scroll|hidden|clip)$/.test(cs.overflowX);
        const clipY = explicit || /^(auto|scroll|hidden|clip)$/.test(cs.overflowY);
        if (!clipX && !clipY) continue;
        const r = parent.getBoundingClientRect(), clientLeft = r.left + parent.clientLeft, clientTop = r.top + parent.clientTop;
        if (clipX) {
          left = Math.max(left, clientLeft);
          right = Math.min(right, clientLeft + parent.clientWidth);
        }
        if (clipY) {
          top = Math.max(top, clientTop);
          bottom = Math.min(bottom, clientTop + parent.clientHeight);
        }
      }
      return { left: (left - stage.left) * s, right: (right - stage.left) * s, bottom: (stage.bottom - bottom) * s, top: (stage.bottom - top) * s };
    };
    this.geometry = [...this.stage.querySelectorAll("[data-glass]")].filter((el) => el.getClientRects().length && this.cs(el).visibility !== "hidden").sort((a, b) => depth(a) - depth(b) || (rank[a.dataset.glass] ?? 0) - (rank[b.dataset.glass] ?? 0)).map((el) => {
      const r = el.getBoundingClientRect(), cs = this.cs(el), kind = el.dataset.glass;
      const localW = el.offsetWidth, localH = el.offsetHeight;
      const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 24, localW / 2, localH / 2) * s;
      const m = transformFor(el), det = m.a * m.d - m.b * m.c;
      const inverse = Math.abs(det) > 1e-3 ? [m.d / det, m.b / det, m.c / det, m.a / det] : [1, 0, 0, 1];
      let opacity = 1;
      for (let parent = el; parent && parent !== this.stage; parent = parent.parentElement) opacity *= Number(this.cs(parent).opacity);
      const selected = Number(cs.getPropertyValue("--glass-selection")) || 0;
      return {
        el,
        kind,
        opacity,
        selected,
        x: (r.left - stage.left) * s,
        y: (stage.bottom - r.bottom) * s,
        w: r.width * s,
        h: r.height * s,
        r: radius,
        localW: localW * s,
        localH: localH * s,
        inverse,
        clip: clipFor(el),
        // 动画期间判断「这个元素动了没有」：非 jelly 元素为 null（永不重测）
        matrix: this.motionSource?.matrixOf?.(el) ?? null,
        // `el.matches(':hover')` 不再每帧问——hover 进出会触发 geometry 重建
        hover: el.matches(":hover")
      };
    });
    this.rectDirty = false;
  }
  /**
   * 动画窗口内的增量更新（M-22）：只重测抖动矩阵变过的元素。
   * 位置仍来自真实 `getBoundingClientRect()`，所以视觉与逐帧全量测量一致。
   */
  refreshMovingGeometry() {
    const source = this.motionSource;
    if (!source?.matrixOf || !this.stageRect) return;
    const stage = this.stageRect, s = this.dpr;
    for (const g of this.geometry) {
      if (!g.matrix) continue;
      const next = source.matrixOf(g.el);
      if (!next) continue;
      if (Math.abs(next[0] - g.matrix[0]) < 1e-4 && Math.abs(next[1] - g.matrix[1]) < 1e-4 && Math.abs(next[2] - g.matrix[2]) < 1e-4 && Math.abs(next[3] - g.matrix[3]) < 1e-4 && Math.abs(next[4] - g.matrix[4]) < 1e-3 && Math.abs(next[5] - g.matrix[5]) < 1e-3) continue;
      g.matrix = next;
      if (!g.el.getClientRects().length) continue;
      const r = g.el.getBoundingClientRect();
      g.x = (r.left - stage.left) * s;
      g.y = (stage.bottom - r.bottom) * s;
      g.w = r.width * s;
      g.h = r.height * s;
    }
  }
  use(p, quad = [0, 0, this.width, this.height]) {
    const gl = this.gl;
    gl.useProgram(p.p);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const a = gl.getAttribLocation(p.p, "aPosition");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(p.uniforms.uResolution, this.width, this.height);
    gl.uniform4fv(p.uniforms.uQuad, quad);
  }
  render(now) {
    this.frame = 0;
    if (this.destroyed || this.suspended || this.lost || !this.gl || this.doc.hidden || !this.visible) return;
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1e3, 0.05) : 0.016;
    this.lastTime = now;
    if (this.settings.motion && !this.reducedMotion) this.time += dt;
    const lerp = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 13);
    this.smoothPointer.x += (this.pointer.x - this.smoothPointer.x) * lerp;
    this.smoothPointer.y += (this.pointer.y - this.smoothPointer.y) * lerp;
    if (this.rectDirty) this.readGeometry();
    else if (now < this.animatingUntil) this.refreshMovingGeometry();
    const gl = this.gl, p = this.programs;
    let opticalMoving = false;
    gl.viewport(0, 0, this.width, this.height);
    gl.activeTexture(gl.TEXTURE0);
    let source = this.targets[0], destination = this.targets[1];
    gl.bindFramebuffer(gl.FRAMEBUFFER, source.framebuffer);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.art);
    this.use(p.background);
    gl.uniform1i(p.background.uniforms.uArtwork, 0);
    gl.uniform1f(p.background.uniforms.uTime, this.time);
    gl.uniform1f(p.background.uniforms.uAnimate, this.reducedMotion ? 0 : 1);
    gl.uniform1f(p.background.uniforms.uGrid, this.settings.scene === "grid" ? 1 : 0);
    gl.uniform1f(p.background.uniforms.uBrightness, this.settings.brightness);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (!this.settings.opaque) {
      for (const g of this.geometry) {
        const pad = 36 * this.dpr;
        const x = Math.max(0, g.clip.left, Math.floor(g.x - pad)), y = Math.max(0, g.clip.bottom, Math.floor(g.y - pad));
        const right = Math.min(this.width, g.clip.right, Math.ceil(g.x + g.w + pad)), top = Math.min(this.height, g.clip.top, Math.ceil(g.y + g.h + pad));
        const width = right - x, height = top - y;
        if (width <= 0 || height <= 0) continue;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source.framebuffer);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, destination.framebuffer);
        gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, destination.framebuffer);
        gl.bindTexture(gl.TEXTURE_2D, source.texture);
        this.use(p.lens, [x, y, width, height]);
        const u = p.lens.uniforms;
        gl.uniform1i(u.uScene, 0);
        gl.uniform4f(u.uBox, g.x, g.y, g.w, g.h);
        gl.uniform1f(u.uRadius, g.r);
        gl.uniform1f(u.uScale, this.dpr);
        gl.uniform2f(u.uLocalSize, g.localW, g.localH);
        gl.uniformMatrix2fv(u.uInverse, false, g.inverse);
        const effect = readOpticalState(g.el, now, this.reducedMotion);
        const optical = effect?.deformation || this.motionSource?.optics(g.el) || { bend: [0, 0], pressure: 0, energy: 0 };
        gl.uniform2f(u.uBend, optical.bend[0] * this.dpr, -optical.bend[1] * this.dpr);
        gl.uniform1f(u.uPressure, optical.pressure);
        gl.uniform1f(u.uEnergy, optical.energy);
        gl.uniform2f(u.uPointer, this.smoothPointer.x, this.smoothPointer.y);
        const rail = g.kind === "switch-track", thumb = g.kind === "thumb";
        gl.uniform1f(u.uRefraction, this.settings.refraction * (rail ? 0.12 : thumb ? 0.45 : 1));
        gl.uniform1f(u.uBlur, this.settings.blur);
        gl.uniform1f(u.uDispersion, this.settings.dispersion * (rail || thumb ? 0.2 : 1));
        const tint = { panel: 0.14, dock: 0.095, small: 0.12, thumb: 0.83, "switch-track": 0.06, "slider-thumb": 0.18, selected: 0.19, tab: 0.18, note: 0.09, free: 0.012, menu: 0.6, "optical-lens": 0.012, "optical-well": 0.055 }[g.kind] ?? 0.13;
        gl.uniform1f(u.uTint, tint);
        gl.uniform1f(u.uDark, this.settings.scene === "ocean" && !thumb ? 1 : 0);
        const progress = rail ? this.motionSource?.toggleProgress(g.el.parentElement) || 0 : 0;
        gl.uniform4f(u.uAccent, rail ? 0.38 - progress * 0.22 : 0.25, rail ? 0.45 + progress * 0.17 : 0.51, rail ? 0.54 - progress * 0.17 : 0.87, rail ? 0.48 + progress * 0.34 : g.selected * 0.17);
        gl.uniform1f(u.uOpacity, g.opacity * (effect?.opacity ?? 1));
        const waving = effect?.kind === 1 && effect.wave && effect.fill > 0 && (!this.reducedMotion || effect.forceMotion);
        opticalMoving ||= Boolean(waving);
        gl.uniform1f(u.uOpticKind, effect?.kind || 0);
        gl.uniform4f(u.uOptic, effect?.fill || 0, effect?.complete || 0, effect?.selected || 0, effect?.hover || 0);
        gl.uniform3fv(u.uEmission, effect?.color || [0.32, 0.73, 0.51]);
        gl.uniform1f(u.uFlow, effect?.flow ?? -1);
        gl.uniform1f(u.uZoom, effect?.zoom || 1);
        gl.uniform1f(u.uWaveTime, waving ? now * 1e-3 : 0);
        gl.uniform1f(u.uCompare, this.settings.compare ? 1 : 0);
        gl.uniform1f(u.uHover, g.hover ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        [source, destination] = [destination, source];
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    this.use(p.copy);
    gl.uniform1i(p.copy.uniforms.uScene, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    this.dirty = false;
    const moving = this.settings.motion && !this.reducedMotion && this.settings.scene !== "grid";
    if (moving || opticalMoving || now < this.animatingUntil) this.frame = this.raf((t) => this.render(t));
  }
  /** 释放上一轮 initGL 建的 GL 对象（幂等；context 已丢时这些调用是安全的 no-op）。 */
  releaseGL() {
    const gl = this.gl;
    if (!gl) return;
    const programs = this.programs;
    delete this.programs;
    const textures = this.textures;
    delete this.textures;
    const targets = this.targets;
    delete this.targets;
    const buffer = this.buffer;
    delete this.buffer;
    const vao = this.vao;
    delete this.vao;
    try {
      if (programs) Object.values(programs).forEach((p) => {
        if (p?.p) gl.deleteProgram(p.p);
      });
      if (textures) Object.values(textures).forEach((t) => {
        if (t) gl.deleteTexture(t);
      });
      if (targets) targets.forEach((t) => {
        if (t?.framebuffer) gl.deleteFramebuffer(t.framebuffer);
      });
      if (buffer) gl.deleteBuffer(buffer);
      if (vao) gl.deleteVertexArray(vao);
    } catch {
    }
  }
  destroy() {
    this.destroyed = true;
    this.craf(this.frame);
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.mutationObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.gpuLease?.destroy();
    if (canvasOwners.get(this.canvas) === this) canvasOwners.delete(this.canvas);
    const gl = this.gl;
    if (!gl) return;
    this.releaseGL();
    this.gl = null;
  }
};

// packages/core/internal/jelly.js
var JellyController = class {
  constructor(stage, renderer, { intensity = 0.7 } = {}) {
    this.stage = stage;
    this.renderer = renderer;
    this.intensity = intensity;
    const doc = stage.ownerDocument ?? globalThis.document, win = doc?.defaultView ?? globalThis;
    this.doc = doc;
    this.win = win;
    this.travelCache = /* @__PURE__ */ new WeakMap();
    this.bodies = /* @__PURE__ */ new Map();
    this.frame = 0;
    this.last = 0;
    this.gesture = null;
    this.reduced = this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.abort = new AbortController();
    this.signal = this.abort.signal;
    this.blockClick = null;
    this.win.addEventListener("pointermove", (e) => this.move(e), { signal: this.signal, passive: false });
    this.win.addEventListener("pointerup", (e) => this.release(e), { signal: this.signal });
    this.win.addEventListener("pointercancel", (e) => this.release(e, true), { signal: this.signal });
    this.win.addEventListener("blur", () => this.cancel(), { signal: this.signal });
    this.win.addEventListener("resize", () => this.reflow(), { signal: this.signal });
    this.doc.addEventListener("visibilitychange", () => {
      if (this.doc.hidden) this.cancel(true);
    }, { signal: this.signal });
    this.doc.addEventListener("click", (e) => {
      if (this.blockClick && this.now() < this.blockClick.until && this.blockClick.source.contains(e.target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.blockClick = null;
      }
    }, { capture: true, signal: this.signal });
  }
  /* ---- realm 帮助器（M-18） ---- */
  raf(callback) {
    return this.win.requestAnimationFrame(callback);
  }
  craf(id) {
    this.win.cancelAnimationFrame(id);
  }
  now() {
    return this.win.performance.now();
  }
  register(element, { source = element, mode = "tether", maxTravel = Infinity, onCommit, segments, onPosition } = {}) {
    const body = {
      element,
      source,
      mode,
      maxTravel,
      onCommit,
      segments,
      onPosition,
      x: new Spring(),
      y: new Spring(),
      press: new Spring(),
      stretch: new Spring(),
      bendX: new Spring(),
      bendY: new Spring(),
      angle: 0,
      held: false,
      freeX: 0,
      freeY: 0,
      optical: { bend: [0, 0], pressure: 0, energy: 0 }
    };
    this.bodies.set(element, body);
    element.dataset.jelly = mode;
    element.style.setProperty("--jelly-matrix", "matrix(1,0,0,1,0,0)");
    body.matrix = [1, 0, 0, 1, 0, 0];
    source.addEventListener("pointerdown", (e) => this.grab(body, e), { signal: this.signal });
    source.addEventListener("lostpointercapture", (e) => {
      if (this.gesture?.id === e.pointerId) this.release(e, true);
    }, { signal: this.signal });
    return body;
  }
  /**
   * 注销一个 body。
   *
   * 组件被销毁/重建时不会有人替它清 bodies，而 Map 会一直持有元素引用
   * （每帧还要遍历一次）。宿主可显式调用，runtime 的 mount() 也会自动剪掉
   * 已经离开文档的 body。
   */
  unregister(element) {
    const body = this.bodies.get(element);
    if (!body) return false;
    this.bodies.delete(element);
    if (this.gesture && (this.gesture.body === body || this.gesture.element === element)) this.gesture = null;
    element.removeAttribute("data-jelly");
    element.style.removeProperty("--jelly-matrix");
    element.classList.remove("jelly-moving");
    return true;
  }
  grab(body, e) {
    if (e.button !== 0 || !e.isPrimary || this.gesture || body.source.disabled || body.source.getAttribute("aria-disabled") === "true") return;
    if (["tether", "press"].includes(body.mode) && body.source === body.element && !body.element.matches("button")) {
      const interactive = e.target.closest("button,input,a,[role=slider],[data-jelly],[data-optical-drag]");
      if (interactive && interactive !== body.element) return;
    }
    const boundary = body.mode === "free" ? body.element.parentElement : this.stage;
    const r = body.element.getBoundingClientRect(), sr = boundary.getBoundingClientRect();
    const capture = body.mode === "segment" ? e.target.closest("button") || body.source : body.source;
    this.gesture = {
      body,
      boundary,
      capture,
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: body.mode === "toggle" ? body.x.value : body.x.target,
      restX: body.x.target,
      baseY: body.y.target,
      rect: { left: r.left - sr.left - body.x.value, top: r.top - sr.top - body.y.value, right: r.right - sr.left - body.x.value, bottom: r.bottom - sr.top - body.y.value },
      moved: false
    };
    body.held = true;
    body.press.target = 1;
    body.element.dataset.held = "true";
    if (!["range", "press"].includes(body.mode)) {
      e.preventDefault();
      capture.setPointerCapture(e.pointerId);
    }
    if (capture.matches("button,[tabindex]")) capture.focus({ preventScroll: true });
    this.wake();
  }
  move(e) {
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    const b = g.body, dx = e.clientX - g.startX, dy = e.clientY - g.startY;
    const wasMoved = g.moved;
    g.moved ||= Math.hypot(dx, dy) > 5;
    if (g.moved && !wasMoved) b.source.dispatchEvent(new CustomEvent("lg:gesture", { bubbles: true, detail: { phase: "drag", mode: b.mode, moved: true } }));
    if (b.mode === "press") {
      b.x.target = clamp(dx * 0.12, -5, 5);
      b.y.target = clamp(dy * 0.12, -5, 5);
    } else if (b.mode === "range") {
      b.y.target = clamp(dy * 0.35, -18, 18);
    } else if (b.mode === "toggle") {
      b.x.target = clamp(g.baseX + dx, 0, this.toggleTravel(b.source));
      b.y.target = 0;
    } else if (b.mode === "segment") {
      const box = b.source.getBoundingClientRect();
      b.x.target = clamp(e.clientX - box.left - b.element.offsetWidth / 2, 3, b.source.clientWidth - b.element.offsetWidth - 3);
      b.y.target = clamp(dy * 0.25, -10, 10);
    } else {
      const bound = boundDrag(g.baseX + dx, g.baseY + dy, g.rect, { width: g.boundary.clientWidth, height: g.boundary.clientHeight }, 22);
      b.x.target = clamp(bound.x, -b.maxTravel, b.maxTravel);
      b.y.target = clamp(bound.y, -b.maxTravel, b.maxTravel);
    }
    if (!["range", "press"].includes(b.mode)) e.preventDefault();
    this.wake();
  }
  release(e, cancelled = false) {
    const g = this.gesture;
    if (!g || e && g.id !== e.pointerId) return;
    this.gesture = null;
    const b = g.body;
    b.held = false;
    b.press.target = 0;
    delete b.element.dataset.held;
    if (g.moved && !["range", "press"].includes(b.mode)) this.blockClick = { source: b.source, until: this.now() + 350 };
    if (g.capture.hasPointerCapture?.(g.id)) g.capture.releasePointerCapture(g.id);
    if (["tether", "press"].includes(b.mode)) {
      b.x.target = 0;
      b.y.target = 0;
    }
    if (b.mode === "free") {
      if (cancelled) {
        b.x.target = b.freeX;
        b.y.target = b.freeY;
      } else {
        b.freeX = b.x.target;
        b.freeY = b.y.target;
        b.onPosition?.(b.freeX, b.freeY);
      }
    }
    if (b.mode === "range") b.y.target = 0;
    if (b.mode === "toggle") {
      if (g.moved && !cancelled) b.onCommit?.(b.x.target >= this.toggleTravel(b.source) / 2);
      else b.x.target = g.restX;
      b.y.target = 0;
    }
    if (b.mode === "segment") {
      if (g.moved && !cancelled) {
        const center = b.x.target + b.element.offsetWidth / 2;
        const selected = b.segments().reduce((a, c) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - center) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - center) ? c : a);
        b.onCommit?.(selected);
      } else b.x.target = g.baseX;
      b.y.target = 0;
    }
    b.source.dispatchEvent(new CustomEvent("lg:gesture", { bubbles: true, detail: { phase: cancelled ? "cancel" : "end", mode: b.mode, moved: g.moved } }));
    this.wake();
  }
  target(element, x, y = 0, { snap = false } = {}) {
    const b = this.bodies.get(element);
    if (!b) return;
    if (!requireFinite(x, "JellyController.target(x)")) return;
    if (!requireFinite(y, "JellyController.target(y)")) return;
    b.x.target = x;
    b.y.target = y;
    if (b.mode === "free") {
      b.freeX = x;
      b.freeY = y;
    }
    if (snap) {
      b.x.snap();
      b.y.snap();
    }
    this.wake();
  }
  pulse(element, amount = 0.45) {
    if (!requireFinite(amount, "JellyController.pulse(amount)")) return;
    const b = this.bodies.get(element);
    if (!b) return;
    b.press.velocity = clamp(b.press.velocity + amount * 8, -4, 4);
    b.stretch.velocity = clamp(b.stretch.velocity + amount * 1.2, -1.5, 1.5);
    this.wake();
  }
  setIntensity(value, explicit = false) {
    if (!requireFinite(value, "JellyController.setIntensity(value)")) return;
    this.intensity = clamp(value, 0, 1);
    if (explicit) this.reduced = false;
    this.wake();
  }
  /**
   * 开关滑块可移动距离。渲染时每个开关每帧都会问一次（toggleProgress），
   * 所以按元素缓存 —— 只有 resize/reflow 会变（M-22 的配套）。
   */
  toggleTravel(source) {
    const cached = this.travelCache.get(source);
    if (cached !== void 0) return cached;
    const thumb = source.querySelector('[data-glass="thumb"]');
    if (!thumb) return 0;
    const inset = parseFloat(this.win.getComputedStyle(thumb).left) || 3;
    const travel = Math.max(0, source.clientWidth - thumb.offsetWidth - inset * 2);
    this.travelCache.set(source, travel);
    return travel;
  }
  /** M-22：renderer 用它判断「这个元素动了没有」，避免每帧读 style。 */
  matrixOf(element) {
    return this.bodies.get(element)?.matrix ?? null;
  }
  toggleProgress(source) {
    const body = this.bodies.get(source.querySelector('[data-glass="thumb"]'));
    return clamp((body?.x.value || 0) / Math.max(1, this.toggleTravel(source)), 0, 1);
  }
  optics(element) {
    return this.bodies.get(element)?.optical || { bend: [0, 0], pressure: 0, energy: 0 };
  }
  cancel(snap = false) {
    this.release(null, true);
    if (snap) {
      for (const b of this.bodies.values()) for (const k of ["x", "y", "press", "stretch", "bendX", "bendY"]) b[k].snap();
    }
    this.wake();
  }
  reflow() {
    this.travelCache = /* @__PURE__ */ new WeakMap();
    this.cancel();
    for (const b of this.bodies.values()) if (b.mode === "free") {
      const parent = b.element.parentElement, w = parent.clientWidth, h = parent.clientHeight;
      if (!w || !h) continue;
      const maxX = Math.max(0, (w - b.element.offsetWidth) / 2 - 22), maxY = Math.max(0, (h - b.element.offsetHeight) / 2 - 22);
      b.x.target = b.freeX = clamp(b.freeX, -maxX, maxX);
      b.y.target = b.freeY = clamp(b.freeY, -maxY, maxY);
      b.onPosition?.(b.freeX, b.freeY);
    }
    this.wake();
  }
  reset() {
    this.cancel();
    for (const b of this.bodies.values()) {
      if (["tether", "free", "press"].includes(b.mode)) {
        b.x.target = b.y.target = b.freeX = b.freeY = 0;
      }
      b.press.target = 0;
    }
    this.wake();
  }
  wake() {
    if (!this.frame && !this.destroyed) this.frame = this.raf((now) => this.tick(now));
  }
  tick(now) {
    this.frame = 0;
    const dt = this.last ? Math.min((now - this.last) / 1e3, 0.05) : 1 / 60;
    this.last = now;
    const amount = this.intensity * (this.reduced ? 0.65 : 1);
    let moving = false;
    for (const b of this.bodies.values()) {
      if (!b.element.getClientRects().length) continue;
      const damping = this.reduced ? 34 : b.mode === "toggle" ? 26 : b.held ? 22 : 17;
      b.x.step(dt, b.mode === "range" ? 380 : 260, damping);
      b.y.step(dt, 260, damping);
      b.press.step(dt, 310, this.reduced ? 32 : 18);
      const speed = Math.hypot(b.x.velocity, b.y.velocity);
      if (speed > 16) b.angle = Math.atan2(b.y.velocity, b.x.velocity);
      const normalized = Math.min(speed / (b.mode === "range" ? 1700 : 2400), 0.25);
      b.stretch.target = normalized * amount;
      b.stretch.step(dt, 230, this.reduced ? 30 : 15);
      b.bendX.target = clamp((b.x.target - b.x.value) * 0.12, -11, 11) * amount;
      b.bendY.target = clamp((b.y.target - b.y.value) * 0.12, -11, 11) * amount;
      b.bendX.step(dt, 190, this.reduced ? 28 : 14);
      b.bendY.step(dt, 190, this.reduced ? 28 : 14);
      const pressure = clamp(b.press.value, 0, 1.16);
      const lift = 1 + pressure * amount * (b.mode === "range" ? 0.2 : 0.035);
      let m = jellyMatrix(b.stretch.value, b.angle, lift), x = b.x.value, y = b.y.value;
      if (b.mode === "toggle") {
        const pose = togglePose(x, this.toggleTravel(b.source), b.element.offsetWidth, pressure * amount, b.stretch.value);
        m = [pose.scaleX, 0, 0, pose.scaleY];
        x = pose.x;
        y = 0;
      }
      b.element.style.setProperty("--jelly-matrix", `matrix(${m.map((v) => v.toFixed(5)).join(",")},${x.toFixed(3)},${y.toFixed(3)})`);
      b.matrix = [m[0], m[1], m[2], m[3], x, y];
      b.optical = { bend: b.mode === "toggle" ? [0, 0] : [b.bendX.value, b.bendY.value], pressure, energy: Math.abs(b.stretch.value) + Math.hypot(b.bendX.value, b.bendY.value) * 0.015 };
      const active = ["x", "y", "press", "stretch", "bendX", "bendY"].some((k) => b[k].moving);
      b.element.classList.toggle("jelly-moving", active || b.held);
      moving ||= active;
    }
    this.renderer?.invalidate();
    if (moving) this.wake();
    else this.last = 0;
  }
  destroy() {
    this.destroyed = true;
    this.craf(this.frame);
    this.abort.abort();
    this.bodies.clear();
    this.gesture = null;
  }
};

// packages/core/focus.js
var focusDocuments = /* @__PURE__ */ new WeakMap();
var focusModifierKeys = /* @__PURE__ */ new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph", "Process", "Unidentified", "Dead"]);
function bindKeyboardFocus(root = document.documentElement) {
  const element = root.nodeType === 9 ? root.documentElement : root;
  const doc = element?.ownerDocument;
  if (!doc?.addEventListener || !element?.setAttribute) throw new TypeError("A document or element is required");
  let record = focusDocuments.get(doc);
  if (!record) {
    const abort = new AbortController();
    record = { mode: "pointer", roots: /* @__PURE__ */ new Map(), abort };
    focusDocuments.set(doc, record);
    const setMode = (mode) => {
      if (record.mode === mode) return;
      record.mode = mode;
      for (const scope of record.roots.keys()) scope.setAttribute("data-lg-input", mode);
    };
    const hide = () => setMode("pointer");
    const options = { capture: true, passive: true, signal: abort.signal };
    doc.addEventListener("keydown", (event) => {
      const altGraph = typeof event.getModifierState === "function" && event.getModifierState("AltGraph");
      if (!event.key || focusModifierKeys.has(event.key) || event.ctrlKey || event.metaKey || event.altKey && !altGraph || event.isComposing) return;
      if (event.repeat && record.mode !== "keyboard") return;
      setMode("keyboard");
    }, options);
    for (const event of ["pointermove", "pointerdown", "wheel", "touchstart", "touchmove"]) {
      doc.addEventListener(event, hide, options);
    }
    doc.defaultView?.addEventListener("blur", hide, { ...options, capture: false });
    doc.addEventListener("visibilitychange", () => {
      if (doc.hidden) hide();
    }, options);
  }
  let entry = record.roots.get(element);
  if (!entry) {
    entry = { count: 0, previous: element.getAttribute("data-lg-input") };
    record.roots.set(element, entry);
  }
  entry.count++;
  element.setAttribute("data-lg-input", record.mode);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    if (--entry.count === 0) {
      if (entry.previous === null) element.removeAttribute("data-lg-input");
      else element.setAttribute("data-lg-input", entry.previous);
      record.roots.delete(element);
    }
    if (!record.roots.size) {
      record.abort.abort();
      focusDocuments.delete(doc);
    }
  };
}

// packages/core/runtime.js
function createGlassSystem(stage, { canvas, material = "thick", scene = "aurora", artwork, motion = false, elasticity = tokens.motion.elasticity, audio = {}, onFallback = () => {
}, onBudget, eviction, onState } = {}) {
  if (!stage || !stage.querySelector) throw new TypeError("A stage element is required");
  const previous = {
    classes: ["lg-stage", "webgl-ready", "fallback"].map((name) => [name, stage.classList.contains(name)]),
    scene: stage.getAttribute("data-scene"),
    blur: stage.style.getPropertyValue("--lg-fallback-blur"),
    canvasStyles: null,
    canvasClass: false,
    canvasAriaHidden: null,
    canvasHidden: null,
    canvasGpu: null
  };
  const ownsCanvas = !canvas;
  let renderer, jelly, sound, unbind, unbindFocus, abort, media, observers = [];
  const restore = () => {
    if (previous.canvasStyles && !ownsCanvas && canvas) {
      for (const [key, value] of Object.entries(previous.canvasStyles)) {
        if (value) canvas.style[key] = value;
        else canvas.style.removeProperty(key);
      }
      if (!previous.canvasClass) canvas.classList.remove("lg-canvas");
      if (previous.canvasAriaHidden === null) canvas.removeAttribute("aria-hidden");
      else canvas.setAttribute("aria-hidden", previous.canvasAriaHidden);
      if (previous.canvasHidden === null) canvas.removeAttribute("hidden");
      else canvas.hidden = previous.canvasHidden;
      if (previous.canvasGpu === null) delete canvas.dataset.gpuState;
      else canvas.dataset.gpuState = previous.canvasGpu;
    }
    for (const [name, had] of previous.classes) if (!had) stage.classList.remove(name);
    if (previous.scene === null) stage.removeAttribute("data-scene");
    else stage.setAttribute("data-scene", previous.scene);
    if (previous.blur) stage.style.setProperty("--lg-fallback-blur", previous.blur);
    else stage.style.removeProperty("--lg-fallback-blur");
  };
  try {
    canvas ||= stage.ownerDocument.createElement("canvas");
    previous.canvasClass = canvas.classList.contains("lg-canvas");
    previous.canvasAriaHidden = canvas.getAttribute("aria-hidden");
    previous.canvasHidden = canvas.hasAttribute("hidden") ? canvas.hidden : null;
    previous.canvasGpu = canvas.dataset.gpuState ?? null;
    previous.canvasStyles = { position: canvas.style.position, inset: canvas.style.inset, width: canvas.style.width, height: canvas.style.height, zIndex: canvas.style.zIndex, pointerEvents: canvas.style.pointerEvents };
    canvas.setAttribute("aria-hidden", "true");
    canvas.classList.add("lg-canvas");
    Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", zIndex: "-1", pointerEvents: "none" });
    if (ownsCanvas) stage.prepend(canvas);
    stage.classList.add("lg-stage");
    stage.dataset.scene = scene;
    const initialMaterial = resolveMaterial(material);
    stage.style.setProperty("--lg-fallback-blur", `${4 + initialMaterial.blur * 24}px`);
    const budget = (state, detail) => {
      onBudget?.(state, detail);
      if (state !== "denied") return;
      const error = new Error(`Lens GPU budget denied: ${detail?.visible ?? 0} visible stages share ${detail?.limit ?? 0} slots`);
      error.code = "LENS_GPU_BUDGET";
      error.budget = true;
      error.limit = detail?.limit;
      error.visible = detail?.visible;
      try {
        onFallback(error);
      } catch {
      }
    };
    try {
      renderer = new GlassRenderer(canvas, stage, { ...initialMaterial, scene, artwork, motion, onBudget: budget, eviction, onState });
    } catch (error) {
      stage.classList.add("fallback");
      onFallback(error);
    }
    const doc = stage.ownerDocument ?? globalThis.document, win = doc?.defaultView ?? globalThis;
    jelly = new JellyController(stage, renderer, { intensity: elasticity });
    sound = new GlassSound(audio);
    unbind = bindControlSounds(stage, sound);
    unbindFocus = bindKeyboardFocus(stage);
    abort = new win.AbortController();
    const reduceQuery = "(prefers-reduced-motion: reduce)";
    media = (() => {
      try {
        return win.matchMedia(reduceQuery);
      } catch {
        return { matches: false, addEventListener() {
        }, removeEventListener() {
        } };
      }
    })();
    renderer?.setMotionSource(jelly);
    const signal = abort.signal;
    media.addEventListener("change", (event) => {
      jelly.reduced = event.matches;
      if (renderer) {
        renderer.reducedMotion = event.matches;
        renderer.invalidate();
      }
    }, { signal });
    const mount = (root = stage) => {
      const all = (selector) => [...root.matches?.(selector) ? [root] : [], ...root.querySelectorAll(selector)];
      for (const element of [...jelly.bodies.keys()]) if (!element.isConnected) jelly.unregister(element);
      for (const el of all("[data-lg-drag]")) if (!jelly.bodies.has(el)) {
        const mode = el.dataset.lgDrag;
        jelly.register(el, { mode, maxTravel: mode === "free" ? Infinity : el.matches("button") ? 18 : 75 });
        if (mode === "free") {
          const update = () => {
            const body = jelly.bodies.get(el), parent = el.parentElement, clamp2 = (value) => Math.max(0, Math.min(100, value)), x = clamp2(Math.round((0.5 + body.x.target / Math.max(1, parent.clientWidth)) * 100)), y = clamp2(Math.round((0.5 + body.y.target / Math.max(1, parent.clientHeight)) * 100));
            el.setAttribute("aria-valuenow", String(x));
            el.setAttribute("aria-valuetext", `X ${x}%, Y ${y}%`);
          };
          jelly.bodies.get(el).onPosition = update;
          update();
          el.addEventListener("keydown", (event) => {
            const delta = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16], Home: [0, 0] }[event.key];
            if (!delta) return;
            event.preventDefault();
            const b = jelly.bodies.get(el), p = el.parentElement, maxX = Math.max(0, (p.clientWidth - el.offsetWidth) / 2 - 22), maxY = Math.max(0, (p.clientHeight - el.offsetHeight) / 2 - 22);
            jelly.target(el, event.key === "Home" ? 0 : Math.max(-maxX, Math.min(maxX, b.x.target + delta[0])), event.key === "Home" ? 0 : Math.max(-maxY, Math.min(maxY, b.y.target + delta[1])));
            update();
          }, { signal });
        }
      }
      for (const el of all("[data-lg-component=switch]")) {
        const thumb = el.querySelector("[data-glass=thumb]");
        if (jelly.bodies.has(thumb)) continue;
        jelly.register(thumb, { source: el, mode: "toggle", onCommit: (checked) => el.dispatchEvent(new CustomEvent("lg:set", { detail: { value: checked, emit: true } })) });
        const sync = () => jelly.target(thumb, el.getAttribute("aria-checked") === "true" ? jelly.toggleTravel(el) : 0);
        el.addEventListener("lg:sync", sync, { signal });
        sync();
      }
      for (const el of all("[data-lg-component=slider]")) {
        const input = el.querySelector("input"), thumb = el.querySelector(".lg-slider-thumb");
        if (jelly.bodies.has(thumb)) continue;
        jelly.register(thumb, { source: input, mode: "range" });
        const sync = () => {
          const p = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
          jelly.target(thumb, (input.clientWidth - 24) * p);
          el.style.setProperty("--lg-range-fill", `${p * 100}%`);
        };
        input.addEventListener("lg:sync", sync, { signal });
        const observer = new win.ResizeObserver(sync);
        observer.observe(input);
        observers.push(observer);
        sync();
      }
      for (const el of all("[data-lg-segments]")) {
        const indicator = el.querySelector(".lg-segment-indicator"), bar = el.querySelector(".lg-segment-bar");
        if (jelly.bodies.has(indicator)) continue;
        const buttons = () => [...bar.querySelectorAll("button")].filter((button) => !button.disabled);
        jelly.register(indicator, { source: bar, mode: "segment", segments: buttons, onCommit: (button) => el.dispatchEvent(new CustomEvent("lg:set", { detail: { value: button.dataset.value, emit: true } })) });
        let placed = false;
        const sync = () => {
          const button = bar.querySelector("[aria-selected=true],[aria-current]");
          if (!button) return;
          indicator.style.width = `${button.offsetWidth}px`;
          jelly.target(indicator, button.offsetLeft, 0, { snap: !placed });
          if (button.offsetWidth) placed = true;
        };
        el.addEventListener("lg:sync", sync, { signal });
        sync();
      }
      renderer?.invalidate(300);
      return api;
    };
    const onSync = () => renderer?.invalidate(400);
    stage.addEventListener("lg:sync", onSync, { signal });
    const api = {
      renderer,
      jelly,
      sound,
      degraded: !renderer,
      mount,
      setMaterial: (value) => {
        const next = resolveMaterial(value);
        stage.style.setProperty("--lg-fallback-blur", `${4 + next.blur * 24}px`);
        renderer?.set(next);
      },
      setScene: (value) => {
        stage.dataset.scene = value;
        renderer?.set({ scene: value });
      },
      destroy() {
        abort.abort();
        observers.forEach((o) => o.disconnect());
        observers = [];
        unbind?.();
        unbindFocus?.();
        sound?.destroy();
        jelly?.destroy();
        renderer?.destroy();
        if (ownsCanvas) canvas.remove();
        restore();
      }
    };
    mount();
    return api;
  } catch (error) {
    try {
      abort?.abort();
    } catch {
    }
    try {
      observers.forEach((o) => o.disconnect());
    } catch {
    }
    try {
      unbind?.();
    } catch {
    }
    try {
      unbindFocus?.();
    } catch {
    }
    try {
      sound?.destroy();
    } catch {
    }
    try {
      jelly?.destroy();
    } catch {
    }
    try {
      renderer?.destroy();
    } catch {
    }
    try {
      if (ownsCanvas && canvas?.parentNode) canvas.remove();
    } catch {
    }
    restore();
    try {
      onFallback(error);
    } catch {
    }
    const noop = () => api;
    const api = { renderer: void 0, jelly: void 0, sound: void 0, degraded: true, mount: noop, setMaterial: () => {
    }, setScene: () => {
    }, destroy: () => {
    } };
    return api;
  }
}

// packages/react/src/core.js
import { useEffect as useEffect2, useLayoutEffect as useLayoutEffect2, useRef as useRef2, useState } from "react";

// packages/react/src/portal.js
import { createElement, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
var useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
function LensPortal({ handle, children, className, contentStyle }) {
  const anchor = useRef(null);
  useIsoLayout(() => {
    const element = handle?.element;
    const node2 = anchor.current;
    if (!element || !node2) return;
    const parent = node2.parentNode;
    if (parent && element.parentNode !== parent) parent.insertBefore(element, node2);
    element.style.display = "";
  });
  const hasChildren = children !== void 0 && children !== null && children !== false;
  return createElement(
    "span",
    { ref: anchor, style: { display: "none" }, "data-lens-anchor": "" },
    handle && hasChildren ? createPortal(
      createElement(
        "span",
        { className, style: { display: "contents", ...contentStyle }, "data-lens-slot": "" },
        children
      ),
      handle.element
    ) : null
  );
}

// packages/react/src/core.js
var useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect2 : useLayoutEffect2;
var warnedUnserializable = /* @__PURE__ */ new Set();
function structuralKey(value) {
  const encode = (input) => {
    if (input === null || typeof input !== "object") {
      return typeof input === "function" ? "[fn]" : input;
    }
    if (Array.isArray(input)) return input.map(encode);
    if (typeof Node !== "undefined" && input instanceof Node) return "[node]";
    const out = {};
    for (const key of Object.keys(input).sort()) {
      const entry = input[key];
      if (typeof entry === "function") continue;
      out[key] = encode(entry);
    }
    return out;
  };
  try {
    return JSON.stringify(encode(value)) ?? "";
  } catch (error) {
    const label = error?.name === "TypeError" ? "circular-or-bigint" : error?.message ?? "unknown";
    if (!warnedUnserializable.has(label)) {
      warnedUnserializable.add(label);
      console.warn(`[@lens/react] structuralKey \u65E0\u6CD5\u5E8F\u5217\u5316 props\uFF08${label}\uFF09\uFF1A\u76F8\u5173 prop \u4F1A\u6309"\u6BCF\u6B21\u90FD\u53EF\u80FD\u53D8"\u5904\u7406`);
    }
    return "__lens_unserializable__";
  }
}
function useLatest(value) {
  const ref = useRef2(value);
  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });
  const read = useRef2(() => ref.current);
  return read.current;
}
function useLensComponent({ create, sync, ready, destroy, rebuildKey = "" }) {
  const latest = useLatest({ create, sync, ready, destroy });
  const [handle, setHandle] = useState(null);
  const keyRef = useRef2(rebuildKey);
  keyRef.current = rebuildKey;
  useEffect2(() => {
    const options = latest();
    const created = options.create();
    created.rebuildKey = rebuildKey;
    created.element.style.display = "none";
    document.body.append(created.element);
    setHandle(created);
    return () => {
      setHandle(null);
      created.element.remove();
      created.destroy?.();
      options.destroy?.(created);
    };
  }, [rebuildKey]);
  useIsomorphicLayoutEffect(() => {
    if (handle && handle.rebuildKey === keyRef.current) latest().sync?.(handle);
  });
  useEffect2(() => {
    if (handle) latest().ready?.(handle);
  }, [handle]);
  return handle;
}

// packages/react/src/rebuild.js
var COMMON_LIVE = [
  "label",
  "title",
  "description",
  "placeholder",
  "caption",
  "value",
  "checked",
  "pressed",
  "disabled",
  "motion",
  "className",
  "style"
];
var COMPONENT_LIVE = {
  slider: ["min", "max", "step"],
  button: ["variant", "sound"],
  "drop-select": ["variant"],
  "xy-slider": ["variant"],
  progress: ["completionColor"],
  notification: ["dismissLabel"]
};
var IGNORED = /* @__PURE__ */ new Set([
  "children",
  "apiRef",
  "onChange",
  "onPress",
  "onAction",
  "onDismiss",
  "onComplete",
  "onCommit",
  "ref",
  "key"
]);
function liveProps(name) {
  return /* @__PURE__ */ new Set([...COMMON_LIVE, ...COMPONENT_LIVE[name] ?? []]);
}
function rebuildSignature(props, live = COMMON_LIVE) {
  const liveSet = live instanceof Set ? live : new Set(live);
  const structural = {};
  for (const key of Object.keys(props)) {
    if (IGNORED.has(key) || liveSet.has(key)) continue;
    structural[key] = props[key];
  }
  return structuralKey(structural);
}
function keyFor(name, props) {
  return rebuildSignature(props, liveProps(name));
}
var OVERRIDES = COMPONENT_LIVE;
var LIVE_PROPS = Object.freeze({ common: [...COMMON_LIVE], byComponent: COMPONENT_LIVE });

// packages/react/src/sync.js
function setText(node2, text) {
  if (node2 && node2.textContent !== text) node2.textContent = text;
}
function setAttr(node2, name, value) {
  if (!node2) return;
  if (value === void 0 || value === null) node2.removeAttribute(name);
  else if (node2.getAttribute(name) !== String(value)) node2.setAttribute(name, String(value));
}
var FORM_ROOTS = /* @__PURE__ */ new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA"]);
var warned2 = /* @__PURE__ */ new Set();
function warnOnce(key, message) {
  if (warned2.has(key)) return;
  warned2.add(key);
  console.warn(`[@lens/react] ${message}`);
}
var hostClasses = /* @__PURE__ */ new WeakMap();
function syncClassName(el, className) {
  const next = new Set(String(className ?? "").split(/\s+/).filter(Boolean));
  const previous = hostClasses.get(el) ?? /* @__PURE__ */ new Set();
  for (const token of previous) if (!next.has(token)) el.classList.remove(token);
  for (const token of next) el.classList.add(token);
  hostClasses.set(el, next);
}
var hostStyles = /* @__PURE__ */ new WeakMap();
var UNITLESS = /* @__PURE__ */ new Set([
  "zIndex",
  "opacity",
  "flex",
  "flexGrow",
  "flexShrink",
  "fontWeight",
  "lineHeight",
  "order",
  "zoom",
  "columnCount",
  "gridRow",
  "gridColumn",
  "aspectRatio"
]);
function syncStyle(el, style) {
  const next = style && typeof style === "object" ? style : {};
  const previous = hostStyles.get(el) ?? /* @__PURE__ */ new Set();
  for (const key of previous) if (!(key in next)) el.style[key] = "";
  for (const [key, value] of Object.entries(next)) {
    if (key.startsWith("--")) el.style.setProperty(key, String(value));
    else if (value === void 0 || value === null) el.style[key] = "";
    else if (typeof value === "number" && !UNITLESS.has(key)) el.style[key] = `${value}px`;
    else el.style[key] = String(value);
  }
  hostStyles.set(el, new Set(Object.keys(next)));
}
function captionNode(el) {
  const direct = el.querySelector(":scope > span:not([data-lens-slot])");
  if (direct) return direct;
  const spans = [...el.querySelectorAll("span:not([data-lens-slot])")];
  return spans[spans.length - 1] ?? null;
}
function applyCommon(handle, props, context = {}) {
  const el = handle.element;
  const name = context.name ?? el.dataset.lgComponent ?? "unknown";
  const live = context.live ?? null;
  const handled = /* @__PURE__ */ new Set();
  const handleProp = (key, run) => {
    if (props[key] === void 0) return;
    handled.add(key);
    run();
  };
  handleProp("checked", () => {
    if (typeof handle.setValue === "function" && handle.value !== props.checked) {
      handle.setValue(props.checked, { emit: false });
    }
  });
  handleProp("value", () => {
    if (typeof handle.setValue !== "function") return;
    const current = handle.value;
    const same = typeof current === "object" && current !== null && typeof props.value === "object" && props.value !== null ? current.x === props.value.x && current.y === props.value.y : current === props.value;
    if (!same) handle.setValue(props.value, { emit: false });
  });
  handleProp("pressed", () => {
    if (typeof handle.setValue === "function" && handle.value !== props.pressed) {
      handle.setValue(Boolean(props.pressed), { emit: false });
    }
  });
  handleProp("disabled", () => {
    const next = Boolean(props.disabled);
    if (typeof handle.setDisabled === "function") handle.setDisabled(next);
    else if (FORM_ROOTS.has(el.tagName)) el.toggleAttribute("disabled", next);
    else
      warnOnce(
        `disabled:${name}:${el.tagName}`,
        `${name} \u7684\u6839\u5143\u7D20\u662F <${el.tagName.toLowerCase()}> \u4E14 handle \u6CA1\u6709 setDisabled \u2014\u2014 disabled \u65E0\u6CD5\u751F\u6548`
      );
  });
  handleProp("label", () => setAttr(el, "aria-label", props.label));
  handleProp("title", () => {
    if (el.classList.contains("lg-notification")) {
      setAttr(el, "aria-label", props.title);
      setText(el.querySelector("strong"), props.title);
    } else setAttr(el, "title", props.title);
  });
  handleProp("description", () => setText(el.querySelector("p"), props.description));
  handleProp("placeholder", () => {
    const input = el.querySelector("input");
    if (input && input.placeholder !== props.placeholder) input.placeholder = props.placeholder;
  });
  handleProp("caption", () => setText(captionNode(el), props.caption));
  handleProp("min", () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.min !== String(props.min)) input.min = String(props.min);
  });
  handleProp("max", () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.max !== String(props.max)) input.max = String(props.max);
  });
  handleProp("step", () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.step !== String(props.step)) input.step = String(props.step);
  });
  handleProp("variant", () => {
    if (typeof handle.setVariant === "function") handle.setVariant(props.variant);
    else el.dataset.variant = String(props.variant);
  });
  handleProp("sound", () => {
    el.dataset.lgSound = String(props.sound);
  });
  handleProp("completionColor", () => {
    handle.setCompletionColor?.(props.completionColor);
  });
  handleProp("dismissLabel", () => {
    setAttr(el.querySelector(".lg-notification-close"), "aria-label", props.dismissLabel);
  });
  handleProp("motion", () => {
    if (typeof handle.setMotion === "function") handle.setMotion(props.motion);
    else if (el.hasAttribute("data-lg-lens")) {
      if (props.motion === "none") el.removeAttribute("data-lg-drag");
      else el.setAttribute("data-lg-drag", props.motion);
    }
  });
  handleProp("className", () => syncClassName(el, props.className));
  handleProp("style", () => syncStyle(el, props.style));
  if (live) {
    for (const key of live) {
      if (props[key] === void 0 || handled.has(key)) continue;
      warnOnce(
        `live:${name}:${key}`,
        `${name}.${key} \u767B\u8BB0\u4E3A\u70ED\u5199\uFF0C\u4F46 sync \u91CC\u6CA1\u6709\u5199\u5165\u5B9E\u73B0 \u2014\u2014 \u6539\u4E86\u4E0D\u4F1A\u751F\u6548`
      );
    }
  }
  return handle;
}
function wireCallbacks(name, props, latest) {
  const wired = {};
  const map = {
    onChange: "onChange",
    onPress: "onPress",
    onAction: "onAction",
    onDismiss: "onDismiss",
    onComplete: "onComplete",
    onCommit: "onCommit"
  };
  for (const [prop, coreKey] of Object.entries(map)) {
    wired[coreKey] = (...args) => latest()[prop]?.(...args);
  }
  return wired;
}

// packages/react/src/components.js
var WITH_PORTAL = /* @__PURE__ */ new Set(["button", "panel"]);
function asText(children) {
  if (typeof children === "string") return children.trim();
  if (typeof children === "number") return String(children);
  if (children === null || children === void 0 || typeof children === "boolean") return "";
  if (isValidElement(children)) return asText(children.props?.children);
  return Children.toArray(children).map(asText).filter(Boolean).join(" ").trim();
}
function makeComponent(name, displayName) {
  const live = liveProps(name);
  function LensControl(props) {
    const { children, apiRef, ...rest } = props;
    const latest = useLatest(props);
    const portalled = WITH_PORTAL.has(name);
    const handle = useLensComponent({
      create: () => {
        const wired = wireCallbacks(name, props, latest);
        const resolved = { ...rest };
        if (resolved.label === void 0) {
          const text = asText(children);
          if (text) resolved.label = text;
        }
        if (resolved.label === void 0 && resolved.title === void 0 && !asText(children)) {
          console.warn(
            `[@lens/react] <Lens${name}> \u6CA1\u6709 label / title / \u6587\u672C\u5B50\u8282\u70B9 \u2014\u2014 core \u5F88\u53EF\u80FD\u76F4\u63A5\u629B\u9519`
          );
        }
        const created = createComponent(name, { ...resolved, ...wired });
        if (portalled) {
          for (const node2 of [...created.element.childNodes]) {
            if (node2.nodeType === 3) node2.remove();
          }
        }
        return created;
      },
      rebuildKey: keyFor(name, { ...rest, label: rest.label ?? asText(children) }),
      sync: (control) => applyCommon(control, latest(), { name, live }),
      ready: (control) => {
        if (!apiRef) return;
        apiRef.current = control;
      },
      // L-01：卸载时把 apiRef 置空，宿主不会拿到已经 destroy 的 handle。
      destroy: () => {
        if (apiRef) apiRef.current = null;
      }
    });
    return createElement2(LensPortal, { handle }, children);
  }
  LensControl.displayName = displayName;
  return LensControl;
}
var components = Object.fromEntries(
  componentCatalog.filter((entry) => entry.kind === "component").map((entry) => [entry.reactName, makeComponent(entry.name, entry.reactName)])
);
var componentNames = Object.fromEntries(
  componentCatalog.filter((entry) => entry.kind === "component").map((entry) => [entry.reactName, entry.name])
);

// packages/react/src/stage.js
import { createContext, createElement as createElement3, useContext, useEffect as useEffect3, useRef as useRef3, useState as useState2 } from "react";
var StageContext = createContext(null);
function useLensStage() {
  return useContext(StageContext);
}
function LensStage({
  children,
  material = "thick",
  scene = "aurora",
  elasticity,
  motion = false,
  padding = 28,
  minHeight = 220,
  opaque = false,
  artwork,
  brightness,
  onFallback,
  className,
  style
}) {
  const hostRef = useRef3(null);
  const [system, setSystem] = useState2(null);
  const latest = useLatest({ material, scene, elasticity, motion, artwork, brightness, onFallback });
  useEffect3(() => {
    const host = hostRef.current;
    if (!host) return;
    const options = latest();
    const created = createGlassSystem(host, {
      material: options.material,
      scene: options.scene,
      elasticity: options.elasticity,
      motion: options.motion,
      artwork: options.artwork,
      brightness: options.brightness,
      onFallback: options.onFallback
    });
    setSystem(created);
    const sound = created.sound;
    let disposed = false;
    const warm = () => {
      if (disposed || !sound?.enabled) return;
      try {
        if (sound.ensureContext?.()) {
          const settled = sound.context?.resume?.();
          const timeout = new Promise((resolve) => setTimeout(resolve, 400));
          void Promise.race([settled, timeout]).catch(() => {
          });
        }
      } catch {
      }
    };
    const once = { passive: true, once: true };
    host.addEventListener("pointerdown", warm, once);
    host.addEventListener("pointerenter", warm, once);
    host.addEventListener("keydown", warm, once);
    return () => {
      disposed = true;
      host.removeEventListener("pointerdown", warm);
      host.removeEventListener("pointerenter", warm);
      host.removeEventListener("keydown", warm);
      setSystem(null);
      created.destroy();
    };
  }, []);
  useEffect3(() => {
    const host = hostRef.current;
    if (!system || !host) return;
    let queued = false;
    const scan = () => {
      queued = false;
      system.mount(host);
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(scan);
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node2 of record.addedNodes) {
          if (node2.nodeType === 1) return schedule();
        }
      }
    });
    observer.observe(host, { childList: true, subtree: true });
    scan();
    return () => observer.disconnect();
  }, [system]);
  useEffect3(() => {
    system?.setMaterial(material);
  }, [system, material]);
  useEffect3(() => {
    system?.setScene(scene);
  }, [system, scene]);
  useEffect3(() => {
    if (!system) return;
    const renderer = system.renderer;
    if (!renderer) return;
    renderer.artwork = artwork ?? null;
    renderer.setScene?.(scene);
  }, [system, artwork, scene]);
  useEffect3(() => {
    if (!system || typeof brightness !== "number") return;
    system.renderer?.set({ brightness });
  }, [system, brightness]);
  useEffect3(() => {
    system?.renderer?.set({ motion });
  }, [system, motion]);
  useEffect3(() => {
    if (!system || typeof elasticity !== "number") return;
    system.jelly?.setIntensity?.(elasticity);
  }, [system, elasticity]);
  return createElement3(
    "div",
    {
      ref: hostRef,
      className: ["lg-stage", opaque ? "opaque" : null, className].filter(Boolean).join(" "),
      style: { padding, minHeight, ...style },
      "data-scene": scene
    },
    createElement3(StageContext.Provider, { value: system }, children)
  );
}

// packages/react/src/named.js
var {
  LensButton,
  LensIconButton,
  LensSwitch,
  LensToggleTile,
  LensChoices,
  LensTabs,
  LensDock,
  LensMenu,
  LensSlider,
  LensStepper,
  LensNotification,
  LensSearch,
  LensPanel,
  LensDragSurface,
  LensCardList,
  LensProgress,
  LensDropSelect,
  LensXYSlider
} = (
  /** @type {Record<string, any>} */
  components
);
export {
  GlassRenderer,
  GlassSound,
  JellyController,
  LensButton,
  LensCardList,
  LensChoices,
  LensDock,
  LensDragSurface,
  LensDropSelect,
  LensIconButton,
  LensMenu,
  LensNotification,
  LensPanel,
  LensPortal,
  LensProgress,
  LensSearch,
  LensSlider,
  LensStage,
  LensStepper,
  LensSwitch,
  LensTabs,
  LensToggleTile,
  LensXYSlider,
  OVERRIDES,
  applyCommon,
  bindControlSounds,
  bindKeyboardFocus,
  componentCatalog,
  componentNames,
  components,
  createComponent,
  createGlassSystem,
  defineComponent,
  keyFor,
  listComponents,
  materialPresets,
  rebuildSignature,
  resolveMaterial,
  soundCues,
  structuralKey,
  synthesizeCue,
  synthesizeFriction,
  tokens,
  useLatest,
  useLensComponent,
  useLensStage
};
