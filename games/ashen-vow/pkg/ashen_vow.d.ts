/* tslint:disable */
/* eslint-disable */

export type Strategy = "idle" | "auto" | "casual" | "spam" | "timed" | "trained" | "optimized" | "pair" | "patient" | "counters" | "signature" | "expert" | "hunter" | "mash" | "chain";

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
    message: string;
    get slot(): number | undefined;
    set slot(value: number | null | undefined);
    get wait(): boolean | undefined;
    set wait(value: boolean | null | undefined);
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
    constructor(storage?: Storage | null);
    record(id: number, time: number, medal: number): Record | undefined;
}

/**
 * Returns the next selection. Activating a locked node focuses its parent.
 */
export function activateTalent(book: Mastery, id: number): number | undefined;

export function advance(skill: number): void;

export function attempt(id: number): Attempt | undefined;

export function award(id: number, ticks: number, hits: number): number;

export function beginSculpt(min: Float32Array, max: Float32Array, resolution: Uint32Array): boolean;

export function cameraMove(t: number, travel: number, marks: Array<any>, casts: Array<any>, portrait: boolean, reduced: boolean): object;

export function canCast(skill: number): boolean;

export function chainStopped(chain: number): boolean;

export function challenge(keeper: number): void;

export function chime(win?: boolean | null): void;

export function choose(slot: number): boolean;

export function createRig(): number | undefined;

export function denied(): void;

export function enable(on: boolean, ctx?: AudioContext | null, output?: GainNode | null): void;

export function encounterId(): number | undefined;

export function enemyPose(m: any): object;

export function extractSculpt(): number;

export function framing(s: any, hero: number, right: number, floor: number, body: number): object;

export function freeRig(handle: number): void;

export function goldGoal(id: number): string | undefined;

export function groundLane(e: any): number;

export function impactAge(e: any, marks: Array<any>, t: number): number;

export function medalName(id: number): string | undefined;

export function moveName(id: number): string | undefined;

export function portrait(id: number): string;

export function promptFor(): Cue;

export function reaction(key: string): string | undefined;

export function recoverPose(p: any, before: any, age: number): any;

/**
 * Returns the byte offset of the sim.ts frame in the unified Wasm memory.
 */
export function resetBattle(seed: number, talent_mask: number): number;

export function rigBuffer(handle: number, id: number): number;

export function rootOf(id: number): number;

export function runXP(kills: number, stage: number): number;

export function score(state: any, delays?: Float64Array | null): void;

export function seconds(ticks: number): string;

/**
 * Optional observer receives a copy of each Int32Array frame in sim.ts layout.
 */
export function simulate(seed: number, policy: Strategy, seconds?: number | null, observe?: Function | null): Report;

export function startTrial(keeper: number): number | undefined;

export function strategies(): string[];

export function talentDetails(book: Mastery, id: number, in_run: boolean): Talent | undefined;

export function trialHint(id: number): string | undefined;

export function trialSelection(id: number, key: string): number | undefined;

export function trialTarget(id: number): number | undefined;

export function updateRigs(dt: number): void;

export function visibleBoss(boss: any, marks: Array<any>, t: number): object;

export function waveStep(e: any, fraction: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly sdf_begin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly sdf_extract: () => number;
    readonly __wbg_attempt_free: (a: number, b: number) => void;
    readonly __wbg_cue_free: (a: number, b: number) => void;
    readonly __wbg_entrance_free: (a: number, b: number) => void;
    readonly __wbg_get_attempt_hits: (a: number) => number;
    readonly __wbg_get_attempt_id: (a: number) => number;
    readonly __wbg_get_attempt_medal: (a: number) => number;
    readonly __wbg_get_attempt_time: (a: number) => number;
    readonly __wbg_get_attempt_victory: (a: number) => number;
    readonly __wbg_get_cue_action: (a: number, b: number) => void;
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
    readonly __wbg_mastery_free: (a: number, b: number) => void;
    readonly __wbg_record_free: (a: number, b: number) => void;
    readonly __wbg_report_free: (a: number, b: number) => void;
    readonly __wbg_set_cue_action: (a: number, b: number, c: number) => void;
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
    readonly attempt: (a: number) => number;
    readonly attempt_step: (a: number) => void;
    readonly attempt_tip: (a: number, b: number) => void;
    readonly award: (a: number, b: number, c: number) => number;
    readonly beginSculpt: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly begin_mesh: () => void;
    readonly bind_pose: () => number;
    readonly cameraMove: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly canCast: (a: number) => number;
    readonly chainStopped: (a: number) => number;
    readonly challenge: (a: number) => void;
    readonly chime: (a: number) => void;
    readonly choose: (a: number) => number;
    readonly createRig: () => number;
    readonly enable: (a: number, b: number, c: number, d: number) => void;
    readonly encounterId: () => number;
    readonly enemyPose: (a: number) => number;
    readonly finish_mesh: () => number;
    readonly smooth_normals_and_ao: () => void;
    readonly framing: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly goldGoal: (a: number, b: number) => void;
    readonly grant: (a: number) => void;
    readonly groundLane: (a: number) => number;
    readonly herald_new: () => number;
    readonly herald_update: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly impactAge: (a: number, b: number, c: number) => number;
    readonly index_count: () => number;
    readonly limb_buffer: () => number;
    readonly mastery_earn: (a: number, b: number, c: number, d: number) => number;
    readonly mastery_learn: (a: number, b: number) => number;
    readonly mastery_new: (a: number) => number;
    readonly mastery_refund: (a: number, b: number) => number;
    readonly mastery_stats: (a: number) => number;
    readonly mastery_sync: (a: number) => void;
    readonly mastery_talentMask: (a: number) => number;
    readonly medalName: (a: number, b: number) => void;
    readonly mesh_buffer: (a: number) => number;
    readonly moveName: (a: number, b: number) => void;
    readonly portrait: (a: number, b: number) => void;
    readonly promptFor: () => number;
    readonly reaction: (a: number, b: number, c: number) => void;
    readonly recoverPose: (a: number, b: number, c: number) => number;
    readonly report_foxes: (a: number, b: number) => void;
    readonly report_signatures: (a: number, b: number) => void;
    readonly report_stages: (a: number, b: number) => void;
    readonly reset: (a: number, b: number) => number;
    readonly resetBattle: (a: number, b: number) => number;
    readonly rigBuffer: (a: number, b: number) => number;
    readonly rig_alloc: () => number;
    readonly rig_reset: (a: number) => void;
    readonly rig_skin: (a: number) => number;
    readonly rootOf: (a: number) => number;
    readonly runXP: (a: number, b: number) => number;
    readonly score: (a: number, b: number, c: number) => void;
    readonly sdf_box: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly sdf_capsule: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly sdf_ellipsoid: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => number;
    readonly seconds: (a: number, b: number) => void;
    readonly simulate: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly solve_ik: (a: number, b: number) => void;
    readonly startTrial: (a: number) => number;
    readonly stats_fraction: (a: number) => number;
    readonly stats_pointLabel: (a: number, b: number) => void;
    readonly stats_ranks: (a: number, b: number) => void;
    readonly stats_xpLabel: (a: number, b: number) => void;
    readonly step: (a: number) => void;
    readonly strategies: (a: number) => void;
    readonly talentDetails: (a: number, b: number, c: number) => number;
    readonly trial: (a: number) => number;
    readonly trialHint: (a: number, b: number) => void;
    readonly trialSelection: (a: number, b: number, c: number) => number;
    readonly trialTarget: (a: number) => number;
    readonly trialrecords_get: (a: number, b: number) => number;
    readonly trialrecords_new: (a: number) => number;
    readonly trialrecords_record: (a: number, b: number, c: number, d: number) => number;
    readonly visibleBoss: (a: number, b: number, c: number) => number;
    readonly waveStep: (a: number, b: number) => number;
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
    readonly denied: () => void;
    readonly freeRig: (a: number) => void;
    readonly rig_free: (a: number) => void;
    readonly rig_buffer: (a: number, b: number) => number;
    readonly rig_update_batch: (a: number) => void;
    readonly updateRigs: (a: number) => void;
    readonly __wbg_herald_free: (a: number, b: number) => void;
    readonly extractSculpt: () => number;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export4: (a: number, b: number, c: number) => void;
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
