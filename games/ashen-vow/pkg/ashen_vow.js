/* @ts-self-types="./ashen_vow.d.ts" */

export class Attempt {
    static __wrap(ptr) {
        const obj = Object.create(Attempt.prototype);
        obj.__wbg_ptr = ptr;
        AttemptFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AttemptFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_attempt_free(ptr, 0);
    }
    /**
     * Call once after each advance of the current trial.
     */
    step() {
        wasm.attempt_step(this.__wbg_ptr);
    }
    /**
     * @returns {string}
     */
    tip() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.attempt_tip(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    get hits() {
        const ret = wasm.__wbg_get_attempt_hits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get id() {
        const ret = wasm.__wbg_get_attempt_id(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get medal() {
        const ret = wasm.__wbg_get_attempt_medal(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get time() {
        const ret = wasm.__wbg_get_attempt_time(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get victory() {
        const ret = wasm.__wbg_get_attempt_victory(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Attempt.prototype[Symbol.dispose] = Attempt.prototype.free;

export class Cue {
    static __wrap(ptr) {
        const obj = Object.create(Cue.prototype);
        obj.__wbg_ptr = ptr;
        CueFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CueFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_cue_free(ptr, 0);
    }
    /**
     * @returns {string | undefined}
     */
    get action() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_cue_action(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export4(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {string}
     */
    get message() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_cue_message(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number | undefined}
     */
    get slot() {
        const ret = wasm.__wbg_get_cue_slot(this.__wbg_ptr);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @returns {boolean | undefined}
     */
    get wait() {
        const ret = wasm.__wbg_get_cue_wait(this.__wbg_ptr);
        return ret === 0xFFFFFF ? undefined : ret !== 0;
    }
    /**
     * @param {string | null} [arg0]
     */
    set action(arg0) {
        var ptr0 = isLikeNone(arg0) ? 0 : passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        var len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_cue_action(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set message(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_cue_message(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number | null} [arg0]
     */
    set slot(arg0) {
        wasm.__wbg_set_cue_slot(this.__wbg_ptr, isLikeNone(arg0) ? Number.MAX_SAFE_INTEGER : (arg0) >>> 0);
    }
    /**
     * @param {boolean | null} [arg0]
     */
    set wait(arg0) {
        wasm.__wbg_set_cue_wait(this.__wbg_ptr, isLikeNone(arg0) ? 0xFFFFFF : arg0 ? 1 : 0);
    }
}
if (Symbol.dispose) Cue.prototype[Symbol.dispose] = Cue.prototype.free;

export class Drape {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DrapeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_drape_free(ptr, 0);
    }
    /**
     * @param {number} enemy
     * @param {number} keeper
     * @param {Float64Array} spec
     */
    constructor(enemy, keeper, spec) {
        const ptr0 = passArrayF64ToWasm0(spec, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.drape_new(enemy, keeper, ptr0, len0);
        this.__wbg_ptr = ret;
        DrapeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} enemy
     * @param {number} keeper
     * @param {Float64Array} spec
     */
    rebind(enemy, keeper, spec) {
        const ptr0 = passArrayF64ToWasm0(spec, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.drape_rebind(this.__wbg_ptr, enemy, keeper, ptr0, len0);
    }
    /**
     * @param {MotionPose} pose
     * @param {Float64Array} channels
     * @param {Float64Array} data
     * @param {Float64Array} output
     * @param {number} time
     * @param {number} road_y
     * @param {number} step
     * @returns {boolean}
     */
    update(pose, channels, data, output, time, road_y, step) {
        _assertClass(pose, MotionPose);
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArrayF64ToWasm0(data, wasm.__wbindgen_export);
        var len1 = WASM_VECTOR_LEN;
        var ptr2 = passArrayF64ToWasm0(output, wasm.__wbindgen_export);
        var len2 = WASM_VECTOR_LEN;
        const ret = wasm.drape_update(this.__wbg_ptr, pose.__wbg_ptr, ptr0, len0, ptr1, len1, addHeapObject(data), ptr2, len2, addHeapObject(output), time, road_y, step);
        return ret !== 0;
    }
}
if (Symbol.dispose) Drape.prototype[Symbol.dispose] = Drape.prototype.free;

export class Entrance {
    static __wrap(ptr) {
        const obj = Object.create(Entrance.prototype);
        obj.__wbg_ptr = ptr;
        EntranceFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EntranceFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_entrance_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get end() {
        const ret = wasm.__wbg_get_entrance_end(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get keeper() {
        const ret = wasm.__wbg_get_entrance_keeper(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get stage() {
        const ret = wasm.__wbg_get_entrance_stage(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get victory() {
        const ret = wasm.__wbg_get_entrance_victory(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} arg0
     */
    set end(arg0) {
        wasm.__wbg_set_entrance_end(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set keeper(arg0) {
        wasm.__wbg_set_entrance_keeper(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set stage(arg0) {
        wasm.__wbg_set_entrance_stage(this.__wbg_ptr, arg0);
    }
    /**
     * @param {boolean} arg0
     */
    set victory(arg0) {
        wasm.__wbg_set_entrance_victory(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Entrance.prototype[Symbol.dispose] = Entrance.prototype.free;

/**
 * @enum {0 | 1 | 2 | 3 | 4}
 */
export const Follower = Object.freeze({
    Streamer: 0, "0": "Streamer",
    Ponytail: 1, "1": "Ponytail",
    Mane: 2, "2": "Mane",
    Hem: 3, "3": "Hem",
    Flame: 4, "4": "Flame",
});

export class Herald {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HeraldFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_herald_free(ptr, 0);
    }
    constructor() {
        const ret = wasm.herald_new();
        this.__wbg_ptr = ret;
        HeraldFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} stage
     * @param {number} tick
     * @param {number} travel
     * @param {number} keeper
     * @param {boolean} at_rest
     * @param {boolean} defeated
     * @returns {Entrance | undefined}
     */
    update(stage, tick, travel, keeper, at_rest, defeated) {
        const ret = wasm.herald_update(this.__wbg_ptr, stage, tick, travel, keeper, at_rest, defeated);
        return ret === 0 ? undefined : Entrance.__wrap(ret);
    }
}
if (Symbol.dispose) Herald.prototype[Symbol.dispose] = Herald.prototype.free;

export class Mastery {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MasteryFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mastery_free(ptr, 0);
    }
    /**
     * @param {number} kills
     * @param {number} stage
     * @param {number} seed
     * @returns {number}
     */
    earn(kills, stage, seed) {
        const ret = wasm.mastery_earn(this.__wbg_ptr, kills, stage, seed);
        return ret >>> 0;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    learn(id) {
        const ret = wasm.mastery_learn(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @param {Storage | null} [storage]
     */
    constructor(storage) {
        const ret = wasm.mastery_new(isLikeNone(storage) ? 0 : addHeapObject(storage));
        this.__wbg_ptr = ret;
        MasteryFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    refund(id) {
        const ret = wasm.mastery_refund(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @returns {Stats}
     */
    stats() {
        const ret = wasm.mastery_stats(this.__wbg_ptr);
        return Stats.__wrap(ret);
    }
    sync() {
        wasm.mastery_sync(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    talentMask() {
        const ret = wasm.mastery_talentMask(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Mastery.prototype[Symbol.dispose] = Mastery.prototype.free;

export class MotionPose {
    static __wrap(ptr) {
        const obj = Object.create(MotionPose.prototype);
        obj.__wbg_ptr = ptr;
        MotionPoseFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MotionPoseFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_motionpose_free(ptr, 0);
    }
    /**
     * @param {Float64Array} channels
     * @param {Float64Array} data
     * @param {number} time
     * @param {number} tremor
     */
    applyStance(channels, data, time, tremor) {
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArrayF64ToWasm0(data, wasm.__wbindgen_export);
        var len1 = WASM_VECTOR_LEN;
        wasm.motionpose_applyStance(this.__wbg_ptr, ptr0, len0, ptr1, len1, addHeapObject(data), time, tremor);
    }
    /**
     * @returns {Float64Array}
     */
    channels() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.motionpose_channels(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {Float64Array} channels
     * @param {Float64Array} data
     */
    diveWings(channels, data) {
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArrayF64ToWasm0(data, wasm.__wbindgen_export);
        var len1 = WASM_VECTOR_LEN;
        wasm.motionpose_diveWings(this.__wbg_ptr, ptr0, len0, ptr1, len1, addHeapObject(data));
    }
    /**
     * @returns {Float64Array}
     */
    fall() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.motionpose_fall(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {Float64Array} channels
     * @param {Float64Array} data
     * @param {number} phase
     */
    roadGait(channels, data, phase) {
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArrayF64ToWasm0(data, wasm.__wbindgen_export);
        var len1 = WASM_VECTOR_LEN;
        wasm.motionpose_roadGait(this.__wbg_ptr, ptr0, len0, ptr1, len1, addHeapObject(data), phase);
    }
    /**
     * @returns {number}
     */
    get vaultStart() {
        const ret = wasm.motionpose_vaultStart(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Float64Array} channels
     * @param {Float64Array} data
     * @param {number} phase
     * @param {number} run
     * @param {number} launch
     * @param {number} fall
     * @param {number} id
     * @param {number} tremor
     */
    wolfGait(channels, data, phase, run, launch, fall, id, tremor) {
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArrayF64ToWasm0(data, wasm.__wbindgen_export);
        var len1 = WASM_VECTOR_LEN;
        wasm.motionpose_wolfGait(this.__wbg_ptr, ptr0, len0, ptr1, len1, addHeapObject(data), phase, run, launch, fall, id, tremor);
    }
}
if (Symbol.dispose) MotionPose.prototype[Symbol.dispose] = MotionPose.prototype.free;

export class Record {
    static __wrap(ptr) {
        const obj = Object.create(Record.prototype);
        obj.__wbg_ptr = ptr;
        RecordFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RecordFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_record_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get medal() {
        const ret = wasm.__wbg_get_record_medal(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get time() {
        const ret = wasm.__wbg_get_record_time(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} arg0
     */
    set medal(arg0) {
        wasm.__wbg_set_record_medal(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set time(arg0) {
        wasm.__wbg_set_record_time(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Record.prototype[Symbol.dispose] = Record.prototype.free;

export class Report {
    static __wrap(ptr) {
        const obj = Object.create(Report.prototype);
        obj.__wbg_ptr = ptr;
        ReportFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ReportFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_report_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    get alive() {
        const ret = wasm.__wbg_get_report_alive(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get bossDamage() {
        const ret = wasm.__wbg_get_report_bossDamage(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get bossHits() {
        const ret = wasm.__wbg_get_report_bossHits(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get earlyHits() {
        const ret = wasm.__wbg_get_report_earlyHits(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get empty() {
        const ret = wasm.__wbg_get_report_empty(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get fangHits() {
        const ret = wasm.__wbg_get_report_fangHits(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get firstFox() {
        const ret = wasm.__wbg_get_report_firstFox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get first() {
        const ret = wasm.__wbg_get_report_first(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get formationCount() {
        const ret = wasm.__wbg_get_report_formationCount(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get gates() {
        const ret = wasm.__wbg_get_report_gates(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get kills() {
        const ret = wasm.__wbg_get_report_kills(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get level() {
        const ret = wasm.__wbg_get_report_level(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get nineTails() {
        const ret = wasm.__wbg_get_report_nineTails(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get peak() {
        const ret = wasm.__wbg_get_report_peak(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get routs() {
        const ret = wasm.__wbg_get_report_routs(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get seconds() {
        const ret = wasm.__wbg_get_report_seconds(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get surges() {
        const ret = wasm.__wbg_get_report_surges(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get taps() {
        const ret = wasm.__wbg_get_report_taps(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get torment() {
        const ret = wasm.__wbg_get_report_torment(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Int32Array}
     */
    get foxes() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.report_foxes(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayI32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Int32Array}
     */
    get signatures() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.report_signatures(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayI32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Stage[]}
     */
    get stages() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.report_stages(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayJsValueFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {boolean} arg0
     */
    set alive(arg0) {
        wasm.__wbg_set_report_alive(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set bossDamage(arg0) {
        wasm.__wbg_set_report_bossDamage(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set bossHits(arg0) {
        wasm.__wbg_set_report_bossHits(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set earlyHits(arg0) {
        wasm.__wbg_set_report_earlyHits(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set empty(arg0) {
        wasm.__wbg_set_report_empty(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set fangHits(arg0) {
        wasm.__wbg_set_report_fangHits(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set firstFox(arg0) {
        wasm.__wbg_set_report_firstFox(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set first(arg0) {
        wasm.__wbg_set_report_first(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set formationCount(arg0) {
        wasm.__wbg_set_report_formationCount(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set gates(arg0) {
        wasm.__wbg_set_report_gates(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set kills(arg0) {
        wasm.__wbg_set_report_kills(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set level(arg0) {
        wasm.__wbg_set_report_level(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set nineTails(arg0) {
        wasm.__wbg_set_report_nineTails(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set peak(arg0) {
        wasm.__wbg_set_report_peak(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set routs(arg0) {
        wasm.__wbg_set_report_routs(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set seconds(arg0) {
        wasm.__wbg_set_report_seconds(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set surges(arg0) {
        wasm.__wbg_set_report_surges(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set taps(arg0) {
        wasm.__wbg_set_report_taps(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set torment(arg0) {
        wasm.__wbg_set_report_torment(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Report.prototype[Symbol.dispose] = Report.prototype.free;

export class Stage {
    static __wrap(ptr) {
        const obj = Object.create(Stage.prototype);
        obj.__wbg_ptr = ptr;
        StageFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stage_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get bossId() {
        const ret = wasm.__wbg_get_stage_bossId(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get cleared() {
        const ret = wasm.__wbg_get_stage_cleared(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get damage() {
        const ret = wasm.__wbg_get_stage_damage(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get hits() {
        const ret = wasm.__wbg_get_stage_hits(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get rule() {
        const ret = wasm.__wbg_get_stage_rule(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get secondRule() {
        const ret = wasm.__wbg_get_stage_secondRule(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get seconds() {
        const ret = wasm.__wbg_get_stage_seconds(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get stage() {
        const ret = wasm.__wbg_get_stage_stage(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} arg0
     */
    set bossId(arg0) {
        wasm.__wbg_set_stage_bossId(this.__wbg_ptr, arg0);
    }
    /**
     * @param {boolean} arg0
     */
    set cleared(arg0) {
        wasm.__wbg_set_stage_cleared(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set damage(arg0) {
        wasm.__wbg_set_stage_damage(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set hits(arg0) {
        wasm.__wbg_set_stage_hits(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set rule(arg0) {
        wasm.__wbg_set_stage_rule(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set secondRule(arg0) {
        wasm.__wbg_set_stage_secondRule(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set seconds(arg0) {
        wasm.__wbg_set_stage_seconds(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set stage(arg0) {
        wasm.__wbg_set_stage_stage(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Stage.prototype[Symbol.dispose] = Stage.prototype.free;

export class Stats {
    static __wrap(ptr) {
        const obj = Object.create(Stats.prototype);
        obj.__wbg_ptr = ptr;
        StatsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StatsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stats_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get goal() {
        const ret = wasm.__wbg_get_stats_goal(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get level() {
        const ret = wasm.__wbg_get_stats_level(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get points() {
        const ret = wasm.__wbg_get_stats_points(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get progress() {
        const ret = wasm.__wbg_get_stats_progress(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get xp() {
        const ret = wasm.__wbg_get_stats_xp(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} arg0
     */
    set goal(arg0) {
        wasm.__wbg_set_stats_goal(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set level(arg0) {
        wasm.__wbg_set_stats_level(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set points(arg0) {
        wasm.__wbg_set_stats_points(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set progress(arg0) {
        wasm.__wbg_set_stats_progress(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set xp(arg0) {
        wasm.__wbg_set_stats_xp(this.__wbg_ptr, arg0);
    }
    /**
     * @returns {number}
     */
    fraction() {
        const ret = wasm.stats_fraction(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {string}
     */
    pointLabel() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.stats_pointLabel(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint8Array}
     */
    get ranks() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.stats_ranks(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {string}
     */
    xpLabel() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.stats_xpLabel(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
}
if (Symbol.dispose) Stats.prototype[Symbol.dispose] = Stats.prototype.free;

export class Talent {
    static __wrap(ptr) {
        const obj = Object.create(Talent.prototype);
        obj.__wbg_ptr = ptr;
        TalentFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TalentFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_talent_free(ptr, 0);
    }
    /**
     * @returns {string}
     */
    get art() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_art(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get button() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_button(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {boolean}
     */
    get disabled() {
        const ret = wasm.__wbg_get_talent_disabled(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {string}
     */
    get effect() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_effect(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get hint() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_hint(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get name() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_name(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get state() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_state(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get title() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.__wbg_get_talent_title(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {string} arg0
     */
    set art(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_art(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set button(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_button(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {boolean} arg0
     */
    set disabled(arg0) {
        wasm.__wbg_set_talent_disabled(this.__wbg_ptr, arg0);
    }
    /**
     * @param {string} arg0
     */
    set effect(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_effect(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set hint(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_hint(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set name(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_name(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set state(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_state(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {string} arg0
     */
    set title(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_talent_title(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) Talent.prototype[Symbol.dispose] = Talent.prototype.free;

export class TrialRecords {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrialRecordsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trialrecords_free(ptr, 0);
    }
    /**
     * @param {number} id
     * @returns {Record | undefined}
     */
    get(id) {
        const ret = wasm.trialrecords_get(this.__wbg_ptr, id);
        return ret === 0 ? undefined : Record.__wrap(ret);
    }
    /**
     * @param {Storage | null} [storage]
     */
    constructor(storage) {
        const ret = wasm.trialrecords_new(isLikeNone(storage) ? 0 : addHeapObject(storage));
        this.__wbg_ptr = ret;
        TrialRecordsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} id
     * @param {number} time
     * @param {number} medal
     * @returns {Record | undefined}
     */
    record(id, time, medal) {
        const ret = wasm.trialrecords_record(this.__wbg_ptr, id, time, medal);
        return ret === 0 ? undefined : Record.__wrap(ret);
    }
}
if (Symbol.dispose) TrialRecords.prototype[Symbol.dispose] = TrialRecords.prototype.free;

/**
 * Returns the next selection. Activating a locked node focuses its parent.
 * @param {Mastery} book
 * @param {number} id
 * @returns {number | undefined}
 */
export function activateTalent(book, id) {
    _assertClass(book, Mastery);
    const ret = wasm.activateTalent(book.__wbg_ptr, id);
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {number} skill
 */
export function advance(skill) {
    wasm.advance(skill);
}

/**
 * @param {number} id
 * @returns {Attempt | undefined}
 */
export function attempt(id) {
    const ret = wasm.attempt(id);
    return ret === 0 ? undefined : Attempt.__wrap(ret);
}

/**
 * @param {number} id
 * @param {number} ticks
 * @param {number} hits
 * @returns {number}
 */
export function award(id, ticks, hits) {
    const ret = wasm.award(id, ticks, hits);
    return ret;
}

/**
 * @param {number} time
 * @param {number} id
 * @returns {number}
 */
export function batBeat(time, id) {
    const ret = wasm.batBeat(time, id);
    return ret;
}

/**
 * @param {Float32Array} min
 * @param {Float32Array} max
 * @param {Uint32Array} resolution
 * @returns {boolean}
 */
export function beginSculpt(min, max, resolution) {
    const ptr0 = passArrayF32ToWasm0(min, wasm.__wbindgen_export);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(max, wasm.__wbindgen_export);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(resolution, wasm.__wbindgen_export);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.beginSculpt(ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * @param {Follower} kind
 * @param {number} driver
 * @param {number} next
 * @param {Float64Array} train
 * @param {Float64Array} vertices
 * @returns {Float64Array}
 */
export function bindFollowers(kind, driver, next, train, vertices) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passArrayF64ToWasm0(train, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(vertices, wasm.__wbindgen_export);
        const len1 = WASM_VECTOR_LEN;
        wasm.bindFollowers(retptr, kind, driver, next, ptr0, len0, ptr1, len1);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v3 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v3;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} phase
 * @param {number} start
 * @returns {number}
 */
export function bladeSnap(phase, start) {
    const ret = wasm.bladeSnap(phase, start);
    return ret;
}

/**
 * @param {number} t
 * @param {number} travel
 * @param {Array<any>} marks
 * @param {Array<any>} casts
 * @param {boolean} portrait
 * @param {boolean} reduced
 * @returns {object}
 */
export function cameraMove(t, travel, marks, casts, portrait, reduced) {
    try {
        const ret = wasm.cameraMove(t, travel, addBorrowedObject(marks), addBorrowedObject(casts), portrait, reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} skill
 * @returns {boolean}
 */
export function canCast(skill) {
    const ret = wasm.canCast(skill);
    return ret !== 0;
}

/**
 * @param {number} age
 * @param {number} hit
 * @param {number} duration
 * @returns {number}
 */
export function castTime(age, hit, duration) {
    const ret = wasm.castTime(age, hit, duration);
    return ret;
}

/**
 * @param {number} chain
 * @returns {boolean}
 */
export function chainStopped(chain) {
    const ret = wasm.chainStopped(chain);
    return ret !== 0;
}

/**
 * @param {number} keeper
 */
export function challenge(keeper) {
    wasm.challenge(keeper);
}

/**
 * @param {number} age
 * @param {number} hit
 * @param {number} resume
 * @param {number} duration
 * @returns {number}
 */
export function checkedTime(age, hit, resume, duration) {
    const ret = wasm.checkedTime(age, hit, resume, duration);
    return ret;
}

/**
 * @param {boolean | null} [win]
 */
export function chime(win) {
    wasm.chime(isLikeNone(win) ? 0xFFFFFF : win ? 1 : 0);
}

/**
 * @param {number} slot
 * @returns {boolean}
 */
export function choose(slot) {
    const ret = wasm.choose(slot);
    return ret !== 0;
}

/**
 * @param {number} time
 * @param {number} start
 * @param {number} end
 * @param {number} from
 * @param {number} to
 * @param {number} entry
 * @param {number} exit
 * @returns {number}
 */
export function clipArc(time, start, end, from, to, entry, exit) {
    const ret = wasm.clipArc(time, start, end, from, to, entry, exit);
    return ret;
}

/**
 * @returns {number | undefined}
 */
export function createRig() {
    const ret = wasm.createRig();
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {number} age
 * @param {boolean} heavy
 * @returns {number}
 */
export function cutFlightTime(age, heavy) {
    const ret = wasm.cutFlightTime(age, heavy);
    return ret;
}

/**
 * @param {number} age
 * @param {number} windup
 * @returns {Float64Array}
 */
export function cutLink(age, windup) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.cutLink(retptr, age, windup);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} combo
 * @param {number} t
 * @returns {number}
 */
export function cutPitch(combo, t) {
    const ret = wasm.cutPitch(combo, t);
    return ret;
}

/**
 * @param {number} x
 * @param {number} end
 * @returns {number}
 */
export function cutTime(x, end) {
    const ret = wasm.cutTime(x, end);
    return ret;
}

/**
 * @param {number} t
 * @returns {number}
 */
export function dashClipPhase(t) {
    const ret = wasm.dashClipPhase(t);
    return ret;
}

/**
 * @param {number} age
 * @param {number} at
 * @param {number} hold
 * @returns {number}
 */
export function dashCounterTime(age, at, hold) {
    const ret = wasm.dashCounterTime(age, at, hold);
    return ret;
}

/**
 * @param {number} t
 * @param {number} x
 * @returns {number}
 */
export function dashFootTravel(t, x) {
    const ret = wasm.dashFootTravel(t, x);
    return ret;
}

/**
 * @param {number} t
 * @returns {Float64Array}
 */
export function dashPhase(t) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.dashPhase(retptr, t);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} cast
 * @param {number} age
 * @param {boolean} reduced
 * @returns {Float64Array}
 */
export function dashPose(cast, age, reduced) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.dashPose(retptr, addBorrowedObject(cast), age, reduced);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {any} mark
 * @param {MotionPose} base
 * @param {Float64Array} channels
 * @param {number} time
 * @param {boolean} rising
 * @param {boolean} reduced
 * @returns {MotionPose | undefined}
 */
export function defeatStance(mark, base, channels, time, rising, reduced) {
    try {
        _assertClass(base, MotionPose);
        const ptr0 = passArrayF64ToWasm0(channels, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.defeatStance(addBorrowedObject(mark), base.__wbg_ptr, ptr0, len0, time, rising, reduced);
        return ret === 0 ? undefined : MotionPose.__wrap(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

export function denied() {
    wasm.denied();
}

/**
 * @param {number} t
 * @param {number} x
 * @param {number} ratio
 * @returns {number}
 */
export function duelDashOffset(t, x, ratio) {
    const ret = wasm.duelDashOffset(t, x, ratio);
    return ret;
}

/**
 * @param {boolean} on
 * @param {AudioContext | null} [ctx]
 * @param {GainNode | null} [output]
 */
export function enable(on, ctx, output) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.enable(retptr, on, isLikeNone(ctx) ? 0 : addHeapObject(ctx), isLikeNone(output) ? 0 : addHeapObject(output));
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        if (r1) {
            throw takeObject(r0);
        }
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {number | undefined}
 */
export function encounterId() {
    const ret = wasm.encounterId();
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {any} m
 * @returns {object}
 */
export function enemyPose(m) {
    try {
        const ret = wasm.enemyPose(addBorrowedObject(m));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {number}
 */
export function extractSculpt() {
    const ret = wasm.extractSculpt();
    return ret;
}

/**
 * @param {number} age
 * @param {number} impact
 * @param {boolean} heavy
 * @param {number} hold
 * @returns {number}
 */
export function finisherTime(age, impact, heavy, hold) {
    const ret = wasm.finisherTime(age, impact, heavy, hold);
    return ret;
}

/**
 * @param {number} phase
 * @param {number} hit
 * @param {number} end
 * @returns {Float64Array}
 */
export function followThrough(phase, hit, end) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.followThrough(retptr, phase, hit, end);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} phase
 * @param {number} distance
 * @param {number} plant
 * @returns {Float64Array}
 */
export function footPath(phase, distance, plant) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.footPath(retptr, phase, distance, plant);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} s
 * @param {number} hero
 * @param {number} right
 * @param {number} floor
 * @param {number} body
 * @returns {object}
 */
export function framing(s, hero, right, floor, body) {
    try {
        const ret = wasm.framing(addBorrowedObject(s), hero, right, floor, body);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} handle
 */
export function freeRig(handle) {
    wasm.freeRig(handle);
}

/**
 * @param {number} id
 * @returns {string | undefined}
 */
export function goldGoal(id) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.goldGoal(retptr, id);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        let v1;
        if (r0 !== 0) {
            v1 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
        }
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} e
 * @returns {number}
 */
export function groundLane(e) {
    try {
        const ret = wasm.groundLane(addBorrowedObject(e));
        return ret;
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} progress
 * @returns {Float64Array}
 */
export function guardCoil(progress) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.guardCoil(retptr, progress);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} frame
 * @param {number} time
 * @param {boolean} menu
 * @param {boolean} has_sampler
 * @param {number} vault
 * @returns {MotionPose}
 */
export function heroStance(frame, time, menu, has_sampler, vault) {
    try {
        const ret = wasm.heroStance(addBorrowedObject(frame), time, menu, has_sampler, vault);
        return MotionPose.__wrap(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} age
 * @returns {Float64Array}
 */
export function hitPhase(age) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.hitPhase(retptr, age);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} swing
 * @param {number} dash
 * @param {Float64Array} enemies
 * @returns {boolean}
 */
export function imminentSwing(swing, dash, enemies) {
    const ptr0 = passArrayF64ToWasm0(enemies, wasm.__wbindgen_export);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.imminentSwing(swing, dash, ptr0, len0);
    return ret !== 0;
}

/**
 * @param {any} e
 * @param {Array<any>} marks
 * @param {number} t
 * @returns {number}
 */
export function impactAge(e, marks, t) {
    try {
        const ret = wasm.impactAge(addBorrowedObject(e), addBorrowedObject(marks), t);
        return ret;
    } finally {
        heap[stack_pointer++] = undefined;
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {any} mark
 * @param {boolean} dash_return
 * @returns {number}
 */
export function impactDuration(mark, dash_return) {
    try {
        const ret = wasm.impactDuration(addBorrowedObject(mark), dash_return);
        return ret;
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} age
 * @param {number} hold
 * @returns {number}
 */
export function impactTremor(age, hold) {
    const ret = wasm.impactTremor(age, hold);
    return ret;
}

/**
 * @param {number} x
 * @param {number} drop
 * @param {number} pitch
 * @returns {Float64Array}
 */
export function legAngles(x, drop, pitch) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.legAngles(retptr, x, drop, pitch);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} frame
 * @returns {number | undefined}
 */
export function lordCutAge(frame) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.lordCutAge(retptr, addBorrowedObject(frame));
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r2 = getDataViewMemory0().getFloat64(retptr + 8 * 1, true);
        return r0 === 0 ? undefined : r2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} time
 * @returns {MotionPose}
 */
export function lordStance(time) {
    const ret = wasm.lordStance(time);
    return MotionPose.__wrap(ret);
}

/**
 * @param {number} id
 * @returns {string | undefined}
 */
export function medalName(id) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.medalName(retptr, id);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        let v1;
        if (r0 !== 0) {
            v1 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
        }
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} frame
 * @returns {MotionPose}
 */
export function monsterStance(frame) {
    try {
        const ret = wasm.monsterStance(addBorrowedObject(frame));
        return MotionPose.__wrap(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} id
 * @returns {string | undefined}
 */
export function moveName(id) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.moveName(retptr, id);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        let v1;
        if (r0 !== 0) {
            v1 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
        }
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {MotionPose}
 */
export function neutralPose() {
    const ret = wasm.neutralPose();
    return MotionPose.__wrap(ret);
}

/**
 * @param {number} age
 * @returns {Float64Array}
 */
export function parryPhase(age) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.parryPhase(retptr, age);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} id
 * @returns {string}
 */
export function portrait(id) {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.portrait(retptr, id);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {Cue}
 */
export function promptFor() {
    const ret = wasm.promptFor();
    return Cue.__wrap(ret);
}

/**
 * @param {string} key
 * @returns {string | undefined}
 */
export function reaction(key) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.reaction(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        let v2;
        if (r0 !== 0) {
            v2 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
        }
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} age
 * @param {number} hold
 * @param {number} end
 * @returns {number}
 */
export function reactionTime(age, hold, end) {
    const ret = wasm.reactionTime(age, hold, end);
    return ret;
}

/**
 * @param {number} time
 * @param {boolean} menu
 * @returns {Float64Array}
 */
export function readyGuard(time, menu) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.readyGuard(retptr, time, menu);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} p
 * @param {any} before
 * @param {number} age
 * @returns {any}
 */
export function recoverPose(p, before, age) {
    try {
        const ret = wasm.recoverPose(addBorrowedObject(p), addBorrowedObject(before), age);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} age
 * @param {number} phase
 * @returns {Float64Array}
 */
export function recoveryPhase(age, phase) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.recoveryPhase(retptr, age, phase);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} fraction
 * @param {number} slope
 * @returns {number}
 */
export function releaseCurve(fraction, slope) {
    const ret = wasm.releaseCurve(fraction, slope);
    return ret;
}

/**
 * Returns the byte offset of the sim.ts frame in the unified Wasm memory.
 * @param {number} seed
 * @param {number} talent_mask
 * @returns {number}
 */
export function resetBattle(seed, talent_mask) {
    const ret = wasm.resetBattle(seed, talent_mask);
    return ret >>> 0;
}

/**
 * @param {number} handle
 * @param {number} id
 * @returns {number}
 */
export function rigBuffer(handle, id) {
    const ret = wasm.rigBuffer(handle, id);
    return ret >>> 0;
}

/**
 * @param {number} age
 * @param {number} impact
 * @param {number} hold
 * @returns {number}
 */
export function riposteTime(age, impact, hold) {
    const ret = wasm.riposteTime(age, impact, hold);
    return ret;
}

/**
 * @param {number} kind
 * @returns {number}
 */
export function roadStride(kind) {
    const ret = wasm.roadStride(kind);
    return ret;
}

/**
 * @param {number} id
 * @returns {number}
 */
export function rootOf(id) {
    const ret = wasm.rootOf(id);
    return ret >>> 0;
}

/**
 * @param {number} kills
 * @param {number} stage
 * @returns {number}
 */
export function runXP(kills, stage) {
    const ret = wasm.runXP(kills, stage);
    return ret;
}

/**
 * @param {number} angle
 * @returns {Float64Array}
 */
export function sandalRoll(angle) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.sandalRoll(retptr, angle);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} state
 * @param {Float64Array | null} [delays]
 */
export function score(state, delays) {
    try {
        var ptr0 = isLikeNone(delays) ? 0 : passArrayF64ToWasm0(delays, wasm.__wbindgen_export);
        var len0 = WASM_VECTOR_LEN;
        wasm.score(addBorrowedObject(state), ptr0, len0);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} ticks
 * @returns {string}
 */
export function seconds(ticks) {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.seconds(retptr, ticks);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export4(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @param {any} mark
 * @returns {boolean}
 */
export function signatureImpact(mark) {
    try {
        const ret = wasm.signatureImpact(addBorrowedObject(mark));
        return ret !== 0;
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * Optional observer receives a copy of each Int32Array frame in sim.ts layout.
 * @param {number} seed
 * @param {Strategy} policy
 * @param {number | null} [seconds]
 * @param {Function | null} [observe]
 * @returns {Report}
 */
export function simulate(seed, policy, seconds, observe) {
    const ret = wasm.simulate(seed, (__wbindgen_enum_Strategy.indexOf(policy) + 1 || 16) - 1, !isLikeNone(seconds), isLikeNone(seconds) ? 0 : seconds, isLikeNone(observe) ? 0 : addHeapObject(observe));
    return Report.__wrap(ret);
}

/**
 * @param {boolean} human
 * @returns {number}
 */
export function soleHeight(human) {
    const ret = wasm.soleHeight(human);
    return ret;
}

/**
 * @param {number} kind
 * @returns {number}
 */
export function spellDuration(kind) {
    const ret = wasm.spellDuration(kind);
    return ret;
}

/**
 * @param {number} kind
 * @param {number} age
 * @returns {number}
 */
export function spellPose(kind, age) {
    const ret = wasm.spellPose(kind, age);
    return ret;
}

/**
 * @param {number} cycle
 * @param {number} stride
 * @param {number} yaw
 * @returns {Float64Array}
 */
export function sprintFoot(cycle, stride, yaw) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.sprintFoot(retptr, cycle, stride, yaw);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} keeper
 * @returns {number | undefined}
 */
export function startTrial(keeper) {
    const ret = wasm.startTrial(keeper);
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {number} age
 * @returns {Float64Array}
 */
export function stopPhase(age) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.stopPhase(retptr, age);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {string[]}
 */
export function strategies() {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.strategies(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayJsValueFromWasm0(r0, r1).slice();
        wasm.__wbindgen_export4(r0, r1 * 4, 4);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} age
 * @param {boolean} fury
 * @param {boolean} spin
 * @param {boolean} counter
 * @returns {number}
 */
export function swordPhase(age, fury, spin, counter) {
    const ret = wasm.swordPhase(age, fury, spin, counter);
    return ret;
}

/**
 * @param {Mastery} book
 * @param {number} id
 * @param {boolean} in_run
 * @returns {Talent | undefined}
 */
export function talentDetails(book, id, in_run) {
    _assertClass(book, Mastery);
    const ret = wasm.talentDetails(book.__wbg_ptr, id, in_run);
    return ret === 0 ? undefined : Talent.__wrap(ret);
}

/**
 * @param {number} x
 * @param {number} edge
 * @returns {number}
 */
export function tideTime(x, edge) {
    const ret = wasm.tideTime(x, edge);
    return ret;
}

/**
 * @param {number} id
 * @returns {string | undefined}
 */
export function trialHint(id) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.trialHint(retptr, id);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        let v1;
        if (r0 !== 0) {
            v1 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export4(r0, r1 * 1, 1);
        }
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} id
 * @param {string} key
 * @returns {number | undefined}
 */
export function trialSelection(id, key) {
    const ptr0 = passStringToWasm0(key, wasm.__wbindgen_export, wasm.__wbindgen_export2);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.trialSelection(id, ptr0, len0);
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {number} id
 * @returns {number | undefined}
 */
export function trialTarget(id) {
    const ret = wasm.trialTarget(id);
    return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
}

/**
 * @param {number} dt
 */
export function updateRigs(dt) {
    wasm.updateRigs(dt);
}

/**
 * @param {any} boss
 * @param {Array<any>} marks
 * @param {number} t
 * @returns {object}
 */
export function visibleBoss(boss, marks, t) {
    try {
        const ret = wasm.visibleBoss(addBorrowedObject(boss), addBorrowedObject(marks), t);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} t
 * @param {number} edge
 * @returns {number}
 */
export function waveFront(t, edge) {
    const ret = wasm.waveFront(t, edge);
    return ret;
}

/**
 * @param {any} e
 * @param {number} fraction
 * @returns {number}
 */
export function waveStep(e, fraction) {
    try {
        const ret = wasm.waveStep(addBorrowedObject(e), fraction);
        return ret;
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} id
 * @returns {number}
 */
export function wolfStrideFor(id) {
    const ret = wasm.wolfStrideFor(id);
    return ret;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Q_61ff85d20c92a707: function(arg0) {
            const ret = getObject(arg0).Q;
            return addHeapObject(ret);
        },
        __wbg___wbindgen_copy_to_typed_array_7a3f7b938f93cf12: function(arg0, arg1, arg2) {
            new Uint8Array(getObject(arg2).buffer, getObject(arg2).byteOffset, getObject(arg2).byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_debug_string_0accd80f45e5faa2: function(arg0, arg1) {
            const ret = debugString(getObject(arg1));
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_is_falsy_d7ed49840e6d9abb: function(arg0) {
            const ret = !getObject(arg0);
            return ret;
        },
        __wbg___wbindgen_is_null_87c3bfe968c6a5ad: function(arg0) {
            const ret = getObject(arg0) === null;
            return ret;
        },
        __wbg___wbindgen_is_undefined_67b456be8673d3d7: function(arg0) {
            const ret = getObject(arg0) === undefined;
            return ret;
        },
        __wbg___wbindgen_jsval_eq_1068e624fa87f6ab: function(arg0, arg1) {
            const ret = getObject(arg0) === getObject(arg1);
            return ret;
        },
        __wbg___wbindgen_memory_fbc4c3e30b409f08: function() {
            const ret = wasm.memory;
            return addHeapObject(ret);
        },
        __wbg___wbindgen_number_get_9bb1761122181af2: function(arg0, arg1) {
            const obj = getObject(arg1);
            const ret = typeof(obj) === 'number' ? obj : undefined;
            getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_string_get_72bdf95d3ae505b1: function(arg0, arg1) {
            const obj = getObject(arg1);
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_1506f2235d1bdba0: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_assign_671cc7293104db6d: function(arg0, arg1) {
            const ret = Object.assign(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_attack_ef0231adf30bde5f: function(arg0) {
            const ret = getObject(arg0).attack;
            return addHeapObject(ret);
        },
        __wbg_buffer_a1f116eb4fdb1531: function(arg0) {
            const ret = getObject(arg0).buffer;
            return addHeapObject(ret);
        },
        __wbg_call_9c758de292015997: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).call(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_connect_53201ae9f5eb3151: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).connect(getObject(arg1));
        }, arguments); },
        __wbg_connect_830d29a6ac4bac44: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).connect(getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_copyToChannel_7317c18cc9a3840a: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            getObject(arg0).copyToChannel(getArrayF32FromWasm0(arg1, arg2), arg3);
        }, arguments); },
        __wbg_createBiquadFilter_ebdd23ae00406fe9: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createBiquadFilter();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createBufferSource_d0764ce83853dbc2: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createBufferSource();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createBuffer_761a9d0172aff5b7: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).createBuffer(arg1 >>> 0, arg2 >>> 0, arg3);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createConvolver_82b17f288585817d: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createConvolver();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createDynamicsCompressor_409ebf8f02a76094: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createDynamicsCompressor();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createGain_81d07b311ee2dece: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createGain();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createOscillator_fa238ead4b94f90b: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createOscillator();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createStereoPanner_a96bbada5121f6c7: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createStereoPanner();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createWaveShaper_1a410cdc5ddbbd52: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createWaveShaper();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_currentTime_a4d3efb508480f4d: function(arg0) {
            const ret = getObject(arg0).currentTime;
            return ret;
        },
        __wbg_duration_cae492342faac598: function(arg0) {
            const ret = getObject(arg0).duration;
            return ret;
        },
        __wbg_exponentialRampToValueAtTime_02fb2e8f01b13d13: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).exponentialRampToValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_frequency_9a7661fdc5380d42: function(arg0) {
            const ret = getObject(arg0).frequency;
            return addHeapObject(ret);
        },
        __wbg_frequency_d3e9e5c82f90d559: function(arg0) {
            const ret = getObject(arg0).frequency;
            return addHeapObject(ret);
        },
        __wbg_gain_7497576c3b6950e0: function(arg0) {
            const ret = getObject(arg0).gain;
            return addHeapObject(ret);
        },
        __wbg_getItem_4f09713b84e02011: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg1).getItem(getStringFromWasm0(arg2, arg3));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        }, arguments); },
        __wbg_get_2b48c7d0d006a781: function(arg0, arg1) {
            const ret = getObject(arg0)[arg1 >>> 0];
            return addHeapObject(ret);
        },
        __wbg_get_de6a0f7d4d18a304: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_get_unchecked_33f6e5c9e2f2d6b2: function(arg0, arg1) {
            const ret = getObject(arg0)[arg1 >>> 0];
            return addHeapObject(ret);
        },
        __wbg_isArray_67c2c9c4313f4448: function(arg0) {
            const ret = Array.isArray(getObject(arg0));
            return ret;
        },
        __wbg_is_4801976d24bcae5b: function(arg0, arg1) {
            const ret = Object.is(getObject(arg0), getObject(arg1));
            return ret;
        },
        __wbg_knee_b3454011b51ac167: function(arg0) {
            const ret = getObject(arg0).knee;
            return addHeapObject(ret);
        },
        __wbg_length_27cfc5149a8eb2e7: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_length_66f1a4b2e9026940: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_linearRampToValueAtTime_9598a3b6e3c6cc57: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).linearRampToValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_new_ce1ab61c1c2b300d: function() {
            const ret = new Object();
            return addHeapObject(ret);
        },
        __wbg_new_d90091b82fdf5b91: function() {
            const ret = new Array();
            return addHeapObject(ret);
        },
        __wbg_new_with_byte_offset_and_length_38cea5bf82674a3a: function(arg0, arg1, arg2) {
            const ret = new Int32Array(getObject(arg0), arg1 >>> 0, arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_of_f34f1ce50f299ee9: function(arg0, arg1) {
            const ret = Array.of(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_pan_7768605bd0c6f651: function(arg0) {
            const ret = getObject(arg0).pan;
            return addHeapObject(ret);
        },
        __wbg_parse_03863847d06c4e89: function() { return handleError(function (arg0, arg1) {
            const ret = JSON.parse(getStringFromWasm0(arg0, arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_playbackRate_4559723d3fe830a5: function(arg0) {
            const ret = getObject(arg0).playbackRate;
            return addHeapObject(ret);
        },
        __wbg_push_a6822215aa43e71c: function(arg0, arg1) {
            const ret = getObject(arg0).push(getObject(arg1));
            return ret;
        },
        __wbg_random_33cfffca5c784d5e: function() {
            const ret = Math.random();
            return ret;
        },
        __wbg_ratio_838464b3382158ba: function(arg0) {
            const ret = getObject(arg0).ratio;
            return addHeapObject(ret);
        },
        __wbg_release_848a8e3454e39141: function(arg0) {
            const ret = getObject(arg0).release;
            return addHeapObject(ret);
        },
        __wbg_sampleRate_10deca64809a87ee: function(arg0) {
            const ret = getObject(arg0).sampleRate;
            return ret;
        },
        __wbg_sampleRate_fc35e69e92729303: function(arg0) {
            const ret = getObject(arg0).sampleRate;
            return ret;
        },
        __wbg_setItem_bb2b8d07227815d5: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).setItem(getStringFromWasm0(arg1, arg2), getStringFromWasm0(arg3, arg4));
        }, arguments); },
        __wbg_setValueAtTime_ae0df900a3a66fbc: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).setValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_set_6e30c9374c26414c: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.set(getObject(arg0), getObject(arg1), getObject(arg2));
            return ret;
        }, arguments); },
        __wbg_set_buffer_343035c92206cdb8: function(arg0, arg1) {
            getObject(arg0).buffer = getObject(arg1);
        },
        __wbg_set_buffer_b9483e5ebed5eddf: function(arg0, arg1) {
            getObject(arg0).buffer = getObject(arg1);
        },
        __wbg_set_curve_b17814e06b9b7089: function(arg0, arg1, arg2) {
            getObject(arg0).curve = arg1 === 0 ? undefined : getArrayF32FromWasm0(arg1, arg2);
        },
        __wbg_set_normalize_bc70bbfc96d4b174: function(arg0, arg1) {
            getObject(arg0).normalize = arg1 !== 0;
        },
        __wbg_set_oversample_83451c0b64a21d52: function(arg0, arg1) {
            getObject(arg0).oversample = __wbindgen_enum_OverSampleType[arg1];
        },
        __wbg_set_type_d209db3699c8397e: function(arg0, arg1) {
            getObject(arg0).type = __wbindgen_enum_OscillatorType[arg1];
        },
        __wbg_set_type_d488eca91f004fdd: function(arg0, arg1) {
            getObject(arg0).type = __wbindgen_enum_BiquadFilterType[arg1];
        },
        __wbg_set_value_aad2f12e25c9eb5e: function(arg0, arg1) {
            getObject(arg0).value = arg1;
        },
        __wbg_slice_1702c8e49a802827: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).slice(arg1 >>> 0, arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_stage_new: function(arg0) {
            const ret = Stage.__wrap(arg0);
            return addHeapObject(ret);
        },
        __wbg_start_778dae9503dd5ee9: function() { return handleError(function (arg0, arg1, arg2) {
            getObject(arg0).start(arg1, arg2);
        }, arguments); },
        __wbg_start_847dce622393ba48: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).start(arg1);
        }, arguments); },
        __wbg_start_fd9c46513272bd08: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).start(arg1);
        }, arguments); },
        __wbg_state_0038cc71be46ea44: function(arg0) {
            const ret = getObject(arg0).state;
            return (__wbindgen_enum_AudioContextState.indexOf(ret) + 1 || 4) - 1;
        },
        __wbg_stop_740a200762a02b27: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).stop(arg1);
        }, arguments); },
        __wbg_stop_acb2d03c9ba49ec5: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).stop(arg1);
        }, arguments); },
        __wbg_stringify_8286df6dcc591521: function() { return handleError(function (arg0) {
            const ret = JSON.stringify(getObject(arg0));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_threshold_0cd181089e0239a4: function(arg0) {
            const ret = getObject(arg0).threshold;
            return addHeapObject(ret);
        },
        __wbg_value_ee14d7714c26cae7: function(arg0) {
            const ret = getObject(arg0).value;
            return ret;
        },
        __wbindgen_cast_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return addHeapObject(ret);
        },
        __wbindgen_object_clone_ref: function(arg0) {
            const ret = getObject(arg0);
            return addHeapObject(ret);
        },
        __wbindgen_object_drop_ref: function(arg0) {
            takeObject(arg0);
        },
    };
    return {
        __proto__: null,
        "./ashen_vow_bg.js": import0,
    };
}

const __wbindgen_enum_AudioContextState = ["suspended", "running", "closed"];


const __wbindgen_enum_BiquadFilterType = ["lowpass", "highpass", "bandpass", "lowshelf", "highshelf", "peaking", "notch", "allpass"];


const __wbindgen_enum_OscillatorType = ["sine", "square", "sawtooth", "triangle", "custom"];


const __wbindgen_enum_OverSampleType = ["none", "2x", "4x"];


const __wbindgen_enum_Strategy = ["idle", "auto", "casual", "spam", "timed", "trained", "optimized", "pair", "patient", "counters", "signature", "expert", "hunter", "mash", "chain"];
const AttemptFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_attempt_free(ptr, 1));
const CueFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_cue_free(ptr, 1));
const DrapeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_drape_free(ptr, 1));
const EntranceFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_entrance_free(ptr, 1));
const HeraldFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_herald_free(ptr, 1));
const MasteryFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mastery_free(ptr, 1));
const MotionPoseFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_motionpose_free(ptr, 1));
const RecordFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_record_free(ptr, 1));
const ReportFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_report_free(ptr, 1));
const StageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stage_free(ptr, 1));
const StatsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stats_free(ptr, 1));
const TalentFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_talent_free(ptr, 1));
const TrialRecordsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trialrecords_free(ptr, 1));

function addHeapObject(obj) {
    if (heap_next === heap.length) heap.push(heap.length + 1);
    const idx = heap_next;
    heap_next = heap[idx];

    heap[idx] = obj;
    return idx;
}

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function addBorrowedObject(obj) {
    if (stack_pointer == 1) throw new Error('out of js stack');
    heap[--stack_pointer] = obj;
    return stack_pointer;
}

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function dropObject(idx) {
    if (idx < 1028) return;
    heap[idx] = heap_next;
    heap_next = idx;
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(takeObject(mem.getUint32(i, true)));
    }
    return result;
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

let cachedInt32ArrayMemory0 = null;
function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
        cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function getObject(idx) { return heap[idx]; }

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        wasm.__wbindgen_export3(addHeapObject(e));
    }
}

let heap = new Array(1024).fill(undefined);
heap.push(undefined, null, true, false);

let heap_next = heap.length;

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let stack_pointer = 1024;

function takeObject(idx) {
    const ret = getObject(idx);
    dropObject(idx);
    return ret;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedInt32ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }


    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
