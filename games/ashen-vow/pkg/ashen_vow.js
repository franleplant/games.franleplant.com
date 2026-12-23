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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
                wasm.__wbindgen_export5(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The foe this answers, so its warning can wear the same colour.
     * @returns {number | undefined}
     */
    get foe() {
        const ret = wasm.__wbg_get_cue_foe(this.__wbg_ptr);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
     * The foe this answers, so its warning can wear the same colour.
     * @param {number | null} [arg0]
     */
    set foe(arg0) {
        wasm.__wbg_set_cue_foe(this.__wbg_ptr, isLikeNone(arg0) ? Number.MAX_SAFE_INTEGER : (arg0) >> 0);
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

export class GlbModel {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GlbModelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_glbmodel_free(ptr, 0);
    }
    /**
     * @returns {any}
     */
    controls() {
        const ret = wasm.glbmodel_controls(this.__wbg_ptr);
        return takeObject(ret);
    }
    /**
     * @returns {Array<any>}
     */
    images() {
        const ret = wasm.glbmodel_images(this.__wbg_ptr);
        return takeObject(ret);
    }
    /**
     * @param {number} key
     * @param {Uint8Array} bytes
     */
    constructor(key, bytes) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_export);
            const len0 = WASM_VECTOR_LEN;
            wasm.glbmodel_new(retptr, key, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0;
            GlbModelFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
}
if (Symbol.dispose) GlbModel.prototype[Symbol.dispose] = GlbModel.prototype.free;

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

export class Model {
    static __wrap(ptr) {
        const obj = Object.create(Model.prototype);
        obj.__wbg_ptr = ptr;
        ModelFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ModelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_model_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    controls() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_controls(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float32Array}
     */
    cover() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_cover(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float32Array}
     */
    dye() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_dye(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float32Array}
     */
    fiber() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_fiber(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float64Array}
     */
    fittings() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_fittings(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {boolean} road
     * @returns {string}
     */
    fragment_shader(road) {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_fragment_shader(retptr, this.__wbg_ptr, road);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {boolean}
     */
    has_uv() {
        const ret = wasm.model_has_uv(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    hierarchy() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_hierarchy(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_indices(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {boolean}
     */
    is_spirit() {
        const ret = wasm.model_is_spirit(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    joints() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_joints(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {number | null} [enemy]
     * @returns {Float64Array}
     */
    lighting(enemy) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_lighting(retptr, this.__wbg_ptr, isLikeNone(enemy) ? Number.MAX_SAFE_INTEGER : (enemy) >>> 0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {string}
     */
    names() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_names(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_normals(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_positions(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {number}
     */
    radius() {
        const ret = wasm.model_radius(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Uint8Array}
     */
    surfaces() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_surfaces(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float64Array}
     */
    tip() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_tip(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {number}
     */
    tip_parent() {
        const ret = wasm.model_tip_parent(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    tuft() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_tuft(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {Float32Array}
     */
    uv() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_uv(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {string}
     */
    vertex_shader() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_vertex_shader(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint8Array}
     */
    weights() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.model_weights(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {boolean}
     */
    wide_indices() {
        const ret = wasm.model_wide_indices(this.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) Model.prototype[Symbol.dispose] = Model.prototype.free;

export class ModelStage {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ModelStageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_modelstage_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    available() {
        const ret = wasm.modelstage_available(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} w
     * @param {number} h
     * @param {number} x
     * @param {number} floor
     * @param {number} body
     * @param {number} t
     * @param {number} area
     * @param {number} scroll
     */
    begin(w, h, x, floor, body, t, area, scroll) {
        wasm.modelstage_begin(this.__wbg_ptr, w, h, x, floor, body, t, area, scroll);
    }
    /**
     * @param {number | null} [id]
     * @returns {any}
     */
    bladeSamples(id) {
        const ret = wasm.modelstage_bladeSamples(this.__wbg_ptr, isLikeNone(id) ? Number.MAX_SAFE_INTEGER : (id) >> 0);
        return takeObject(ret);
    }
    clear() {
        wasm.modelstage_clear(this.__wbg_ptr);
    }
    /**
     * @param {any} m
     * @param {number} clock
     * @param {boolean} locked
     */
    defeated(m, clock, locked) {
        wasm.modelstage_defeated(this.__wbg_ptr, addHeapObject(m), clock, locked);
    }
    /**
     * Right edge and height of the keeper as last drawn, for the camera.
     * @returns {any}
     */
    extent() {
        const ret = wasm.modelstage_extent(this.__wbg_ptr);
        return takeObject(ret);
    }
    /**
     * @param {any} overlay
     * @param {any} flame
     */
    flush(overlay, flame) {
        wasm.modelstage_flush(this.__wbg_ptr, addHeapObject(overlay), addHeapObject(flame));
    }
    /**
     * @param {any} motion
     * @returns {any}
     */
    foe(motion) {
        const ret = wasm.modelstage_foe(this.__wbg_ptr, addHeapObject(motion));
        return takeObject(ret);
    }
    /**
     * @param {any} frame
     * @param {number | null} [size]
     * @param {boolean | null} [menu]
     * @returns {any}
     */
    hero(frame, size, menu) {
        const ret = wasm.modelstage_hero(this.__wbg_ptr, addHeapObject(frame), !isLikeNone(size), isLikeNone(size) ? 0 : size, isLikeNone(menu) ? 0xFFFFFF : menu ? 1 : 0);
        return takeObject(ret);
    }
    /**
     * @param {GlbModel} model
     * @param {ImageBitmap[]} images
     */
    install(model, images) {
        _assertClass(model, GlbModel);
        const ptr0 = passArrayJsValueToWasm0(images, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.modelstage_install(this.__wbg_ptr, model.__wbg_ptr, ptr0, len0);
    }
    /**
     * Four edges for every limb and weapon in the picture.
     * @returns {Float64Array}
     */
    limbs() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.modelstage_limbs(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF64FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {CanvasRenderingContext2D} c
     * @param {boolean} reduced
     * @param {WebGL2RenderingContext} gl
     * @param {HTMLCanvasElement} layer
     * @param {boolean} aa
     */
    constructor(c, reduced, gl, layer, aa) {
        const ret = wasm.modelstage_new(addHeapObject(c), reduced, addHeapObject(gl), addHeapObject(layer), aa);
        this.__wbg_ptr = ret;
        ModelStageFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} w
     * @param {number} h
     * @param {number} floor
     * @param {number} size
     * @param {number} foe
     * @param {number} t
     */
    title(w, h, floor, size, foe, t) {
        wasm.modelstage_title(this.__wbg_ptr, w, h, floor, size, foe, t);
    }
    warm() {
        wasm.modelstage_warm(this.__wbg_ptr);
    }
}
if (Symbol.dispose) ModelStage.prototype[Symbol.dispose] = ModelStage.prototype.free;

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
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
            wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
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
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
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
            wasm.__wbindgen_export5(r0, r1 * 4, 4);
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

export class Scene {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SceneFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_scene_free(ptr, 0);
    }
    /**
     * @param {any} boss
     * @param {number} tick
     * @returns {any}
     */
    bossState(boss, tick) {
        try {
            const ret = wasm.scene_bossState(this.__wbg_ptr, addBorrowedObject(boss), tick);
            return takeObject(ret);
        } finally {
            heap[stack_pointer++] = undefined;
        }
    }
    /**
     * @param {any} _s
     * @returns {number}
     */
    contactStop(_s) {
        try {
            const ret = wasm.scene_contactStop(this.__wbg_ptr, addBorrowedObject(_s));
            return ret;
        } finally {
            heap[stack_pointer++] = undefined;
        }
    }
    /**
     * @param {CanvasRenderingContext2D} c
     * @param {any} models
     * @param {any} preference
     * @param {any} imprint
     * @param {any} landscape
     * @param {Array<any>} images
     * @param {boolean} reduced
     */
    constructor(c, models, preference, imprint, landscape, images, reduced) {
        const ret = wasm.scene_new(addHeapObject(c), addHeapObject(models), addHeapObject(preference), addHeapObject(imprint), addHeapObject(landscape), addHeapObject(images), reduced);
        this.__wbg_ptr = ret;
        SceneFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {any} s
     * @param {number} fraction
     * @param {number} _dt
     */
    paint(s, fraction, _dt) {
        try {
            wasm.scene_paint(this.__wbg_ptr, addBorrowedObject(s), fraction, _dt);
        } finally {
            heap[stack_pointer++] = undefined;
        }
    }
    /**
     * @param {boolean} skeletal
     * @param {any} sprites
     */
    renderer(skeletal, sprites) {
        wasm.scene_renderer(this.__wbg_ptr, skeletal, addHeapObject(sprites));
    }
    /**
     * @param {number} foe
     * @param {number} slot
     */
    reply(foe, slot) {
        wasm.scene_reply(this.__wbg_ptr, foe, slot);
    }
    reset() {
        wasm.scene_reset(this.__wbg_ptr);
    }
    resize() {
        wasm.scene_resize(this.__wbg_ptr);
    }
    /**
     * Whether the road under the runner is moving.
     * @returns {boolean}
     */
    roadRuns() {
        const ret = wasm.scene_roadRuns(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} t
     */
    title(t) {
        wasm.scene_title(this.__wbg_ptr, t);
    }
    /**
     * @param {any} s
     * @param {any} previous
     * @returns {Array<any>}
     */
    update(s, previous) {
        try {
            const ret = wasm.scene_update(this.__wbg_ptr, addBorrowedObject(s), addBorrowedObject(previous));
            return takeObject(ret);
        } finally {
            heap[stack_pointer++] = undefined;
            heap[stack_pointer++] = undefined;
        }
    }
}
if (Symbol.dispose) Scene.prototype[Symbol.dispose] = Scene.prototype.free;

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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
            wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
     * Medal earned before counters needed timing. Kept on disk, shown apart.
     * @param {number} id
     * @returns {Record | undefined}
     */
    legacy(id) {
        const ret = wasm.trialrecords_legacy(this.__wbg_ptr, id);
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
 * @param {any} m
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {any} blade
 * @param {any} opposing
 * @returns {any}
 */
export function anchorImpact(m, x, y, radius, blade, opposing) {
    const ret = wasm.anchorImpact(addHeapObject(m), x, y, radius, addHeapObject(blade), addHeapObject(opposing));
    return takeObject(ret);
}

/**
 * @param {number} kind
 * @param {number | null | undefined} keeper
 * @param {number} burn
 * @returns {number}
 */
export function ashHeight(kind, keeper, burn) {
    const ret = wasm.ashHeight(kind, !isLikeNone(keeper), isLikeNone(keeper) ? 0 : keeper, burn);
    return ret;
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
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function battleMist(c) {
    const ret = wasm.battleMist(addHeapObject(c));
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @param {any} dash_pass
 * @param {any} bounce
 * @returns {any}
 */
export function battlefield(c, reduced, dash_pass, bounce) {
    try {
        const ret = wasm.battlefield(addBorrowedObject(c), reduced, addHeapObject(dash_pass), addHeapObject(bounce));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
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
 * @param {any} vectors
 */
export function bindArtVectors(vectors) {
    wasm.bindArtVectors(addHeapObject(vectors));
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v3;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} f
 */
export function bindPosedRig(f) {
    wasm.bindPosedRig(addHeapObject(f));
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
 * @param {number} k
 * @returns {boolean}
 */
export function bladeStrike(k) {
    const ret = wasm.bladeStrike(k);
    return ret !== 0;
}

/**
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function blinkPrint(c) {
    try {
        const ret = wasm.blinkPrint(addBorrowedObject(c));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} strength
 */
export function bloodShock(c, x, y, radius, strength) {
    try {
        wasm.bloodShock(addBorrowedObject(c), x, y, radius, strength);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {number}
 */
export function bowDraw() {
    const ret = wasm.bowDraw();
    return ret;
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} v
 * @param {any} m
 * @param {number} age
 * @param {boolean} reduced
 */
export function breakSeal(c, v, m, age, reduced) {
    try {
        wasm.breakSeal(addBorrowedObject(c), addHeapObject(v), addHeapObject(m), age, reduced);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {Model}
 */
export function buildHero() {
    const ret = wasm.buildHero();
    return Model.__wrap(ret);
}

/**
 * @returns {Model}
 */
export function buildKitsune() {
    const ret = wasm.buildKitsune();
    return Model.__wrap(ret);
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
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @returns {any}
 */
export function canvasArt(c, reduced) {
    try {
        const ret = wasm.canvasArt(addBorrowedObject(c), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @returns {any}
 */
export function castPrints(c, reduced) {
    try {
        const ret = wasm.castPrints(addBorrowedObject(c), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} rig
 * @param {number} floor
 * @param {number} lift
 * @param {number} cast
 * @param {number} opacity
 * @param {boolean} snow
 */
export function castShadow(c, rig, floor, lift, cast, opacity, snow) {
    try {
        wasm.castShadow(addBorrowedObject(c), addHeapObject(rig), floor, lift, cast, opacity, snow);
    } finally {
        heap[stack_pointer++] = undefined;
    }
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
 * @param {number} n
 * @returns {number}
 */
export function clamp(n) {
    const ret = wasm.clamp(n);
    return ret;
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
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function combatAtmosphere(c) {
    try {
        const ret = wasm.combatAtmosphere(addBorrowedObject(c));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {any}
 */
export function combatColors() {
    const ret = wasm.combatColors();
    return takeObject(ret);
}

/**
 * @param {any} m
 * @returns {any}
 */
export function contactType(m) {
    const ret = wasm.contactType(addHeapObject(m));
    return takeObject(ret);
}

/**
 * @param {number} kind
 * @returns {Model}
 */
export function createEnemy(kind) {
    const ret = wasm.createEnemy(kind);
    return Model.__wrap(ret);
}

/**
 * @param {number} id
 * @returns {Model}
 */
export function createKeeper(id) {
    const ret = wasm.createKeeper(id);
    return Model.__wrap(ret);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {number}
 */
export function debrisDelay() {
    const ret = wasm.debrisDelay();
    return ret;
}

/**
 * @param {any} m
 * @returns {boolean}
 */
export function decisiveContact(m) {
    const ret = wasm.decisiveContact(addHeapObject(m));
    return ret !== 0;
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
 * @param {number} _t
 * @param {number} _x
 * @param {number} _ratio
 * @returns {number}
 */
export function duelDashOffset(_t, _x, _ratio) {
    const ret = wasm.duelDashOffset(_t, _x, _ratio);
    return ret;
}

/**
 * @returns {any}
 */
export function dustBank() {
    const ret = wasm.dustBank();
    return takeObject(ret);
}

/**
 * @param {number} n
 * @returns {number}
 */
export function ease(n) {
    const ret = wasm.ease(n);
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
 * @param {number} initial
 * @param {number} age
 * @returns {number}
 */
export function fallenKeeperCel(initial, age) {
    const ret = wasm.fallenKeeperCel(initial, age);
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
 * @param {number} caster
 * @param {number} remaining
 * @returns {number}
 */
export function fireWaveEdge(caster, remaining) {
    const ret = wasm.fireWaveEdge(caster, remaining);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} age
 * @param {number} ratio
 * @param {boolean} nine
 * @param {boolean} reduced
 * @returns {Float64Array}
 */
export function foxFlight(age, ratio, nine, reduced) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.foxFlight(retptr, age, ratio, nine, reduced);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {Uint32Array}
 */
export function foxMagic() {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.foxMagic(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayU32FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export5(r0, r1 * 4, 4);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {Float64Array}
 */
export function foxPlumes() {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.foxPlumes(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} age
 * @param {number} u
 * @param {number} charge
 * @param {number} release
 * @param {number} rise
 * @param {boolean} reduced
 * @param {number} slot
 * @returns {Float64Array}
 */
export function foxPose(age, u, charge, release, rise, reduced, slot) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.foxPose(retptr, age, u, charge, release, rise, reduced, slot);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF64FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {any} sheets
 * @returns {any}
 */
export function heroCels(sheets) {
    const ret = wasm.heroCels(addHeapObject(sheets));
    return takeObject(ret);
}

/**
 * @param {any} frame
 * @param {number} time
 * @param {boolean} menu
 * @param {boolean} _has_sampler
 * @param {number} vault
 * @returns {MotionPose}
 */
export function heroStance(frame, time, menu, _has_sampler, vault) {
    try {
        const ret = wasm.heroStance(addBorrowedObject(frame), time, menu, _has_sampler, vault);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} age
 * @param {number} hit
 * @param {number} resume
 * @param {number} duration
 * @returns {number}
 */
export function hitStop(age, hit, resume, duration) {
    const ret = wasm.hitStop(age, hit, resume, duration);
    return ret;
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
 * @param {any} m
 * @param {number} age
 * @returns {boolean}
 */
export function impactFrame(m, age) {
    const ret = wasm.impactFrame(addHeapObject(m), age);
    return ret !== 0;
}

/**
 * @param {any} m
 * @param {any} element
 * @returns {number}
 */
export function impactHue(m, element) {
    const ret = wasm.impactHue(addHeapObject(m), addHeapObject(element));
    return ret;
}

/**
 * @param {boolean} reduced
 * @returns {any}
 */
export function impactTrack(reduced) {
    const ret = wasm.impactTrack(reduced);
    return takeObject(ret);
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
 * @param {CanvasRenderingContext2D} c
 * @param {number} x
 * @param {number} y
 * @param {any} flash
 * @param {any} power
 */
export function impactVignette(c, x, y, flash, power) {
    try {
        wasm.impactVignette(addBorrowedObject(c), x, y, addHeapObject(flash), addHeapObject(power));
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {any} m
 * @returns {any}
 */
export function impactWeight(m) {
    const ret = wasm.impactWeight(addHeapObject(m));
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} frame
 * @param {number} _ratio
 */
export function inkBackdrop(c, frame, _ratio) {
    try {
        wasm.inkBackdrop(addBorrowedObject(c), addHeapObject(frame), _ratio);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} frame
 * @param {number} ratio
 */
export function inkContact(c, frame, ratio) {
    try {
        wasm.inkContact(addBorrowedObject(c), addHeapObject(frame), ratio);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {any} e
 * @param {number} time
 * @param {number} fraction
 * @param {number} incoming
 * @param {number} wound
 * @param {boolean} walk
 * @param {boolean} reduced
 * @returns {number}
 */
export function keeperCel(e, time, fraction, incoming, wound, walk, reduced) {
    try {
        const ret = wasm.keeperCel(addBorrowedObject(e), time, fraction, incoming, wound, walk, reduced);
        return ret >>> 0;
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {KeeperCells}
 */
export function keeperCells() {
    const ret = wasm.keeperCells();
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} atlas
 * @returns {any}
 */
export function keeperSprites(c, atlas) {
    const ret = wasm.keeperSprites(addHeapObject(c), addHeapObject(atlas));
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {HTMLImageElement} bg
 * @param {number} area
 * @param {number} w
 * @param {number} h
 * @param {number} scroll
 * @param {number} t
 * @param {any} art
 */
export function landmark(c, bg, area, w, h, scroll, t, art) {
    try {
        wasm.landmark(addBorrowedObject(c), addHeapObject(bg), area, w, h, scroll, t, addHeapObject(art));
    } finally {
        heap[stack_pointer++] = undefined;
    }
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
        }
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function mix(a, b, t) {
    const ret = wasm.mix(a, b, t);
    return ret;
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
 * @param {number} age
 * @param {number} _clock
 * @returns {number}
 */
export function moonRadius(age, _clock) {
    const ret = wasm.moonRadius(age, _clock);
    return ret;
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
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
 * @param {CanvasRenderingContext2D} c
 * @param {any} v
 * @param {boolean} reduced
 * @returns {any}
 */
export function overlays(c, v, reduced) {
    try {
        const ret = wasm.overlays(addBorrowedObject(c), addHeapObject(v), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} images
 * @param {any} skills
 * @returns {any}
 */
export function paintedSprites(c, images, skills) {
    const ret = wasm.paintedSprites(addHeapObject(c), addHeapObject(images), addHeapObject(skills));
    return takeObject(ret);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @param {any} p
 * @returns {any}
 */
export function project(p) {
    const ret = wasm.project(addHeapObject(p));
    return takeObject(ret);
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function rearImpact(c) {
    try {
        const ret = wasm.rearImpact(addBorrowedObject(c));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function roadDebris(c) {
    try {
        const ret = wasm.roadDebris(addBorrowedObject(c));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function roadShadow(c) {
    const ret = wasm.roadShadow(addHeapObject(c));
    return takeObject(ret);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(deferred1_0, deferred1_1, 1);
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
 * @param {CanvasRenderingContext2D} c
 * @param {any} tint
 * @param {number} strength
 */
export function signatureShade(c, tint, strength) {
    try {
        wasm.signatureShade(addBorrowedObject(c), addHeapObject(tint), strength);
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
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @returns {any}
 */
export function skillPlates(c, reduced) {
    try {
        const ret = wasm.skillPlates(addBorrowedObject(c), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {number} area
 * @returns {boolean}
 */
export function snowStage(area) {
    const ret = wasm.snowStage(area);
    return ret !== 0;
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
 * @param {CanvasRenderingContext2D} c
 * @param {any} v
 * @param {boolean} reduced
 * @returns {any}
 */
export function spectral(c, v, reduced) {
    const ret = wasm.spectral(addHeapObject(c), addHeapObject(v), reduced);
    return takeObject(ret);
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
 * @param {number} left
 * @returns {number}
 */
export function spellFlight(kind, left) {
    const ret = wasm.spellFlight(kind, left);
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
 * @param {any} scene
 * @param {number} pitch
 * @param {number} rise
 * @param {boolean} reduced
 * @param {any} model
 * @returns {any}
 */
export function spiritRig(scene, pitch, rise, reduced, model) {
    const ret = wasm.spiritRig(addHeapObject(scene), pitch, rise, reduced, addHeapObject(model));
    return takeObject(ret);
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @returns {any}
 */
export function stageLight(c, reduced) {
    try {
        const ret = wasm.stageLight(addBorrowedObject(c), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @returns {number}
 */
export function stagePitch() {
    const ret = wasm.stagePitch();
    return ret;
}

/**
 * @returns {number}
 */
export function stageRise() {
    const ret = wasm.stageRise();
    return ret;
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
 * @param {Battle} sim
 * @param {Renderer} view
 * @param {Function} count_play
 * @param {AppBridge} bridge
 */
export function start_app(sim, view, count_play, bridge) {
    wasm.start_app(addHeapObject(sim), addHeapObject(view), addHeapObject(count_play), addHeapObject(bridge));
}

/**
 * @returns {number}
 */
export function steamDuration() {
    const ret = wasm.steamDuration();
    return ret;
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
        wasm.__wbindgen_export5(r0, r1 * 8, 8);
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
        wasm.__wbindgen_export5(r0, r1 * 4, 4);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @param {number} area
 * @returns {number}
 */
export function sunSide(area) {
    const ret = wasm.sunSide(area);
    return ret;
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
 * @param {number} kind
 * @param {any} x
 * @param {any} y
 * @param {any} radius
 * @param {any} seed
 * @param {any} sky
 * @param {any} lantern
 * @returns {any}
 */
export function terracePrint(kind, x, y, radius, seed, sky, lantern) {
    const ret = wasm.terracePrint(kind, addHeapObject(x), addHeapObject(y), addHeapObject(radius), addHeapObject(seed), addHeapObject(sky), addHeapObject(lantern));
    return takeObject(ret);
}

/**
 * @param {any} stone_art
 * @param {any} bank
 * @param {any} props
 * @returns {any}
 */
export function terrain(stone_art, bank, props) {
    const ret = wasm.terrain(addHeapObject(stone_art), addHeapObject(bank), addHeapObject(props));
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {boolean} reduced
 * @returns {any}
 */
export function tideCrest(c, reduced) {
    try {
        const ret = wasm.tideCrest(addBorrowedObject(c), reduced);
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
}

/**
 * @param {CanvasRenderingContext2D} c
 * @returns {any}
 */
export function tideReflection(c) {
    try {
        const ret = wasm.tideReflection(addBorrowedObject(c));
        return takeObject(ret);
    } finally {
        heap[stack_pointer++] = undefined;
    }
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
            wasm.__wbindgen_export5(r0, r1 * 1, 1);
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
 * @param {any} e
 * @param {number} fraction
 * @param {boolean} primary
 * @returns {number}
 */
export function warningGain(e, fraction, primary) {
    const ret = wasm.warningGain(addHeapObject(e), fraction, primary);
    return ret;
}

/**
 * @param {any} e
 * @param {number} fraction
 * @returns {any}
 */
export function warningPhase(e, fraction) {
    const ret = wasm.warningPhase(addHeapObject(e), fraction);
    return takeObject(ret);
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {any} e
 * @param {number} fraction
 */
export function warningRim(c, e, fraction) {
    try {
        wasm.warningRim(addBorrowedObject(c), addHeapObject(e), fraction);
    } finally {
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
        __wbg___wbindgen_boolean_get_1a45e2c38d4d41b9: function(arg0) {
            const v = getObject(arg0);
            const ret = typeof(v) === 'boolean' ? v : undefined;
            return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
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
        __wbg___wbindgen_is_function_754e9f305ff6029e: function(arg0) {
            const ret = typeof(getObject(arg0)) === 'function';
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
        __wbg___wbindgen_rethrow_c4d99b4b53265290: function(arg0) {
            throw takeObject(arg0);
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
        __wbg__wbg_cb_unref_61db23ac97f16c31: function(arg0) {
            getObject(arg0)._wbg_cb_unref();
        },
        __wbg_a_0bab5b613c8a0c17: function(arg0) {
            const ret = getObject(arg0).a;
            return ret;
        },
        __wbg_activeElement_63a85ac417bbb8d3: function(arg0) {
            const ret = getObject(arg0).activeElement;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_activeTexture_7a0d6fe7120979ce: function(arg0, arg1) {
            getObject(arg0).activeTexture(arg1 >>> 0);
        },
        __wbg_addColorStop_327b92fde5be2a67: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            getObject(arg0).addColorStop(arg1, getStringFromWasm0(arg2, arg3));
        }, arguments); },
        __wbg_addEventListener_8dc53022cafa13bf: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).addEventListener(getStringFromWasm0(arg1, arg2), getObject(arg3), arg4 !== 0);
        }, arguments); },
        __wbg_advance_c35e41cd1b8b5e9c: function(arg0, arg1) {
            getObject(arg0).advance(arg1);
        },
        __wbg_altKey_4efe9bf67d712839: function(arg0) {
            const ret = getObject(arg0).altKey;
            return ret;
        },
        __wbg_animate_67e75c89968e1232: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).animate(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        },
        __wbg_appendChild_364435158a70bd03: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).appendChild(getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_apply_292b6d94e4f92b15: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).apply(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_arc_459853c0f4f7283b: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).arc(arg1, arg2, arg3, arg4, arg5, arg6 !== 0);
        }, arguments); },
        __wbg_arc_4da0a683222de83f: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5) {
            getObject(arg0).arc(arg1, arg2, arg3, arg4, arg5);
        }, arguments); },
        __wbg_arc_666e3efb470f705c: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5) {
            getObject(arg0).arc(arg1, arg2, arg3, arg4, arg5);
        }, arguments); },
        __wbg_assign_671cc7293104db6d: function(arg0, arg1) {
            const ret = Object.assign(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_atan2_3535bd8702b2dcae: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_attachShader_5c6a46e7c0fc637a: function(arg0, arg1, arg2) {
            getObject(arg0).attachShader(getObject(arg1), getObject(arg2));
        },
        __wbg_attack_ef0231adf30bde5f: function(arg0) {
            const ret = getObject(arg0).attack;
            return addHeapObject(ret);
        },
        __wbg_b_03b8865d64007ab0: function(arg0) {
            const ret = getObject(arg0).b;
            return ret;
        },
        __wbg_beginPath_1da975fa79b7c1b9: function(arg0) {
            getObject(arg0).beginPath();
        },
        __wbg_bezierCurveTo_db8436369e181c44: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).bezierCurveTo(arg1, arg2, arg3, arg4, arg5, arg6);
        },
        __wbg_bindBuffer_3841df88ccee4ed0: function(arg0, arg1, arg2) {
            getObject(arg0).bindBuffer(arg1 >>> 0, getObject(arg2));
        },
        __wbg_bindTexture_28d1d695d4801955: function(arg0, arg1, arg2) {
            getObject(arg0).bindTexture(arg1 >>> 0, getObject(arg2));
        },
        __wbg_bindVertexArray_4f2f0a7892280041: function(arg0, arg1) {
            getObject(arg0).bindVertexArray(getObject(arg1));
        },
        __wbg_blendFuncSeparate_bdc7f9846e27b1be: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).blendFuncSeparate(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
        },
        __wbg_blur_fa177adf4bb4d43a: function() { return handleError(function (arg0) {
            getObject(arg0).blur();
        }, arguments); },
        __wbg_body_7d5b1a2ac7f2c821: function(arg0) {
            const ret = getObject(arg0).body;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_bossState_6950888e996ea85c: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).bossState(getObject(arg1), arg2);
            return addHeapObject(ret);
        },
        __wbg_bufferData_f0837cec09725cc0: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).bufferData(arg1 >>> 0, getObject(arg2), arg3 >>> 0);
        },
        __wbg_buffer_a1f116eb4fdb1531: function(arg0) {
            const ret = getObject(arg0).buffer;
            return addHeapObject(ret);
        },
        __wbg_button_f3dc4c82e6ee9a0c: function(arg0) {
            const ret = getObject(arg0).button;
            return ret;
        },
        __wbg_c_dde0a63a735c50bd: function(arg0) {
            const ret = getObject(arg0).c;
            return ret;
        },
        __wbg_call_40e4174f169eaca7: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).call(getObject(arg1), getObject(arg2), getObject(arg3));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_call_6e37a87ff352da3d: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            const ret = getObject(arg0).call(getObject(arg1), getObject(arg2), getObject(arg3), getObject(arg4));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_call_8a89609d89f6608a: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).call(getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_call_9c758de292015997: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).call(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_canCast_f1d5f109d5dc79e7: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).canCast(getObject(arg1), arg2 >>> 0);
            return ret;
        },
        __wbg_canTarget_0477e17de8e6904e: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).canTarget(getObject(arg1), arg2 >>> 0);
            return ret;
        },
        __wbg_cancel_80d2b09af455a778: function(arg0) {
            getObject(arg0).cancel();
        },
        __wbg_canvas_82eeb51f6e789c46: function(arg0) {
            const ret = getObject(arg0).canvas;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_chainStopped_52ab7553849a8efe: function(arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).chainStopped(arg1, getObject(arg2), arg3);
            return ret;
        },
        __wbg_checked_08fc50bf12676638: function(arg0) {
            const ret = getObject(arg0).checked;
            return ret;
        },
        __wbg_checkpoint_8f7dcc45efb5892d: function(arg0, arg1) {
            const ret = getObject(arg0).checkpoint(getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_children_9ae5baa88ab73d20: function(arg0) {
            const ret = getObject(arg0).children;
            return addHeapObject(ret);
        },
        __wbg_choose_b83ecf056b4edfb8: function(arg0, arg1) {
            const ret = getObject(arg0).choose(arg1 >>> 0);
            return ret;
        },
        __wbg_classList_0b8ee0b50be29141: function(arg0) {
            const ret = getObject(arg0).classList;
            return addHeapObject(ret);
        },
        __wbg_clearRect_c6c4586d143d768c: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).clearRect(arg1, arg2, arg3, arg4);
        },
        __wbg_clearTimeout_4f7dad1647aa1690: function(arg0, arg1) {
            getObject(arg0).clearTimeout(arg1);
        },
        __wbg_clear_a9bb0742cea539be: function(arg0, arg1) {
            getObject(arg0).clear(arg1 >>> 0);
        },
        __wbg_clientHeight_a7262e398342b986: function(arg0) {
            const ret = getObject(arg0).clientHeight;
            return ret;
        },
        __wbg_clip_27f691176e057da4: function(arg0, arg1) {
            getObject(arg0).clip(getObject(arg1));
        },
        __wbg_clip_512aa0849d54e0d5: function(arg0) {
            getObject(arg0).clip();
        },
        __wbg_clip_d40867f1434dd89d: function(arg0, arg1) {
            getObject(arg0).clip(__wbindgen_enum_CanvasWindingRule[arg1]);
        },
        __wbg_closePath_6a67796205fda3c8: function(arg0) {
            getObject(arg0).closePath();
        },
        __wbg_closePath_feb6248b93c722e2: function(arg0) {
            getObject(arg0).closePath();
        },
        __wbg_close_534104585a48ef69: function(arg0) {
            getObject(arg0).close();
        },
        __wbg_closest_d8bee0814e70d0eb: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).closest(getStringFromWasm0(arg1, arg2));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        }, arguments); },
        __wbg_compileShader_ec8d5eb7f2b70a48: function(arg0, arg1) {
            getObject(arg0).compileShader(getObject(arg1));
        },
        __wbg_connect_53201ae9f5eb3151: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).connect(getObject(arg1));
        }, arguments); },
        __wbg_connect_830d29a6ac4bac44: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).connect(getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_construct_e0f002bb615dbba1: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.construct(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_copyToChannel_7317c18cc9a3840a: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            getObject(arg0).copyToChannel(getArrayF32FromWasm0(arg1, arg2), arg3);
        }, arguments); },
        __wbg_cos_67cc9b0e32fb7098: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_createBiquadFilter_ebdd23ae00406fe9: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createBiquadFilter();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createBufferSource_d0764ce83853dbc2: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createBufferSource();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createBuffer_333d6aae40284594: function(arg0) {
            const ret = getObject(arg0).createBuffer();
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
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
        __wbg_createElement_c3c16a9aa7f5cc74: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).createElement(getStringFromWasm0(arg1, arg2));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createGain_81d07b311ee2dece: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createGain();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createLinearGradient_420cb52eeee8a7b5: function(arg0, arg1, arg2, arg3, arg4) {
            const ret = getObject(arg0).createLinearGradient(arg1, arg2, arg3, arg4);
            return addHeapObject(ret);
        },
        __wbg_createOscillator_fa238ead4b94f90b: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createOscillator();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createProgram_b48c3323af547213: function(arg0) {
            const ret = getObject(arg0).createProgram();
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_createRadialGradient_50fd152eec9510d1: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            const ret = getObject(arg0).createRadialGradient(arg1, arg2, arg3, arg4, arg5, arg6);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createShader_383b3295276271d2: function(arg0, arg1) {
            const ret = getObject(arg0).createShader(arg1 >>> 0);
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_createStereoPanner_a96bbada5121f6c7: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createStereoPanner();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_createTexture_d6e2c1f04a554a15: function(arg0) {
            const ret = getObject(arg0).createTexture();
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_createVertexArray_febd1d11636d15ad: function(arg0) {
            const ret = getObject(arg0).createVertexArray();
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_createWaveShaper_1a410cdc5ddbbd52: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).createWaveShaper();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_ctrlKey_1cae6780759a470d: function(arg0) {
            const ret = getObject(arg0).ctrlKey;
            return ret;
        },
        __wbg_cullFace_c6b39a55ccade015: function(arg0, arg1) {
            getObject(arg0).cullFace(arg1 >>> 0);
        },
        __wbg_currentTime_a4d3efb508480f4d: function(arg0) {
            const ret = getObject(arg0).currentTime;
            return ret;
        },
        __wbg_d_969bd33074fbbf0b: function(arg0) {
            const ret = getObject(arg0).d;
            return ret;
        },
        __wbg_deleteShader_944accd60733a9cb: function(arg0, arg1) {
            getObject(arg0).deleteShader(getObject(arg1));
        },
        __wbg_depthFunc_d7102b620031da85: function(arg0, arg1) {
            getObject(arg0).depthFunc(arg1 >>> 0);
        },
        __wbg_depthMask_95332b64c5ef8b45: function(arg0, arg1) {
            getObject(arg0).depthMask(arg1 !== 0);
        },
        __wbg_detail_0c5e4fe5bceef66e: function(arg0) {
            const ret = getObject(arg0).detail;
            return ret;
        },
        __wbg_devicePixelRatio_dab1a0b7ea57b26a: function(arg0) {
            const ret = getObject(arg0).devicePixelRatio;
            return ret;
        },
        __wbg_disable_6b825656c54f5646: function(arg0, arg1) {
            getObject(arg0).disable(arg1 >>> 0);
        },
        __wbg_documentElement_19b770919f3ea991: function(arg0) {
            const ret = getObject(arg0).documentElement;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_document_aceb08cd6489baf5: function(arg0) {
            const ret = getObject(arg0).document;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_drawElements_23ec4847dad548e0: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).drawElements(arg1 >>> 0, arg2, arg3 >>> 0, arg4);
        },
        __wbg_drawImage_32f6ef2b99e34e96: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5) {
            getObject(arg0).drawImage(getObject(arg1), arg2, arg3, arg4, arg5);
        }, arguments); },
        __wbg_drawImage_5672faddb3fa4b97: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
            getObject(arg0).drawImage(getObject(arg1), arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9);
        }, arguments); },
        __wbg_drawImage_92a28897b8ab19b6: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5) {
            getObject(arg0).drawImage(getObject(arg1), arg2, arg3, arg4, arg5);
        }, arguments); },
        __wbg_drawImage_f2104e9f31510175: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            getObject(arg0).drawImage(getObject(arg1), arg2, arg3);
        }, arguments); },
        __wbg_duration_cae492342faac598: function(arg0) {
            const ret = getObject(arg0).duration;
            return ret;
        },
        __wbg_e_19c7243068c6cef7: function(arg0) {
            const ret = getObject(arg0).e;
            return ret;
        },
        __wbg_ellipse_3fbf05a162a6d8bd: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
            getObject(arg0).ellipse(arg1, arg2, arg3, arg4, arg5, arg6, arg7);
        }, arguments); },
        __wbg_enableVertexAttribArray_cc09a0312b6adee5: function(arg0, arg1) {
            getObject(arg0).enableVertexAttribArray(arg1 >>> 0);
        },
        __wbg_enable_08bdb0a9f12181df: function(arg0, arg1) {
            getObject(arg0).enable(arg1 !== 0);
        },
        __wbg_enable_1928c361308989d5: function(arg0, arg1) {
            getObject(arg0).enable(arg1 >>> 0);
        },
        __wbg_encounter_ca04c5827d65380f: function(arg0, arg1) {
            const ret = getObject(arg0).encounter(getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_exp_a8d3fe1b16ee4e89: function(arg0) {
            const ret = Math.exp(arg0);
            return ret;
        },
        __wbg_exponentialRampToValueAtTime_02fb2e8f01b13d13: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).exponentialRampToValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_f_863dd86d113e98ef: function(arg0) {
            const ret = getObject(arg0).f;
            return ret;
        },
        __wbg_fillRect_3916c35e6834cd1b: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).fillRect(arg1, arg2, arg3, arg4);
        },
        __wbg_fillText_9a0aa2acf11b7d03: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).fillText(getStringFromWasm0(arg1, arg2), arg3, arg4);
        }, arguments); },
        __wbg_fill_89f1861a714c9bcd: function(arg0, arg1) {
            getObject(arg0).fill(getObject(arg1));
        },
        __wbg_fill_e9ef1c011f58f948: function(arg0) {
            getObject(arg0).fill();
        },
        __wbg_focus_967a49e0808c4162: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).focus(getObject(arg1));
        }, arguments); },
        __wbg_focus_a3a6c806c5bccea1: function() { return handleError(function (arg0) {
            getObject(arg0).focus();
        }, arguments); },
        __wbg_frequency_9a7661fdc5380d42: function(arg0) {
            const ret = getObject(arg0).frequency;
            return addHeapObject(ret);
        },
        __wbg_frequency_d3e9e5c82f90d559: function(arg0) {
            const ret = getObject(arg0).frequency;
            return addHeapObject(ret);
        },
        __wbg_from_d300fe49deab18f5: function(arg0) {
            const ret = Array.from(getObject(arg0));
            return addHeapObject(ret);
        },
        __wbg_frontFace_213f25fadfde9560: function(arg0, arg1) {
            getObject(arg0).frontFace(arg1 >>> 0);
        },
        __wbg_gain_7497576c3b6950e0: function(arg0) {
            const ret = getObject(arg0).gain;
            return addHeapObject(ret);
        },
        __wbg_generateMipmap_1403959fc241438f: function(arg0, arg1) {
            getObject(arg0).generateMipmap(arg1 >>> 0);
        },
        __wbg_getActiveUniform_3a275fd8fdf7a327: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).getActiveUniform(getObject(arg1), arg2 >>> 0);
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_getAttribLocation_350b695184a0ae25: function(arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).getAttribLocation(getObject(arg1), getStringFromWasm0(arg2, arg3));
            return ret;
        },
        __wbg_getAttribute_27f7a0d74339fd41: function(arg0, arg1, arg2, arg3) {
            const ret = getObject(arg1).getAttribute(getStringFromWasm0(arg2, arg3));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_getContext_469d34698d869fc1: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).getContext(getStringFromWasm0(arg1, arg2));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        }, arguments); },
        __wbg_getElementById_c35b4b7d270d161d: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).getElementById(getStringFromWasm0(arg1, arg2));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_getItem_4f09713b84e02011: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg1).getItem(getStringFromWasm0(arg2, arg3));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        }, arguments); },
        __wbg_getProgramInfoLog_2f9cfcecc4f772e1: function(arg0, arg1, arg2) {
            const ret = getObject(arg1).getProgramInfoLog(getObject(arg2));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_getProgramParameter_08beabb2736d5769: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).getProgramParameter(getObject(arg1), arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_getPropertyValue_dbbb77f232017e4d: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg1).getPropertyValue(getStringFromWasm0(arg2, arg3));
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        }, arguments); },
        __wbg_getShaderInfoLog_510365af17f29a35: function(arg0, arg1, arg2) {
            const ret = getObject(arg1).getShaderInfoLog(getObject(arg2));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_getShaderParameter_84daef80cb0e259f: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).getShaderParameter(getObject(arg1), arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_getTransform_ac05bfa6261cf4e6: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).getTransform();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_getUniformLocation_f9774d4f157f5914: function(arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).getUniformLocation(getObject(arg1), getStringFromWasm0(arg2, arg3));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_get_2b48c7d0d006a781: function(arg0, arg1) {
            const ret = getObject(arg0)[arg1 >>> 0];
            return addHeapObject(ret);
        },
        __wbg_get_cb935c1402921898: function(arg0, arg1) {
            const ret = getObject(arg0)[arg1 >>> 0];
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_get_de53e3d892f14012: function(arg0, arg1) {
            const ret = getObject(arg0).get(getObject(arg1));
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
        __wbg_globalAlpha_ad20171dfc78a131: function(arg0) {
            const ret = getObject(arg0).globalAlpha;
            return ret;
        },
        __wbg_has_06ad6b692248e431: function(arg0, arg1) {
            const ret = getObject(arg0).has(getObject(arg1));
            return ret;
        },
        __wbg_height_d291aa29a1d783ee: function(arg0) {
            const ret = getObject(arg0).height;
            return ret;
        },
        __wbg_height_ef5b5950872773b5: function(arg0) {
            const ret = getObject(arg0).height;
            return ret;
        },
        __wbg_hidden_3ee33107d5a58db0: function(arg0) {
            const ret = getObject(arg0).hidden;
            return ret;
        },
        __wbg_hidden_c191ab678665d0e8: function(arg0) {
            const ret = getObject(arg0).hidden;
            return ret;
        },
        __wbg_hypot_40e9aa010d14d388: function(arg0, arg1) {
            const ret = Math.hypot(arg0, arg1);
            return ret;
        },
        __wbg_id_3c85189284ee6544: function(arg0, arg1) {
            const ret = getObject(arg1).id;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_inert_0bd91a1cdd1e743d: function(arg0) {
            const ret = getObject(arg0).inert;
            return ret;
        },
        __wbg_initial_1d2e004a4e4d35ad: function(arg0) {
            const ret = getObject(arg0).initial;
            return addHeapObject(ret);
        },
        __wbg_instanceof_Element_73566cb5986eac3a: function(arg0) {
            let result;
            try {
                result = getObject(arg0) instanceof Element;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_HtmlElement_9d326f7a42217802: function(arg0) {
            let result;
            try {
                result = getObject(arg0) instanceof HTMLElement;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Window_e093be59ee9a8e14: function(arg0) {
            let result;
            try {
                result = getObject(arg0) instanceof Window;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_isArray_67c2c9c4313f4448: function(arg0) {
            const ret = Array.isArray(getObject(arg0));
            return ret;
        },
        __wbg_isContextLost_3a33b7be15b60f13: function(arg0) {
            const ret = getObject(arg0).isContextLost();
            return ret;
        },
        __wbg_is_4801976d24bcae5b: function(arg0, arg1) {
            const ret = Object.is(getObject(arg0), getObject(arg1));
            return ret;
        },
        __wbg_item_d4f14947933118b1: function(arg0, arg1) {
            const ret = getObject(arg0).item(arg1 >>> 0);
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_key_df6a54e3e036c3fe: function(arg0, arg1) {
            const ret = getObject(arg1).key;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_knee_b3454011b51ac167: function(arg0) {
            const ret = getObject(arg0).knee;
            return addHeapObject(ret);
        },
        __wbg_length_27cfc5149a8eb2e7: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_length_33096ac1966bb961: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_length_66f1a4b2e9026940: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_length_db56f8a080ec92d6: function(arg0) {
            const ret = getObject(arg0).length;
            return ret;
        },
        __wbg_lineTo_1c1d0e0fabd76dd5: function(arg0, arg1, arg2) {
            getObject(arg0).lineTo(arg1, arg2);
        },
        __wbg_lineTo_9063aa62d7ac88af: function(arg0, arg1, arg2) {
            getObject(arg0).lineTo(arg1, arg2);
        },
        __wbg_linearRampToValueAtTime_9598a3b6e3c6cc57: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).linearRampToValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_linkProgram_fe2b1bf26336c4a5: function(arg0, arg1) {
            getObject(arg0).linkProgram(getObject(arg1));
        },
        __wbg_localStorage_a1773c6a8a951c81: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).localStorage;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        }, arguments); },
        __wbg_lock_e3f8243212dcf2c0: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).lock(__wbindgen_enum_OrientationLockType[arg1]);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_matchMedia_072e51dea8ac78bd: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).matchMedia(getStringFromWasm0(arg1, arg2));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        }, arguments); },
        __wbg_matches_2e67d4c454e23c6b: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).matches(getStringFromWasm0(arg1, arg2));
            return ret;
        }, arguments); },
        __wbg_matches_2f598e82be2a8afc: function(arg0) {
            const ret = getObject(arg0).matches;
            return ret;
        },
        __wbg_metaKey_d2a47aa621ff2c45: function(arg0) {
            const ret = getObject(arg0).metaKey;
            return ret;
        },
        __wbg_moveTo_2e46162f2f725c65: function(arg0, arg1, arg2) {
            getObject(arg0).moveTo(arg1, arg2);
        },
        __wbg_moveTo_3356d453f2b376d1: function(arg0, arg1, arg2) {
            getObject(arg0).moveTo(arg1, arg2);
        },
        __wbg_name_b7fa2500fc153b89: function(arg0, arg1) {
            const ret = getObject(arg1).name;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_new_31ac8633a73459af: function() { return handleError(function (arg0) {
            const ret = new ResizeObserver(getObject(arg0));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_new_636c1ab4af83bb29: function() { return handleError(function () {
            const ret = new Path2D();
            return addHeapObject(ret);
        }, arguments); },
        __wbg_new_687e6e45fb06b228: function() {
            const ret = new WeakMap();
            return addHeapObject(ret);
        },
        __wbg_new_ce1ab61c1c2b300d: function() {
            const ret = new Object();
            return addHeapObject(ret);
        },
        __wbg_new_d90091b82fdf5b91: function() {
            const ret = new Array();
            return addHeapObject(ret);
        },
        __wbg_new_from_slice_18fa1f71286d66b8: function(arg0, arg1) {
            const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
            return addHeapObject(ret);
        },
        __wbg_new_from_slice_3c93d0bc613de8f0: function(arg0, arg1) {
            const ret = new Float64Array(getArrayF64FromWasm0(arg0, arg1));
            return addHeapObject(ret);
        },
        __wbg_new_from_slice_47be4219028de35d: function(arg0, arg1) {
            const ret = new Uint32Array(getArrayU32FromWasm0(arg0, arg1));
            return addHeapObject(ret);
        },
        __wbg_new_from_slice_956df4f769fb782c: function(arg0, arg1) {
            const ret = new Float32Array(getArrayF32FromWasm0(arg0, arg1));
            return addHeapObject(ret);
        },
        __wbg_new_with_byte_offset_and_length_38cea5bf82674a3a: function(arg0, arg1, arg2) {
            const ret = new Int32Array(getObject(arg0), arg1 >>> 0, arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_new_with_path_string_35409869c1a21a32: function() { return handleError(function (arg0, arg1) {
            const ret = new Path2D(getStringFromWasm0(arg0, arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_now_f565250295e2d180: function(arg0) {
            const ret = getObject(arg0).now();
            return ret;
        },
        __wbg_observe_85023e8cba523492: function(arg0, arg1) {
            getObject(arg0).observe(getObject(arg1));
        },
        __wbg_of_57145fdec12d159f: function(arg0) {
            const ret = Array.of(getObject(arg0));
            return addHeapObject(ret);
        },
        __wbg_of_f34f1ce50f299ee9: function(arg0, arg1) {
            const ret = Array.of(getObject(arg0), getObject(arg1));
            return addHeapObject(ret);
        },
        __wbg_open_e96a1001ae01b5aa: function(arg0) {
            const ret = getObject(arg0).open;
            return ret;
        },
        __wbg_orientation_95c50816250b5f7c: function(arg0) {
            const ret = getObject(arg0).orientation;
            return addHeapObject(ret);
        },
        __wbg_paint_4fbbc738cc400073: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).paint(getObject(arg1), arg2, arg3);
        },
        __wbg_pan_7768605bd0c6f651: function(arg0) {
            const ret = getObject(arg0).pan;
            return addHeapObject(ret);
        },
        __wbg_parse_03863847d06c4e89: function() { return handleError(function (arg0, arg1) {
            const ret = JSON.parse(getStringFromWasm0(arg0, arg1));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_performance_68499ca0718837f5: function(arg0) {
            const ret = getObject(arg0).performance;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_playbackRate_4559723d3fe830a5: function(arg0) {
            const ret = getObject(arg0).playbackRate;
            return addHeapObject(ret);
        },
        __wbg_pointerType_2da062eba6f661c0: function(arg0, arg1) {
            const ret = getObject(arg1).pointerType;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_pow_e5e9dc49b4dfbe48: function(arg0, arg1) {
            const ret = Math.pow(arg0, arg1);
            return ret;
        },
        __wbg_preventDefault_4902f41a1b31bedd: function(arg0) {
            getObject(arg0).preventDefault();
        },
        __wbg_promptFor_3f169481301c0cde: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).promptFor(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        },
        __wbg_prototypesetcall_3560ffd2e7034ba8: function(arg0, arg1, arg2) {
            Int32Array.prototype.set.call(getArrayI32FromWasm0(arg0, arg1), getObject(arg2));
        },
        __wbg_prototypesetcall_d1ae8885a2e9d458: function(arg0, arg1, arg2) {
            Float64Array.prototype.set.call(getArrayF64FromWasm0(arg0, arg1), getObject(arg2));
        },
        __wbg_push_a6822215aa43e71c: function(arg0, arg1) {
            const ret = getObject(arg0).push(getObject(arg1));
            return ret;
        },
        __wbg_quadraticCurveTo_6c803a7678029e24: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).quadraticCurveTo(arg1, arg2, arg3, arg4);
        },
        __wbg_quadraticCurveTo_a14b2502c76ad193: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).quadraticCurveTo(arg1, arg2, arg3, arg4);
        },
        __wbg_querySelectorAll_4dcc230a2f8a2498: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).querySelectorAll(getStringFromWasm0(arg1, arg2));
            return addHeapObject(ret);
        }, arguments); },
        __wbg_querySelector_47503871cb83f294: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).querySelector(getStringFromWasm0(arg1, arg2));
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        }, arguments); },
        __wbg_random_33cfffca5c784d5e: function() {
            const ret = Math.random();
            return ret;
        },
        __wbg_ratio_838464b3382158ba: function(arg0) {
            const ret = getObject(arg0).ratio;
            return addHeapObject(ret);
        },
        __wbg_read_c60066f9ccc5e661: function(arg0) {
            const ret = getObject(arg0).read();
            return addHeapObject(ret);
        },
        __wbg_rect_72dd146afd51fd1d: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).rect(arg1, arg2, arg3, arg4);
        },
        __wbg_release_848a8e3454e39141: function(arg0) {
            const ret = getObject(arg0).release;
            return addHeapObject(ret);
        },
        __wbg_remove_f3fdf26d49490e53: function(arg0) {
            getObject(arg0).remove();
        },
        __wbg_repeat_136a627581271bd3: function(arg0) {
            const ret = getObject(arg0).repeat;
            return ret;
        },
        __wbg_reply_852b28c9bd4d4ba3: function(arg0, arg1, arg2) {
            getObject(arg0).reply(arg1, arg2 >>> 0);
        },
        __wbg_requestAnimationFrame_72bbc2f340fc7a29: function() { return handleError(function (arg0, arg1) {
            const ret = getObject(arg0).requestAnimationFrame(getObject(arg1));
            return ret;
        }, arguments); },
        __wbg_resetTransform_59d711d42055aa3d: function() { return handleError(function (arg0) {
            getObject(arg0).resetTransform();
        }, arguments); },
        __wbg_reset_0116006acedfa160: function(arg0) {
            getObject(arg0).reset();
        },
        __wbg_reset_d2e204bf92e9832b: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).reset(arg1 >>> 0, getArrayU8FromWasm0(arg2, arg3));
        },
        __wbg_resize_cef2eb1713a1e965: function(arg0) {
            getObject(arg0).resize();
        },
        __wbg_restore_277c694714bd2efe: function(arg0, arg1) {
            const ret = getObject(arg0).restore(takeObject(arg1));
            return ret;
        },
        __wbg_restore_35d33f272777a212: function(arg0) {
            getObject(arg0).restore();
        },
        __wbg_roadRuns_88f423ef11e9ac6d: function(arg0) {
            const ret = getObject(arg0).roadRuns();
            return ret;
        },
        __wbg_rotate_404ece42a9f2263d: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).rotate(arg1);
        }, arguments); },
        __wbg_round_9ca185967d3626e1: function(arg0) {
            const ret = Math.round(arg0);
            return ret;
        },
        __wbg_sampleRate_10deca64809a87ee: function(arg0) {
            const ret = getObject(arg0).sampleRate;
            return ret;
        },
        __wbg_sampleRate_fc35e69e92729303: function(arg0) {
            const ret = getObject(arg0).sampleRate;
            return ret;
        },
        __wbg_save_68f5eeb339f23c7c: function(arg0) {
            getObject(arg0).save();
        },
        __wbg_save_ab279aa4c78e4513: function(arg0) {
            const ret = getObject(arg0).save();
            return addHeapObject(ret);
        },
        __wbg_save_e8d837ef098cd6fc: function(arg0) {
            getObject(arg0).save();
        },
        __wbg_scale_28884a905dff3c86: function() { return handleError(function (arg0, arg1, arg2) {
            getObject(arg0).scale(arg1, arg2);
        }, arguments); },
        __wbg_screen_b285d1a542fad185: function() { return handleError(function (arg0) {
            const ret = getObject(arg0).screen;
            return addHeapObject(ret);
        }, arguments); },
        __wbg_scrollHeight_2c87ecaf755229ee: function(arg0) {
            const ret = getObject(arg0).scrollHeight;
            return ret;
        },
        __wbg_scrollTop_a7ae07fae76663e3: function(arg0) {
            const ret = getObject(arg0).scrollTop;
            return ret;
        },
        __wbg_setAttribute_5b695d1c3be2e3e6: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).setAttribute(getStringFromWasm0(arg1, arg2), getStringFromWasm0(arg3, arg4));
        }, arguments); },
        __wbg_setItem_bb2b8d07227815d5: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).setItem(getStringFromWasm0(arg1, arg2), getStringFromWasm0(arg3, arg4));
        }, arguments); },
        __wbg_setLineDash_df865b04e5ed4790: function() { return handleError(function (arg0, arg1) {
            getObject(arg0).setLineDash(getObject(arg1));
        }, arguments); },
        __wbg_setProperty_a6e0b14612e307b1: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).setProperty(getStringFromWasm0(arg1, arg2), getStringFromWasm0(arg3, arg4));
        }, arguments); },
        __wbg_setTimeout_b5f25e402b6e8ff9: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).setTimeout(getObject(arg1), arg2);
            return ret;
        }, arguments); },
        __wbg_setTransform_a492a4c5445a583a: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).setTransform(arg1, arg2, arg3, arg4, arg5, arg6);
        }, arguments); },
        __wbg_setValueAtTime_ae0df900a3a66fbc: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = getObject(arg0).setValueAtTime(arg1, arg2);
            return addHeapObject(ret);
        }, arguments); },
        __wbg_set_6e30c9374c26414c: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.set(getObject(arg0), getObject(arg1), getObject(arg2));
            return ret;
        }, arguments); },
        __wbg_set_8123a5c81e672a6a: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).set(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        },
        __wbg_set_buffer_343035c92206cdb8: function(arg0, arg1) {
            getObject(arg0).buffer = getObject(arg1);
        },
        __wbg_set_buffer_b9483e5ebed5eddf: function(arg0, arg1) {
            getObject(arg0).buffer = getObject(arg1);
        },
        __wbg_set_checked_5b19bac8e2a3d914: function(arg0, arg1) {
            getObject(arg0).checked = arg1 !== 0;
        },
        __wbg_set_className_764842f07bec5aba: function(arg0, arg1, arg2) {
            getObject(arg0).className = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_curve_b17814e06b9b7089: function(arg0, arg1, arg2) {
            getObject(arg0).curve = arg1 === 0 ? undefined : getArrayF32FromWasm0(arg1, arg2);
        },
        __wbg_set_disabled_f865a0d3f9db0148: function(arg0, arg1) {
            getObject(arg0).disabled = arg1 !== 0;
        },
        __wbg_set_fillStyle_0dfc54c86e0b5c2d: function(arg0, arg1) {
            getObject(arg0).fillStyle = getObject(arg1);
        },
        __wbg_set_fillStyle_ad834564981122a6: function(arg0, arg1) {
            getObject(arg0).fillStyle = getObject(arg1);
        },
        __wbg_set_fillStyle_e96ce0e2e6d0bd13: function(arg0, arg1, arg2) {
            getObject(arg0).fillStyle = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_font_3700823e473a6204: function(arg0, arg1, arg2) {
            getObject(arg0).font = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_globalAlpha_8ed66eb71dbee04d: function(arg0, arg1) {
            getObject(arg0).globalAlpha = arg1;
        },
        __wbg_set_globalCompositeOperation_3d2942855a9022d0: function() { return handleError(function (arg0, arg1, arg2) {
            getObject(arg0).globalCompositeOperation = getStringFromWasm0(arg1, arg2);
        }, arguments); },
        __wbg_set_height_0739170de8653cc4: function(arg0, arg1) {
            getObject(arg0).height = arg1 >>> 0;
        },
        __wbg_set_hidden_708184b8fae3b5b6: function(arg0, arg1) {
            getObject(arg0).hidden = arg1 !== 0;
        },
        __wbg_set_id_b9d2ee0b28d87959: function(arg0, arg1, arg2) {
            getObject(arg0).id = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_inert_3c77ce43ca4ec717: function(arg0, arg1) {
            getObject(arg0).inert = arg1 !== 0;
        },
        __wbg_set_innerHTML_6bcbbce0a3626998: function(arg0, arg1, arg2) {
            getObject(arg0).innerHTML = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_lineCap_4709bda4f8626b19: function(arg0, arg1, arg2) {
            getObject(arg0).lineCap = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_lineDashOffset_17a875a4f4e20410: function(arg0, arg1) {
            getObject(arg0).lineDashOffset = arg1;
        },
        __wbg_set_lineJoin_744e56539068f9d5: function(arg0, arg1, arg2) {
            getObject(arg0).lineJoin = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_lineWidth_57a9e0b365e06eba: function(arg0, arg1) {
            getObject(arg0).lineWidth = arg1;
        },
        __wbg_set_normalize_bc70bbfc96d4b174: function(arg0, arg1) {
            getObject(arg0).normalize = arg1 !== 0;
        },
        __wbg_set_oversample_83451c0b64a21d52: function(arg0, arg1) {
            getObject(arg0).oversample = __wbindgen_enum_OverSampleType[arg1];
        },
        __wbg_set_prevent_scroll_b3698429ec350e2d: function(arg0, arg1) {
            getObject(arg0).preventScroll = arg1 !== 0;
        },
        __wbg_set_scrollTop_a8e46c99b633c0fa: function(arg0, arg1) {
            getObject(arg0).scrollTop = arg1;
        },
        __wbg_set_shadowBlur_9a876dbc0f0e0e7d: function(arg0, arg1) {
            getObject(arg0).shadowBlur = arg1;
        },
        __wbg_set_shadowColor_1b8fb4690ca58666: function(arg0, arg1, arg2) {
            getObject(arg0).shadowColor = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_strokeStyle_1e1c6746fb592b94: function(arg0, arg1) {
            getObject(arg0).strokeStyle = getObject(arg1);
        },
        __wbg_set_strokeStyle_c26cdd4242121eb7: function(arg0, arg1) {
            getObject(arg0).strokeStyle = getObject(arg1);
        },
        __wbg_set_strokeStyle_f44ddd692cbef122: function(arg0, arg1, arg2) {
            getObject(arg0).strokeStyle = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_tabIndex_fb480de039f8406f: function(arg0, arg1) {
            getObject(arg0).tabIndex = arg1;
        },
        __wbg_set_textAlign_2cf46493669911fa: function(arg0, arg1, arg2) {
            getObject(arg0).textAlign = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_textBaseline_5a3fa8559d95dd95: function(arg0, arg1, arg2) {
            getObject(arg0).textBaseline = getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_textContent_2a822316d8a2310b: function(arg0, arg1, arg2) {
            getObject(arg0).textContent = arg1 === 0 ? undefined : getStringFromWasm0(arg1, arg2);
        },
        __wbg_set_title_fd20bb68d03d68bc: function(arg0, arg1, arg2) {
            getObject(arg0).title = getStringFromWasm0(arg1, arg2);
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
        __wbg_set_width_87301412247f3343: function(arg0, arg1) {
            getObject(arg0).width = arg1 >>> 0;
        },
        __wbg_shaderSource_df5bb6320451f3cd: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).shaderSource(getObject(arg1), getStringFromWasm0(arg2, arg3));
        },
        __wbg_showModal_cb6f4cefef5502f9: function() { return handleError(function (arg0) {
            getObject(arg0).showModal();
        }, arguments); },
        __wbg_sin_b11ddc98e4fe6824: function(arg0) {
            const ret = Math.sin(arg0);
            return ret;
        },
        __wbg_slice_1702c8e49a802827: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).slice(arg1 >>> 0, arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_slice_2558a1f1a39b81e9: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).slice(arg1 >>> 0, arg2 >>> 0);
            return addHeapObject(ret);
        },
        __wbg_stage_new: function(arg0) {
            const ret = Stage.__wrap(arg0);
            return addHeapObject(ret);
        },
        __wbg_startTrial_b614e05687bcf534: function(arg0, arg1) {
            getObject(arg0).startTrial(arg1 >>> 0);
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
        __wbg_static_accessor_GLOBAL_9d53f2689e622ca1: function() {
            const ret = typeof global === 'undefined' ? null : global;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_static_accessor_GLOBAL_THIS_a1a35cec07001a8a: function() {
            const ret = typeof globalThis === 'undefined' ? null : globalThis;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_static_accessor_SELF_4c59f6c7ea29a144: function() {
            const ret = typeof self === 'undefined' ? null : self;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_static_accessor_WINDOW_e70ae9f2eb052253: function() {
            const ret = typeof window === 'undefined' ? null : window;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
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
        __wbg_strokeText_0c03fc18dca3b589: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).strokeText(getStringFromWasm0(arg1, arg2), arg3, arg4);
        }, arguments); },
        __wbg_stroke_298b6b02ba692298: function(arg0) {
            getObject(arg0).stroke();
        },
        __wbg_stroke_be7345d50160922c: function(arg0, arg1) {
            getObject(arg0).stroke(getObject(arg1));
        },
        __wbg_style_ad0f3eb1fd1aa2bc: function(arg0) {
            const ret = getObject(arg0).style;
            return addHeapObject(ret);
        },
        __wbg_tabIndex_e7c1633f01c9cd5a: function(arg0) {
            const ret = getObject(arg0).tabIndex;
            return ret;
        },
        __wbg_target_baf3e983dceee053: function(arg0) {
            const ret = getObject(arg0).target;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_texImage2D_152e9dcd4bc3a464: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
            getObject(arg0).texImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, getObject(arg9));
        }, arguments); },
        __wbg_texImage2D_90633e994ded3d2b: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).texImage2D(arg1 >>> 0, arg2, arg3, arg4 >>> 0, arg5 >>> 0, getObject(arg6));
        }, arguments); },
        __wbg_texParameteri_e5ad2054e239066e: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).texParameteri(arg1 >>> 0, arg2 >>> 0, arg3);
        },
        __wbg_textContent_666b896f07901078: function(arg0, arg1) {
            const ret = getObject(arg1).textContent;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_then_c2576987e5e97934: function(arg0, arg1, arg2) {
            getObject(arg0).then(getObject(arg1), getObject(arg2));
        },
        __wbg_threshold_0cd181089e0239a4: function(arg0) {
            const ret = getObject(arg0).threshold;
            return addHeapObject(ret);
        },
        __wbg_title_5cd363d68d6cca8b: function(arg0, arg1) {
            const ret = getObject(arg1).title;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_title_bd7e3ee8db20045c: function(arg0, arg1) {
            getObject(arg0).title(arg1);
        },
        __wbg_toggle_13676c6fa2063ea8: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = getObject(arg0).toggle(getStringFromWasm0(arg1, arg2), arg3 !== 0);
            return ret;
        }, arguments); },
        __wbg_transform_c7fd7c6caca4fc8c: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).transform(arg1, arg2, arg3, arg4, arg5, arg6);
        }, arguments); },
        __wbg_translate_2ae35da53e449a37: function() { return handleError(function (arg0, arg1, arg2) {
            getObject(arg0).translate(arg1, arg2);
        }, arguments); },
        __wbg_uniform1f_d6619faa73c2a45f: function(arg0, arg1, arg2) {
            getObject(arg0).uniform1f(getObject(arg1), arg2);
        },
        __wbg_uniform1i_cf11d5b364eed1c8: function(arg0, arg1, arg2) {
            getObject(arg0).uniform1i(getObject(arg1), arg2);
        },
        __wbg_uniform2f_19fb96222ae72e1a: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).uniform2f(getObject(arg1), arg2, arg3);
        },
        __wbg_uniform3f_360c1ea4c73cacef: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).uniform3f(getObject(arg1), arg2, arg3, arg4);
        },
        __wbg_uniform3fv_b73ec763397adc28: function(arg0, arg1, arg2, arg3) {
            getObject(arg0).uniform3fv(getObject(arg1), getArrayF32FromWasm0(arg2, arg3));
        },
        __wbg_uniformMatrix3fv_feab3f952d705f51: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).uniformMatrix3fv(getObject(arg1), arg2 !== 0, getArrayF32FromWasm0(arg3, arg4));
        },
        __wbg_uniformMatrix4fv_e3dac9dd429d6adc: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).uniformMatrix4fv(getObject(arg1), arg2 !== 0, getArrayF32FromWasm0(arg3, arg4));
        },
        __wbg_unlock_46b32bdf0c90c00b: function() { return handleError(function (arg0) {
            getObject(arg0).unlock();
        }, arguments); },
        __wbg_update_23eec3971520dd8e: function(arg0, arg1, arg2) {
            const ret = getObject(arg0).update(getObject(arg1), getObject(arg2));
            return addHeapObject(ret);
        },
        __wbg_useProgram_55a3e940abb19137: function(arg0, arg1) {
            getObject(arg0).useProgram(getObject(arg1));
        },
        __wbg_value_ee14d7714c26cae7: function(arg0) {
            const ret = getObject(arg0).value;
            return ret;
        },
        __wbg_vertexAttribPointer_39eddea7c20e350c: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
            getObject(arg0).vertexAttribPointer(arg1 >>> 0, arg2, arg3 >>> 0, arg4 !== 0, arg5, arg6);
        },
        __wbg_viewport_24055b0754803788: function(arg0, arg1, arg2, arg3, arg4) {
            getObject(arg0).viewport(arg1, arg2, arg3, arg4);
        },
        __wbg_visualViewport_171e33db56cf5f05: function(arg0) {
            const ret = getObject(arg0).visualViewport;
            return isLikeNone(ret) ? 0 : addHeapObject(ret);
        },
        __wbg_width_796e38875beab5e6: function(arg0) {
            const ret = getObject(arg0).width;
            return ret;
        },
        __wbg_width_d2fb60b36cc018ed: function(arg0) {
            const ret = getObject(arg0).width;
            return ret;
        },
        __wbindgen_cast_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref, F64, Boolean], shim_idx: 78, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_492);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref, F64, F64, Boolean], shim_idx: 34, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_448);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000003: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref, F64, F64, Externref], shim_idx: 8, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_422);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000004: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref, F64, F64], shim_idx: 54, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_468);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000005: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref, F64], shim_idx: 22, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_436);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000006: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref], shim_idx: 48, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_462);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000007: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref], shim_idx: 50, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, __wasm_bindgen_func_elem_464);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000008: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, Externref], shim_idx: 71, ret: F64, inner_ret: Some(F64) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_485);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000009: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64, Externref, Externref, Externref], shim_idx: 30, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_444);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000a: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64, Externref, Externref, F64, Externref, Externref, Externref], shim_idx: 42, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_456);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000b: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64, F64, F64, Externref], shim_idx: 63, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_477);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000c: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64, F64, F64], shim_idx: 67, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_481);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000d: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64, F64], shim_idx: 65, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_479);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000e: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, F64], shim_idx: 76, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_490);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000000f: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref, I32], shim_idx: 48, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_462_14);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000010: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 32, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_446);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000011: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, Externref, Externref], shim_idx: 12, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_426);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000012: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, Externref, Externref], shim_idx: 61, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_475);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000013: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, Externref], shim_idx: 26, ret: Externref, inner_ret: Some(Externref) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_440);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000014: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, Boolean], shim_idx: 6, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_420);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000015: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, Externref, Externref], shim_idx: 24, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_438);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000016: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, Externref, Externref], shim_idx: 73, ret: Externref, inner_ret: Some(Externref) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_487);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000017: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, Externref, F64, Externref, Externref], shim_idx: 69, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_483);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000018: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, Externref, Externref], shim_idx: 10, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_424);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000019: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, F64, Externref, Externref], shim_idx: 38, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_452);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001a: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, F64, Externref], shim_idx: 18, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_432);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001b: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, F64, Externref], shim_idx: 52, ret: F64, inner_ret: Some(F64) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_466);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001c: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, F64, F64, Externref, F64], shim_idx: 28, ret: Externref, inner_ret: Some(Externref) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_442);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001d: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64, F64, F64, Externref], shim_idx: 4, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_418);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001e: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64, F64], shim_idx: 44, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_458);
            return addHeapObject(ret);
        },
        __wbindgen_cast_000000000000001f: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64, F64], shim_idx: 46, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_460);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000020: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64, F64], shim_idx: 16, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_430);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000021: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64], shim_idx: 14, ret: Externref, inner_ret: Some(Externref) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_428);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000022: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64], shim_idx: 57, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, __wasm_bindgen_func_elem_471);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000023: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [F64], shim_idx: 59, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_473);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000024: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("Event")], shim_idx: 32, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_446_35);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000025: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [], shim_idx: 20, ret: Externref, inner_ret: Some(Externref) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_434);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000026: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [], shim_idx: 36, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
            const ret = makeClosure(arg0, arg1, __wasm_bindgen_func_elem_450);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000027: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [], shim_idx: 40, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, __wasm_bindgen_func_elem_454);
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000028: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return addHeapObject(ret);
        },
        __wbindgen_cast_0000000000000029: function(arg0, arg1) {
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

function __wasm_bindgen_func_elem_450(arg0, arg1) {
    wasm.__wasm_bindgen_func_elem_450(arg0, arg1);
}

function __wasm_bindgen_func_elem_454(arg0, arg1) {
    wasm.__wasm_bindgen_func_elem_454(arg0, arg1);
}

function __wasm_bindgen_func_elem_434(arg0, arg1) {
    const ret = wasm.__wasm_bindgen_func_elem_434(arg0, arg1);
    return takeObject(ret);
}

function __wasm_bindgen_func_elem_446(arg0, arg1, arg2) {
    wasm.__wasm_bindgen_func_elem_446(arg0, arg1, addHeapObject(arg2));
}

function __wasm_bindgen_func_elem_446_35(arg0, arg1, arg2) {
    wasm.__wasm_bindgen_func_elem_446_35(arg0, arg1, addHeapObject(arg2));
}

function __wasm_bindgen_func_elem_462(arg0, arg1, arg2, arg3) {
    wasm.__wasm_bindgen_func_elem_462(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3));
}

function __wasm_bindgen_func_elem_464(arg0, arg1, arg2, arg3) {
    wasm.__wasm_bindgen_func_elem_464(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3));
}

function __wasm_bindgen_func_elem_462_14(arg0, arg1, arg2, arg3) {
    wasm.__wasm_bindgen_func_elem_462_14(arg0, arg1, addHeapObject(arg2), arg3);
}

function __wasm_bindgen_func_elem_485(arg0, arg1, arg2, arg3) {
    const ret = wasm.__wasm_bindgen_func_elem_485(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3));
    return ret;
}

function __wasm_bindgen_func_elem_436(arg0, arg1, arg2, arg3, arg4) {
    wasm.__wasm_bindgen_func_elem_436(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3), arg4);
}

function __wasm_bindgen_func_elem_492(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_492(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3), arg4, arg5);
}

function __wasm_bindgen_func_elem_468(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_468(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3), arg4, arg5);
}

function __wasm_bindgen_func_elem_448(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    wasm.__wasm_bindgen_func_elem_448(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3), arg4, arg5, arg6);
}

function __wasm_bindgen_func_elem_422(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    wasm.__wasm_bindgen_func_elem_422(arg0, arg1, addHeapObject(arg2), addHeapObject(arg3), arg4, arg5, addHeapObject(arg6));
}

function __wasm_bindgen_func_elem_490(arg0, arg1, arg2, arg3) {
    wasm.__wasm_bindgen_func_elem_490(arg0, arg1, addHeapObject(arg2), arg3);
}

function __wasm_bindgen_func_elem_444(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    wasm.__wasm_bindgen_func_elem_444(arg0, arg1, addHeapObject(arg2), arg3, addHeapObject(arg4), addHeapObject(arg5), addHeapObject(arg6));
}

function __wasm_bindgen_func_elem_456(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
    wasm.__wasm_bindgen_func_elem_456(arg0, arg1, addHeapObject(arg2), arg3, addHeapObject(arg4), addHeapObject(arg5), arg6, addHeapObject(arg7), addHeapObject(arg8), addHeapObject(arg9));
}

function __wasm_bindgen_func_elem_479(arg0, arg1, arg2, arg3, arg4) {
    wasm.__wasm_bindgen_func_elem_479(arg0, arg1, addHeapObject(arg2), arg3, arg4);
}

function __wasm_bindgen_func_elem_481(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_481(arg0, arg1, addHeapObject(arg2), arg3, arg4, arg5);
}

function __wasm_bindgen_func_elem_477(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    wasm.__wasm_bindgen_func_elem_477(arg0, arg1, addHeapObject(arg2), arg3, arg4, arg5, addHeapObject(arg6));
}

function __wasm_bindgen_func_elem_471(arg0, arg1, arg2) {
    wasm.__wasm_bindgen_func_elem_471(arg0, arg1, arg2);
}

function __wasm_bindgen_func_elem_473(arg0, arg1, arg2) {
    wasm.__wasm_bindgen_func_elem_473(arg0, arg1, arg2);
}

function __wasm_bindgen_func_elem_428(arg0, arg1, arg2) {
    const ret = wasm.__wasm_bindgen_func_elem_428(arg0, arg1, arg2);
    return takeObject(ret);
}

function __wasm_bindgen_func_elem_426(arg0, arg1, arg2, arg3, arg4) {
    wasm.__wasm_bindgen_func_elem_426(arg0, arg1, arg2, addHeapObject(arg3), addHeapObject(arg4));
}

function __wasm_bindgen_func_elem_430(arg0, arg1, arg2, arg3) {
    wasm.__wasm_bindgen_func_elem_430(arg0, arg1, arg2, arg3);
}

function __wasm_bindgen_func_elem_440(arg0, arg1, arg2, arg3, arg4) {
    const ret = wasm.__wasm_bindgen_func_elem_440(arg0, arg1, arg2, arg3, addHeapObject(arg4));
    return takeObject(ret);
}

function __wasm_bindgen_func_elem_475(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_475(arg0, arg1, arg2, arg3, addHeapObject(arg4), addHeapObject(arg5));
}

function __wasm_bindgen_func_elem_460(arg0, arg1, arg2, arg3, arg4) {
    wasm.__wasm_bindgen_func_elem_460(arg0, arg1, arg2, arg3, arg4);
}

function __wasm_bindgen_func_elem_420(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_420(arg0, arg1, arg2, arg3, arg4, arg5);
}

function __wasm_bindgen_func_elem_438(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    wasm.__wasm_bindgen_func_elem_438(arg0, arg1, arg2, arg3, arg4, addHeapObject(arg5), addHeapObject(arg6));
}

function __wasm_bindgen_func_elem_487(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    const ret = wasm.__wasm_bindgen_func_elem_487(arg0, arg1, arg2, arg3, arg4, addHeapObject(arg5), addHeapObject(arg6));
    return takeObject(ret);
}

function __wasm_bindgen_func_elem_483(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8) {
    wasm.__wasm_bindgen_func_elem_483(arg0, arg1, arg2, arg3, arg4, addHeapObject(arg5), arg6, addHeapObject(arg7), addHeapObject(arg8));
}

function __wasm_bindgen_func_elem_458(arg0, arg1, arg2, arg3, arg4, arg5) {
    wasm.__wasm_bindgen_func_elem_458(arg0, arg1, arg2, arg3, arg4, arg5);
}

function __wasm_bindgen_func_elem_424(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
    wasm.__wasm_bindgen_func_elem_424(arg0, arg1, arg2, arg3, arg4, arg5, addHeapObject(arg6), addHeapObject(arg7));
}

function __wasm_bindgen_func_elem_432(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
    wasm.__wasm_bindgen_func_elem_432(arg0, arg1, arg2, arg3, arg4, arg5, arg6, addHeapObject(arg7));
}

function __wasm_bindgen_func_elem_466(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
    const ret = wasm.__wasm_bindgen_func_elem_466(arg0, arg1, arg2, arg3, arg4, arg5, arg6, addHeapObject(arg7));
    return ret;
}

function __wasm_bindgen_func_elem_452(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8) {
    wasm.__wasm_bindgen_func_elem_452(arg0, arg1, arg2, arg3, arg4, arg5, arg6, addHeapObject(arg7), addHeapObject(arg8));
}

function __wasm_bindgen_func_elem_418(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8) {
    wasm.__wasm_bindgen_func_elem_418(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, addHeapObject(arg8));
}

function __wasm_bindgen_func_elem_442(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
    const ret = wasm.__wasm_bindgen_func_elem_442(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, addHeapObject(arg8), arg9);
    return takeObject(ret);
}


const __wbindgen_enum_AudioContextState = ["suspended", "running", "closed"];


const __wbindgen_enum_BiquadFilterType = ["lowpass", "highpass", "bandpass", "lowshelf", "highshelf", "peaking", "notch", "allpass"];


const __wbindgen_enum_CanvasWindingRule = ["nonzero", "evenodd"];


const __wbindgen_enum_OrientationLockType = ["any", "natural", "landscape", "portrait", "portrait-primary", "portrait-secondary", "landscape-primary", "landscape-secondary"];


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
const GlbModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_glbmodel_free(ptr, 1));
const HeraldFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_herald_free(ptr, 1));
const MasteryFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mastery_free(ptr, 1));
const ModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_model_free(ptr, 1));
const ModelStageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_modelstage_free(ptr, 1));
const MotionPoseFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_motionpose_free(ptr, 1));
const RecordFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_record_free(ptr, 1));
const ReportFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_report_free(ptr, 1));
const SceneFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_scene_free(ptr, 1));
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

const CLOSURE_DTORS = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(state => wasm.__wbindgen_export4(state.a, state.b));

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

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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

function makeClosure(arg0, arg1, f) {
    const state = { a: arg0, b: arg1, cnt: 1 };
    const real = (...args) => {

        // First up with a closure we increment the internal reference
        // count. This ensures that the Rust closure environment won't
        // be deallocated while we're invoking it.
        state.cnt++;
        try {
            return f(state.a, state.b, ...args);
        } finally {
            real._wbg_cb_unref();
        }
    };
    real._wbg_cb_unref = () => {
        if (--state.cnt === 0) {
            wasm.__wbindgen_export4(state.a, state.b);
            state.a = 0;
            CLOSURE_DTORS.unregister(state);
        }
    };
    CLOSURE_DTORS.register(real, state, state);
    return real;
}

function makeMutClosure(arg0, arg1, f) {
    const state = { a: arg0, b: arg1, cnt: 1 };
    const real = (...args) => {

        // First up with a closure we increment the internal reference
        // count. This ensures that the Rust closure environment won't
        // be deallocated while we're invoking it.
        state.cnt++;
        const a = state.a;
        state.a = 0;
        try {
            return f(a, state.b, ...args);
        } finally {
            state.a = a;
            real._wbg_cb_unref();
        }
    };
    real._wbg_cb_unref = () => {
        if (--state.cnt === 0) {
            wasm.__wbindgen_export4(state.a, state.b);
            state.a = 0;
            CLOSURE_DTORS.unregister(state);
        }
    };
    CLOSURE_DTORS.register(real, state, state);
    return real;
}

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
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

function passArrayJsValueToWasm0(array, malloc) {
    const ptr = malloc(array.length * 4, 4) >>> 0;
    const mem = getDataViewMemory0();
    for (let i = 0; i < array.length; i++) {
        mem.setUint32(ptr + 4 * i, addHeapObject(array[i]), true);
    }
    WASM_VECTOR_LEN = array.length;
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
