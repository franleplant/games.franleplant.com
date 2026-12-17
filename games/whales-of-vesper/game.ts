import {
  buildIsland,
  contains,
  distance,
  mirrorTarget,
  notes,
  p,
  tracks,
  type Point,
  type Prop,
} from "./world.ts";
import { intro, speech, recordings, type Speech } from "./story.ts";
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const eye = 1.62;
export const travelTime = 4.6;
export const blank = () => ({ forward: 0, right: 0, run: false, jump: false, turn: 0 });
export type Control = ReturnType<typeof blank>;
export type Save = {
  chapter: number;
  flags: string[];
  checkpoint: Point;
  yaw: number;
  diary: Speech[];
  end: number;
  seconds: number;
};
export type Event = (sound: string, value?: number) => void;
export function loadSave(raw: string | null): Save | undefined {
  try {
    const s = JSON.parse(raw || "");
    if (
      s &&
      Number.isInteger(s.chapter) &&
      s.chapter >= 0 &&
      s.chapter < 5 &&
      Array.isArray(s.flags) &&
      s.flags.every((f: unknown) => typeof f === "string") &&
      [s.checkpoint.x, s.checkpoint.y, s.checkpoint.z, s.yaw, s.seconds].every(Number.isFinite) &&
      Number.isInteger(s.end) &&
      s.end >= -1 &&
      s.end <= 2 &&
      Array.isArray(s.diary) &&
      s.diary.every(
        (l: unknown) => Array.isArray(l) && l.length === 2 && l.every((t) => typeof t === "string"),
      ) &&
      buildIsland(s.chapter).decks.some(
        (d) => contains(d, s.checkpoint.x, s.checkpoint.z, 0.1) && Math.abs(d.y - s.checkpoint.y) < 0.01,
      )
    )
      return s;
  } catch {
    /* Storage may be absent. */
  }
}
export class Voyage {
  chapter = 0;
  island = buildIsland(0);
  flags = new Set<string>();
  pos = { ...this.island.origin };
  checkpoint = { ...this.pos };
  face = 0;
  yaw = 0;
  pitch = 0;
  velocity = p(0, 0, 0);
  grounded = true;
  coyote = 0.1;
  gait = 0;
  step = 0;
  landing = 0;
  time = 0;
  seconds = 0;
  flash = 0;
  fire = 0;
  hurt = 0;
  strike: Point | null = null;
  resonance = 0;
  cooldown = 0;
  hop = 0;
  saved = 0;
  song = 0;
  songError = 0;
  chain = { side: "", next: 0, left: 0 };
  bridge = 0;
  storm = 0;
  grace = 0;
  deaths = 0;
  riding?: { start: Point; end: Point; t: number; duration: number };
  dial?: { prop: Prop; angle: number; target: number; lock: number };
  toast = "";
  ttl = 0;
  queue: Speech[] = [];
  diary: Speech[] = [];
  speechTime = 0;
  transit = 0;
  end = -1;
  endingTime = 0;
  decision?: Prop;
  event: Event = () => {};
  save: (snapshot: Save) => void = () => {};
  constructor(s?: Save) {
    if (s) {
      this.chapter = s.chapter;
      this.island = buildIsland(s.chapter);
      this.flags = new Set(s.flags);
      this.pos = { ...s.checkpoint };
      this.checkpoint = { ...s.checkpoint };
      this.face = this.yaw = s.yaw;
      this.diary = s.diary.slice();
      this.end = s.end;
      this.seconds = s.seconds;
      this.bridge = this.has("tune") ? 1 : 0;
    } else this.say(intro[0]);
  }
  snapshot(): Save {
    return {
      chapter: this.chapter,
      flags: [...this.flags],
      checkpoint: { ...this.checkpoint },
      yaw: this.face,
      diary: this.diary.slice(),
      end: this.end,
      seconds: Math.floor(this.seconds),
    };
  }
  has(id: string) {
    return this.flags.has(id);
  }
  get records() {
    return [0, 1, 2, 3].filter((i) => this.has("r" + i)).length;
  }
  get equipped() {
    return this.chapter !== 0 || this.has("radio");
  }
  get songReady() {
    return (
      [this.has("tune"), this.mirrors === 3, false, this.has("eye"), this.has("brake")][this.chapter] &&
      !this.has("song")
    );
  }
  get mirrors() {
    return ["a", "b", "c"].filter((a) => this.has(a)).length;
  }
  get stormOn() {
    return this.island.storm && !this.has(this.chapter === 2 ? "ground" : "brake");
  }
  get sheltered() {
    return this.island.decks.some(
      (d) => d.shelter && contains(d, this.pos.x, this.pos.z, 0.06) && this.pos.y >= d.y - 0.2,
    );
  }
  get nextPulse() {
    return 8 - this.storm;
  }
  get camera() {
    return p(this.pos.x, this.pos.y + eye, this.pos.z);
  }
  get songNotes() {
    return tracks[this.chapter];
  }
  get objective() {
    const h = (f: string) => this.has(f);
    switch (this.chapter) {
      case 0:
        if (!h("radio")) return "Answer channel seven";
        if (!h("cell")) return "Fetch the sun cell in the west garden";
        if (!h("socket")) return "Install the cell at the bridge";
        if (!h("tune")) return "Wind the bridge regulator";
        break;
      case 1:
        if (this.mirrors < 3) return "Route sunlight through the mirrors  ·  " + this.mirrors + " / 3";
        break;
      case 2:
        if (!h("east") || !h("west")) return "Pull both breakers  ·  " + (+h("east") + +h("west")) + " / 2";
        if (!h("ground")) return "Ground the central rod";
        break;
      case 3:
        if (!h("freed")) return "Sever both moorings  ·  " + (+h("l") + +h("r")) + " / 2";
        if (!h("eye")) return "Go to August at the end of the pier";
        break;
      case 4:
        if (!h("last")) return "Cross to the heart regulator";
        if (!h("brake")) return "Climb to the storm brake";
        if (h("song")) return "Choose an order at the Crown";
    }
    if (this.songReady) return "Ring the bells in order";
    return this.island.props.find((q) => q.kind === "exit")!.name;
  }
  get hint() {
    if (this.songReady)
      return "Aim at each hanging bell and fire the key. Hit the sequence from left to right on the score. A miss costs one note. Move closer if out of range.";
    return [
      "The west garden is left of the bridge as you face the gap. Use the key on nearby machinery. Walk across the bridge once it drops.",
      "Look up at a brass hoop and reel across. Each mirror can be aimed independently. Trace the beam toward the next platform. A side garden lies behind the east mirror.",
      "Watch the storm timer. Start running just after a strike. Blue pools are safe. From each breaker you can reel back via the halfway hoop. The lift is at your starting point.",
      "Use a red lever, then shoot the glowing pins from near to far before they reset. You can pull the lever again. Use the middle hoop to return to the pier.",
      "Run between blue pools and reel to higher ground. The upper path runs straight past the first high hoop. At the Crown, approach a console to hear its terms before you commit.",
    ][this.chapter];
  }
  say(lines?: Speech[]) {
    if (!lines) return;
    this.diary.push(...lines);
    this.queue.push(...lines);
    if (!this.speechTime) this.advanceLine(false);
  }
  advanceLine(shift = true) {
    if (shift) this.queue.shift();
    this.speechTime = this.queue.length ? Math.max(2.95, 1.18 + this.queue[0][1].length * 0.042) : 0;
    if (this.speechTime) this.event("voice", this.queue[0][0] === "Rowan" ? 1 : 0);
  }
  notice(t: string, d = 2.4) {
    this.toast = t;
    this.ttl = d;
  }
  checkpointHere() {
    if (
      this.grounded &&
      !this.riding &&
      this.island.decks.some(
        (d) =>
          contains(d, this.pos.x, this.pos.z, -0.18) &&
          Math.abs(d.y - this.pos.y) < 0.001 &&
          (!this.stormOn || d.shelter),
      )
    ) {
      this.checkpoint = { ...this.pos };
      this.face = this.yaw;
    }
    this.saved = 2;
    this.save(this.snapshot());
  }
  complete(id: string) {
    if (this.has(id)) return;
    this.flags.add(id);
    // Retire outdated cues at scene changes. The log keeps the entire transcript.
    if (["tune", "ground", "eye", "freed", "song"].includes(id)) {
      this.queue = [];
      this.speechTime = 0;
    }
    if (id === "eye") this.resonance = 1;
    this.say(
      id === "song"
        ? speech["song" + this.chapter]
        : id === "r" + this.chapter
          ? this.chapter === 3 && this.records < 4
            ? recordings[3].slice(0, 1)
            : recordings[this.chapter]
          : speech[id],
    );
    this.event("success");
    this.checkpointHere();
  }
  get activeTrack() {
    return this.chain.side + this.chain.next;
  }
  active(q: Prop) {
    if (q.kind === "lever" && this.chain.left > 0 && this.chain.side === q.id) return false;
    if (q.kind === "hook") return this.chapter !== 4 || (q.y < 10 ? this.has("last") : this.has("brake"));
    if (q.kind === "record") return !this.has(q.id);
    if (q.kind === "bell") return this.songReady;
    if (q.kind === "cut") return this.chain.left > 0 && this.activeTrack === q.id;
    if (q.kind === "choice") return this.has("song");
    if (q.kind === "whale") return this.has("freed") && !this.has("eye");
    if (q.kind === "exit") return this.chapter === 2 ? this.has("ground") : this.has("song");
    if (q.kind === "socket") return this.has("cell") && !this.has(q.id);
    if (q.kind === "cell") return this.equipped && !this.has(q.id);
    if (q.kind === "tuner")
      return (
        !this.has(q.id) &&
        (this.chapter === 0
          ? this.has("socket")
          : this.chapter === 2
            ? this.has("west") && this.has("east")
            : true)
      );
    return !this.has(q.id);
  }
  range(q: Prop) {
    switch (q.kind) {
      case "bell":
        return 18;
      case "hook":
        return 30;
      case "cut":
        return 19;
      case "whale":
        return 5;
      default:
        return 3.35;
    }
  }
  target(yaw = this.yaw, pitch = this.pitch, hooksOnly = false) {
    let best: Prop | undefined,
      score = Infinity;
    const eye = this.camera;
    for (const q of this.island.props) {
      if (!this.active(q) || (hooksOnly && q.kind !== "hook")) continue;
      const d = distance(q, eye);
      if (d > this.range(q) || (q.kind === "hook" && Math.hypot(q.x - eye.x, q.z - eye.z) < 3)) continue;
      const dot =
        (-(q.x - eye.x) * Math.sin(yaw) * Math.cos(pitch) +
          (q.y - eye.y) * Math.sin(pitch) -
          (q.z - eye.z) * Math.cos(pitch) * Math.cos(yaw)) /
        d;
      const a = Math.acos(clamp(dot, -1, 1));
      const tolerance =
        q.kind === "hook"
          ? 0.16
          : q.kind === "bell" || q.kind === "cut"
            ? Math.min(0.31, 0.054 + 0.92 / d)
            : 0.32 + 0.24 / d;
      if (a > tolerance) continue;
      if (this.chapter === 0 && this.bridge < 1 && q.z < -23) continue;
      const rank = a / tolerance + (q.kind === "hook" ? 0.3 : 0);
      if (rank < score) {
        score = rank;
        best = q;
      }
    }
    return best;
  }
  use(q = this.target()) {
    if (this.transit || this.riding || this.end >= 0 || this.decision || this.dial || this.cooldown > 0)
      return;
    if (!q) {
      if (this.equipped) {
        this.strike = null;
        this.event("shot");
        this.fire = 1;
        this.cooldown = 0.19;
      }
      return;
    }
    if (!this.active(q) || distance(q, this.camera) > this.range(q)) return;
    this.cooldown = 0.22;
    switch (q.kind) {
      case "hook": {
        const end = p(q.x, Math.round(q.y - 3.7), q.z);
        this.riding = {
          start: { ...this.pos },
          end,
          t: 0,
          duration: 0.58 + distance(end, this.pos) / 19,
        };
        this.chain.left = 0;
        this.velocity = p(0, 0, 0);
        this.grounded = false;
        this.event("line");
        break;
      }
      case "prism":
      case "tuner": {
        const target = q.kind === "prism" ? mirrorTarget(this.island, q).angle : q.value;
        this.dial = {
          prop: q,
          target,
          angle: q.kind === "prism" ? target + (q.id === "b" ? -1.85 : 2.45) : q.value === 32 ? 85 : 10,
          lock: 0,
        };
        this.velocity = p(0, 0, 0);
        this.event("gear");
        break;
      }
      case "bell":
        this.strike = q;
        this.fire = 1;
        this.event("bell", q.value);
        if (this.songNotes[this.song] === q.value) {
          this.song++;
          if (this.song === this.songNotes.length) this.complete("song");
        } else {
          this.song = Math.max(0, this.song - 1);
          this.songError = 0.65;
          this.notice("Listen for the " + notes[this.songNotes[this.song]].toLowerCase() + " bell", 1.5);
        }
        break;
      case "lever":
        this.chain = { side: q.id, next: 0, left: 14 };
        this.event("gear");
        this.notice("Shoot the three bright pins");
        break;
      case "cut":
        this.strike = q;
        this.event("break");
        this.fire = 1;
        if (++this.chain.next === 3) {
          this.complete(this.chain.side);
          this.chain.left = 0;
          if (this.has("l") && this.has("r")) this.complete("freed");
        }
        break;
      case "choice":
        this.decision = q;
        this.event("bell", q.value);
        break;
      case "exit":
        this.transit = travelTime;
        this.event("line");
        break;
      default:
        this.complete(q.id);
    }
  }
  choose() {
    if (!this.decision || (this.decision.value === 2 && this.records < 4)) return;
    this.end = this.decision.value;
    this.decision = undefined;
    this.endingTime = 0;
    this.event("success");
    this.checkpointHere();
  }
  nextChapter() {
    const remaining = this.chapter === 3 ? this.queue.slice() : [],
      s = this.snapshot();
    s.chapter++;
    s.flags = s.flags.filter((x) => /^r[0-3]$/.test(x));
    s.yaw = 0;
    s.checkpoint = buildIsland(s.chapter).origin;
    const { event, save } = this;
    Object.assign(this, new Voyage(s), {
      event,
      save,
      riding: undefined,
      dial: undefined,
      decision: undefined,
    });
    this.queue = remaining;
    this.say(intro[this.chapter]);
    this.checkpointHere();
  }
  recover() {
    this.pos = { ...this.checkpoint };
    this.yaw = this.face;
    this.pitch = 0;
    this.riding = undefined;
    this.velocity = p(0, 0, 0);
    this.grounded = true;
    this.grace = 3;
    this.hurt = 1;
    this.chain.left = 0;
    this.dial = undefined;
    this.event("fall");
    this.deaths++;
    this.notice("Safety line caught  ·  back at checkpoint");
  }
  get aligned() {
    const d = this.dial;
    return (
      d &&
      (d.prop.kind === "prism"
        ? Math.abs(wrap(d.angle - d.target)) < 0.132
        : Math.abs(d.angle - d.target) < 5)
    );
  }
  rotate(delta: number) {
    const d = this.dial;
    if (!d) return;
    if (d.prop.kind === "prism") d.angle = wrap(d.angle + delta * 0.035);
    else d.angle = clamp(d.angle + delta, 0, 100);
  }
  tick(dt: number, u: Control) {
    this.time += dt;
    if (this.end >= 0) {
      this.endingTime += dt;
      return;
    }
    this.seconds += dt;
    if (this.speechTime > 0 && (this.speechTime -= dt) <= 0) this.advanceLine();
    if (this.transit > 0) {
      if ((this.transit -= dt) <= 0) this.nextChapter();
      return;
    }
    this.resonance = Math.max(0, this.resonance - dt * 0.43);
    this.grace -= dt;
    this.saved -= dt;
    this.ttl -= dt;
    this.cooldown -= dt;
    this.songError -= dt;
    this.fire = Math.max(0, this.fire - 3.7 * dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.flash = Math.max(0, this.flash - dt * 2.8);
    if (this.has("tune")) this.bridge = Math.min(1, this.bridge + dt * 0.46);
    if (this.chain.left > 0 && (this.chain.left -= dt) <= 0)
      this.notice("Pins reset  ·  pull the lever again");
    if (this.stormOn) {
      this.storm += dt;
      if (this.storm >= 8) {
        this.storm -= 8;
        this.flash = 1;
        this.event("thunder");
        if (!this.sheltered && !this.riding && this.grace <= 0) {
          this.recover();
          return;
        }
      } else if (this.nextPulse < 2.5 && Math.floor(2 * this.storm) !== Math.floor(2 * (this.storm - dt)))
        this.event("warn");
    }
    if (this.dial) {
      this.rotate(u.turn * 43 * dt);
      this.dial.lock = this.aligned ? this.dial.lock + dt : 0;
      if (this.dial.lock > 0.64) {
        const { prop } = this.dial;
        this.dial = undefined;
        this.complete(prop.id);
        this.cooldown = 0;
      }
      return;
    }
    if (this.riding) {
      const r = this.riding;
      r.t = Math.min(1, r.t + dt / r.duration);
      const f = r.t * r.t * (3 - 2 * r.t);
      this.pos = p(
        lerp(r.start.x, r.end.x, f),
        lerp(r.start.y, r.end.y, f) + Math.sin(Math.PI * r.t) * 3.5,
        lerp(r.start.z, r.end.z, f),
      );
      if (r.t === 1) {
        this.pos = { ...r.end };
        this.riding = undefined;
        this.grounded = true;
        this.landing = 0.15;
        this.event("land");
        this.checkpointHere();
      }
      return;
    }
    this.move(dt, u);
  }
  move(dt: number, u: Control) {
    const pos = this.pos,
      v = this.velocity;
    const speed = (u.run ? 7.8 : 4.65) / Math.max(1, Math.hypot(u.right, u.forward));
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    const a = 1 - Math.exp(-dt * (this.grounded ? 15 : 5));
    v.x = lerp(v.x, (u.right * c - u.forward * s) * speed, a);
    v.z = lerp(v.z, (-u.forward * c - u.right * s) * speed, a);
    this.coyote = this.grounded ? 0.115 : this.coyote - dt;
    if (u.jump) this.hop = 0.13;
    if (this.hop > 0 && this.coyote > 0) {
      v.y = 6.3;
      this.coyote = 0;
      this.hop = 0;
      this.event("jump");
    }
    this.hop -= dt;
    v.y -= 17 * dt;
    pos.x += v.x * dt;
    pos.z += v.z * dt;
    for (const o of this.island.solids) {
      if (pos.y > o.y + o.h || pos.y + 1.6 < o.y) continue;
      const dx = pos.x - o.x,
        dz = pos.z - o.z,
        dist = Math.hypot(dx, dz);
      if (dist < o.r + 0.29 && dist > 0) {
        pos.x = o.x + (dx * (o.r + 0.29)) / dist;
        pos.z = o.z + (dz * (o.r + 0.29)) / dist;
      }
    }
    let ground = -1000;
    for (const d of this.island.decks) {
      if (d.kind === "bridge" && this.bridge < 1) continue;
      if (contains(d, pos.x, pos.z, 0.1) && pos.y >= d.y - 0.04) ground = Math.max(d.y, ground);
    }
    pos.y += v.y * dt;
    this.landing *= Math.exp(-dt * 9);
    const was = this.grounded;
    this.grounded = pos.y <= ground;
    if (this.grounded) {
      if (!was && v.y < -2) {
        this.landing = Math.min(0.2, -v.y * 0.017);
        this.event("land");
      }
      pos.y = ground;
      v.y = 0;
      const stride = Math.hypot(v.x, v.z) * dt;
      this.gait += stride * 2.05;
      this.step += stride;
      if (this.step > 1.53) {
        this.step -= 1.53;
        this.event("step", u.run ? 1 : 0);
      }
    }
    if (pos.y < -7) this.recover();
  }
}
