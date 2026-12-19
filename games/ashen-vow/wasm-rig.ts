import { BufferAttribute, BufferGeometry } from "three";

export type Vec3 = readonly [number, number, number];
/** Center, half width, half depth and optional asymmetry (fold phase on sheets). */
export type Section = readonly [
  number,
  number,
  number,
  number,
  number,
  number?,
];
export type Profile = {
  sections: readonly Section[];
  /** Width axis at the start of the path. */
  axis?: Vec3;
  sides?: number;
  steps?: number;
  color: number;
  gloss?: number;
  /** Same numeric ids as model-kit.materials. */
  material?: number;
  creaseDegrees?: number;
  thickness?: number;
  arc?: number;
  pleats?: number;
  /** In model units on cloth, fractional radius on closed lofts. */
  amplitude?: number;
  bevel?: number;
  bone: number;
  /** [start, end, next bone] as fractions of the section sequence. */
  joints?: readonly Vec3[];
};
export const bone = {
  hips: 0,
  lumbar: 1,
  chest: 2,
  neck: 3,
  head: 4,
  thigh: 5,
  knee: 6,
  foot: 7,
  offThigh: 8,
  offKnee: 9,
  offFoot: 10,
  arm: 11,
  elbow: 12,
  hand: 13,
  offArm: 14,
  offElbow: 15,
  offHand: 16,
  weapon: 17,
  tip: 18,
} as const;
export const motion = {
  ready: 0,
  kesa: 1,
  rising: 2,
  spin: 3,
  dash: 4,
  guard: 5,
  spell: 6,
  slam: 7,
  odachi: 8,
} as const;
export type Clip = (typeof motion)[keyof typeof motion];
export type Strand = {
  parent: number;
  offset: Vec3;
  direction: Vec3;
  length: number;
  /** Maximum local bend, in radians. */
  limit?: number;
  drag?: number;
  stiffness?: number;
};
/** Borrowed geometry. Clone or append before starting either kind of mesh. */
export type WasmMeshView = BufferGeometry;
export const sdfOp = {
  union: 0,
  subtract: 1,
  hardUnion: 2,
  intersect: 3,
  paint: 4,
} as const;
export type SdfBrush = {
  op?: (typeof sdfOp)[keyof typeof sdfOp];
  /** Smooth CSG radius or paint feather width in bind-space units. */
  k?: number;
  color?: number;
  material?: number;
  /** A to B along a capsule, or from local -Y to +Y on other brushes. */
  boneA?: number;
  boneB?: number;
};
type OrientedBrush = SdfBrush & {
  /** Intrinsic XYZ radians. */ rotation?: Vec3;
};
export interface WasmSdfSculptor {
  /** Sample counts include both bounds. Leave a margin outside the surface. */
  begin(min: Vec3, max: Vec3, resolution: Vec3): this;
  capsule(a: Vec3, b: Vec3, ra: number, rb: number, brush?: SdfBrush): this;
  ellipsoid(center: Vec3, radii: Vec3, brush?: OrientedBrush): this;
  /** Half extents include the bevel radius. */
  box(center: Vec3, half: Vec3, radius: number, brush?: OrientedBrush): this;
  extract(): WasmMeshView;
}
type Add = (count: number, steps: number, sides: number) => number;
type Engine = {
  memory: WebAssembly.Memory;
  mesh_buffer(id: number): number;
  begin_mesh(): void;
  sdf_begin(...args: number[]): number;
  sdf_capsule(...args: number[]): number;
  sdf_ellipsoid(...args: number[]): number;
  sdf_box(...args: number[]): number;
  sdf_extract(): number;
  add_loft: Add;
  add_shell: Add;
  add_ribbon: Add;
  add_blade: Add;
  finish_mesh(): number;
  index_count(): number;
  bind_pose(): number;
  rig_alloc(): number;
  rig_buffer(handle: number, id: number): number;
  rig_update_batch(dt: number): void;
  rig_free(handle: number): void;
  rig_reset(handle: number): void;
  rig_skin(handle: number): number;
  limb_buffer(): number;
  solve_ik(a: number, b: number): void;
};
const strands = 12,
  joints = 19,
  bones = joints + 4 * strands;
function integer(value: number, max: number) {
  if (!Number.isInteger(value) || value < 0 || value > max)
    throw new RangeError("Invalid rig index or subdivision count");
  return value;
}
function fraction(value: number) {
  if (!(value >= 0 && value <= 1))
    throw new RangeError("Expected a fraction in [0,1]");
  return value;
}
function finite(values: Float32Array) {
  if (!values.every(Number.isFinite))
    throw new RangeError("Non-finite rig data");
}

/** Browser entry imports binary bytes. Node callers pass readFileSync, like battle(). */
export function createRigEngine(bytes: Uint8Array<ArrayBuffer>) {
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as Engine;
  // All storage is static. No memory.grow or JS-owned pointers in the ABI.
  const buffer = wasm.memory.buffer;
  const floats = (address: number, n: number) =>
    new Float32Array(buffer, address, n);
  const command = floats(wasm.mesh_buffer(0), 39 + 32 * 6);
  let revision = 0,
    building = false,
    sculpting = false;
  function add(shape: "loft" | "shell" | "ribbon" | "blade", p: Profile) {
    if (!building) throw new Error("Call beginMesh before adding a surface");
    const {
      sections,
      axis = [0, 0, 1],
      color,
      joints = [],
      sides = 20,
      steps = 4,
    } = p;
    if (
      sections.length < 2 ||
      sections.length > 32 ||
      joints.length > 8 ||
      sides < 3 ||
      steps < 1
    )
      throw new RangeError("Invalid surface dimensions");
    command.fill(0);
    command.set(axis);
    // Split worked metal and folded cloth earlier than skin or hair.
    const hard = p.material === 5 || p.material === 6 || p.material === 7;
    const crease =
      p.creaseDegrees ??
      (shape === "blade" ? 12 : hard ? 32 : p.pleats ? 37 : 46);
    const thickness = p.thickness ?? 0.003;
    if (!(crease > 0 && crease <= 180 && thickness > 0))
      throw new RangeError("Invalid crease or thickness");
    command.set(
      [
        ((color >> 16) & 255) / 255,
        ((color >> 8) & 255) / 255,
        (color & 255) / 255,
        p.gloss ?? 0.24,
        p.material ?? 0,
        Math.cos((crease * Math.PI) / 180),
        thickness,
        p.arc ?? Math.PI,
        p.pleats ?? 0,
        p.amplitude ?? 0,
        fraction(p.bevel ?? 0),
        integer(p.bone, 255),
      ],
      3,
    );
    let last = 0;
    joints.forEach(([start, end, next], i) => {
      if (!(start >= last && end > start && end <= 1))
        throw new RangeError("Overlapping joint zones");
      command.set([start, end, integer(next, 255)], 15 + i * 3);
      last = end;
    });
    sections.forEach(([x, y, z, width, depth, skew = 0], i) => {
      if (!(width > 0 && depth > 0))
        throw new RangeError("Section radii must be positive");
      command.set([x, y, z, width, depth, skew], 39 + i * 6);
    });
    finite(command);
    if (
      !wasm[`add_${shape}`](
        sections.length,
        integer(steps, 32),
        integer(sides, 128),
      )
    )
      throw new RangeError("Rig mesh capacity exceeded");
    return builder;
  }
  const builder = {
    addLoft: (p: Profile) => add("loft", p),
    addShell: (p: Profile) => add("shell", p),
    addRibbon: (p: Profile) => add("ribbon", p),
    addBlade: (p: Profile) =>
      add("blade", { axis: [0, 1, 0], material: 6, gloss: 0.94, ...p }),
    /** These views are valid until beginMesh or sdf.begin. Use .clone() to retain an asset. */
    finishMesh(): BufferGeometry {
      if (!building) throw new Error("No open mesh");
      building = false;
      return meshView(wasm.finish_mesh());
    },
  };
  function meshView(n: number): WasmMeshView {
    const count = wasm.index_count();
    if (!count) throw new Error("Empty mesh");
    const g = new BufferGeometry();
    function attribute(name: string, id: number, size = 3) {
      g.setAttribute(
        name,
        new BufferAttribute(floats(wasm.mesh_buffer(id), n * size), size),
      );
    }
    attribute("position", 1);
    attribute("normal", 2);
    attribute("color", 3);
    attribute("ao_gloss_mat", 4);
    // Split normals share a contour vertex. Older modules have no map.
    const source = wasm.mesh_buffer(10);
    if (source)
      g.setAttribute(
        "contourIndex",
        new BufferAttribute(new Uint32Array(buffer, source, n), 1),
      );
    g.setAttribute(
      "skinIndex",
      new BufferAttribute(
        new Uint8Array(buffer, wasm.mesh_buffer(5), 4 * n),
        4,
      ),
    );
    attribute("skinWeight", 6, 4);
    g.setIndex(
      new BufferAttribute(
        new Uint32Array(buffer, wasm.mesh_buffer(7), count),
        1,
      ),
    );
    current = g;
    return g;
  }
  function brush(
    shape: "capsule" | "ellipsoid" | "box",
    args: number[],
    {
      op = sdfOp.union,
      k = 0,
      color = 0xffffff,
      material = 1,
      boneA = bone.hips,
      boneB = boneA,
    }: SdfBrush,
  ) {
    if (!sculpting) throw new Error("Call sdf.begin before sculpting");
    args.push(
      integer(op, 4),
      k,
      integer(color, 0xffffff),
      integer(material, 255),
      integer(boneA, 255),
      integer(boneB, 255),
    );
    if (
      !args.every((v) => Number.isFinite(Math.fround(v))) ||
      !wasm[`sdf_${shape}`](...args)
    )
      throw new RangeError(
        "Invalid SDF brush or 256-command capacity exceeded",
      );
  }
  const sdf: WasmSdfSculptor = {
    begin(min, max, resolution) {
      if (
        ![...min, ...max].every((v) => Number.isFinite(Math.fround(v))) ||
        !resolution.every((v) => Number.isInteger(v) && v >= 4 && v <= 256) ||
        !wasm.sdf_begin(...min, ...max, ...resolution)
      )
        throw new RangeError("Invalid SDF grid or more than 1,048,576 samples");
      revision++;
      current = undefined;
      building = false;
      sculpting = true;
      return this;
    },
    capsule(a, b, ra, rb, options = {}) {
      brush("capsule", [...a, ...b, ra, rb], options);
      return this;
    },
    ellipsoid(center, radii, options = {}) {
      brush(
        "ellipsoid",
        [...center, ...radii, ...(options.rotation ?? [0, 0, 0])],
        options,
      );
      return this;
    },
    box(center, half, radius, options = {}) {
      brush(
        "box",
        [...center, ...half, radius, ...(options.rotation ?? [0, 0, 0])],
        options,
      );
      return this;
    },
    extract() {
      if (!sculpting) throw new Error("No open sculpt");
      sculpting = false;
      const n = wasm.sdf_extract();
      if (n === -2) throw new RangeError("SDF surface crosses grid bounds");
      if (n < 0) throw new RangeError("Rig mesh capacity exceeded");
      return meshView(n);
    },
  };
  function alloc() {
    const handle = wasm.rig_alloc();
    if (!handle) throw new RangeError("All 64 character rigs are in use");
    let active = true;
    const check = () => {
      if (!active) throw new Error("Rig has been freed");
    };
    const view = (id: number, n: number) =>
      floats(wasm.rig_buffer(handle, id), n);
    const input = view(0, 14 + strands * 11);
    const positions = view(1, 3 * bones),
      rotations = view(2, 4 * bones);
    const chains = Array.from({ length: strands }, (_, i) => view(i + 3, 15));
    return {
      handle,
      positions,
      rotations,
      chains,
      /** Road-space hip travel, wind acceleration and sole targets. Edit in place. */
      root: input.subarray(2, 5),
      wind: input.subarray(5, 8),
      feet: [input.subarray(8, 11), input.subarray(11, 14)],
      pose(clip: Clip, phase: number) {
        check();
        input[0] = clip;
        input[1] = fraction(phase);
      },
      /** Returns the first of four consecutive skin bone ids. Call reset after setup. */
      strand(index: number, s: Strand) {
        check();
        const start = 14 + 11 * integer(index, strands - 1);
        const limit = s.limit ?? 0.68;
        if (
          !(
            s.length > 0 &&
            limit > 0 &&
            limit <= Math.PI &&
            Math.hypot(...s.direction) > 0
          )
        )
          throw new RangeError("Invalid strand");
        const values = new Float32Array([
          integer(s.parent, joints - 1),
          ...s.offset,
          ...s.direction,
          s.length,
          limit,
          fraction(s.drag ?? 0.046),
          fraction(s.stiffness ?? 0.012),
        ]);
        finite(values);
        input.set(values, start);
        return joints + index * 4;
      },
      /** Optional CPU dual-quaternion deformation of the current mesh. One live output per engine. */
      skin(g: BufferGeometry) {
        check();
        if (
          building ||
          g.getAttribute("position")?.array.buffer !== buffer ||
          g.getAttribute("position").array.byteOffset !== wasm.mesh_buffer(1) ||
          g !== current
        )
          throw new Error("Expected the current Wasm bind geometry");
        const version = revision;
        const mesh = new BufferGeometry();
        for (const [name, attr] of Object.entries(g.attributes))
          mesh.setAttribute(name, attr);
        mesh.setIndex(g.index);
        const n = g.getAttribute("position").count;
        const pos = new BufferAttribute(floats(wasm.mesh_buffer(8), 3 * n), 3);
        const normal = new BufferAttribute(
          floats(wasm.mesh_buffer(9), 3 * n),
          3,
        );
        mesh.setAttribute("position", pos);
        mesh.setAttribute("normal", normal);
        function update() {
          check();
          if (version !== revision || !wasm.rig_skin(handle))
            throw new Error("Expired mesh or unsupported bone");
          pos.needsUpdate = normal.needsUpdate = true;
          mesh.boundingBox = mesh.boundingSphere = null;
        }
        update();
        return { geometry: mesh, update };
      },
      reset() {
        check();
        wasm.rig_reset(handle);
      },
      free() {
        check();
        wasm.rig_free(handle);
        active = false;
      },
    };
  }
  let current: BufferGeometry | undefined;
  const limb = floats(wasm.limb_buffer(), 18);
  const result = {
    mid: limb.subarray(9, 12),
    end: limb.subarray(12, 15),
    bend: limb.subarray(15, 18),
  };
  return {
    bind: floats(wasm.bind_pose(), joints * 3).slice(),
    sdf,
    beginMesh() {
      sculpting = false;
      revision++;
      current = undefined;
      building = true;
      wasm.begin_mesh();
      return builder;
    },
    alloc,
    /** One call solves all active handles. Reset after a teleport or time discontinuity. */
    update(seconds: number) {
      if (!(seconds >= 0 && seconds <= 1))
        throw new RangeError("Invalid rig timestep");
      wasm.rig_update_batch(seconds);
    },
    /** Scratch views, overwritten on the next IK call. */
    solveIK(
      root: Vec3,
      target: Vec3,
      pole: Vec3,
      a: number,
      b: number,
      previous?: Vec3,
    ) {
      if (!(a > 0 && b > 0 && Number.isFinite(a + b)))
        throw new RangeError("Invalid segment lengths");
      limb.set(root, 0);
      limb.set(target, 3);
      limb.set(pole, 6);
      if (previous) limb.set(previous, 15);
      else limb.fill(0, 15);
      finite(limb);
      wasm.solve_ik(a, b);
      return result;
    },
  };
}
export type RigEngine = ReturnType<typeof createRigEngine>;
