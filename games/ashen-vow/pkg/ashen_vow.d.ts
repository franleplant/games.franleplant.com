/* tslint:disable */
/* eslint-disable */

export type Strategy = "idle" | "auto" | "casual" | "spam" | "timed" | "trained" | "optimized" | "pair" | "patient" | "counters" | "signature" | "expert" | "hunter" | "mash" | "chain";

type Battle = ReturnType<typeof import("../sim.ts").battle>;
type Renderer = Awaited<ReturnType<typeof import("../scene.ts").scene>>;
type AppBridge = Pick<typeof import("../sim.ts"), "canCast" | "canTarget" | "foxWindow" | "bossNames" | "signatureNames" | "ruleNames" | "ruleDescriptions">
& Pick<typeof import("../prompts.ts"), "chainStopped" | "encounter" | "promptFor">
& { enable(on: boolean): void; checkpoint(capture: () => import("../sim.ts").Run | null | undefined): ReturnType<typeof import("../../../src/checkpoint.ts").checkpoint<import("../sim.ts").Run>> };


type KeeperCells = readonly [readonly [1136, 987, 146, 159, 82, 152],readonly [1724, 816, 113, 164, 60, 156],readonly [1483, 1307, 136, 148, 84, 143],readonly [613, 1459, 164, 146, 112, 138],readonly [1619, 1307, 181, 148, 124, 143],readonly [1670, 636, 134, 171, 56, 164],readonly [879, 1459, 173, 145, 116, 139],readonly [1214, 0, 125, 217, 53, 209],readonly [548, 987, 115, 161, 67, 141],readonly [507, 636, 131, 176, 92, 149],readonly [299, 1307, 120, 151, 48, 157],readonly [1524, 987, 134, 157, 50, 150],readonly [638, 636, 122, 175, 54, 197],readonly [0, 245, 116, 201, 43, 146],readonly [707, 1150, 98, 154, 53, 149],readonly [805, 1150, 101, 154, 53, 151],readonly [906, 1150, 104, 154, 53, 149],readonly [777, 1459, 102, 146, 63, 129],readonly [346, 1459, 110, 147, 70, 134],readonly [141, 1150, 94, 156, 38, 139],readonly [183, 1607, 116, 141, 78, 128],readonly [235, 1150, 103, 156, 54, 155],readonly [419, 1307, 100, 151, 63, 147],readonly [1052, 1459, 104, 145, 65, 126],readonly [338, 1150, 98, 156, 41, 154],readonly [1010, 1150, 112, 154, 50, 149],readonly [1156, 1459, 116, 145, 43, 164],readonly [1272, 1459, 100, 145, 55, 121],readonly [1282, 816, 170, 166, 79, 159],readonly [1576, 816, 148, 165, 60, 157],readonly [1658, 987, 165, 157, 82, 152],readonly [704, 1307, 202, 150, 115, 142],readonly [0, 1459, 215, 148, 130, 143],readonly [246, 987, 161, 162, 56, 155],readonly [1573, 1459, 207, 143, 123, 138],readonly [858, 0, 157, 219, 53, 211],readonly [1122, 1150, 137, 154, 65, 140],readonly [663, 987, 188, 161, 101, 148],readonly [1282, 987, 117, 159, 47, 165],readonly [883, 816, 134, 167, 51, 160],readonly [483, 446, 139, 187, 51, 203],readonly [1640, 0, 126, 203, 65, 145],readonly [135, 636, 146, 179, 83, 174],readonly [760, 636, 111, 175, 55, 173],readonly [1224, 636, 138, 174, 82, 169],readonly [871, 636, 152, 175, 97, 158],readonly [1505, 636, 165, 173, 113, 160],readonly [879, 446, 106, 184, 41, 167],readonly [612, 816, 150, 168, 107, 155],readonly [1524, 0, 116, 206, 46, 202],readonly [396, 636, 111, 177, 60, 156],readonly [0, 446, 137, 190, 83, 157],readonly [1105, 446, 110, 181, 43, 179],readonly [281, 636, 115, 179, 38, 174],readonly [0, 987, 125, 163, 43, 182],readonly [1679, 446, 129, 180, 66, 136],readonly [519, 1307, 185, 151, 92, 144],readonly [1362, 636, 143, 174, 60, 166],readonly [436, 1150, 171, 156, 94, 151],readonly [1062, 1607, 215, 136, 131, 128],readonly [424, 1607, 226, 137, 148, 132],readonly [234, 816, 153, 170, 56, 163],readonly [1277, 1607, 218, 135, 140, 130],readonly [402, 0, 151, 237, 53, 229],readonly [1487, 1150, 140, 153, 75, 128],readonly [1372, 1459, 201, 145, 119, 125],readonly [299, 1607, 125, 141, 51, 147],readonly [456, 1459, 157, 147, 68, 140],readonly [116, 245, 143, 201, 51, 223],readonly [253, 446, 94, 188, 40, 112],readonly [0, 1307, 133, 152, 94, 145],readonly [1259, 1150, 89, 154, 60, 146],readonly [906, 1307, 133, 150, 96, 145],readonly [1495, 1607, 170, 135, 123, 127],readonly [650, 1607, 190, 137, 133, 132],readonly [1215, 446, 130, 181, 56, 174],readonly [0, 1607, 183, 142, 126, 127],readonly [735, 0, 123, 227, 53, 219],readonly [1399, 987, 125, 159, 77, 128],readonly [0, 1150, 141, 157, 102, 121],readonly [1780, 1459, 108, 143, 57, 149],readonly [1039, 1307, 114, 150, 56, 143],readonly [985, 446, 120, 182, 54, 204],readonly [125, 987, 121, 163, 43, 98],readonly [1023, 636, 201, 175, 55, 168],readonly [207, 0, 195, 241, 65, 233],readonly [387, 816, 225, 169, 64, 164],readonly [553, 0, 182, 235, 63, 227],readonly [614, 245, 189, 194, 70, 190],readonly [851, 987, 172, 161, 51, 154],readonly [0, 0, 207, 245, 74, 241],readonly [1015, 0, 199, 219, 42, 210],readonly [0, 816, 234, 171, 67, 162],readonly [1339, 0, 185, 212, 63, 205],readonly [1345, 446, 224, 181, 44, 187],readonly [1073, 245, 193, 192, 45, 161],readonly [840, 1607, 222, 137, 35, 157],readonly [259, 245, 249, 200, 111, 177],readonly [1017, 816, 139, 167, 68, 160],readonly [1156, 816, 126, 167, 61, 159],readonly [407, 987, 141, 162, 72, 157],readonly [133, 1307, 166, 152, 102, 144],readonly [1627, 1150, 188, 153, 116, 148],readonly [1348, 1150, 139, 154, 56, 147],readonly [1153, 1307, 180, 150, 110, 145],readonly [1766, 0, 120, 203, 64, 194],readonly [762, 816, 121, 168, 56, 160],readonly [1333, 1307, 150, 149, 87, 142],readonly [607, 1150, 100, 156, 47, 162],readonly [1023, 987, 113, 160, 50, 153],readonly [1452, 816, 124, 166, 51, 188],readonly [1804, 636, 91, 164, 40, 120],readonly [1266, 245, 149, 191, 69, 194],readonly [1415, 245, 149, 191, 69, 196],readonly [1564, 245, 149, 191, 69, 194],readonly [1713, 245, 142, 191, 70, 182],readonly [939, 245, 134, 193, 82, 188],readonly [622, 446, 143, 187, 44, 178],readonly [347, 446, 136, 188, 93, 183],readonly [137, 446, 116, 190, 61, 197],readonly [508, 245, 106, 195, 70, 199],readonly [803, 245, 136, 194, 76, 183],readonly [765, 446, 114, 187, 57, 194],readonly [0, 636, 135, 180, 68, 183],readonly [215, 1459, 131, 148, 61, 177],readonly [1569, 446, 110, 181, 58, 164],];


export class Attempt {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Call once after each advance of the current trial.
     */
    step(): void;
    tip(): string;
    readonly hits: number;
    readonly id: number;
    readonly medal: number;
    readonly time: number;
    readonly victory: number;
}

export class Cue {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    get action(): string | undefined;
    set action(value: string | null | undefined);
    /**
     * The foe this answers, so its warning can wear the same colour.
     */
    get foe(): number | undefined;
    /**
     * The foe this answers, so its warning can wear the same colour.
     */
    set foe(value: number | null | undefined);
    message: string;
    get slot(): number | undefined;
    set slot(value: number | null | undefined);
    get wait(): boolean | undefined;
    set wait(value: boolean | null | undefined);
}

export class Drape {
    free(): void;
    [Symbol.dispose](): void;
    constructor(enemy: number, keeper: number, spec: Float64Array);
    rebind(enemy: number, keeper: number, spec: Float64Array): void;
    update(pose: MotionPose, channels: Float64Array, data: Float64Array, output: Float64Array, time: number, road_y: number, step: number): boolean;
}

export class Entrance {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    end: number;
    keeper: number;
    stage: number;
    victory: boolean;
}

export enum Follower {
    Streamer = 0,
    Ponytail = 1,
    Mane = 2,
    Hem = 3,
    Flame = 4,
}

export class GlbModel {
    free(): void;
    [Symbol.dispose](): void;
    controls(): any;
    images(): Array<any>;
    constructor(key: number, bytes: Uint8Array);
}

export class Herald {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    update(stage: number, tick: number, travel: number, keeper: number, at_rest: boolean, defeated: boolean): Entrance | undefined;
}

export class Mastery {
    free(): void;
    [Symbol.dispose](): void;
    earn(kills: number, stage: number, seed: number): number;
    learn(id: number): boolean;
    constructor(storage?: Storage | null);
    refund(id: number): boolean;
    stats(): Stats;
    sync(): void;
    talentMask(): number;
}

export class Model {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    controls(): Float64Array;
    cover(): Float32Array;
    dye(): Float32Array;
    fiber(): Float32Array;
    fittings(): Float64Array;
    fragment_shader(road: boolean): string;
    has_uv(): boolean;
    hierarchy(): Uint8Array;
    indices(): Uint32Array;
    is_spirit(): boolean;
    joints(): Uint8Array;
    lighting(enemy?: number | null): Float64Array;
    names(): string;
    normals(): Float32Array;
    positions(): Float32Array;
    radius(): number;
    surfaces(): Uint8Array;
    tip(): Float64Array;
    tip_parent(): number;
    tuft(): Float32Array;
    uv(): Float32Array;
    vertex_shader(): string;
    weights(): Uint8Array;
    wide_indices(): boolean;
}

export class ModelStage {
    free(): void;
    [Symbol.dispose](): void;
    available(): boolean;
    begin(w: number, h: number, x: number, floor: number, body: number, t: number, area: number, scroll: number): void;
    bladeSamples(id?: number | null): any;
    clear(): void;
    defeated(m: any, clock: number, locked: boolean): void;
    /**
     * Right edge and height of the keeper as last drawn, for the camera.
     */
    extent(): any;
    flush(overlay: any, flame: any): void;
    foe(motion: any): any;
    hero(frame: any, size?: number | null, menu?: boolean | null): any;
    install(model: GlbModel, images: ImageBitmap[]): void;
    /**
     * Four edges for every limb and weapon in the picture.
     */
    limbs(): Float64Array;
    constructor(c: CanvasRenderingContext2D, reduced: boolean, gl: WebGL2RenderingContext, layer: HTMLCanvasElement, aa: boolean);
    title(w: number, h: number, floor: number, size: number, foe: number, t: number): void;
    warm(): void;
}

export class MotionPose {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    applyStance(channels: Float64Array, data: Float64Array, time: number, tremor: number): void;
    channels(): Float64Array;
    diveWings(channels: Float64Array, data: Float64Array): void;
    fall(): Float64Array;
    roadGait(channels: Float64Array, data: Float64Array, phase: number): void;
    wolfGait(channels: Float64Array, data: Float64Array, phase: number, run: number, launch: number, fall: number, id: number, tremor: number): void;
    readonly vaultStart: number;
}

export class Record {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    medal: number;
    time: number;
}

export class Report {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    alive: boolean;
    bossDamage: number;
    bossHits: number;
    earlyHits: number;
    empty: number;
    fangHits: number;
    firstFox: number;
    first: number;
    formationCount: number;
    gates: number;
    kills: number;
    level: number;
    nineTails: number;
    peak: number;
    routs: number;
    seconds: number;
    surges: number;
    taps: number;
    torment: number;
    readonly foxes: Int32Array;
    readonly signatures: Int32Array;
    readonly stages: Stage[];
}

export class Scene {
    free(): void;
    [Symbol.dispose](): void;
    bossState(boss: any, tick: number): any;
    contactStop(_s: any): number;
    constructor(c: CanvasRenderingContext2D, models: any, preference: any, imprint: any, landscape: any, images: Array<any>, reduced: boolean);
    paint(s: any, fraction: number, _dt: number): void;
    renderer(skeletal: boolean, sprites: any): void;
    reply(foe: number, slot: number): void;
    reset(): void;
    resize(): void;
    /**
     * Whether the road under the runner is moving.
     */
    roadRuns(): boolean;
    title(t: number): void;
    update(s: any, previous: any): Array<any>;
}

export class Stage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    bossId: number;
    cleared: boolean;
    damage: number;
    hits: number;
    rule: number;
    secondRule: number;
    seconds: number;
    stage: number;
}

export class Stats {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    fraction(): number;
    pointLabel(): string;
    xpLabel(): string;
    goal: number;
    level: number;
    points: number;
    progress: number;
    xp: number;
    readonly ranks: Uint8Array;
}

export class Talent {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    art: string;
    button: string;
    disabled: boolean;
    effect: string;
    hint: string;
    name: string;
    state: string;
    title: string;
}

export class TrialRecords {
    free(): void;
    [Symbol.dispose](): void;
    get(id: number): Record | undefined;
    /**
     * Medal earned before counters needed timing. Kept on disk, shown apart.
     */
    legacy(id: number): Record | undefined;
    constructor(storage?: Storage | null);
    record(id: number, time: number, medal: number): Record | undefined;
}

/**
 * Returns the next selection. Activating a locked node focuses its parent.
 */
export function activateTalent(book: Mastery, id: number): number | undefined;

export function advance(skill: number): void;

export function anchorImpact(m: any, x: number, y: number, radius: number, blade: any, opposing: any): any;

export function ashHeight(kind: number, keeper: number | null | undefined, burn: number): number;

export function attempt(id: number): Attempt | undefined;

export function award(id: number, ticks: number, hits: number): number;

export function batBeat(time: number, id: number): number;

export function battleMist(c: CanvasRenderingContext2D): any;

export function battlefield(c: CanvasRenderingContext2D, reduced: boolean, dash_pass: any, bounce: any): any;

export function beginSculpt(min: Float32Array, max: Float32Array, resolution: Uint32Array): boolean;

export function bindArtVectors(vectors: any): void;

export function bindFollowers(kind: Follower, driver: number, next: number, train: Float64Array, vertices: Float64Array): Float64Array;

export function bindPosedRig(f: any): void;

export function bladeSnap(phase: number, start: number): number;

export function bladeStrike(k: number): boolean;

export function blinkPrint(c: CanvasRenderingContext2D): any;

export function bloodShock(c: CanvasRenderingContext2D, x: number, y: number, radius: number, strength: number): void;

export function bowDraw(): number;

export function breakSeal(c: CanvasRenderingContext2D, v: any, m: any, age: number, reduced: boolean): void;

export function buildHero(): Model;

export function buildKitsune(): Model;

export function cameraMove(t: number, travel: number, marks: Array<any>, casts: Array<any>, portrait: boolean, reduced: boolean): object;

export function canCast(skill: number): boolean;

export function canvasArt(c: CanvasRenderingContext2D, reduced: boolean): any;

export function castPrints(c: CanvasRenderingContext2D, reduced: boolean): any;

export function castShadow(c: CanvasRenderingContext2D, rig: any, floor: number, lift: number, cast: number, opacity: number, snow: boolean): void;

export function castTime(age: number, hit: number, duration: number): number;

export function chainStopped(chain: number): boolean;

export function challenge(keeper: number): void;

export function checkedTime(age: number, hit: number, resume: number, duration: number): number;

export function chime(win?: boolean | null): void;

export function choose(slot: number): boolean;

export function clamp(n: number): number;

export function clipArc(time: number, start: number, end: number, from: number, to: number, entry: number, exit: number): number;

export function combatAtmosphere(c: CanvasRenderingContext2D): any;

export function combatColors(): any;

export function contactType(m: any): any;

export function createEnemy(kind: number): Model;

export function createKeeper(id: number): Model;

export function createRig(): number | undefined;

export function cutFlightTime(age: number, heavy: boolean): number;

export function cutLink(age: number, windup: number): Float64Array;

export function cutPitch(combo: number, t: number): number;

export function cutTime(x: number, end: number): number;

export function dashClipPhase(t: number): number;

export function dashCounterTime(age: number, at: number, hold: number): number;

export function dashFootTravel(t: number, x: number): number;

export function dashPhase(t: number): Float64Array;

export function dashPose(cast: any, age: number, reduced: boolean): Float64Array;

export function debrisDelay(): number;

export function decisiveContact(m: any): boolean;

export function defeatStance(mark: any, base: MotionPose, channels: Float64Array, time: number, rising: boolean, reduced: boolean): MotionPose | undefined;

export function denied(): void;

export function duelDashOffset(_t: number, _x: number, _ratio: number): number;

export function dustBank(): any;

export function ease(n: number): number;

export function enable(on: boolean, ctx?: AudioContext | null, output?: GainNode | null): void;

export function encounterId(): number | undefined;

export function enemyPose(m: any): object;

export function extractSculpt(): number;

export function fallenKeeperCel(initial: number, age: number): number;

export function finisherTime(age: number, impact: number, heavy: boolean, hold: number): number;

export function fireWaveEdge(caster: number, remaining: number): number;

export function followThrough(phase: number, hit: number, end: number): Float64Array;

export function footPath(phase: number, distance: number, plant: number): Float64Array;

export function foxFlight(age: number, ratio: number, nine: boolean, reduced: boolean): Float64Array;

export function foxMagic(): Uint32Array;

export function foxPlumes(): Float64Array;

export function foxPose(age: number, u: number, charge: number, release: number, rise: number, reduced: boolean, slot: number): Float64Array;

export function framing(s: any, hero: number, right: number, floor: number, body: number): object;

export function freeRig(handle: number): void;

export function goldGoal(id: number): string | undefined;

export function groundLane(e: any): number;

export function guardCoil(progress: number): Float64Array;

export function heroCels(sheets: any): any;

export function heroStance(frame: any, time: number, menu: boolean, _has_sampler: boolean, vault: number): MotionPose;

export function hitPhase(age: number): Float64Array;

export function hitStop(age: number, hit: number, resume: number, duration: number): number;

export function imminentSwing(swing: number, dash: number, enemies: Float64Array): boolean;

export function impactAge(e: any, marks: Array<any>, t: number): number;

export function impactDuration(mark: any, dash_return: boolean): number;

export function impactFrame(m: any, age: number): boolean;

export function impactHue(m: any, element: any): number;

export function impactTrack(reduced: boolean): any;

export function impactTremor(age: number, hold: number): number;

export function impactVignette(c: CanvasRenderingContext2D, x: number, y: number, flash: any, power: any): void;

export function impactWeight(m: any): any;

export function inkBackdrop(c: CanvasRenderingContext2D, frame: any, _ratio: number): void;

export function inkContact(c: CanvasRenderingContext2D, frame: any, ratio: number): void;

export function keeperCel(e: any, time: number, fraction: number, incoming: number, wound: number, walk: boolean, reduced: boolean): number;

export function keeperCells(): KeeperCells;

export function keeperSprites(c: CanvasRenderingContext2D, atlas: any): any;

export function landmark(c: CanvasRenderingContext2D, bg: HTMLImageElement, area: number, w: number, h: number, scroll: number, t: number, art: any): void;

export function legAngles(x: number, drop: number, pitch: number): Float64Array;

export function lordCutAge(frame: any): number | undefined;

export function lordStance(time: number): MotionPose;

export function medalName(id: number): string | undefined;

export function mix(a: number, b: number, t: number): number;

export function monsterStance(frame: any): MotionPose;

export function moonRadius(age: number, _clock: number): number;

export function moveName(id: number): string | undefined;

export function neutralPose(): MotionPose;

export function overlays(c: CanvasRenderingContext2D, v: any, reduced: boolean): any;

export function paintedSprites(c: CanvasRenderingContext2D, images: any, skills: any): any;

export function parryPhase(age: number): Float64Array;

export function portrait(id: number): string;

export function project(p: any): any;

export function promptFor(): Cue;

export function reaction(key: string): string | undefined;

export function reactionTime(age: number, hold: number, end: number): number;

export function readyGuard(time: number, menu: boolean): Float64Array;

export function rearImpact(c: CanvasRenderingContext2D): any;

export function recoverPose(p: any, before: any, age: number): any;

export function recoveryPhase(age: number, phase: number): Float64Array;

export function releaseCurve(fraction: number, slope: number): number;

/**
 * Returns the byte offset of the sim.ts frame in the unified Wasm memory.
 */
export function resetBattle(seed: number, talent_mask: number): number;

export function rigBuffer(handle: number, id: number): number;

export function riposteTime(age: number, impact: number, hold: number): number;

export function roadDebris(c: CanvasRenderingContext2D): any;

export function roadShadow(c: CanvasRenderingContext2D): any;

export function roadStride(kind: number): number;

export function rootOf(id: number): number;

export function runXP(kills: number, stage: number): number;

export function sandalRoll(angle: number): Float64Array;

export function score(state: any, delays?: Float64Array | null): void;

export function seconds(ticks: number): string;

export function signatureImpact(mark: any): boolean;

export function signatureShade(c: CanvasRenderingContext2D, tint: any, strength: number): void;

/**
 * Optional observer receives a copy of each Int32Array frame in sim.ts layout.
 */
export function simulate(seed: number, policy: Strategy, seconds?: number | null, observe?: Function | null): Report;

export function skillPlates(c: CanvasRenderingContext2D, reduced: boolean): any;

export function snowStage(area: number): boolean;

export function soleHeight(human: boolean): number;

export function spectral(c: CanvasRenderingContext2D, v: any, reduced: boolean): any;

export function spellDuration(kind: number): number;

export function spellFlight(kind: number, left: number): number;

export function spellPose(kind: number, age: number): number;

export function spiritRig(scene: any, pitch: number, rise: number, reduced: boolean, model: any): any;

export function sprintFoot(cycle: number, stride: number, yaw: number): Float64Array;

export function stageLight(c: CanvasRenderingContext2D, reduced: boolean): any;

export function stagePitch(): number;

export function stageRise(): number;

export function startTrial(keeper: number): number | undefined;

export function start_app(sim: Battle, view: Renderer, count_play: Function, bridge: AppBridge): void;

export function steamDuration(): number;

export function stopPhase(age: number): Float64Array;

export function strategies(): string[];

export function sunSide(area: number): number;

export function swordPhase(age: number, fury: boolean, spin: boolean, counter: boolean): number;

export function talentDetails(book: Mastery, id: number, in_run: boolean): Talent | undefined;

export function terracePrint(kind: number, x: any, y: any, radius: any, seed: any, sky: any, lantern: any): any;

export function terrain(stone_art: any, bank: any, props: any): any;

export function tideCrest(c: CanvasRenderingContext2D, reduced: boolean): any;

export function tideReflection(c: CanvasRenderingContext2D): any;

export function tideTime(x: number, edge: number): number;

export function trialHint(id: number): string | undefined;

export function trialSelection(id: number, key: string): number | undefined;

export function trialTarget(id: number): number | undefined;

export function updateRigs(dt: number): void;

export function visibleBoss(boss: any, marks: Array<any>, t: number): object;

export function warningGain(e: any, fraction: number, primary: boolean): number;

export function warningPhase(e: any, fraction: number): any;

export function warningRim(c: CanvasRenderingContext2D, e: any, fraction: number): void;

export function waveFront(t: number, edge: number): number;

export function waveStep(e: any, fraction: number): number;

export function wolfStrideFor(id: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly sdf_begin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly sdf_extract: () => number;
    readonly smooth_normals_and_ao: () => void;
    readonly sdf_box: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly sdf_ellipsoid: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => number;
    readonly sdf_capsule: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly __wbg_attempt_free: (a: number, b: number) => void;
    readonly __wbg_cue_free: (a: number, b: number) => void;
    readonly __wbg_drape_free: (a: number, b: number) => void;
    readonly __wbg_entrance_free: (a: number, b: number) => void;
    readonly __wbg_get_attempt_hits: (a: number) => number;
    readonly __wbg_get_attempt_id: (a: number) => number;
    readonly __wbg_get_attempt_medal: (a: number) => number;
    readonly __wbg_get_attempt_time: (a: number) => number;
    readonly __wbg_get_attempt_victory: (a: number) => number;
    readonly __wbg_get_cue_action: (a: number, b: number) => void;
    readonly __wbg_get_cue_foe: (a: number) => number;
    readonly __wbg_get_cue_message: (a: number, b: number) => void;
    readonly __wbg_get_cue_slot: (a: number) => number;
    readonly __wbg_get_cue_wait: (a: number) => number;
    readonly __wbg_get_entrance_keeper: (a: number) => number;
    readonly __wbg_get_entrance_stage: (a: number) => number;
    readonly __wbg_get_entrance_victory: (a: number) => number;
    readonly __wbg_get_record_medal: (a: number) => number;
    readonly __wbg_get_record_time: (a: number) => number;
    readonly __wbg_get_report_alive: (a: number) => number;
    readonly __wbg_get_report_bossDamage: (a: number) => number;
    readonly __wbg_get_report_bossHits: (a: number) => number;
    readonly __wbg_get_report_earlyHits: (a: number) => number;
    readonly __wbg_get_report_empty: (a: number) => number;
    readonly __wbg_get_report_fangHits: (a: number) => number;
    readonly __wbg_get_report_first: (a: number) => number;
    readonly __wbg_get_report_firstFox: (a: number) => number;
    readonly __wbg_get_report_formationCount: (a: number) => number;
    readonly __wbg_get_report_gates: (a: number) => number;
    readonly __wbg_get_report_kills: (a: number) => number;
    readonly __wbg_get_report_level: (a: number) => number;
    readonly __wbg_get_report_nineTails: (a: number) => number;
    readonly __wbg_get_report_peak: (a: number) => number;
    readonly __wbg_get_report_routs: (a: number) => number;
    readonly __wbg_get_report_seconds: (a: number) => number;
    readonly __wbg_get_report_surges: (a: number) => number;
    readonly __wbg_get_report_taps: (a: number) => number;
    readonly __wbg_get_report_torment: (a: number) => number;
    readonly __wbg_get_stage_cleared: (a: number) => number;
    readonly __wbg_get_stage_seconds: (a: number) => number;
    readonly __wbg_get_stats_level: (a: number) => number;
    readonly __wbg_get_stats_points: (a: number) => number;
    readonly __wbg_get_stats_progress: (a: number) => number;
    readonly __wbg_get_talent_art: (a: number, b: number) => void;
    readonly __wbg_get_talent_button: (a: number, b: number) => void;
    readonly __wbg_get_talent_disabled: (a: number) => number;
    readonly __wbg_get_talent_effect: (a: number, b: number) => void;
    readonly __wbg_get_talent_hint: (a: number, b: number) => void;
    readonly __wbg_get_talent_name: (a: number, b: number) => void;
    readonly __wbg_get_talent_state: (a: number, b: number) => void;
    readonly __wbg_get_talent_title: (a: number, b: number) => void;
    readonly __wbg_glbmodel_free: (a: number, b: number) => void;
    readonly __wbg_mastery_free: (a: number, b: number) => void;
    readonly __wbg_model_free: (a: number, b: number) => void;
    readonly __wbg_modelstage_free: (a: number, b: number) => void;
    readonly __wbg_motionpose_free: (a: number, b: number) => void;
    readonly __wbg_record_free: (a: number, b: number) => void;
    readonly __wbg_report_free: (a: number, b: number) => void;
    readonly __wbg_scene_free: (a: number, b: number) => void;
    readonly __wbg_set_cue_action: (a: number, b: number, c: number) => void;
    readonly __wbg_set_cue_foe: (a: number, b: number) => void;
    readonly __wbg_set_cue_message: (a: number, b: number, c: number) => void;
    readonly __wbg_set_cue_slot: (a: number, b: number) => void;
    readonly __wbg_set_cue_wait: (a: number, b: number) => void;
    readonly __wbg_set_entrance_end: (a: number, b: number) => void;
    readonly __wbg_set_entrance_keeper: (a: number, b: number) => void;
    readonly __wbg_set_entrance_stage: (a: number, b: number) => void;
    readonly __wbg_set_entrance_victory: (a: number, b: number) => void;
    readonly __wbg_set_record_medal: (a: number, b: number) => void;
    readonly __wbg_set_record_time: (a: number, b: number) => void;
    readonly __wbg_set_report_alive: (a: number, b: number) => void;
    readonly __wbg_set_report_bossDamage: (a: number, b: number) => void;
    readonly __wbg_set_report_bossHits: (a: number, b: number) => void;
    readonly __wbg_set_report_earlyHits: (a: number, b: number) => void;
    readonly __wbg_set_report_empty: (a: number, b: number) => void;
    readonly __wbg_set_report_fangHits: (a: number, b: number) => void;
    readonly __wbg_set_report_first: (a: number, b: number) => void;
    readonly __wbg_set_report_firstFox: (a: number, b: number) => void;
    readonly __wbg_set_report_formationCount: (a: number, b: number) => void;
    readonly __wbg_set_report_gates: (a: number, b: number) => void;
    readonly __wbg_set_report_kills: (a: number, b: number) => void;
    readonly __wbg_set_report_level: (a: number, b: number) => void;
    readonly __wbg_set_report_nineTails: (a: number, b: number) => void;
    readonly __wbg_set_report_peak: (a: number, b: number) => void;
    readonly __wbg_set_report_routs: (a: number, b: number) => void;
    readonly __wbg_set_report_seconds: (a: number, b: number) => void;
    readonly __wbg_set_report_surges: (a: number, b: number) => void;
    readonly __wbg_set_report_taps: (a: number, b: number) => void;
    readonly __wbg_set_report_torment: (a: number, b: number) => void;
    readonly __wbg_set_stage_cleared: (a: number, b: number) => void;
    readonly __wbg_set_stage_damage: (a: number, b: number) => void;
    readonly __wbg_set_stage_hits: (a: number, b: number) => void;
    readonly __wbg_set_stage_secondRule: (a: number, b: number) => void;
    readonly __wbg_set_stage_seconds: (a: number, b: number) => void;
    readonly __wbg_set_stats_level: (a: number, b: number) => void;
    readonly __wbg_set_stats_points: (a: number, b: number) => void;
    readonly __wbg_set_stats_progress: (a: number, b: number) => void;
    readonly __wbg_set_talent_art: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_button: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_disabled: (a: number, b: number) => void;
    readonly __wbg_set_talent_effect: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_hint: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_name: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_state: (a: number, b: number, c: number) => void;
    readonly __wbg_set_talent_title: (a: number, b: number, c: number) => void;
    readonly __wbg_stage_free: (a: number, b: number) => void;
    readonly __wbg_stats_free: (a: number, b: number) => void;
    readonly __wbg_talent_free: (a: number, b: number) => void;
    readonly __wbg_trialrecords_free: (a: number, b: number) => void;
    readonly activateTalent: (a: number, b: number) => number;
    readonly add_blade: (a: number, b: number) => number;
    readonly add_loft: (a: number, b: number, c: number) => number;
    readonly add_ribbon: (a: number, b: number, c: number) => number;
    readonly add_shell: (a: number, b: number, c: number) => number;
    readonly anchorImpact: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly ashHeight: (a: number, b: number, c: number, d: number) => number;
    readonly attempt: (a: number) => number;
    readonly attempt_step: (a: number) => void;
    readonly attempt_tip: (a: number, b: number) => void;
    readonly award: (a: number, b: number, c: number) => number;
    readonly batBeat: (a: number, b: number) => number;
    readonly battleMist: (a: number) => number;
    readonly battlefield: (a: number, b: number, c: number, d: number) => number;
    readonly beginSculpt: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly begin_mesh: () => void;
    readonly bindArtVectors: (a: number) => void;
    readonly bindFollowers: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly bindPosedRig: (a: number) => void;
    readonly bind_pose: () => number;
    readonly bladeSnap: (a: number, b: number) => number;
    readonly bladeStrike: (a: number) => number;
    readonly blinkPrint: (a: number) => number;
    readonly bloodShock: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly bowDraw: () => number;
    readonly breakSeal: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly buildHero: () => number;
    readonly buildKitsune: () => number;
    readonly cameraMove: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly canCast: (a: number) => number;
    readonly canvasArt: (a: number, b: number) => number;
    readonly castPrints: (a: number, b: number) => number;
    readonly castShadow: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly castTime: (a: number, b: number, c: number) => number;
    readonly chainStopped: (a: number) => number;
    readonly challenge: (a: number) => void;
    readonly checkedTime: (a: number, b: number, c: number, d: number) => number;
    readonly chime: (a: number) => void;
    readonly choose: (a: number) => number;
    readonly clipArc: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly combatAtmosphere: (a: number) => number;
    readonly contactType: (a: number) => number;
    readonly createEnemy: (a: number) => number;
    readonly createKeeper: (a: number) => number;
    readonly createRig: () => number;
    readonly cutFlightTime: (a: number, b: number) => number;
    readonly cutLink: (a: number, b: number, c: number) => void;
    readonly cutTime: (a: number, b: number) => number;
    readonly dashClipPhase: (a: number) => number;
    readonly dashCounterTime: (a: number, b: number, c: number) => number;
    readonly dashFootTravel: (a: number, b: number) => number;
    readonly dashPhase: (a: number, b: number) => void;
    readonly dashPose: (a: number, b: number, c: number, d: number) => void;
    readonly debrisDelay: () => number;
    readonly decisiveContact: (a: number) => number;
    readonly defeatStance: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly drape_new: (a: number, b: number, c: number, d: number) => number;
    readonly drape_rebind: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly drape_update: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => number;
    readonly duelDashOffset: (a: number, b: number, c: number) => number;
    readonly dustBank: () => number;
    readonly enable: (a: number, b: number, c: number, d: number) => void;
    readonly encounterId: () => number;
    readonly enemyPose: (a: number) => number;
    readonly fallenKeeperCel: (a: number, b: number) => number;
    readonly finish_mesh: () => number;
    readonly finisherTime: (a: number, b: number, c: number, d: number) => number;
    readonly followThrough: (a: number, b: number, c: number, d: number) => void;
    readonly footPath: (a: number, b: number, c: number, d: number) => void;
    readonly foxFlight: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly foxMagic: (a: number) => void;
    readonly foxPlumes: (a: number) => void;
    readonly foxPose: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly framing: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly glbmodel_controls: (a: number) => number;
    readonly glbmodel_images: (a: number) => number;
    readonly glbmodel_new: (a: number, b: number, c: number, d: number) => void;
    readonly goldGoal: (a: number, b: number) => void;
    readonly grant: (a: number) => void;
    readonly groundLane: (a: number) => number;
    readonly guardCoil: (a: number, b: number) => void;
    readonly herald_new: () => number;
    readonly herald_update: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly heroCels: (a: number) => number;
    readonly heroStance: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly hitPhase: (a: number, b: number) => void;
    readonly hitStop: (a: number, b: number, c: number, d: number) => number;
    readonly imminentSwing: (a: number, b: number, c: number, d: number) => number;
    readonly impactAge: (a: number, b: number, c: number) => number;
    readonly impactDuration: (a: number, b: number) => number;
    readonly impactFrame: (a: number, b: number) => number;
    readonly impactHue: (a: number, b: number) => number;
    readonly impactTrack: (a: number) => number;
    readonly impactTremor: (a: number, b: number) => number;
    readonly impactVignette: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly impactWeight: (a: number) => number;
    readonly index_count: () => number;
    readonly inkBackdrop: (a: number, b: number, c: number) => void;
    readonly inkContact: (a: number, b: number, c: number) => void;
    readonly keeperCel: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly keeperCells: () => number;
    readonly keeperSprites: (a: number, b: number) => number;
    readonly landmark: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly legAngles: (a: number, b: number, c: number, d: number) => void;
    readonly limb_buffer: () => number;
    readonly lordCutAge: (a: number, b: number) => void;
    readonly lordStance: (a: number) => number;
    readonly mastery_earn: (a: number, b: number, c: number, d: number) => number;
    readonly mastery_learn: (a: number, b: number) => number;
    readonly mastery_new: (a: number) => number;
    readonly mastery_refund: (a: number, b: number) => number;
    readonly mastery_stats: (a: number) => number;
    readonly mastery_sync: (a: number) => void;
    readonly mastery_talentMask: (a: number) => number;
    readonly medalName: (a: number, b: number) => void;
    readonly mesh_buffer: (a: number) => number;
    readonly mix: (a: number, b: number, c: number) => number;
    readonly model_controls: (a: number, b: number) => void;
    readonly model_cover: (a: number, b: number) => void;
    readonly model_dye: (a: number, b: number) => void;
    readonly model_fiber: (a: number, b: number) => void;
    readonly model_fittings: (a: number, b: number) => void;
    readonly model_fragment_shader: (a: number, b: number, c: number) => void;
    readonly model_has_uv: (a: number) => number;
    readonly model_hierarchy: (a: number, b: number) => void;
    readonly model_indices: (a: number, b: number) => void;
    readonly model_is_spirit: (a: number) => number;
    readonly model_joints: (a: number, b: number) => void;
    readonly model_lighting: (a: number, b: number, c: number) => void;
    readonly model_names: (a: number, b: number) => void;
    readonly model_normals: (a: number, b: number) => void;
    readonly model_positions: (a: number, b: number) => void;
    readonly model_radius: (a: number) => number;
    readonly model_surfaces: (a: number, b: number) => void;
    readonly model_tip: (a: number, b: number) => void;
    readonly model_tip_parent: (a: number) => number;
    readonly model_tuft: (a: number, b: number) => void;
    readonly model_uv: (a: number, b: number) => void;
    readonly model_vertex_shader: (a: number, b: number) => void;
    readonly model_weights: (a: number, b: number) => void;
    readonly model_wide_indices: (a: number) => number;
    readonly modelstage_available: (a: number) => number;
    readonly modelstage_begin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly modelstage_bladeSamples: (a: number, b: number) => number;
    readonly modelstage_clear: (a: number) => void;
    readonly modelstage_defeated: (a: number, b: number, c: number, d: number) => void;
    readonly modelstage_extent: (a: number) => number;
    readonly modelstage_flush: (a: number, b: number, c: number) => void;
    readonly modelstage_foe: (a: number, b: number) => number;
    readonly modelstage_hero: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly modelstage_install: (a: number, b: number, c: number, d: number) => void;
    readonly modelstage_limbs: (a: number, b: number) => void;
    readonly modelstage_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly modelstage_title: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly modelstage_warm: (a: number) => void;
    readonly monsterStance: (a: number) => number;
    readonly moonRadius: (a: number, b: number) => number;
    readonly motionpose_applyStance: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly motionpose_channels: (a: number, b: number) => void;
    readonly motionpose_diveWings: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly motionpose_fall: (a: number, b: number) => void;
    readonly motionpose_roadGait: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly motionpose_vaultStart: (a: number) => number;
    readonly motionpose_wolfGait: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly moveName: (a: number, b: number) => void;
    readonly neutralPose: () => number;
    readonly overlays: (a: number, b: number, c: number) => number;
    readonly paintedSprites: (a: number, b: number, c: number) => number;
    readonly parryPhase: (a: number, b: number) => void;
    readonly portrait: (a: number, b: number) => void;
    readonly project: (a: number) => number;
    readonly promptFor: () => number;
    readonly reaction: (a: number, b: number, c: number) => void;
    readonly reactionTime: (a: number, b: number, c: number) => number;
    readonly readyGuard: (a: number, b: number, c: number) => void;
    readonly rearImpact: (a: number) => number;
    readonly recoverPose: (a: number, b: number, c: number) => number;
    readonly recoveryPhase: (a: number, b: number, c: number) => void;
    readonly releaseCurve: (a: number, b: number) => number;
    readonly report_foxes: (a: number, b: number) => void;
    readonly report_signatures: (a: number, b: number) => void;
    readonly report_stages: (a: number, b: number) => void;
    readonly reset: (a: number, b: number) => number;
    readonly resetBattle: (a: number, b: number) => number;
    readonly rigBuffer: (a: number, b: number) => number;
    readonly rig_alloc: () => number;
    readonly rig_reset: (a: number) => void;
    readonly rig_skin: (a: number) => number;
    readonly riposteTime: (a: number, b: number, c: number) => number;
    readonly roadDebris: (a: number) => number;
    readonly roadShadow: (a: number) => number;
    readonly roadStride: (a: number) => number;
    readonly rootOf: (a: number) => number;
    readonly runXP: (a: number, b: number) => number;
    readonly sandalRoll: (a: number, b: number) => void;
    readonly scene_bossState: (a: number, b: number, c: number) => number;
    readonly scene_contactStop: (a: number, b: number) => number;
    readonly scene_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly scene_paint: (a: number, b: number, c: number, d: number) => void;
    readonly scene_renderer: (a: number, b: number, c: number) => void;
    readonly scene_reply: (a: number, b: number, c: number) => void;
    readonly scene_reset: (a: number) => void;
    readonly scene_resize: (a: number) => void;
    readonly scene_roadRuns: (a: number) => number;
    readonly scene_title: (a: number, b: number) => void;
    readonly scene_update: (a: number, b: number, c: number) => number;
    readonly score: (a: number, b: number, c: number) => void;
    readonly seconds: (a: number, b: number) => void;
    readonly signatureImpact: (a: number) => number;
    readonly signatureShade: (a: number, b: number, c: number) => void;
    readonly simulate: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly skillPlates: (a: number, b: number) => number;
    readonly snowStage: (a: number) => number;
    readonly soleHeight: (a: number) => number;
    readonly solve_ik: (a: number, b: number) => void;
    readonly spectral: (a: number, b: number, c: number) => number;
    readonly spellDuration: (a: number) => number;
    readonly spellFlight: (a: number, b: number) => number;
    readonly spiritRig: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly sprintFoot: (a: number, b: number, c: number, d: number) => void;
    readonly stageLight: (a: number, b: number) => number;
    readonly startTrial: (a: number) => number;
    readonly start_app: (a: number, b: number, c: number, d: number) => void;
    readonly stats_fraction: (a: number) => number;
    readonly stats_pointLabel: (a: number, b: number) => void;
    readonly stats_ranks: (a: number, b: number) => void;
    readonly stats_xpLabel: (a: number, b: number) => void;
    readonly steamDuration: () => number;
    readonly step: (a: number) => void;
    readonly stopPhase: (a: number, b: number) => void;
    readonly strategies: (a: number) => void;
    readonly sunSide: (a: number) => number;
    readonly swordPhase: (a: number, b: number, c: number, d: number) => number;
    readonly talentDetails: (a: number, b: number, c: number) => number;
    readonly terracePrint: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly terrain: (a: number, b: number, c: number) => number;
    readonly tideCrest: (a: number, b: number) => number;
    readonly tideReflection: (a: number) => number;
    readonly tideTime: (a: number, b: number) => number;
    readonly trial: (a: number) => number;
    readonly trialHint: (a: number, b: number) => void;
    readonly trialSelection: (a: number, b: number, c: number) => number;
    readonly trialTarget: (a: number) => number;
    readonly trialrecords_get: (a: number, b: number) => number;
    readonly trialrecords_legacy: (a: number, b: number) => number;
    readonly trialrecords_new: (a: number) => number;
    readonly trialrecords_record: (a: number, b: number, c: number, d: number) => number;
    readonly visibleBoss: (a: number, b: number, c: number) => number;
    readonly warningGain: (a: number, b: number, c: number) => number;
    readonly warningPhase: (a: number, b: number) => number;
    readonly warningRim: (a: number, b: number, c: number) => void;
    readonly waveFront: (a: number, b: number) => number;
    readonly waveStep: (a: number, b: number) => number;
    readonly wolfStrideFor: (a: number) => number;
    readonly cutPitch: (a: number, b: number) => number;
    readonly __wbg_get_entrance_end: (a: number) => number;
    readonly __wbg_get_stage_bossId: (a: number) => number;
    readonly __wbg_get_stage_damage: (a: number) => number;
    readonly __wbg_get_stage_hits: (a: number) => number;
    readonly __wbg_get_stage_rule: (a: number) => number;
    readonly __wbg_get_stage_secondRule: (a: number) => number;
    readonly __wbg_get_stage_stage: (a: number) => number;
    readonly __wbg_get_stats_goal: (a: number) => number;
    readonly __wbg_get_stats_xp: (a: number) => number;
    readonly __wbg_set_stage_bossId: (a: number, b: number) => void;
    readonly __wbg_set_stage_rule: (a: number, b: number) => void;
    readonly __wbg_set_stage_stage: (a: number, b: number) => void;
    readonly __wbg_set_stats_goal: (a: number, b: number) => void;
    readonly __wbg_set_stats_xp: (a: number, b: number) => void;
    readonly advance: (a: number) => void;
    readonly clamp: (a: number) => number;
    readonly denied: () => void;
    readonly freeRig: (a: number) => void;
    readonly rig_free: (a: number) => void;
    readonly rig_buffer: (a: number, b: number) => number;
    readonly rig_update_batch: (a: number) => void;
    readonly updateRigs: (a: number) => void;
    readonly __wbg_herald_free: (a: number, b: number) => void;
    readonly ease: (a: number) => number;
    readonly combatColors: () => number;
    readonly fireWaveEdge: (a: number, b: number) => number;
    readonly spellPose: (a: number, b: number) => number;
    readonly extractSculpt: () => number;
    readonly stagePitch: () => number;
    readonly stageRise: () => number;
    readonly __wasm_bindgen_func_elem_442: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly __wasm_bindgen_func_elem_418: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly __wasm_bindgen_func_elem_452: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly __wasm_bindgen_func_elem_466: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly __wasm_bindgen_func_elem_432: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly __wasm_bindgen_func_elem_424: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly __wasm_bindgen_func_elem_458: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_483: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly __wasm_bindgen_func_elem_487: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly __wasm_bindgen_func_elem_438: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly __wasm_bindgen_func_elem_420: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_460: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wasm_bindgen_func_elem_475: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_440: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly __wasm_bindgen_func_elem_430: (a: number, b: number, c: number, d: number) => void;
    readonly __wasm_bindgen_func_elem_426: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wasm_bindgen_func_elem_428: (a: number, b: number, c: number) => number;
    readonly __wasm_bindgen_func_elem_471: (a: number, b: number, c: number) => void;
    readonly __wasm_bindgen_func_elem_473: (a: number, b: number, c: number) => void;
    readonly __wasm_bindgen_func_elem_477: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly __wasm_bindgen_func_elem_481: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_479: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wasm_bindgen_func_elem_456: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly __wasm_bindgen_func_elem_444: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly __wasm_bindgen_func_elem_490: (a: number, b: number, c: number, d: number) => void;
    readonly __wasm_bindgen_func_elem_448: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly __wasm_bindgen_func_elem_422: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly __wasm_bindgen_func_elem_468: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_492: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wasm_bindgen_func_elem_436: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wasm_bindgen_func_elem_485: (a: number, b: number, c: number, d: number) => number;
    readonly __wasm_bindgen_func_elem_462: (a: number, b: number, c: number, d: number) => void;
    readonly __wasm_bindgen_func_elem_464: (a: number, b: number, c: number, d: number) => void;
    readonly __wasm_bindgen_func_elem_462_14: (a: number, b: number, c: number, d: number) => void;
    readonly __wasm_bindgen_func_elem_446: (a: number, b: number, c: number) => void;
    readonly __wasm_bindgen_func_elem_446_35: (a: number, b: number, c: number) => void;
    readonly __wasm_bindgen_func_elem_434: (a: number, b: number) => number;
    readonly __wasm_bindgen_func_elem_450: (a: number, b: number) => void;
    readonly __wasm_bindgen_func_elem_454: (a: number, b: number) => void;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number) => void;
    readonly __wbindgen_export4: (a: number, b: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export5: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
