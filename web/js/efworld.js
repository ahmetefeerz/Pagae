/* Pagae 4.7 - Efai: the one place that knows what is going on. Everything that moves, shines or sounds around the black hole listens here.
 *
 * What really happens in the app comes in as an event (EVENTS). From it follows exactly one state, and from the state the goals of all
 * numbers of the surroundings: how fast the disk and the pages turn, how strongly pages are drawn in, how wide their orbits are, the light, the
 * ring of light, how near the camera leans, how the sound breathes. The numbers glide to their goals on springs, so nothing ever starts or
 * stops at once, and two commands can never pull at the same thing. The scene, the camera (efaisky.js) and the sound (efsound.js) read; they decide nothing.
 *
 * Three rhythms: at rest the universe breathes; while an answer is being worked out it draws everything in; when the answer comes it finds its
 * balance again, further away and wider than before. This shows THAT an answer is being worked out, never what the model is thinking.
 *
 * No drawing, no sound, no page and no network here, only numbers, so all of it can be tested. It does not know which model answers. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
  const EVENTS = ['USER_TYPING', 'USER_MESSAGE_SUBMITTED', 'AI_PROCESSING_STARTED', 'AI_TOOL_ACTIVITY', 'AI_FIRST_TOKEN_RECEIVED', 'AI_RESPONSE_STREAMING', 'AI_RESPONSE_COMPLETED', 'AI_RESPONSE_INTERRUPTED', 'AI_ERROR',
    'VOICE_INPUT_STARTED', 'VOICE_INPUT_LEVEL_CHANGED', 'VOICE_INPUT_STOPPED', 'VOICE_OUTPUT_STARTED', 'VOICE_OUTPUT_PROGRESS', 'VOICE_OUTPUT_COMPLETED',
    'USER_TOUCH', 'READING_STARTED', 'READING_STOPPED', 'CONVERSATION_CHANGED', 'PLACE_CHANGED', 'VISUAL_MODE_CHANGED', 'PERFORMANCE_PROFILE_CHANGED', 'APPLICATION_PAUSED', 'APPLICATION_RESUMED', 'PAGES_CHANGED', 'TALE_PART', 'RESET'];

  /** what the reader can set; the names are the ones that are kept on the phone */
  const DEFAULTS = {
    motion: 'cinematic', visual: 1, speed: 1, disk: 1, orbit: 1, ambient: 1, think: 1, answer: 1, dist: 1, presence: 1, camera: true, still: false, context: true, memory: true,
    voiceFx: true, answerFx: true, cine: false, events: 1, touch: true,
  };
  /** the character of the motion. go: how far from rest a state may lead, t: how long it takes, cam: how deep the camera travels, light, waves, sound */
  const PROFILES = {
    calm: { go: 0.55, t: 1.5, cam: 0.45, light: 0.6, waves: 0.5, sound: 0.75 }, cinematic: { go: 1, t: 1, cam: 1, light: 1, waves: 1, sound: 1 },
    dynamic: { go: 1.3, t: 0.72, cam: 1, light: 1.12, waves: 1.25, sound: 1.05 }, focus: { go: 0.22, t: 1.4, cam: 0, light: 0.35, waves: 0, sound: 0.5 },
  };

  /** disk, orbit: speed of the matter and of the pages (1 = at rest) · pull: pages drawn in · wide: wider orbits · order: tidy rings instead of a swarm ·
   *  glow: light of the clouds · ring: ring of light · light: exposure · lean: the camera comes a little nearer · breath: slow breathing ·
   *  flow: the way of the sheets out of the book (below 0 they go back into it) · sound: air (the wide quiet), deep (the work), tense (how open it is) */
  const REST = { flow: 1, disk: 1, orbit: 1, pull: 0, wide: 0.15, order: 0.15, glow: 0, ring: 0, light: 1, lean: 0, breath: 1, air: 1, deep: 0, tense: 0 };
  const STATES = {
    idle: REST,
    typing: { flow: 1.1, disk: 1.14, orbit: 1.12, pull: 0.08, wide: 0.08, order: 0.2, glow: 0.16, ring: 0.14, light: 1.02, lean: 0.55, breath: 0.6, air: 0.8, deep: 0.08, tense: 0.08 },
    intake: { flow: 2.2, disk: 2.1, orbit: 2.2, pull: 0.62, wide: 0, order: 0.1, glow: 0.72, ring: 0.55, light: 1.10, lean: 0, breath: 0, air: 0.5, deep: 0.65, tense: 0.45 },
    thinking: { flow: 1.9, disk: 2.4, orbit: 2.3, pull: 0.74, wide: 0, order: 0.2, glow: 0.86, ring: 0.80, light: 1.12, lean: 0, breath: 0.2, air: 0.4, deep: 1, tense: 0.7 },
    arrival: { flow: 0.3, disk: 1.6, orbit: 1.5, pull: 0.24, wide: 0.35, order: 0.45, glow: 0.48, ring: 0.45, light: 1.04, lean: 0, breath: 0.3, air: 0.7, deep: 0.42, tense: 0.25 },
    answer: { flow: -0.7, disk: 1.22, orbit: 1.12, pull: 0.03, wide: 0.60, order: 0.75, glow: 0.22, ring: 0.20, light: 1, lean: 0, breath: 0.5, air: 0.75, deep: 0.16, tense: 0.08 },
    done: { flow: 0.35, disk: 0.9, orbit: 0.88, pull: 0, wide: 0.95, order: 0.5, glow: 0.06, ring: 0.05, light: 0.97, lean: 0, breath: 0.8, air: 0.9, deep: 0, tense: 0 },
    error: { flow: -0.35, disk: 0.62, orbit: 0.65, pull: 0, wide: 0.45, order: 0.1, glow: 0, ring: 0, light: 0.84, lean: 0, breath: 0.3, air: 0.55, deep: 0, tense: 0 },
  };
  /** how long the numbers take towards the goals of a state, and how long a state lasts by itself (seconds; 0: until something happens) */
  const GLIDE = { idle: 6, typing: 1.8, intake: 1.2, thinking: 2.6, arrival: 2.3, answer: 3.2, done: 4.6, error: 1.7 }, LAST = { typing: [1.6, 'idle'], intake: [1.3, 'thinking'], arrival: [2.2, 'answer'], done: [6.5, 'idle'], error: [2.8, 'idle'] };
  const BUSY = { intake: 1, thinking: 1, arrival: 1, answer: 1 };
  /** what went wrong, told by light and pace alone: no signal is a dimming, a stop by the reader simply lets go */
  const WRONG = { network: { light: 0.80, disk: 0.5, orbit: 0.5 }, model: {}, tool: { light: 0.90, disk: 0.8 }, cut: { light: 0.90, disk: 0.75 }, cancel: { light: 0.98, disk: 0.85, orbit: 0.85, wide: 0.6 } };

  /** six ways of working on an answer. Each only leans on the goals of "thinking"; t: seconds since it began */
  const WAYS = [
    ['concentration', (g) => { g.pull += 0.20; g.orbit *= 0.9; g.disk *= 0.92; g.glow += 0.08; g.light -= 0.03; g.tense += 0.10; }],
    ['acceleration', (g) => { g.disk *= 1.22; g.orbit *= 1.35; g.pull *= 0.65; g.tense += 0.15; }],
    ['convergence', (g, t) => { g.pull += 0.18 * Math.sin(t * 0.62) + 0.08; g.orbit *= 1.1; g.glow *= 0.92; }],
    ['wave', (g) => { g.glow *= 0.86; g.pull *= 0.85; }, 3.4],
    ['ring', (g, t) => { g.ring *= 1.30 + 0.12 * Math.sin(t * 0.8); g.glow *= 0.80; g.disk *= 0.95; }],
    ['field', (g) => { g.order = 0.92; g.pull *= 0.42; g.orbit *= 1.12; g.glow *= 0.9; }],
  ];

  /** kinds of questions, by cheap signs in the text itself. It runs on the phone, looks at nothing but the subject, keeps nothing and never touches the
   *  question or the answer. look: small shifts of the goals; ways: the ways of working that suit it; sound: profile of efsound.js */
  const KINDS = {
    chat: { look: {}, ways: [], sound: 'deep' },
    code: { look: { order: 0.30, orbit: 0.06 }, ways: [5, 1], sound: 'precise' }, math: { look: { order: 0.42, wide: 0.06 }, ways: [5, 4], sound: 'precise' },
    science: { look: { ring: 0.12, disk: 0.05 }, ways: [4, 0], sound: 'glass' }, document: { look: { pull: 0.10, order: 0.12, glow: -0.04 }, ways: [2, 5], sound: 'warm' },
    creative: { look: { order: -0.12, breath: 0.4, orbit: -0.05, glow: 0.06 }, ways: [3, 2], sound: 'warm' }, image: { look: { glow: 0.08, ring: 0.05 }, ways: [3, 4], sound: 'glass' },
    voice: { look: { lean: 0.15 }, ways: [3, 0], sound: 'warm' }, long: { look: { disk: -0.10, tense: -0.08, order: 0.10 }, ways: [0, 5], sound: 'deep' },
  };
  // \b knows Latin letters only: a word that begins with ş, ö, ç or a Cyrillic letter would never be found
  const SIGNS = [
    ['code', /```|[{};]\s*$|=>|(?<![\p{L}\d_])(?:function|const|class|import|return|def|void|SELECT|npm|git|python|javascript|typescript|kotlin|java|c\+\+|rust|sql|html|css|regex|api|json|algoritma|algorithm|kod(?:u|la|lama)?|code|bug|debug|derle|compile)(?![\p{L}\d_])/imu],
    ['math', /[∫∑√π≤≥≠∞]|\d\s*[-+*/^=]\s*\d|(?<![\p{L}\d_])(?:x|y|n)\s*[\^=]|(?<![\p{L}\d_])(?:integral|türev|limit|denklem|matris|olasılık|geometri|teorem|ispat|logaritma|trigonometri|equation|derivative|matrix|probability|theorem|proof|geometry|algebra|calculus|gleichung|ableitung|ecuación|équation|уравнение|интеграл)\w*/iu],
    ['creative', /(?<![\p{L}\d_])(?:şiir|hikaye|hikâye|öykü|masal|senaryo|slogan|şarkı sözü|deneme yaz|hayal|poem|story|tale|lyrics|screenplay|slogan|imagine|creative|gedicht|geschichte|poema|historia|poème|histoire|стих|рассказ)\w*/iu],
    ['image', /(?<![\p{L}\d_])(?:görsel|resim|fotoğraf|grafiğ|şekil|image|picture|photo|figure|diagram|bild|imagen|изображение)\w*/iu],
    ['document', /(?<![\p{L}\d_])(?:özet|sayfa|bölüm|belge|kitap|paragraf|makale|summar|page|chapter|document|book|paragraph|article|zusammenfass|kapitel|resumen|résum|документ|глава)\w*/iu],
    ['science', /(?<![\p{L}\d_])(?:kara delik|kuantum|görelilik|atom|molekül|hücre|evrim|galaksi|yıldız|kimya|fizik|biyoloji|dna|enerji|deney|black hole|quantum|relativity|molecule|cell|evolution|galaxy|star|chemistry|physics|biology|energy|experiment|gravity|spacetime|kütle ?çekim|physik|chemie|física|química|физика|химия)\w*/iu],
  ];
  function kind(text, o) {
    const s = String(text || '').slice(0, 1200); if (o && o.voice) return 'voice'; if (o && o.image) return 'image'; const hit = SIGNS.find(([, r]) => r.test(s)); if (hit && (hit[0] === 'code' || hit[0] === 'math')) return hit[0]; if (o && o.doc) return 'document'; if (hit) return hit[0]; return String(text || '').length > 900 || (String(text || '').match(/\?/g) || []).length > 3 ? 'long' : 'chat';
  }

  /** things that happen by themselves while nobody asks for anything: rare, small, one at a time, never while somebody types, speaks or reads.
   *  [name, weight, seconds, seconds until it may come again, cost: 1 = not on a phone that is at its limit, what it does with the goals at its height k] */
  const STIRS = [
    ['disturbance', 1.0, 11, 90, 0, (g, k, v) => { v.stray = k; }], ['gravity', 0.8, 3, 80, 0, null], ['drift', 0.7, 16, 120, 0, (g, k, v) => { v.wind = k; g.breath += 0.3 * k; }],
    ['migration', 0.9, 18, 150, 0, (g, k, v) => { v.move = k; }], ['fluctuation', 1.0, 9, 70, 0, (g, k, v, t) => { g.disk += 0.55 * k; g.glow += (0.24 + 0.10 * Math.sin(t * 2.1)) * k; g.ring += 0.18 * k; }],
    ['dust', 0.7, 12, 110, 1, (g, k, v) => { v.wind = 1.6 * k; v.dust = k; }], ['pulse', 0.5, 7, 140, 0, (g, k, v) => { v.dawn = k; }], ['book', 0.9, 13, 90, 0, (g, k) => { g.flow -= 1.7 * k; }],
    ['alignment', 0.7, 20, 180, 0, (g, k) => { g.order += 0.75 * k; g.orbit -= 0.25 * k; g.wide += 0.2 * k; }], ['silence', 1.1, 22, 120, 0, (g, k) => { g.disk -= 0.35 * k; g.orbit -= 0.45 * k; g.flow -= 0.75 * k; g.breath -= 0.7 * k; g.air -= 0.8 * k; g.light -= 0.03 * k; }],
  ];
  const hash = (n, k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const word = (s) => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; };
  /** v follows goal; the exact solution of the critically damped spring, the same at every rate of pictures */
  function follow(v, w, k, goal, s, dt) { const om = 4.6 / Math.max(0.05, s), x = v[k] - goal, u = w[k] || 0, e = Math.exp(-om * dt), t = (u + om * x) * dt; w[k] = (u - om * t) * e; v[k] = goal + (x + t) * e; }

  class World {
    constructor(o) {
      o = o || {}; this.set = Object.assign({}, DEFAULTS, o.set); this.seed = o.seed || 1; this.heard = new Set(); this.t = 0; this.at = 0; this.state = 'idle'; this.was = 'idle'; this.wrong = 'model'; this.req = null; this.count = 0; this.way = -1; this.wayAt = 0; this.waves = []; this.kind = 'chat';
      this.v = Object.assign({ pulse: 0, voice: 0, wave: 0, waveK: 0, breathe: 0, stray: 0, move: 0, wind: 0, dust: 0, dawn: 0 }, REST); this.w = {}; this.mic = false; this.talk = false; this.level = 0; this.quiet = 0; this.paused = false; this.near = 0; this.conv = { seed: 0, pages: 0 }; this.tool = ''; this.reading = false; this.weak = false; this.stir = null; this.rest = {}; this.nth = 0; this.next = 12;
      // the character of this universe: a few small habits that follow from its seed and stay as long as the app is installed
      this.char = { disk: 0.94 + 0.12 * hash(this.seed, 21), orbit: 0.92 + 0.16 * hash(this.seed, 22), breath: 0.85 + 0.3 * hash(this.seed, 23), likes: STIRS.map((x, i) => 0.6 + 0.8 * hash(this.seed, 31 + i)) };
    }
    /** which little thing comes next, and when: by weight, by the habits of this universe, never the same twice, each only after its own pause. The same
     *  seed gives the same row. Between them it is quiet for 14 to 45 seconds */
    _stir(dt) {
      const I = this.set.events, s = this.stir; if (s) { s.t += dt / s.long; if (s.t >= 1 || !I || this.reading) { this.stir = null; this.next = this.t + (14 + 31 * hash(this.seed + this.nth, 41)) / Math.max(0.35, I || 1); } return; }
      if (!I || this.seen === false || this.state !== 'idle' || this.reading || this.mic || this.talk || this.paused || this.quiet < 6 || this.t < this.next) return; const n = this.seed + ++this.nth * 13; let sum = 0; const w = STIRS.map((x, i) => { const free = x[0] !== this.lastStir && !(this.rest[x[0]] > this.t) && !(x[4] && this.weak); const k = free ? x[1] * this.char.likes[i] : 0; sum += k; return k; }); if (!sum) { this.next = this.t + 10; return; }
      let at = hash(n, 5) * sum, i = 0; while (i < w.length - 1 && (at -= w[i]) > 0) i++; while (!w[i]) i = (i + 1) % w.length; this.begin(STIRS[i][0]);
    }
    /** begins one of the small events by its name (the director above does it; a test may, too) */
    begin(name) { const x = STIRS.find((y) => y[0] === name); if (!x) return false; this.lastStir = name; this.rest[name] = this.t + x[3]; this.stir = { name, t: 0, long: x[2], f: x[5] }; if (name === 'gravity') this.wave(1, 0.6); this._say('STIR', { name, long: x[2] }); return true; }
    /** fn(event, state, data): called once for each event that counted, and for each change of state (event 'STATE') */
    on(fn) { this.heard.add(fn); return () => this.heard.delete(fn); }
    _say(e, d) { for (const f of [...this.heard]) f(e, this.state, d || {}); }
    _go(s, d) { if (s === this.state) return; this.was = this.state; this.state = s; this.at = 0; if (s === 'idle') this.quiet = 0; if (s === 'thinking' && this.way < 0) this._next(); if (s !== 'thinking' && s !== 'intake') this.way = -1; this._say('STATE', Object.assign({ was: this.was }, d)); }
    get busy() { return !!BUSY[this.state]; }
    get profile() { return PROFILES[this.set.motion] || PROFILES.cinematic; }

    /** another way of working, never the same twice in a row; the same conversation and question always give the same row of ways */
    _next() { const n = this.seed + this.conv.seed + this.count * 7 + (this.turnOf = (this.turnOf || 0) + 1) * 3, K = KINDS[this.set.context ? this.kind : 'chat'], suits = K.ways, i = suits.length && hash(n, 1) < 0.55 ? suits[Math.floor(hash(n, 2) * suits.length)] : Math.floor(hash(n, 3) * WAYS.length); this.way = i === this.last ? (i + 1 + Math.floor(hash(n, 4) * (WAYS.length - 1))) % WAYS.length : i; this.last = this.way; this.wayAt = 0; this.waveAt = 0; }
    /** a ring of light that runs through the disk: in (towards the hole) or out */
    wave(dir, k) { const s = k * this.profile.waves * Math.min(1.3, this.set.visual); if (s > 0.02 && this.waves.length < 3) this.waves.push({ dir, k: s, t: 0 }); }
    flash(k) { this.v.pulse = Math.max(this.v.pulse, k * this.profile.light * Math.min(1.2, this.set.visual)); }

    /** the only way in. d.id: which question it belongs to; what belongs to an older question is not listened to. Returns whether it counted */
    emit(e, d) {
      d = d || {}; const mine = d.id === undefined || this.req === null || d.id === this.req; if (EVENTS.indexOf(e) < 0) return false;
      switch (e) {
        case 'USER_TYPING': this.quiet = 0; if (this.busy) return false; if (this.state === 'typing') { this.at = 0; return false; } this._go('typing'); break;
        case 'USER_MESSAGE_SUBMITTED':
          this.req = d.id === undefined ? null : d.id; this.count++; this.turnOf = 0; this.quiet = 0; this.tool = ''; this.kind = d.kind && KINDS[d.kind] ? d.kind : 'chat'; this.parts = 0; this.way = -1; this._next(); if (this.state === 'intake') this.at = 0; this._go('intake'); this.wave(-1, 0.9); break;
        case 'AI_PROCESSING_STARTED': if (!mine || (this.state !== 'intake' && this.state !== 'thinking')) return false; break;   // the intake runs into it by itself
        case 'AI_TOOL_ACTIVITY': if (!mine || !this.busy) return false; this.tool = d.name || 'tool'; this.wave(-1, 0.6); break;
        case 'AI_FIRST_TOKEN_RECEIVED': if (!mine || (this.state !== 'intake' && this.state !== 'thinking')) return false; this.flash(0.7); this._go('arrival'); break;
        case 'AI_RESPONSE_STREAMING': if (!mine) return false; if (this.state === 'intake' || this.state === 'thinking') return this.emit('AI_FIRST_TOKEN_RECEIVED', d); if (!this.busy) return false; { const n = Math.floor((d.length || 0) / 420); if (n > (this.parts || 0)) { this.parts = n; if (this.set.answerFx) this.flash(0.22); break; } return false; }
        case 'AI_RESPONSE_COMPLETED': if (!mine || !this.busy) return false; if (this.set.answerFx) { this.flash(0.55); this.wave(1, 0.55); } this.req = null; this._go('done'); break;
        case 'AI_RESPONSE_INTERRUPTED': if (!mine || !this.busy) return false; this.req = null; this.wrong = d.why === 'cut' ? 'cut' : 'cancel'; this._go('error', { why: this.wrong }); break;
        case 'AI_ERROR': if (!mine || !this.busy) return false; this.req = null; this.wrong = WRONG[d.why] ? d.why : 'model'; this._go('error', { why: this.wrong }); break;
        case 'VOICE_INPUT_STARTED': if (this.mic) return false; this.mic = true; this.level = 0; this.quiet = 0; break;
        case 'VOICE_INPUT_LEVEL_CHANGED': if (!this.mic) return false; this._hear(d.level); return true;
        case 'VOICE_INPUT_STOPPED': if (!this.mic) return false; this.mic = false; this._mute(); break;
        case 'VOICE_OUTPUT_STARTED': if (this.talk) return false; this.talk = true; this.level = 0; this.quiet = 0; break;
        case 'VOICE_OUTPUT_PROGRESS': if (!this.talk) return false; this.level = Math.max(this.level, d.level === undefined ? 0.7 : clamp(d.level, 0, 1)); return true;
        case 'VOICE_OUTPUT_COMPLETED': if (!this.talk) return false; this.talk = false; this._mute(); break;
        case 'USER_TOUCH': this.quiet = 0; if (this.stir) this.stir.t = Math.max(this.stir.t, 0.75); if (this.busy || this.reading) return false; if (d.tap && this.set.touch) { this.wave(1, 0.45); this.near = Math.max(this.near, 0.5); } break;
        case 'READING_STARTED': if (this.reading) return false; this.reading = true; break;
        case 'READING_STOPPED': if (!this.reading) return false; this.reading = false; this.quiet = 0; break;
        case 'CONVERSATION_CHANGED': this.conv = { seed: d.id ? word(d.id) : 0, pages: clamp(Math.floor(d.answers || 0), 0, 12) }; if (d.fresh || !d.id) this.wide = 0; if (!this.busy && d.look !== false) this.near = 1; break;
        case 'PLACE_CHANGED': this.quiet = 0; if (!this.busy && d.place === 'efai') this.near = 1; break;   // who comes in is met by the camera
        case 'APPLICATION_PAUSED': if (this.paused) return false; this.paused = true; this._mute(); break;
        case 'APPLICATION_RESUMED': if (!this.paused) return false; this.paused = false; this.quiet = 0; if (!this.busy) this.near = 1; break;
        case 'PAGES_CHANGED': this.quiet = 0; this.wave(d.on ? 1 : -1, 0.8); break;   // the reader sends the pages into the hole, or calls them back
        case 'TALE_PART': this.quiet = 0; if (d.part === 'fall') this.wave(-1, 1); else if (d.part === 'gone') { this.flash(1.1); this.wave(1, 1); } break;   // the first opening (eftale.js)
        case 'RESET': this.reset(); break;
      }
      this._say(e, d); return true;
    }
    /** loudness of the microphone, 0 .. 1: evened out against the quietest and the loudest of the last seconds. Only this one number is kept */
    _hear(x) { x = clamp(+x || 0, 0, 1); const lo = this.lo === undefined ? x : this.lo, hi = this.hi === undefined ? 0.4 : this.hi; this.lo = x < lo ? mix(lo, x, 0.5) : mix(lo, x, 0.01); this.hi = x > hi ? mix(hi, x, 0.5) : Math.max(this.lo + 0.18, mix(hi, x, 0.01)); this.level = clamp((x - this.lo - 0.04) / (this.hi - this.lo), 0, 1); }
    _mute() { this.level = 0; this.v.voice = 0; this.w.voice = 0; this.lo = this.hi = undefined; }
    /** back to the beginning: the same state, the same numbers, every time */
    reset() { const c = this.count; this.req = null; this.waves = []; this.count = 0; this.last = undefined; this.turnOf = 0; this.conv = { seed: 0, pages: 0 }; this.kind = 'chat'; this.near = this.quiet = this.t = this.nth = 0; this.stir = null; this.rest = {}; this.next = 12; this.lastStir = ''; this.reading = false; this.mic = this.talk = false; this._mute(); this.parts = 0; void c; this._go('idle'); this.way = -1; this.arrive(); }
    /** the truth of the app: is there a question on its way, is its answer being written? If an event was lost, this puts the state right */
    sync(waiting, writing) { if ((waiting || writing) && !this.busy) { this.req = null; this._go(writing ? 'answer' : 'thinking'); return true; } if (!waiting && !writing && this.busy) { this.req = null; this._go('done'); return true; } if (writing && (this.state === 'intake' || this.state === 'thinking')) return this.emit('AI_FIRST_TOKEN_RECEIVED'); return false; }

    /** the goals of this moment, before they are followed */
    goals() {
      const P = this.profile, S = this.set, g = Object.assign({}, STATES[this.state]), K = KINDS[S.context ? this.kind : 'chat'].look; if (this.state === 'error') Object.assign(g, WRONG[this.wrong]);
      if (this.state === 'thinking' && this.way >= 0) { WAYS[this.way][1](g, this.wayAt); const calm = clamp((this.at - 7) / 14, 0, 1) * 0.22; for (const k of ['disk', 'orbit', 'glow', 'light']) g[k] = mix(g[k], k === 'glow' ? 0.5 : 1, calm); }   // long work settles
      if (this.state === 'answer' && this.at > 9) g.flow = 0.45;   // the sheets that came back have settled
      if (this.busy) for (const k in K) g[k] += K[k];
      if (this.state === 'idle') { const far = clamp((this.quiet - 40) / 30, 0, 1); g.disk -= 0.18 * far; g.orbit -= 0.15 * far; g.air -= 0.45 * far; }
      const v = this.v, st = this.stir; v.stray = v.move = v.wind = v.dust = v.dawn = 0; if (st && st.f && !this.busy) { const k = Math.sin(Math.PI * clamp(st.t, 0, 1)); st.f(g, k * k * Math.min(1.2, S.events) * Math.min(1, P.go + 0.1), v, this.t); }
      if (this.reading && !this.busy) { g.disk *= 0.6; g.orbit *= 0.55; g.breath = 0; g.flow = 0; g.air *= 0.35; g.glow *= 0.4; }
      if (this.near > 0 && !this.busy) { const n = this.near * S.presence; g.lean = Math.max(g.lean, 0.8 * n); g.glow = Math.max(g.glow, 0.14 * n); }
      if (this.mic && !this.busy) Object.assign(g, { order: 0.45, disk: 0.9, lean: Math.max(g.lean, 0.5), breath: 0.3 }); if (this.mic) { g.air *= 0.10; g.deep *= 0.10; } if (this.talk) { g.order = Math.max(g.order, 0.6); g.air *= 0.30; g.deep *= 0.35; }
      // what the reader wants: how far the states may lead away from rest, and how fast everything is
      const go = P.go * (this.busy && this.state !== 'answer' ? S.think : 1) * (this.set.answerFx || !(this.state === 'arrival' || this.state === 'answer' || this.state === 'done') ? 1 : 0.35), lit = P.light * S.visual * Math.min(go, 1.15) / Math.max(P.go, 0.4) * Math.min(1, P.go + 0.2);
      for (const k of ['disk', 'orbit']) g[k] = Math.max(0.1, 1 + (g[k] - 1) * go) * this.char[k]; g.flow = 1 + (g.flow - 1) * Math.min(1, go); for (const k of ['pull', 'wide', 'order']) g[k] = clamp(REST[k] + (g[k] - REST[k]) * go, 0, 1); for (const k of ['glow', 'ring']) g[k] = clamp(g[k] * lit, 0, 1.4); g.light = 1 + (g.light - 1) * Math.min(1.3, lit); g.lean = clamp(g.lean * S.presence * Math.min(1, P.go + 0.1), 0, 1);
      if (!S.camera) g.lean = 0; g.breath = clamp(g.breath, 0, 1.5) * S.ambient * this.char.breath * Math.min(1, P.go + 0.15); g.disk *= S.speed * S.disk; g.orbit *= S.speed * S.orbit; g.flow *= S.speed; for (const k of ['air', 'deep', 'tense']) g[k] = clamp(g[k], 0, 1.2) * (k === 'air' ? 1 : Math.min(1.2, 0.4 + 0.6 * go)); return g;
    }
    /** one step of time. It gives back the numbers of the surroundings */
    step(dt) {
      dt = clamp(dt || 0, 0, 0.25); this.t += dt; this.at += dt; this.wayAt += dt; this.quiet += dt; if (this.near > 0) this.near = Math.max(0, this.near - dt / 2.4); this._stir(dt); const S = this.set, P = this.profile, v = this.v, end = LAST[this.state], tr = this.state === 'done' || this.state === 'arrival' || this.state === 'answer' ? S.answer : 1;
      if (end && this.at >= end[0] / (this.state === 'arrival' ? tr : 1)) this._go(end[1]); if (this.state === 'thinking') { if (this.wayAt > 9 + 4 * hash(this.count, 9)) this._next(); const every = WAYS[this.way][2]; if (every && (this.waveAt += dt) > every) { this.waveAt = 0; this.wave(-1, 0.75); } }
      const g = this.goals(), s = GLIDE[this.state] * P.t / tr; for (const k in REST) follow(v, this.w, k, g[k], s, dt);
      // what a voice does follows it at once upwards and lets go slowly, so it never trembles
      const lv = S.voiceFx && (this.mic || this.talk) ? this.level * S.visual * (this.talk ? 0.6 : 1) : 0; v.voice += (lv - v.voice) * (1 - Math.exp(-dt * (lv > v.voice ? 14 : 4.5))); if (v.voice < 0.002) v.voice = 0; if (this.talk) this.level = Math.max(0.14, this.level * Math.exp(-dt * 3.2));   // a voice without word signals still shows that somebody speaks
      v.pulse *= Math.exp(-dt * 1.5); if (v.pulse < 0.004) v.pulse = 0; for (const w of this.waves) w.t += dt / 1.9; this.waves = this.waves.filter((w) => w.t < 1); const w = this.waves[0]; if (w) { const e = w.t * w.t * (3 - 2 * w.t); v.wave = w.dir < 0 ? mix(3.7, 0.7, e) : mix(0.9, 3.8, e); v.waveK = w.k * Math.sin(Math.PI * w.t); } else v.waveK = 0;
      v.breathe = v.breath * Math.sin(this.t * 0.57); return v;
    }
    /** everything at its goal at once */
    arrive() { const g = this.goals(); for (const k in REST) { this.v[k] = g[k]; this.w[k] = 0; } this.v.pulse = this.v.waveK = 0; this.v.breathe = 0; this.waves = []; return this.v; }
    /** nothing more to come by itself: neither a state that ends nor a number that is still on its way */
    get still() { if (this.stir || LAST[this.state] || this.busy || this.mic || this.talk || this.near > 0 || this.waves.length || this.v.pulse) return false; const g = this.goals(); for (const k in REST) if (Math.abs(this.v[k] - g[k]) > 0.02) return false; return true; }
    /** pages that stay near the hole for the answers of this conversation: only their number, nothing of what was said */
    get kept() { return this.set.memory ? this.conv.pages : 0; }
    /** what is worth keeping until the next visit: a few numbers, nothing of what was said */
    save() { return { seed: this.seed, t: Math.round(this.t), nth: this.nth }; }
    /** goes on where it was; away: seconds since then. Nothing is played back, the clock is simply later */
    load(o, away) { if (!o) return; this.nth = o.nth | 0; this.t = Math.max(0, +o.t || 0) + clamp(away || 0, 0, 7 * 86400); this.next = this.t + 14; }
    get wayName() { return this.way < 0 ? '' : WAYS[this.way][0]; }
  }
  L.EfaiWorld = Object.assign(World, { EVENTS, STATES, REST, PROFILES, DEFAULTS, KINDS, WAYS: WAYS.map((w) => w[0]), STIRS: STIRS.map((x) => x[0]), LAST, kind });
})();
