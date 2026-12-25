import { w as warn, aN as DrawArgs, aO as Buffer3D, q as BufferUsage, E as ExtensionType, aP as BufferResource, ae as BindGroup, ai as pipelineState, aj as meshShaderInputs, ak as transformFrustumToBatch, aQ as RenderInstanceBuffer, Q as BigPool, aR as ShaderOverrides, aS as cpuSubmissionLimit, aT as DrawModeBit, aU as resolveCullProducer, f as GlobalResourceRegistry, al as MAX_SHADOW_SLOTS, am as capitalize$1, a4 as resolveBindGroups, a5 as bindingFields, a6 as bindingType, a7 as RESOURCE_TYPES, a8 as isStorageType, aV as parseStorageType, a9 as isUniformBufferType, an as parseUniformBufferType, ao as collectFragmentOutputs, ap as DEFAULT_OUTPUT_LOCATIONS, aq as resolveShaderBits, aW as extractStructAndGroups, aX as generateGpuLayoutGroups, aY as bindingVisibility, aZ as ShaderStage, a_ as wgslTexelAddress, K as TextureStyle, af as UINT_EMPTY, T as Texture, a$ as DEPTH_VIEW_PLACEHOLDER, ar as DEPTH_EMPTY, as as CUBETEXTURE_EMPTY, at as collectTextures, au as materialBindingsBit, av as assertBindGroups, S as Shader, aw as assertBitIdentity, ax as firstBitReadingMaterial, ay as getMaterialLayout, az as validateMaterialTextureSlots, aA as validateMaterialStruct, aB as NORMAL_MAP, aC as anisotropyTangentVariant, aD as srgbEncodeBit, aE as decodeToLinearBit, aF as addPassMaterialBits, aG as ShaderDescriptor, b0 as collectTextureNames, aH as stateFor3D, aI as RenderPassBit, aJ as castsShadowThisFrame, aK as cascadeCountFor, R as Rectangle, b1 as fullscreenTriangleGeometry, a as State, C as Color, aM as writeLinearRgb, l as extensions } from "./index-DRVwAO_a.js";
import { l as layoutStructTexels, r as readsInstanceData, a as resolveInstanceAccess, i as instanceVaryingName, T as GeometryDataStruct, U as BoneMatrixStruct, W as RenderableInstanceStruct, X as RenderableStruct, g as getPositionBit, b as calculateTransparentDistances, M as MorphStoreBuffer, G as GeometryDataStoreBuffer, d as GeometryAtlasPool, e as SHADOW_TAPS, C as CASCADE_BLEND_FRACTION, k as getCachedTemplateSlots, Y as emitOverridesWgsl, h as collectOverrideDefs, j as collectSlotCode, m as compileShader, Z as LightStructGpu, n as createGlobalUniformGroup, V as View3DGlobalData, o as MaterialDataStoreBuffer, p as cameraBit, q as assertNoInstanceReads, s as materialStructPackPlugin, t as selectColorSpaceBit, u as getUvsBit, v as getUvs1Bit, w as doubleSidedNormalBit, x as flatShadingBit, y as tangentNormalMappingBit, z as normalMappingBit, A as vertexColorBit, B as alphaOpaqueBit, D as displayColorSpaceBit, E as noShadowBit, F as isBitInLevel, H as declaredOverrides, I as normalBit, J as ShadowRenderPassBase, K as shadowDepthClampBit, N as View3DGCRegistry, O as ColorOutputDraw, P as updateView3DScene, Q as prepareLights, R as EnvironmentSystem } from "./View3DGlobalData-CTXScTua.js";
import "./RenderTexture-JIJZ6nvS.js";
function warnAttributeConflict(name, newFormat, existingFormat) {
  warn(`[collectAttributes] Attribute "${name}" redefined with different format: "${existingFormat}" → "${newFormat}". Keeping original.`);
}
function collectAttributes(bits) {
  const attributes = /* @__PURE__ */ Object.create(null);
  for (const bit of bits) {
    if (!bit.attributes) continue;
    for (const [name, format] of Object.entries(bit.attributes)) if (!(name in attributes)) attributes[name] = format;
    else if (attributes[name] !== format) warnAttributeConflict(name, format, attributes[name]);
  }
  return attributes;
}
var IndirectDrawData = class extends DrawArgs {
  drawCallsBuffer;
  constructor(label = "DrawCalls", initialCommands = 128) {
    super(initialCommands);
    this.drawCallsBuffer = new Buffer3D({
      data: this.drawCalls,
      usage: BufferUsage.INDIRECT | BufferUsage.STORAGE | BufferUsage.COPY_DST | BufferUsage.COPY_SRC,
      label,
      shrinkToFit: false
    });
  }
  /** Growth gives pixi a new `GPUBuffer`, and `CullResult.sync` drops the bundle that baked the old one */
  ensureCapacity(commandCount) {
    const before = this.drawCalls;
    const after = super.ensureCapacity(commandCount);
    if (after !== before) this.drawCallsBuffer.data = after;
    return after;
  }
  upload(commandCount) {
    this.drawCallsBuffer.update(commandCount * 5 * 4);
  }
  /** Copies all five lanes, not just the counts, since the indirect draw reads its offsets from here too */
  copyCommandsFrom(source, commandCount) {
    this.ensureCapacity(commandCount).set(source.drawCalls.subarray(0, commandCount * 5));
    this.upload(commandCount);
  }
  unload() {
    this.drawCallsBuffer?.unload();
  }
  destroy() {
    if (!this.drawCallsBuffer) return;
    this.drawCallsBuffer.destroy();
    this.drawCallsBuffer = null;
    super.destroy();
  }
};
const DRAW_ARGS_STRUCT = `
struct DrawArgs {
  indexCount: u32,
  instanceCount: atomic<u32>,
  firstIndex: u32,
  baseVertex: u32,
  firstInstance: u32,
};
`;
const ZERO_WGSL = `
${DRAW_ARGS_STRUCT}
@group(0) @binding(0) var<storage, read_write> drawCalls: array<DrawArgs>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let k = gid.x;
  if (k >= arrayLength(&drawCalls)) { return; }
  atomicStore(&drawCalls[k].instanceCount, 0u);
}
`;
const COMPACT_WGSL = `
${DRAW_ARGS_STRUCT}
struct Frustum { planes: array<vec4<f32>, 6> };

@group(0) @binding(0) var<storage, read>       srcInstances: array<u32>;
@group(0) @binding(1) var<storage, read_write> dstInstances: array<u32>;
@group(0) @binding(2) var<storage, read_write> drawCalls:    array<DrawArgs>;
@group(0) @binding(3) var<storage, read>       store:        array<u32>;
@group(0) @binding(4) var<storage, read>       geomBounds:   array<vec4<f32>>;
@group(0) @binding(5) var<uniform>             frustum:      Frustum;

const STRIDE: u32 = 24u;
const GEOM_LANE: u32 = 18u;
const VIS_LANE: u32 = 19u;
const NO_BOUNDS: u32 = 0xffffffffu;

fn loadMatrix(base: u32) -> mat4x4<f32> {
  return mat4x4<f32>(
    bitcast<f32>(store[base + 0u]),  bitcast<f32>(store[base + 1u]),  bitcast<f32>(store[base + 2u]),  bitcast<f32>(store[base + 3u]),
    bitcast<f32>(store[base + 4u]),  bitcast<f32>(store[base + 5u]),  bitcast<f32>(store[base + 6u]),  bitcast<f32>(store[base + 7u]),
    bitcast<f32>(store[base + 8u]),  bitcast<f32>(store[base + 9u]),  bitcast<f32>(store[base + 10u]), bitcast<f32>(store[base + 11u]),
    bitcast<f32>(store[base + 12u]), bitcast<f32>(store[base + 13u]), bitcast<f32>(store[base + 14u]), bitcast<f32>(store[base + 15u]),
  );
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  let instanceCount = arrayLength(&srcInstances);
  if (i >= instanceCount) { return; }

  let id = srcInstances[i];
  if (store[id * STRIDE + VIS_LANE] == 0u) { return; }

  var lo = 0u;
  var hi = arrayLength(&drawCalls) - 1u;
  while (lo < hi) {
    let mid = (lo + hi + 1u) >> 1u;
    if (drawCalls[mid].firstInstance <= i) { lo = mid; } else { hi = mid - 1u; }
  }

  let boundsSlot = store[id * STRIDE + GEOM_LANE];
  if (boundsSlot != NO_BOUNDS) {
    let sphere = geomBounds[boundsSlot * 2u];
    if (sphere.w >= 0.0) {
      let local = loadMatrix(id * STRIDE);
      let center = local * vec4<f32>(sphere.xyz, 1.0);
      let sx = dot(local[0].xyz, local[0].xyz);
      let sy = dot(local[1].xyz, local[1].xyz);
      let sz = dot(local[2].xyz, local[2].xyz);
      let radius = sphere.w * sqrt(max(sx, max(sy, sz)));
      for (var p = 0u; p < 6u; p = p + 1u) {
        let plane = frustum.planes[p];
        if (dot(plane.xyz, center.xyz) + plane.w < -radius) { return; }
      }
    }
  }

  let slot = atomicAdd(&drawCalls[lo].instanceCount, 1u);
  dstInstances[drawCalls[lo].firstInstance + slot] = id;
}
`;
var ComputeSystemGpu = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGPUSystem],
    name: "compute3d"
  };
  _renderer;
  _zeroPipeline = null;
  _compactPipeline = null;
  _zeroBinds = /* @__PURE__ */ new WeakMap();
  _compactBinds = /* @__PURE__ */ new WeakMap();
  /** Reused every frame, since `dispatch` runs per batch per frame and must not allocate */
  _jobs = [];
  _jobCount = 0;
  _destroyed = false;
  constructor(renderer) {
    this._renderer = renderer;
  }
  /** Resets the jobs in case a throw skipped the last `renderEnd` */
  renderStart() {
    this._jobCount = 0;
  }
  /**
  * Only records the job, since `renderEnd` must encode every zero before any compact; copies `planes`,
  * which callers reuse as scratch
  * @param drawCalls - The result's indirect args, 5 `u32` per command
  * @param src - The list's instance records, one store index each
  * @param dst - Receives the survivors
  * @param store - The batch's store
  * @param bounds - The per-geometry store
  * @param planes - The 24 frustum plane floats, in the batch's frame
  * @param commandCount - Commands in `drawCalls`
  * @param instanceCount - Records in `src`
  */
  dispatch(drawCalls, src, dst, store, bounds, planes, commandCount, instanceCount) {
    if (commandCount === 0 || instanceCount === 0) return;
    let job = this._jobs[this._jobCount];
    if (!job) {
      const paramsF32 = /* @__PURE__ */ new Float32Array(24);
      job = this._jobs[this._jobCount] = {
        drawCalls: null,
        src: null,
        dst: null,
        store: null,
        bounds: null,
        params: new Buffer3D({
          data: paramsF32,
          usage: BufferUsage.UNIFORM | BufferUsage.COPY_DST,
          label: "mesh3d_cull_frustum",
          shrinkToFit: false
        }),
        paramsF32,
        commandCount: 0,
        instanceCount: 0
      };
    }
    job.drawCalls = drawCalls;
    job.src = src;
    job.dst = dst;
    job.store = store;
    job.bounds = bounds;
    job.paramsF32.set(planes);
    job.params.update();
    job.commandCount = commandCount;
    job.instanceCount = instanceCount;
    this._jobCount++;
  }
  /**
  * Drops each job's batch buffers after the submit, so a pooled slot pins no destroyed batch; `params`
  * is the slot's own and stays
  */
  renderEnd() {
    const jobCount = this._jobCount;
    this._jobCount = 0;
    if (jobCount === 0) return;
    const device = this._renderer.gpu.device;
    const bufferSys = this._renderer.buffer;
    const zeroPipeline = this._zeroPipeline || this._buildPipeline(device, ZERO_WGSL, "_zeroPipeline");
    const compactPipeline = this._compactPipeline || this._buildPipeline(device, COMPACT_WGSL, "_compactPipeline");
    const encoder = device.createCommandEncoder();
    const jobs = this._jobs;
    const zeroPass = encoder.beginComputePass();
    zeroPass.setPipeline(zeroPipeline);
    for (let i = 0; i < jobCount; i++) {
      const job = jobs[i];
      const drawCalls = bufferSys.getGPUBuffer(job.drawCalls);
      zeroPass.setBindGroup(0, this._zeroBindGroup(device, zeroPipeline, drawCalls, job.commandCount));
      zeroPass.dispatchWorkgroups(Math.ceil(job.commandCount / 64));
    }
    zeroPass.end();
    const compactPass = encoder.beginComputePass();
    compactPass.setPipeline(compactPipeline);
    for (let i = 0; i < jobCount; i++) {
      const job = jobs[i];
      compactPass.setBindGroup(0, this._compactBindGroup(device, compactPipeline, job, bufferSys));
      compactPass.dispatchWorkgroups(Math.ceil(job.instanceCount / 64));
    }
    compactPass.end();
    device.queue.submit([encoder.finish()]);
    for (let i = 0; i < jobCount; i++) {
      jobs[i].drawCalls = null;
      jobs[i].src = null;
      jobs[i].dst = null;
      jobs[i].store = null;
      jobs[i].bounds = null;
    }
  }
  /** Binds `drawCalls` tight, since the kernel reads the command count from `arrayLength` */
  _zeroBindGroup(device, pipeline, drawCalls, commandCount) {
    const cached = this._zeroBinds.get(drawCalls);
    if (cached && cached.commandCount === commandCount) return cached.bindGroup;
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{
        binding: 0,
        resource: {
          buffer: drawCalls,
          offset: 0,
          size: commandCount * 20
        }
      }]
    });
    this._zeroBinds.set(drawCalls, {
      bindGroup,
      commandCount
    });
    return bindGroup;
  }
  /** Binds `src`, `dst` and `drawCalls` tight, since the kernel reads its counts from `arrayLength` */
  _compactBindGroup(device, pipeline, job, bufferSys) {
    const src = bufferSys.getGPUBuffer(job.src);
    const dst = bufferSys.getGPUBuffer(job.dst);
    const drawCalls = bufferSys.getGPUBuffer(job.drawCalls);
    const store = bufferSys.getGPUBuffer(job.store);
    const bounds = bufferSys.getGPUBuffer(job.bounds);
    const params = bufferSys.getGPUBuffer(job.params);
    const cached = this._compactBinds.get(drawCalls);
    if (cached && cached.src === src && cached.dst === dst && cached.drawCalls === drawCalls && cached.store === store && cached.bounds === bounds && cached.params === params && cached.commandCount === job.commandCount && cached.instanceCount === job.instanceCount) return cached.bindGroup;
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        {
          binding: 0,
          resource: {
            buffer: src,
            offset: 0,
            size: job.instanceCount * 4
          }
        },
        {
          binding: 1,
          resource: {
            buffer: dst,
            offset: 0,
            size: job.instanceCount * 4
          }
        },
        {
          binding: 2,
          resource: {
            buffer: drawCalls,
            offset: 0,
            size: job.commandCount * 20
          }
        },
        {
          binding: 3,
          resource: { buffer: store }
        },
        {
          binding: 4,
          resource: { buffer: bounds }
        },
        {
          binding: 5,
          resource: { buffer: params }
        }
      ]
    });
    this._compactBinds.set(drawCalls, {
      bindGroup,
      src,
      dst,
      drawCalls,
      store,
      bounds,
      params,
      commandCount: job.commandCount,
      instanceCount: job.instanceCount
    });
    return bindGroup;
  }
  _buildPipeline(device, code, field) {
    const module = device.createShaderModule({ code });
    const pipeline = device.createComputePipeline({
      layout: "auto",
      compute: {
        module,
        entryPoint: "main"
      }
    });
    this[field] = pipeline;
    return pipeline;
  }
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    for (const job of this._jobs) job.params?.destroy();
    this._jobs = null;
    this._zeroPipeline = null;
    this._compactPipeline = null;
    this._zeroBinds = /* @__PURE__ */ new WeakMap();
    this._compactBinds = /* @__PURE__ */ new WeakMap();
    this._jobCount = 0;
  }
};
const EMPTY_BUFFER_RESOURCE = new BufferResource({ buffer: new Buffer3D({
  data: /* @__PURE__ */ new Int32Array(1),
  usage: BufferUsage.STORAGE | BufferUsage.COPY_DST | BufferUsage.COPY_SRC,
  label: "EmptyBufferResource",
  shrinkToFit: false
}) });
function wgslFieldValue(entry, texel) {
  if (entry.type === "mat2x2<f32>") return `mat2x2<f32>(bitcast<vec2<f32>>(${texel}.xy), bitcast<vec2<f32>>(${texel}.zw))`;
  const bits = `${texel}${entry.swizzle}`;
  return entry.scalar === "u32" ? bits : `bitcast<${entry.type}>(${bits})`;
}
function generateWgslStructAccessor(options) {
  const lines = [];
  lines.push(`fn ${options.name}(index: u32) -> ${options.struct} {`);
  lines.push(`  let base = ${options.base};`);
  lines.push(`  var m: ${options.struct};`);
  for (const [texelIdx, entries] of layoutStructTexels(options.fields, options.read)) {
    lines.push(`  let t${texelIdx} = ${options.load(`base + ${texelIdx}`)};`);
    for (const entry of entries) lines.push(`  m.${entry.name} = ${wgslFieldValue(entry, `t${texelIdx}`)};`);
  }
  lines.push(`  return m;`);
  lines.push(`}`);
  return lines.join("\n");
}
function createInstanceAccessBitGpu(access) {
  const { layout, loaded, varyings } = access;
  const interStage = {};
  const vertex = ["let instance = getInstance(inst.id);"];
  const fragment = ["var instance: Instance;"];
  for (const name of varyings) {
    const type = layout.struct[name];
    const varying = instanceVaryingName(name);
    const asBits = type === "vec4<u32>" ? `instance.${name}` : `bitcast<vec4<u32>>(instance.${name})`;
    const fromBits = type === "vec4<u32>" ? `input.${varying}` : `bitcast<${type}>(input.${varying})`;
    interStage[varying] = "vec4<u32>";
    vertex.push(`output.${varying} = ${asBits};`);
    fragment.push(`instance.${name} = ${fromBits};`);
  }
  return {
    name: `instanceAccess:${layout.key}`,
    interStage,
    bindings: { pipe: { uInstanceStorage: {
      type: "storage<vec4<u32>>",
      visibility: "vertex"
    } } },
    gpu: {
      vertex: {
        header: generateWgslStructAccessor({
          name: "getInstance",
          struct: "Instance",
          fields: layout.struct,
          read: loaded,
          base: `index * ${layout.stride / 4}u`,
          load: (texel) => `uInstanceStorage[${texel}]`
        }),
        storeAccess: vertex.join("\n  ")
      },
      fragment: varyings.length ? { storeAccess: fragment.join("\n  ") } : void 0
    }
  };
}
const instanceAccessPlugin = { collectData(context) {
  if (!readsInstanceData(context.bits)) return;
  const access = resolveInstanceAccess(context.bits, "gpu", context.inputs.instanceLayout, context.template);
  context.bits = [...context.bits, createInstanceAccessBitGpu(access)];
} };
const meshPipeVertexBitGpu = {
  name: "meshPipeVertex",
  gpu: { vertex: { fetch: `let inst = uRenderableInstanceStorage[instanceIndex];
  let renderable = uRenderableStorage[inst.id];
  vMaterialIndex = renderable.materialIndex;
  modelMatrix = uRenderableStorage[0].transform * renderable.transform;` } }
};
function createMorphTargetBitGpu(hasNormals) {
  const stride = hasNormals ? 8 : 4;
  return {
    name: hasNormals ? "morphTargetNormal" : "morphTarget",
    requires: [meshPipeVertexBitGpu],
    structs: { GeometryData: GeometryDataStruct },
    bindings: { pipe: {
      uMorphStorage: "storage<f32>",
      uGeometryStorage: "storage<GeometryData>"
    } },
    gpu: { vertex: { deform: `
        if (renderable.morphWeightIndex != 0u) {
          let geometryData = uGeometryStorage[renderable.geometryDataIndex];
          let vidLocal = vertexIndex - geometryData.baseVertex;
          let morphDeltaBase = geometryData.morphDeltaBase + vidLocal * geometryData.morphTargetCount * ${stride}u;
          var morphedPosition = position.xyz;${hasNormals ? "\n          var morphedNormal = normal;" : ""}
          for (var morphIndex = 0u; morphIndex < geometryData.morphTargetCount; morphIndex = morphIndex + 1u) {
            let weight = uMorphStorage[renderable.morphWeightIndex + morphIndex];
            if (weight != 0.0) {
              let deltaOffset = morphDeltaBase + morphIndex * ${stride}u;
              morphedPosition += vec3<f32>(
                uMorphStorage[deltaOffset],
                uMorphStorage[deltaOffset + 1u],
                uMorphStorage[deltaOffset + 2u],
              ) * weight;${hasNormals ? `
              morphedNormal += vec3<f32>(
                uMorphStorage[deltaOffset + 4u],
                uMorphStorage[deltaOffset + 5u],
                uMorphStorage[deltaOffset + 6u],
              ) * weight;` : ""}
            }
          }
          position = vec4<f32>(morphedPosition, position.w);${hasNormals ? "\n          normal = normalize(morphedNormal);" : ""}
        }
      ` } }
  };
}
const morphTargetBitGpu = createMorphTargetBitGpu(false);
const morphTargetNormalBitGpu = createMorphTargetBitGpu(true);
const skinningBitGpu = {
  name: "skinning",
  requires: [meshPipeVertexBitGpu],
  attributes: {
    aJoints: "uint8x4",
    aWeights: "float32x4"
  },
  structs: { BoneMatrix: BoneMatrixStruct },
  bindings: { pipe: { uBonePitStorage: "storage<BoneMatrix>" } },
  gpu: { vertex: {
    header: `
        fn getBoneRows(idx: u32, bonePitIndex: u32) -> mat3x4<f32> {
            return uBonePitStorage[(bonePitIndex) + idx].rows;
        }
      `,
    deform: `
        var skinRows =
            getBoneRows(input.aJoints.x, renderable.bonePitIndex) * input.aWeights.x +
            getBoneRows(input.aJoints.y, renderable.bonePitIndex) * input.aWeights.y +
            getBoneRows(input.aJoints.z, renderable.bonePitIndex) * input.aWeights.z +
            getBoneRows(input.aJoints.w, renderable.bonePitIndex) * input.aWeights.w;

        position = vec4<f32>(dot(skinRows[0], position), dot(skinRows[1], position), dot(skinRows[2], position), position.w);
        normal = vec3<f32>(dot(skinRows[0].xyz, normal), dot(skinRows[1].xyz, normal), dot(skinRows[2].xyz, normal));
        tangent = vec3<f32>(dot(skinRows[0].xyz, tangent), dot(skinRows[1].xyz, tangent), dot(skinRows[2].xyz, tangent));
      `
  } }
};
const meshBits = [];
const meshPipeBitGpu = {
  name: "meshPipe",
  structs: {
    Renderable: RenderableStruct,
    RenderableInstance: RenderableInstanceStruct,
    BoneMatrix: BoneMatrixStruct,
    GeometryData: GeometryDataStruct
  },
  bindings: { pipe: {
    uRenderableStorage: {
      type: `storage<Renderable>`,
      visibility: "vertex"
    },
    uRenderableInstanceStorage: {
      type: `storage<RenderableInstance>`,
      visibility: "vertex"
    },
    uBonePitStorage: {
      type: `storage<BoneMatrix>`,
      visibility: "vertex"
    },
    uMorphStorage: {
      type: `storage<f32>`,
      visibility: "vertex"
    },
    uGeometryStorage: {
      type: `storage<GeometryData>`,
      visibility: "vertex"
    }
  } }
};
function meshShaderBitsGpu(mesh) {
  const geometry = mesh.geometry;
  meshBits.length = 0;
  meshBits.push(meshPipeBitGpu, meshPipeVertexBitGpu, getPositionBit(geometry.attributes.aPosition.format));
  if (mesh._morph) meshBits.push(geometry.hasMorphNormals ? morphTargetNormalBitGpu : morphTargetBitGpu);
  if (mesh.skeleton) meshBits.push(skinningBitGpu);
  return meshBits;
}
const meshPipePluginsGpu = [instanceAccessPlugin];
function createMeshPipeBindGroupGpu(meshPipe) {
  return new BindGroup({
    uRenderableStorage: EMPTY_BUFFER_RESOURCE,
    uRenderableInstanceStorage: EMPTY_BUFFER_RESOURCE,
    uBonePitStorage: meshPipe.bonePit.bufferResource,
    uMorphStorage: EMPTY_BUFFER_RESOURCE,
    uGeometryStorage: EMPTY_BUFFER_RESOURCE,
    uInstanceStorage: EMPTY_BUFFER_RESOURCE
  });
}
const noAlloc = {
  atlas: null,
  indexCount: void 0,
  firstIndex: void 0,
  baseVertex: void 0
};
var Mesh3DBatcherGpu = class {
  _materialSystem;
  /** @param materialSystem - The renderer's material system, which builds a run's merged shader. */
  constructor(materialSystem) {
    this._materialSystem = materialSystem;
  }
  /**
  * Rebuilds `commandList` from the sorted renderables
  *
  * Each later material of a direct run refreshes its own bind group, since the capture at a run's
  * start refreshes only the first material's. Each run takes `bindsMaterial` from its mesh's pass entry.
  */
  build(options) {
    const { renderables, globalBindGroup, commandList, drawData, passBit, batch, view3d } = options;
    const len = renderables.count;
    if (len === 0) return;
    commandList.clear();
    const indices = renderables.indices;
    const items = renderables.items;
    let r = items[indices[0]];
    let cache = r._passCache[passBit];
    let currentAlloc = r.geometry._geometryAtlasAllocation || noAlloc;
    let currentBatchKey = cache.batchKey;
    let currentGeometry = currentAlloc.atlas ? currentAlloc.atlas.geometry : r.geometry;
    let currentShader = cache.shader;
    let currentState = pipelineState(currentBatchKey, cache.state);
    let currentTopology = cache.topology;
    let currentMaterial = r.material;
    let bindsMaterial = cache.bindsMaterial;
    let batchStart = 0;
    let runStart = 0;
    let runCommandStart = 0;
    let runFirstMaterial = currentMaterial;
    let merged = false;
    if (bindsMaterial) commandList.captureMaterialTextures(currentMaterial);
    for (let i = 1; i < len; i++) {
      r = items[indices[i]];
      cache = r._passCache[passBit];
      const rBatchKey = cache.batchKey;
      const m = r.material;
      const keyChanged = rBatchKey !== currentBatchKey;
      if (!keyChanged && (!bindsMaterial || m === currentMaterial)) continue;
      const sameRun = !keyChanged && currentMaterial._textureSetId === m._textureSetId;
      if (sameRun) {
        if (merged) {
          currentMaterial = m;
          continue;
        }
        if (commandList.count - runCommandStart + 2 > 16) {
          commandList.count = runCommandStart;
          batchStart = runStart;
          merged = true;
          const runFirstMesh = items[indices[runStart]];
          currentShader = runFirstMesh._passCache[passBit].mergedShader ??= this._materialSystem.compilePassShader(runFirstMesh.material, view3d.passByBit[passBit], view3d, meshShaderBitsGpu(runFirstMesh), {
            inputs: meshShaderInputs(runFirstMesh),
            form: "merged",
            bind: false,
            plugins: meshPipePluginsGpu,
            instanceLayout: batch.instanceStoreBuffer?.layout
          }).shader;
          currentMaterial = m;
          continue;
        }
      }
      const cmd = commandList.next();
      cmd.geometry = currentGeometry;
      cmd.shader = currentShader;
      cmd.globalBindGroup = globalBindGroup;
      cmd.batchBindGroup = bindsMaterial ? merged ? runFirstMaterial._getMergedBindGroup() : currentMaterial._getBindGroup() : void 0;
      cmd.state = currentState;
      cmd.topology = currentTopology;
      cmd.batchKey = currentBatchKey;
      cmd.textureSetId = bindsMaterial ? runFirstMaterial._textureSetId : 0;
      cmd.merged = bindsMaterial && merged;
      commandList.captureGeometry(currentGeometry);
      const offset = (commandList.count - 1) * 5;
      const drawCalls = drawData.ensureCapacity(commandList.count);
      drawCalls[offset] = currentAlloc.indexCount ?? (currentGeometry.indexCount || currentGeometry.indexBuffer.data.length);
      drawCalls[offset + 1] = i - batchStart;
      drawCalls[offset + 2] = currentAlloc.firstIndex || 0;
      drawCalls[offset + 3] = currentAlloc.baseVertex || 0;
      drawCalls[offset + 4] = batchStart;
      batchStart = i;
      const materialChanged = m !== currentMaterial;
      currentMaterial = m;
      if (!sameRun) {
        if (keyChanged) {
          currentAlloc = r.geometry._geometryAtlasAllocation || noAlloc;
          currentBatchKey = rBatchKey;
          currentGeometry = currentAlloc.atlas ? currentAlloc.atlas.geometry : r.geometry;
          currentState = pipelineState(rBatchKey, cache.state);
          currentTopology = cache.topology;
          bindsMaterial = cache.bindsMaterial;
        }
        currentShader = cache.shader;
        runStart = i;
        runCommandStart = commandList.count;
        runFirstMaterial = m;
        merged = false;
      }
      if (bindsMaterial && (materialChanged || keyChanged)) {
        if (sameRun) commandList.refreshMaterialBindings(m);
        else commandList.captureMaterialTextures(m);
      }
    }
    {
      const cmd = commandList.next();
      cmd.geometry = currentGeometry;
      cmd.shader = currentShader;
      cmd.globalBindGroup = globalBindGroup;
      cmd.batchBindGroup = bindsMaterial ? merged ? runFirstMaterial._getMergedBindGroup() : currentMaterial._getBindGroup() : void 0;
      cmd.state = currentState;
      cmd.topology = currentTopology;
      cmd.batchKey = currentBatchKey;
      cmd.textureSetId = bindsMaterial ? runFirstMaterial._textureSetId : 0;
      cmd.merged = bindsMaterial && merged;
      commandList.captureGeometry(currentGeometry);
      const offset = (commandList.count - 1) * 5;
      const drawCalls = drawData.ensureCapacity(commandList.count);
      drawCalls[offset] = currentAlloc.indexCount ?? (currentGeometry.indexCount || currentGeometry.indexBuffer.data.length);
      drawCalls[offset + 1] = len - batchStart;
      drawCalls[offset + 2] = currentAlloc.firstIndex || 0;
      drawCalls[offset + 3] = currentAlloc.baseVertex || 0;
      drawCalls[offset + 4] = batchStart;
    }
    commandList.endBuild();
  }
};
const ACCEPT_ALL_PLANES = /* @__PURE__ */ new Float32Array(24);
const GPU_VISIBILITY_MIN = 4e3;
function produceVisibilityCompaction(compute, list, batch, boundsBuffer, result) {
  if (result.lastVisibilityDirtyId === batch._visibilityDirtyId) return;
  result.lastVisibilityDirtyId = batch._visibilityDirtyId;
  if (result.direct || list.view.count < 4e3) {
    produceCpuCompaction(list, batch, null, result);
    return;
  }
  compute.dispatch(result.indirectDrawData.drawCallsBuffer, list.gpuData.instanceBuffer.buffer, result.survivors.buffer, batch.storeBuffer.buffer, boundsBuffer, ACCEPT_ALL_PLANES, list.commandList.count, list.view.count);
}
function produceCpuCompaction(list, batch, planes, result) {
  const src = list.gpuData.instanceBuffer.data;
  const survivors = result.survivors;
  const args = result.indirectDrawData;
  const dst = survivors.data;
  const drawCalls = args.drawCalls;
  const commandCount = list.commandList.count;
  const totalInstances = list.view.count;
  const visible = batch.storeBuffer.visible;
  if (planes !== null) batch._ensureSpheres();
  const spheres = batch.storeBuffer.boundingSpheres;
  const frustum = planes !== null;
  const tp = frustum ? transformFrustumToBatch(planes, batch.storeBuffer.data) : ACCEPT_ALL_PLANES;
  const p0x = tp[0];
  const p0y = tp[1];
  const p0z = tp[2];
  const p0w = tp[3];
  const p1x = tp[4];
  const p1y = tp[5];
  const p1z = tp[6];
  const p1w = tp[7];
  const p2x = tp[8];
  const p2y = tp[9];
  const p2z = tp[10];
  const p2w = tp[11];
  const p3x = tp[12];
  const p3y = tp[13];
  const p3z = tp[14];
  const p3w = tp[15];
  const p4x = tp[16];
  const p4y = tp[17];
  const p4z = tp[18];
  const p4w = tp[19];
  const p5x = tp[20];
  const p5y = tp[21];
  const p5z = tp[22];
  const p5w = tp[23];
  let countsChanged = false;
  for (let k = 0; k < commandCount; k++) {
    const start = drawCalls[k * 5 + 4];
    const end = k + 1 < commandCount ? drawCalls[(k + 1) * 5 + 4] : totalInstances;
    let w = start;
    for (let i = start; i < end; i++) {
      const id = src[i];
      if (visible[id] === 0) continue;
      if (frustum) {
        const so = id * 4;
        const radius = spheres[so + 3];
        if (radius >= 0) {
          const wcx = spheres[so];
          const wcy = spheres[so + 1];
          const wcz = spheres[so + 2];
          if (p0x * wcx + p0y * wcy + p0z * wcz + p0w < -radius || p1x * wcx + p1y * wcy + p1z * wcz + p1w < -radius || p2x * wcx + p2y * wcy + p2z * wcz + p2w < -radius || p3x * wcx + p3y * wcy + p3z * wcz + p3w < -radius || p4x * wcx + p4y * wcy + p4z * wcz + p4w < -radius || p5x * wcx + p5y * wcy + p5z * wcz + p5w < -radius) continue;
        }
      }
      dst[w++] = id;
    }
    const count = w - start;
    if (drawCalls[k * 5 + 1] !== count) {
      drawCalls[k * 5 + 1] = count;
      countsChanged = true;
    }
  }
  if (countsChanged) result.countsDirtyId++;
  survivors.upload(totalInstances);
  if (!result.direct) args.upload(commandCount);
}
var CullResult = class {
  survivors = new RenderInstanceBuffer("survivors");
  /** A copy of the list's `drawData`, re-taken on {@link sync}; the cull writes its instance counts */
  indirectDrawData = new IndirectDrawData("survivorDrawCalls");
  bundle = null;
  /** Whether the pass issues direct draws from CPU-side counts rather than indirect ones; set by {@link sync} */
  direct = false;
  /** Bumped by the CPU walk in `gpu/cull.ts` when a count changes; a bundle of direct draws bakes the counts */
  countsDirtyId = 0;
  lastBundleCountsDirtyId = -1;
  lastCommandListDirtyId = -1;
  lastRangesDirtyId = -1;
  lastBundleDirtyId = -1;
  lastCameraBindGroup = null;
  /** `-1` makes `gpu/cull.ts` run the visibility compaction again */
  lastVisibilityDirtyId = -1;
  /**
  * Re-syncs to the list's commands after a rebuild or an edit, and to `direct`
  *
  * An edit keeps an indirect bundle, which holds the body's commands by their place in the args.
  * @returns Whether it re-synced
  */
  sync(list, direct) {
    if (this.direct !== direct) {
      this.direct = direct;
      this.bundle = null;
      this.lastVisibilityDirtyId = -1;
    }
    const dirtyId = list.commandList.dirtyId;
    const rangesDirtyId = list.rangesDirtyId;
    if (this.lastCommandListDirtyId === dirtyId && this.lastRangesDirtyId === rangesDirtyId) return false;
    const editedOnly = this.lastCommandListDirtyId === dirtyId;
    const args = this.indirectDrawData.drawCalls;
    const survivors = this.survivors.data;
    this.indirectDrawData.copyCommandsFrom(list.drawData, list.commandList.count);
    this.survivors.ensureSize(list.view.count);
    if (!editedOnly || this.direct || args !== this.indirectDrawData.drawCalls || survivors !== this.survivors.data) this.bundle = null;
    this.lastCommandListDirtyId = dirtyId;
    this.lastRangesDirtyId = rangesDirtyId;
    this.lastVisibilityDirtyId = -1;
    return true;
  }
  /** Whether the recorded bundle must re-record */
  isBundleStale(list, cameraBindGroup) {
    return this.lastBundleDirtyId !== list.gpuData.bundleDirtyId || this.lastCameraBindGroup !== cameraBindGroup || this.direct && this.lastBundleCountsDirtyId !== this.countsDirtyId;
  }
  /** Claims the bundle watermarks after recording this result's bundle */
  claimBundleRecorded(list, cameraBindGroup) {
    this.lastBundleDirtyId = list.gpuData.bundleDirtyId;
    this.lastCameraBindGroup = cameraBindGroup;
    this.lastBundleCountsDirtyId = this.countsDirtyId;
  }
  /** Frees the bundle and the buffers' GPU copies, keeping the CPU arrays; the next use re-syncs */
  unload() {
    this.bundle = null;
    this.lastCommandListDirtyId = -1;
    this.lastRangesDirtyId = -1;
    this.lastBundleDirtyId = -1;
    this.lastCameraBindGroup = null;
    this.lastBundleCountsDirtyId = -1;
    this.lastVisibilityDirtyId = -1;
    this.survivors.unload();
    this.indirectDrawData.unload();
  }
  /** `BigPool` return hook: a pooled result holds no GPU memory */
  reset() {
    this.unload();
  }
  /** `BigPool.clear` hook */
  destroy() {
    this.bundle = null;
    this.survivors.destroy();
    this.indirectDrawData.destroy();
  }
};
var CullResults = class {
  _byBatch = /* @__PURE__ */ Object.create(null);
  ensure(batch) {
    return this._byBatch[batch.uid] ??= BigPool.get(CullResult);
  }
  /** Never mints; `undefined` means prepare never minted one, so there is nothing to draw */
  get(batch) {
    return this._byBatch[batch.uid];
  }
  /** Walks every result, so `MeshAdaptorGpu.update` calls it only when the batch list changed */
  removeDetached(batches) {
    for (const key in this._byBatch) {
      const uid = +key;
      let present = false;
      for (let i = 0; i < batches.length; i++) if (batches[i].uid === uid) {
        present = true;
        break;
      }
      if (present) continue;
      BigPool.return(this._byBatch[uid]);
      delete this._byBatch[uid];
    }
  }
  release() {
    for (const key in this._byBatch) {
      BigPool.return(this._byBatch[key]);
      delete this._byBatch[key];
    }
  }
};
const NO_OVERRIDES = new ShaderOverrides({});
var MeshAdaptorGpu = class {
  bindGroup;
  _meshPipe;
  _view3d;
  _renderer;
  _indirectFirstInstance;
  /** Last-seen `bufferVersion` of each of the renderer's stores; `-1` makes the first update rebuild the draw data */
  _lastAtlasBufferVersion = -1;
  _lastMorphStoreBufferVersion = -1;
  _lastGeometryStoreBufferVersion = -1;
  /** Last-seen `MeshPipe.batchesDirtyId`, so a frame with the same batch list sweeps no cull results */
  _lastBatchesDirtyId = -1;
  /** Each pass's cull results by `passUid`, a shaded pass's or a shadow cascade's, until `releasePass` */
  _culls = /* @__PURE__ */ Object.create(null);
  constructor(meshPipe, renderer) {
    this._meshPipe = meshPipe;
    this._view3d = meshPipe.view3d;
    this._renderer = renderer;
    this._indirectFirstInstance = renderer.gpu.device.features.has("indirect-first-instance");
    this.bindGroup = createMeshPipeBindGroupGpu(meshPipe);
  }
  /** The pipeline key of the mesh's entry for the pass, from pixi: the batcher splits its runs on it */
  computeBatchKey(item, bit) {
    const cache = item._passCache[bit];
    return this._renderer.pipeline.getPipelineKey(item.geometry, cache.shader.gpuProgram, cache.state, cache.topology, cache.shader._overrides ?? NO_OVERRIDES);
  }
  compilePassShader(mesh, batch, pass) {
    return this._renderer.material3d.compilePassShader(mesh.material, pass, this._view3d, meshShaderBitsGpu(mesh), {
      inputs: meshShaderInputs(mesh),
      bind: false,
      plugins: meshPipePluginsGpu,
      instanceLayout: batch.instanceStoreBuffer?.layout
    });
  }
  /**
  * A reallocated store rebuilds the draw data, since the cached draws bound the old buffer. Then, when the batch
  * list changed, each pass's cull results drop the batches that left
  */
  update() {
    const { atlasPool, geometryDataStoreBuffer: geometryStore, morphStoreBuffer: morphStore } = this._renderer.mesh3d;
    geometryStore.update();
    atlasPool.update();
    if (this._lastAtlasBufferVersion !== atlasPool.bufferVersion || this._lastMorphStoreBufferVersion !== morphStore.bufferVersion || this._lastGeometryStoreBufferVersion !== geometryStore.bufferVersion) {
      this._lastAtlasBufferVersion = atlasPool.bufferVersion;
      this._lastMorphStoreBufferVersion = morphStore.bufferVersion;
      this._lastGeometryStoreBufferVersion = geometryStore.bufferVersion;
      this._meshPipe.invalidateDrawCaches();
    }
    const pipeBindGroup = this.bindGroup;
    pipeBindGroup.setResource(this._meshPipe.bonePit.bufferResource, "uBonePitStorage");
    pipeBindGroup.setResource(morphStore.bufferResource, "uMorphStorage");
    pipeBindGroup.setResource(geometryStore.bufferResource, "uGeometryStorage");
    const batchesDirtyId = this._meshPipe.batchesDirtyId;
    if (this._lastBatchesDirtyId !== batchesDirtyId) {
      this._lastBatchesDirtyId = batchesDirtyId;
      const batches = this._meshPipe.batches;
      const culls = this._culls;
      for (const passUid in culls) culls[passUid].removeDetached(batches);
    }
  }
  /** The pass's cull result for `batch`, if it has one; it mints nothing */
  cullResultFor(passUid, batch) {
    return this._culls[passUid]?.get(batch);
  }
  /** Frees the cull results of a pass or a shadow cascade that went away */
  releasePass(passUid) {
    this._culls[passUid]?.release();
    delete this._culls[passUid];
  }
  /**
  * Rebuilds a cached pass's stale draw data, then culls it, so the cull compute runs before the draws. It claims
  * each list before the cull, so the other passes on the bit reuse it rather than rebuild it. Only `'off'` may
  * skip a frame; the frustum producers can't, as the camera has no change signal.
  */
  prepare(options, session) {
    if (!options.cacheable) return;
    const view3d = this._view3d;
    const renderer = this._renderer;
    const batcher = this._renderer.mesh3d.batcher;
    const passBit = options.passBit;
    const cullResults = this._culls[options.passUid] ??= new CullResults();
    const cpuSubmission = cpuSubmissionLimit(options.mode === DrawModeBit.DEPTH ? "shadow" : "shaded");
    const boundsBuffer = this._renderer.mesh3d.geometryDataStoreBuffer.buffer;
    const planes = options.cullFrustum.planesData;
    for (const batch of this._meshPipe.batches) {
      if (!batch.renderData._worldVisible) continue;
      const list = batch.drawLists[passBit];
      if (!list) continue;
      const renderables = list.view;
      if (renderables.count === 0) continue;
      if (list.nextBuild(view3d._updateTick)) {
        const gpuData = list.gpuData;
        gpuData.instanceBuffer.populateIds(renderables);
        batcher.build({
          renderables,
          globalBindGroup: session.globalBindGroup,
          commandList: list.commandList,
          drawData: list.drawData,
          passBit,
          batch,
          view3d
        });
        gpuData.instanceBuffer.upload(renderables.count);
      }
      list.claimDrawBuilt();
      const direct = renderables.count <= cpuSubmission;
      this._checkIndirect(direct);
      const result = cullResults.ensure(batch);
      result.sync(list, direct);
      const producer = resolveCullProducer(batch, !direct);
      if (producer === "off") {
        produceVisibilityCompaction(renderer.compute3d, list, batch, boundsBuffer, result);
        continue;
      }
      if (producer === "cpu") {
        produceCpuCompaction(list, batch, planes, result);
        continue;
      }
      const batchPlanes = transformFrustumToBatch(planes, batch.storeBuffer.data);
      renderer.compute3d.dispatch(result.indirectDrawData.drawCallsBuffer, list.gpuData.instanceBuffer.buffer, result.survivors.buffer, batch.storeBuffer.buffer, boundsBuffer, batchPlanes, list.commandList.count, renderables.count);
    }
  }
  /**
  * Replays the valid bundles in one `executeBundle` after the walk, since WebGPU resets the pass state after each
  * call. An uncached pass binds each batch's storage every frame, rebuilt or not.
  */
  draw(options, session) {
    const view3d = this._view3d;
    const renderer = this._renderer;
    const encoder = renderer.encoder;
    const batcher = this._renderer.mesh3d.batcher;
    const gcNow = renderer.gc.now;
    const { passBit, cameraData, cacheable } = options;
    const cullResults = this._culls[options.passUid] ??= new CullResults();
    const sortByDistance = options.sort === "distance";
    const planes = options.cullFrustum.planesData;
    const boundsBuffer = this._renderer.mesh3d.geometryDataStoreBuffer.buffer;
    const cpuSubmission = cpuSubmissionLimit(options.mode === DrawModeBit.DEPTH ? "shadow" : "shaded");
    const pipeBindGroup = this.bindGroup;
    let bundleIndex = 0;
    for (const batch of this._meshPipe.batches) {
      if (!batch.renderData._worldVisible) continue;
      const list = batch.drawLists[passBit];
      if (!list) continue;
      const renderables = list.view;
      if (renderables.count === 0) {
        list.claimDrawEmpty();
        if (cacheable) {
          const result2 = cullResults.get(batch);
          if (result2) {
            result2.bundle = null;
            result2.claimBundleRecorded(list, cameraData.bindGroup);
          }
        }
        continue;
      }
      const result = cullResults.ensure(batch);
      if (cacheable) {
        const recorded = result.bundle;
        if (!recorded || result.isBundleStale(list, cameraData.bindGroup) || !encoder.isBundleValid(recorded)) {
          bindBatchStorage(pipeBindGroup, batch, result);
          encoder.beginBundle(options.mode === DrawModeBit.DEPTH ? `shadow cascade batch ${batch.uid}` : `view3d pass ${passBit} batch ${batch.uid}`);
          if (result.direct) list.commandList.replayDirect(encoder, result.indirectDrawData, cameraData, pipeBindGroup);
          else list.commandList.replay(encoder, renderer.buffer, result.indirectDrawData, cameraData, pipeBindGroup, 0, list.commandList.bodyCount);
          result.bundle = encoder.endBundle();
          result.claimBundleRecorded(list, cameraData.bindGroup);
        }
      } else {
        let rebuild = true;
        if (sortByDistance) {
          calculateTransparentDistances(renderables, batch.storeBuffer.data, cameraData.position);
          rebuild = list.isDrawStale() || list.isOrderStale();
        } else list.nextBuild(view3d._updateTick, true);
        const gpuData = list.gpuData;
        if (rebuild) {
          gpuData.instanceBuffer.populateIds(renderables);
          batcher.build({
            renderables,
            globalBindGroup: session.globalBindGroup,
            commandList: list.commandList,
            drawData: list.drawData,
            passBit,
            batch,
            view3d
          });
          gpuData.instanceBuffer.upload(renderables.count);
        }
        const direct = renderables.count <= cpuSubmission;
        this._checkIndirect(direct);
        result.sync(list, direct);
        bindBatchStorage(pipeBindGroup, batch, result);
        const producer = resolveCullProducer(batch, !sortByDistance && !direct);
        if (producer === "gpu") {
          const batchPlanes = transformFrustumToBatch(planes, batch.storeBuffer.data);
          renderer.compute3d.dispatch(result.indirectDrawData.drawCallsBuffer, gpuData.instanceBuffer.buffer, result.survivors.buffer, batch.storeBuffer.buffer, boundsBuffer, batchPlanes, list.commandList.count, list.view.count);
        } else produceCpuCompaction(list, batch, producer === "cpu" ? planes : null, result);
      }
      list.claimDrawBuilt();
      if (cacheable) {
        const commandList = list.commandList;
        commandList.touch(gcNow);
        bundleRun[bundleIndex++] = result.bundle;
        if (!result.direct && commandList.count > commandList.bodyCount) {
          bindBatchStorage(pipeBindGroup, batch, result);
          commandList.replay(encoder, renderer.buffer, result.indirectDrawData, cameraData, pipeBindGroup, commandList.bodyCount);
        }
      } else if (result.direct) list.commandList.replayDirect(encoder, result.indirectDrawData, cameraData, pipeBindGroup);
      else list.commandList.replay(encoder, renderer.buffer, result.indirectDrawData, cameraData, pipeBindGroup);
    }
    if (bundleIndex > 0) {
      encoder.executeBundle(bundleRun);
      bundleRun.length = 0;
    }
  }
  destroy() {
    this.bindGroup.destroy();
    for (const passUid in this._culls) this._culls[passUid].release();
    this._culls = null;
  }
  /** Only a mesh batch's indirect draw needs `indirect-first-instance`, so a view that draws no mesh runs without it */
  _checkIndirect(direct) {
    if (direct || this._indirectFirstInstance) return;
    throw new Error("@pixi/3d draws meshes with the WebGPU 'indirect-first-instance' feature, which this device doesn't have.");
  }
};
function bindBatchStorage(pipeBindGroup, batch, result) {
  pipeBindGroup.setResource(batch.storeBuffer.bufferResource, "uRenderableStorage");
  pipeBindGroup.setResource(result.survivors.bufferResource, "uRenderableInstanceStorage");
  pipeBindGroup.setResource(batch.instanceStoreBuffer?.bufferResource ?? EMPTY_BUFFER_RESOURCE, "uInstanceStorage");
}
const bundleRun = [];
GlobalResourceRegistry.register({ clear: () => {
  bundleRun.length = 0;
} });
var MeshSystemGpu = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGPUSystem],
    name: "mesh3d"
  };
  _morphStoreBuffer = null;
  _geometryDataStoreBuffer = null;
  _atlasPool = null;
  _batcher = null;
  _renderer;
  constructor(renderer) {
    this._renderer = renderer;
  }
  /** Makes the adaptor of a view's mesh pipe, the first time that pipe has a mesh or a batch */
  createMeshAdaptor(meshPipe) {
    return new MeshAdaptorGpu(meshPipe, this._renderer);
  }
  get morphStoreBuffer() {
    return this._morphStoreBuffer ??= new MorphStoreBuffer();
  }
  get geometryDataStoreBuffer() {
    return this._geometryDataStoreBuffer ??= new GeometryDataStoreBuffer();
  }
  /** Shared by every renderer, so it outlives this one, as `GeometryAtlasPool.from` says */
  get atlasPool() {
    return this._atlasPool ??= GeometryAtlasPool.from({ rebaseIndices: false });
  }
  /** Turns each pass's sorted meshes into draw commands */
  get batcher() {
    return this._batcher ??= new Mesh3DBatcherGpu(this._renderer.material3d);
  }
  destroy() {
    this._morphStoreBuffer?.destroy();
    this._morphStoreBuffer = null;
    this._geometryDataStoreBuffer?.destroy();
    this._geometryDataStoreBuffer = null;
    this._atlasPool = null;
    this._batcher = null;
  }
};
const MIP_DOWNSAMPLE_WGSL = `
  var<private> pos: array<vec2<f32>, 3> = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(-1.0, 3.0), vec2<f32>(3.0, -1.0));

  struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) texCoord: vec2<f32>,
  };

  @vertex
  fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    var output: VertexOutput;
    output.texCoord = pos[vertexIndex] * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5);
    output.position = vec4<f32>(pos[vertexIndex], 0.0, 1.0);
    return output;
  }

  @group(0) @binding(0) var imgSampler: sampler;
  @group(0) @binding(1) var img: texture_2d<f32>;

  @fragment
  fn fragmentMain(@location(0) texCoord: vec2<f32>) -> @location(0) vec4<f32> {
    return textureSample(img, imgSampler, texCoord);
  }
`;
var MipChainSystemGpu = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGPUSystem],
    name: "mipChain3d"
  };
  _renderer;
  _shaderModule = null;
  _sampler = null;
  _pipelines = /* @__PURE__ */ Object.create(null);
  _cache = /* @__PURE__ */ Object.create(null);
  constructor(renderer) {
    this._renderer = renderer;
  }
  generate(source) {
    if (source.mipLevelCount <= 1) return;
    const device = this._renderer.gpu.device;
    const encoder = this._renderer.encoder.commandEncoder;
    const pipeline = this._pipeline(device, source.format);
    const { bindGroups, dstViews } = this._cache[source.uid] || this._buildCacheEntry(source);
    for (let i = 0; i < dstViews.length; i++) {
      const pass = encoder.beginRenderPass({ colorAttachments: [{
        view: dstViews[i],
        loadOp: "clear",
        storeOp: "store",
        clearValue: {
          r: 0,
          g: 0,
          b: 0,
          a: 0
        }
      }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroups[i]);
      pass.draw(3);
      pass.end();
    }
  }
  _buildCacheEntry(source) {
    const device = this._renderer.gpu.device;
    const pipeline = this._pipeline(device, source.format);
    const gpuTexture = this._renderer.texture.getGpuSource(source);
    const bindGroups = [];
    const dstViews = [];
    const layout = pipeline.getBindGroupLayout(0);
    for (let mip = 1; mip < source.mipLevelCount; mip++) {
      dstViews.push(gpuTexture.createView({
        baseMipLevel: mip,
        mipLevelCount: 1,
        dimension: "2d"
      }));
      bindGroups.push(device.createBindGroup({
        layout,
        entries: [{
          binding: 0,
          resource: this._sampler
        }, {
          binding: 1,
          resource: gpuTexture.createView({
            baseMipLevel: mip - 1,
            mipLevelCount: 1,
            dimension: "2d"
          })
        }]
      }));
    }
    const entry = {
      bindGroups,
      dstViews
    };
    this._cache[source.uid] = entry;
    return entry;
  }
  _pipeline(device, format) {
    const cached = this._pipelines[format];
    if (cached) return cached;
    this._shaderModule ||= device.createShaderModule({ code: MIP_DOWNSAMPLE_WGSL });
    this._sampler ||= device.createSampler({ minFilter: "linear" });
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: this._shaderModule,
        entryPoint: "vertexMain"
      },
      fragment: {
        module: this._shaderModule,
        entryPoint: "fragmentMain",
        targets: [{ format }]
      }
    });
    this._pipelines[format] = pipeline;
    return pipeline;
  }
  /** The cached WebGPU objects have no `destroy()`, so dropping them is their release */
  destroy() {
    this._shaderModule = null;
    this._sampler = null;
    this._pipelines = /* @__PURE__ */ Object.create(null);
    this._cache = /* @__PURE__ */ Object.create(null);
  }
};
function fmt(n) {
  return Number.isInteger(n) ? `${n}.0` : `${n}`;
}
function pcfBody(taps) {
  const spread = taps.some(([x, y]) => x !== 0 || y !== 0);
  const lines = [];
  if (spread) lines.push("      let texel = 1.0 / sp.z;");
  taps.forEach(([x, y], i) => {
    const coord = x === 0 && y === 0 ? "uv" : `uv + vec2<f32>(${fmt(x)}, ${fmt(y)}) * texel`;
    lines.push(`      ${i === 0 ? "var s = " : "s += "}textureSampleCompareLevel(uShadowMap, uShadowSampler, ${coord}, idx, d);`);
  });
  lines.push(taps.length === 1 ? "      return s;" : `      return s / ${fmt(taps.length)};`);
  return lines.join("\n");
}
function cascadeBlend(fraction) {
  if (fraction === 0) return "      return shadow;";
  return `      if (cascadeIndex == last) {
        return shadow;
      }

      let hot = vec3<f32>(f32(cascadeIndex == 0), f32(cascadeIndex == 1), f32(cascadeIndex == 2));
      let splitFar = dot(splits, hot);
      let splitNear = dot(splits, vec3<f32>(hot.y, hot.z, 0.0));

      let band = max((splitFar - splitNear) * ${fmt(fraction)}, 1e-4);
      let blend = saturate((viewDepth - splitFar + band) / band);

      if (blend <= 0.0) {
        return shadow;
      }

      let next = sampleShadowAtIndex(baseIndex + cascadeIndex + 1, worldPos, normal, NdotL);

      return mix(shadow, next, blend);`;
}
function createShadowBitGpu(filter) {
  return {
    name: `shadow:${filter}`,
    bindings: { global: {
      uShadowMap: "texture_depth_2d_array",
      uShadowSampler: "sampler_comparison",
      uShadowData: `array<vec4<f32>, ${MAX_SHADOW_SLOTS * 6}>`
    } },
    gpu: { header: `
    fn sampleShadowAtIndex(
      idx: i32,
      worldPos: vec3<f32>,
      normal: vec3<f32>,
      NdotL: f32,
    ) -> f32 {
      let slot = idx * 6;
      let lightSpaceMatrix = mat4x4<f32>(
        global.uShadowData[slot],
        global.uShadowData[slot + 1],
        global.uShadowData[slot + 2],
        global.uShadowData[slot + 3],
      );
      let sp = global.uShadowData[slot + 4];

      let biasedPos = worldPos + normal * (sp.y * (1.0 - NdotL));
      let lsp = lightSpaceMatrix * vec4<f32>(biasedPos, 1.0);
      let proj = lsp.xyz / lsp.w;

      let uv = proj.xy * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5);

      if (any(uv < vec2<f32>(0.0)) || any(uv > vec2<f32>(1.0)) || proj.z < 0.0 || proj.z > 1.0) {
        return 1.0;
      }

      let d = proj.z - sp.x / lsp.w;

${pcfBody(SHADOW_TAPS[filter])}
    }

    fn calculateShadow(
      shadowDataIndex: f32,
      cascadeCount: f32,
      worldPos: vec3<f32>,
      normal: vec3<f32>,
      NdotL: f32
    ) -> f32 {
      let baseIndex = i32(shadowDataIndex);

      if (baseIndex == -1) {
        return 1.0;
      }

      let last = i32(cascadeCount) - 1;

      if (last < 1) {
        return sampleShadowAtIndex(baseIndex, worldPos, normal, NdotL);
      }

      let viewDepth = -(camera.uViewMatrix * vec4<f32>(worldPos, 1.0)).z;
      let splits = global.uShadowData[baseIndex * 6 + 5].xyz;

      let crossed = step(splits, vec3<f32>(viewDepth));
      let cascadeIndex = i32(min(dot(crossed, vec3<f32>(1.0)), f32(last)));

      let shadow = sampleShadowAtIndex(baseIndex + cascadeIndex, worldPos, normal, NdotL);

${cascadeBlend(CASCADE_BLEND_FRACTION[filter])}
    }
  ` }
  };
}
const shadowBitsGpu = {
  hard: createShadowBitGpu("hard"),
  pcf: createShadowBitGpu("pcf"),
  "pcf-high": createShadowBitGpu("pcf-high")
};
const FORMAT_TO_WGSL = {
  float32: "f32",
  float32x2: "vec2<f32>",
  float32x3: "vec3<f32>",
  float32x4: "vec4<f32>",
  sint32: "i32",
  sint32x2: "vec2<i32>",
  sint32x3: "vec3<i32>",
  sint32x4: "vec4<i32>",
  uint32: "u32",
  uint32x2: "vec2<u32>",
  uint32x3: "vec3<u32>",
  uint32x4: "vec4<u32>",
  float16x2: "vec2<f32>",
  float16x4: "vec4<f32>",
  unorm8x2: "vec2<f32>",
  unorm8x4: "vec4<f32>",
  snorm8x2: "vec2<f32>",
  snorm8x4: "vec4<f32>",
  uint8x2: "vec2<u32>",
  uint8x4: "vec4<u32>",
  sint8x2: "vec2<i32>",
  sint8x4: "vec4<i32>",
  unorm16x2: "vec2<f32>",
  unorm16x4: "vec4<f32>",
  snorm16x2: "vec2<f32>",
  snorm16x4: "vec4<f32>",
  uint16x2: "vec2<u32>",
  uint16x4: "vec4<u32>",
  sint16x2: "vec2<i32>",
  sint16x4: "vec4<i32>"
};
function toWgslType(format) {
  const mapped = FORMAT_TO_WGSL[format];
  if (!mapped) {
    warn(`[compileAttributesWgsl] Unknown vertex format: "${format}"`);
    return "vec4<f32>";
  }
  return mapped;
}
function emitAttributesWgsl(attributes) {
  const names = Object.keys(attributes);
  if (names.length === 0) return "";
  const out = [];
  out.push("struct VertexInput {");
  let locationIndex = 0;
  for (const name of names) {
    const wgslType = toWgslType(attributes[name]);
    out.push(`  @location(${locationIndex++}) ${name}: ${wgslType},`);
  }
  out.push("}");
  return out.join("\n");
}
const wgslAttributesPlugin = {
  collectData(context) {
    context.data.attributes = collectAttributes(context.bits);
  },
  injectCode(context) {
    const attributesSource = emitAttributesWgsl(context.data.attributes);
    return {
      header: attributesSource,
      vertexAttributesParam: attributesSource && "input: VertexInput,"
    };
  }
};
function createBindGroupData(groupIndex) {
  return {
    groupIndex,
    bindingIndex: 0,
    resources: /* @__PURE__ */ Object.create(null),
    storages: /* @__PURE__ */ Object.create(null),
    uniformBuffers: /* @__PURE__ */ Object.create(null),
    uniformGroups: /* @__PURE__ */ Object.create(null)
  };
}
function warnBindingConflict(name, newType, existingType) {
  warn(`[collectBindings] Binding "${name}" redefined with different type: "${existingType}" → "${newType}". Keeping original.`);
}
function warnInvalidStorageType(bitName, bindingName, type) {
  warn(`[collectBindings] Bit "${bitName}" binding "${bindingName}" has invalid storage type: "${type}". Expected format: storage<StructName>`);
}
function warnInvalidUniformBufferType(bitName, bindingName, type) {
  warn(`[collectBindings] Bit "${bitName}" binding "${bindingName}" has invalid uniform buffer type: "${type}". Expected format: uniform<StructName>`);
}
function collectBindings(bits, template2) {
  const bindGroups = /* @__PURE__ */ Object.create(null);
  resolveBindGroups(template2).forEach(({ name }, index) => {
    bindGroups[name] = createBindGroupData(index);
  });
  const structs = /* @__PURE__ */ Object.create(null);
  for (const bit of bits) {
    if (!bit.structs) continue;
    for (const [structName, structDef] of Object.entries(bit.structs)) if (!(structName in structs)) structs[structName] = structDef;
  }
  for (const bit of bits) {
    if (!bit.bindings) continue;
    for (const [groupName, bindings] of Object.entries(bit.bindings)) {
      if (!bindings) continue;
      const isBound = groupName in bindGroups;
      for (const { name, spec, uniformGroup: fieldGroup } of bindingFields(bindings, groupName)) {
        const type = bindingType(spec);
        if (RESOURCE_TYPES.has(type)) {
          if (isBound) {
            const res = bindGroups[groupName].resources;
            if (!(name in res)) res[name] = type;
            else if (res[name] !== type) warnBindingConflict(name, type, res[name]);
          }
        } else if (isStorageType(type)) {
          if (isBound) {
            const storageStructName = parseStorageType(type);
            if (!storageStructName) {
              warnInvalidStorageType(bit.name, name, type);
              continue;
            }
            const sto = bindGroups[groupName].storages;
            if (!(name in sto)) sto[name] = storageStructName;
          }
        } else if (isUniformBufferType(type)) {
          if (isBound) {
            const structName = parseUniformBufferType(type);
            if (!structName) {
              warnInvalidUniformBufferType(bit.name, name, type);
              continue;
            }
            const buffers = bindGroups[groupName].uniformBuffers;
            if (!(name in buffers)) {
              buffers[name] = structName;
              structs[structName] ??= {};
            } else if (buffers[name] !== structName) warnBindingConflict(name, structName, buffers[name]);
          }
        } else {
          const uniformGroup = isBound ? fieldGroup : groupName;
          const structName = capitalize$1(uniformGroup);
          if (!(structName in structs)) structs[structName] = {};
          const structDef = structs[structName];
          if (structDef[name] && structDef[name] !== type) warnBindingConflict(name, type, structDef[name]);
          else structDef[name] = type;
          if (isBound) bindGroups[groupName].uniformGroups[uniformGroup] = true;
        }
      }
    }
  }
  return {
    structs,
    bindGroups
  };
}
function buildWgslBindingMap(collected) {
  const { bindGroups } = collected;
  const map = /* @__PURE__ */ Object.create(null);
  for (const groupName in bindGroups) {
    const group = bindGroups[groupName];
    const entries = [];
    let binding = group.bindingIndex;
    if (group.uniformGroups[groupName]) entries.push({
      name: groupName,
      binding: binding++,
      kind: "uniform",
      type: capitalize$1(groupName)
    });
    for (const name in group.resources) entries.push({
      name,
      binding: binding++,
      kind: "resource",
      type: group.resources[name]
    });
    for (const name in group.storages) entries.push({
      name,
      binding: binding++,
      kind: "storage",
      type: group.storages[name]
    });
    for (const name in group.uniformBuffers) entries.push({
      name,
      binding: binding++,
      kind: "uniform",
      type: group.uniformBuffers[name]
    });
    for (const name in group.uniformGroups) if (name !== groupName) entries.push({
      name,
      binding: binding++,
      kind: "uniform",
      type: capitalize$1(name)
    });
    map[groupName] = {
      groupIndex: group.groupIndex,
      entries
    };
  }
  return map;
}
function emitBindingsWgsl(collected) {
  const { structs, bindGroups } = collected;
  for (const groupName in bindGroups) {
    const { uniformBuffers } = bindGroups[groupName];
    for (const name in uniformBuffers) {
      const structName = uniformBuffers[name];
      if (Object.keys(structs[structName] ?? {}).length === 0) throw new Error(`[emitBindingsWgsl] Binding "${name}" is "uniform<${structName}>", but no bit declares fields for a "${structName}" struct.`);
    }
  }
  const out = [];
  for (const structName in structs) {
    const structDef = structs[structName];
    out.push(`struct ${structName} {`);
    for (const [fieldName, fieldType] of Object.entries(structDef)) out.push(`  ${fieldName}: ${fieldType},`);
    out.push("}");
  }
  const map = buildWgslBindingMap(collected);
  for (const groupName in map) {
    const { groupIndex, entries } = map[groupName];
    for (const entry of entries) {
      const at = `@group(${groupIndex}) @binding(${entry.binding})`;
      if (entry.kind === "uniform") out.push(`${at} var<uniform> ${entry.name}: ${entry.type};`);
      else if (entry.kind === "resource") out.push(`${at} var ${entry.name}: ${entry.type};`);
      else out.push(`${at} var<storage, read> ${entry.name}: array<${entry.type}>;`);
    }
  }
  return out.join("\n");
}
const wgslBindingsPlugin = {
  collectData(context) {
    context.data.bindings = collectBindings(context.bits, context.template);
    context.data.structs = context.data.bindings.structs;
  },
  injectCode(context) {
    return { header: emitBindingsWgsl(context.data.bindings) };
  }
};
const WRITE_SLOT = "{{fragmentWriteOutputs}}";
function emitStructs(declared, locations) {
  const out = ["struct Outputs {"];
  for (const name in declared) out.push(`  ${name}: ${declared[name]},`);
  out.push("}", "", "struct FragmentOutput {");
  for (let i = 0; i < locations.length; i++) if (declared[locations[i]]) out.push(`  @location(${i}) ${locations[i]}: ${declared[locations[i]]},`);
  out.push("}");
  return out.join("\n");
}
const wgslFragmentOutputsPlugin = {
  collectData(context) {
    if (!context.templateString.includes(WRITE_SLOT)) return;
    context.data.outputs = collectFragmentOutputs(context.bits);
  },
  injectCode(context) {
    const declared = context.data.outputs;
    if (!declared) return {};
    const locations = context.outputLocations;
    return {
      header: emitStructs(declared, locations),
      fragmentDeclareOutputs: "var outputs: Outputs;",
      fragmentWriteOutputs: `return FragmentOutput(${locations.filter((name) => declared[name]).map((name) => `outputs.${name}`).join(", ")});`
    };
  }
};
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
function prefixSlotName(stage, slotName) {
  return `${stage}${capitalize(slotName)}`;
}
function warnUnprefixedSlots(templateSource) {
  const templateSlots = getCachedTemplateSlots(templateSource);
  for (const slotName of templateSlots) if (!(slotName === "header" || slotName === "textureGetters" || slotName.startsWith("vertex") || slotName.startsWith("fragment"))) {
    const vertexSuggestion = prefixSlotName("vertex", slotName);
    const fragmentSuggestion = prefixSlotName("fragment", slotName);
    warn(`[compileShader] Template slot {{${slotName}}} is not prefixed with "vertex" or "fragment". Did you mean {{${vertexSuggestion}}} or {{${fragmentSuggestion}}}?`);
  }
}
const wgslHeadersPlugin = {
  collectData(context) {
    warnUnprefixedSlots(context.templateString);
    context.data.headers = context.bits.map((b) => b.gpu?.header).filter((h) => !!h?.trim());
  },
  injectCode(context) {
    return { header: context.data.headers.join("\n\n") };
  }
};
const BUILTIN_NAMES = /* @__PURE__ */ new Set([
  "position",
  "frontFacing",
  "sampleIndex",
  "sampleMask"
]);
function needsFlatInterpolation(type) {
  return type === "i32" || type === "u32" || type.includes("<i32>") || type.includes("<u32>");
}
function warnInterStageConflict(name, newType, existingType) {
  warn(`[compileInterStageWgsl] Inter-stage variable "${name}" redefined with different type: "${existingType}" → "${newType}". Keeping original.`);
}
function collectInterStage(bits) {
  const interStage = /* @__PURE__ */ Object.create(null);
  for (const bit of bits) {
    if (!bit.interStage) continue;
    for (const [name, type] of Object.entries(bit.interStage)) {
      if (BUILTIN_NAMES.has(name)) continue;
      if (!(name in interStage)) interStage[name] = type;
      else if (interStage[name] !== type) warnInterStageConflict(name, type, interStage[name]);
    }
  }
  return interStage;
}
function emitInterStageWgsl(interStage) {
  const out = [];
  const names = Object.keys(interStage);
  out.push("struct VertexOutput {");
  out.push("  @builtin(position) position: vec4<f32>,");
  let locationIndex = 0;
  for (const name of names) {
    const type = interStage[name];
    const interpolate = needsFlatInterpolation(type) ? " @interpolate(flat)" : "";
    out.push(`  @location(${locationIndex++})${interpolate} ${name}: ${type},`);
  }
  out.push("}");
  out.push("");
  out.push("struct FragmentInput {");
  out.push("  @builtin(position) position: vec4<f32>,");
  out.push("  @builtin(front_facing) frontFacing: bool,");
  locationIndex = 0;
  for (const name of names) {
    const type = interStage[name];
    const interpolate = needsFlatInterpolation(type) ? " @interpolate(flat)" : "";
    out.push(`  @location(${locationIndex++})${interpolate} ${name}: ${type},`);
  }
  out.push("}");
  return out.join("\n");
}
const wgslInterStagePlugin = {
  collectData(context) {
    context.data.interStage = collectInterStage(context.bits);
  },
  injectCode(context) {
    return { header: emitInterStageWgsl(context.data.interStage) };
  }
};
const wgslOverridesPlugin = {
  collectData(context) {
    context.data.overrides = collectOverrideDefs(context.bits);
  },
  injectCode(context) {
    return { header: emitOverridesWgsl(context.data.overrides) };
  }
};
const NESTED_MARKER_PATTERN = /\{\{(.*?)\}\}/g;
function collectIndirectSlots(values) {
  const indirect = /* @__PURE__ */ new Set();
  for (const value of values) {
    if (!value) continue;
    for (const match of value.matchAll(NESTED_MARKER_PATTERN)) indirect.add(match[1]);
  }
  return indirect;
}
function warnUnusedSlots(templateSource, result) {
  const templateSlots = getCachedTemplateSlots(templateSource);
  const indirectSlots = collectIndirectSlots(Object.values(result));
  for (const [slotName, code] of Object.entries(result)) if (code && /\S/.test(code) && !templateSlots.has(slotName) && !indirectSlots.has(slotName)) warn(`[compileShader] Generated code for slot {{${slotName}}} but template doesn't have it. Slot names are prefixed with stage: vertex.input → {{vertexInput}}, fragment.end → {{fragmentEnd}}.`);
}
const wgslStageSlotsPlugin = {
  collectData(context) {
    context.data.vertexSlots = collectSlotCode(context.bits, "gpu", "vertex");
    context.data.fragmentSlots = collectSlotCode(context.bits, "gpu", "fragment");
  },
  injectCode(context) {
    const result = {};
    for (const [slotName, code] of Object.entries(context.data.vertexSlots)) result[prefixSlotName("vertex", slotName)] = code.join("\n");
    for (const [slotName, code] of Object.entries(context.data.fragmentSlots)) result[prefixSlotName("fragment", slotName)] = code.join("\n");
    warnUnusedSlots(context.templateString, result);
    const fetch = result.fragmentFetch;
    result.fragmentInputParam = fetch ? "stageInput: FragmentInput" : "input: FragmentInput";
    if (fetch) result.fragmentFetch = `var input = stageInput;
${fetch}`;
    return result;
  }
};
function narrowGpuLayout(source, bits) {
  const parsed = extractStructAndGroups(source);
  const layout = generateGpuLayoutGroups(parsed);
  const tags = /* @__PURE__ */ Object.create(null);
  for (const bit of bits) {
    if (!bit.bindings) continue;
    for (const [groupName, group] of Object.entries(bit.bindings)) {
      if (!group) continue;
      for (const { name, spec } of bindingFields(group, groupName)) if (!(name in tags)) tags[name] = bindingVisibility(spec);
    }
  }
  for (const g of parsed.groups) {
    const tag = tags[g.name];
    if (!tag || tag === "both") continue;
    const entry = layout[g.group]?.find((e) => e.binding === g.binding);
    if (entry) entry.visibility = tag === "vertex" ? ShaderStage.VERTEX : ShaderStage.FRAGMENT;
  }
  return layout;
}
const WGSL_DIRECTIVE = "diagnostic(off, derivative_uniformity);\n";
function compileWgslSource(options) {
  const { bits, template: template2, extraPlugins = [], inputs = {}, outputLocations = DEFAULT_OUTPUT_LOCATIONS } = options;
  const defaultPlugins = [
    wgslOverridesPlugin,
    wgslBindingsPlugin,
    wgslAttributesPlugin,
    wgslInterStagePlugin,
    wgslFragmentOutputsPlugin,
    wgslHeadersPlugin,
    wgslStageSlotsPlugin
  ];
  const plugins = [...extraPlugins, ...defaultPlugins];
  const context = {
    bits: resolveShaderBits(bits),
    template: template2,
    templateString: template2.gpu,
    data: {},
    inputs,
    outputLocations
  };
  const source = `${WGSL_DIRECTIVE}${compileShader(context, plugins)}`;
  return {
    vertex: {
      source,
      entryPoint: "mainVertex"
    },
    fragment: {
      source,
      entryPoint: "mainFragment"
    },
    structs: context.data.structs || {},
    gpuLayout: narrowGpuLayout(source, context.bits),
    bits: context.bits
  };
}
function generateWgslMaterialAccessor(fields) {
  return generateWgslStructAccessor({
    name: "getMaterial",
    struct: "Material",
    fields,
    base: "i32(index)",
    load: (texel) => `textureLoad(uMaterialStorage, ${wgslTexelAddress(texel)}, 0)`
  });
}
const materialTextureAccessPlugin = { injectCode(context) {
  const material = context.data.structs?.Material;
  if (!material) return {};
  const access = "var material = getMaterial(vMaterialIndex);";
  return {
    textureGetters: generateWgslMaterialAccessor(material),
    vertexStoreAccess: access,
    fragmentStoreAccess: access
  };
} };
const globalBitGpu = {
  name: "global",
  structs: { Light: LightStructGpu },
  bindings: { global: {
    /** Ambient in `xyz`; `w` holds the light count, which no shader reads */
    uGlobalLightParams: "vec4<f32>",
    uTime: "f32",
    /** Premultiplied by `uExposure`, since the fog bits run after the template applies exposure */
    uFogColor: "vec3<f32>",
    /** `uExposure` raised to `1 / 2.2`, for shaders that run in display space */
    uDisplayExposure: "f32",
    /** `(near, far, density)` */
    uFogParams: "vec3<f32>",
    uExposure: "f32",
    /**
    * Sky colour; it and the next two members are written only under a `Hemisphere` environment, the
    * only one whose bits read them
    */
    uHemisphereSky: "vec3<f32>",
    uHemisphereGround: "vec3<f32>",
    uHemisphereUp: "vec3<f32>",
    /** Four `vec4` per light, as `LightDataList` lays them out */
    uLightData: `array<vec4<f32>, 128>`,
    uShadowData: `array<vec4<f32>, ${MAX_SHADOW_SLOTS * 6}>`,
    uSampler: "sampler",
    uEnvironmentTexture: "texture_cube<f32>",
    uBrdfLutTexture: "texture_2d<f32>",
    uBrdfLutSampler: "sampler",
    uShadowMap: "texture_depth_2d_array",
    uShadowSampler: "sampler_comparison",
    uOpaqueDepthTexture: "texture_depth_2d",
    uOpaqueColorTexture: "texture_2d<f32>",
    /** `u32` texels, so `getMaterial` reads exact bits */
    uMaterialStorage: "texture_2d<u32>"
  } },
  /** The `Light.kind` values, as `LightDataList` writes them */
  gpu: { header: `
const LIGHT_DIRECTIONAL: f32 = 0.0;
const LIGHT_POINT: f32 = 1.0;
const LIGHT_SPOT: f32 = 2.0;
` }
};
function getGlobalGpuData(view3d, renderer) {
  let data = view3d._gpuData[renderer.uid];
  if (!data) {
    const globalUniformGroup = createGlobalUniformGroup(view3d._lightDataList.data, view3d._shadowDataList.data);
    renderer.ubo.ensureUniformGroup(globalUniformGroup);
    globalUniformGroup.buffer.autoGarbageCollect = false;
    const style = new TextureStyle();
    style.addressMode = "repeat";
    const shadowStyle = new TextureStyle();
    shadowStyle.compare = "less";
    const brdfLutStyle = new TextureStyle();
    brdfLutStyle.addressMode = "clamp-to-edge";
    const group = new BindGroup({
      global: globalUniformGroup,
      uSampler: style,
      uEnvironmentTexture: CUBETEXTURE_EMPTY.source,
      uBrdfLutTexture: Texture.EMPTY.source,
      uBrdfLutSampler: brdfLutStyle,
      uShadowMap: DEPTH_EMPTY.source,
      uShadowSampler: shadowStyle,
      uOpaqueDepthTexture: DEPTH_VIEW_PLACEHOLDER,
      uOpaqueColorTexture: Texture.EMPTY.source,
      uMaterialStorage: UINT_EMPTY.source
    });
    data = new View3DGlobalData(globalUniformGroup, group, {
      opaqueColor: {
        group,
        slot: "uOpaqueColorTexture"
      },
      opaqueDepth: {
        group,
        slot: "uOpaqueDepthTexture"
      },
      shadowMap: {
        group,
        slot: "uShadowMap"
      }
    });
    view3d._gpuData[renderer.uid] = data;
  }
  return data;
}
function textureGetters(funcName, index, isArray) {
  const pair = `uMaterialTexture${index}, uMaterialSampler${index}`;
  const [param, layer] = isArray ? [", layer: i32", ", layer"] : ["", ""];
  return [
    `fn ${funcName}Direct(uv: vec2<f32>${param}) -> vec4<f32> {`,
    `  return textureSampleGrad(${pair}, uv${layer}, vec2<f32>(0.0), vec2<f32>(0.0));`,
    `}`,
    `fn ${funcName}Grad(uv: vec2<f32>${param}, ddx: vec2<f32>, ddy: vec2<f32>) -> vec4<f32> {`,
    `  return textureSampleGrad(${pair}, uv${layer}, ddx, ddy);`,
    `}`,
    `fn ${funcName}(uv: vec2<f32>${param}) -> vec4<f32> {`,
    `  return textureSample(${pair}, uv${layer});`,
    `}`
  ];
}
function createTexturesPluginGpu(form) {
  return {
    collectData(context) {
      if (!context.bits.some((b) => b.name.startsWith("materialBindings:"))) context.bits.unshift(materialBindingsBit(context.bits, form));
    },
    injectCode(context) {
      const slots = collectTextures(context.bits);
      const uvSets = context.inputs.textureUvSets;
      const varyings = new Set(context.bits.flatMap((bit) => Object.keys(bit.interStage ?? {})));
      const lines = [];
      const uvLines = [];
      for (let i = 0; i < slots.length; i++) {
        const { name, type } = slots[i];
        lines.push(...textureGetters(`sample${capitalize$1(name)}`, i, type === "texture_2d_array<f32>"));
        const varying = uvSets?.[i] === 1 ? "vUV1" : "vUV";
        if (varyings.has(varying)) uvLines.push(`let ${name}UV = input.${varying};`);
      }
      return {
        textureGetters: lines.join("\n"),
        fragmentMaterial: uvLines.join("\n  ")
      };
    }
  };
}
const scratchDescriptor = new ShaderDescriptor({});
const MATERIAL_PLUGINS = {
  direct: [materialStructPackPlugin, createTexturesPluginGpu("direct")],
  merged: [
    materialStructPackPlugin,
    materialTextureAccessPlugin,
    createTexturesPluginGpu("merged")
  ]
};
const gpuTemplate = `


{{header}}
{{textureGetters}}
{{vertexHeader}}

@vertex
fn mainVertex(
  {{vertexAttributesParam}}
  @builtin(instance_index) instanceIndex: u32,
  @builtin(vertex_index) vertexIndex: u32
) -> VertexOutput {
  var output: VertexOutput;

  var vMaterialIndex: u32 = 0u;
  var position = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  var normal = vec3<f32>(0.0, 0.0, 1.0);
  var tangent = vec3<f32>(0.0);
  var uv = vec2<f32>(0.0);
  var modelMatrix = mat4x4<f32>(
    vec4<f32>(1.0, 0.0, 0.0, 0.0),
    vec4<f32>(0.0, 1.0, 0.0, 0.0),
    vec4<f32>(0.0, 0.0, 1.0, 0.0),
    vec4<f32>(0.0, 0.0, 0.0, 1.0)
  );

  {{vertexFetch}}

  {{vertexInput}}

  {{vertexStoreAccess}}

  {{vertexDeform}}

  {{vertexBeforeTransform}}

  var worldPosition = modelMatrix * position;
  let modelMatrix3 = mat3x3<f32>(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz);
  let normalScale = 1.0 / vec3<f32>(
    dot(modelMatrix3[0], modelMatrix3[0]),
    dot(modelMatrix3[1], modelMatrix3[1]),
    dot(modelMatrix3[2], modelMatrix3[2])
  );
  var worldNormal = modelMatrix3 * (normal * normalScale);
  var clipPosition = camera.uViewProjectionMatrix * worldPosition;

  {{vertexAfterTransform}}

  {{vertexEnd}}

  output.position = clipPosition;
  output.vPosition = worldPosition.xyz;
  output.vNormal = worldNormal;
  output.vUV = uv;
  output.vMaterialIndex = vMaterialIndex;

  return output;
}

@fragment
fn mainFragment({{fragmentInputParam}}) -> FragmentOutput {
  {{fragmentFetch}}
  {{fragmentDeclareOutputs}}
  var normal = normalize(input.vNormal);
  var albedo: vec3<f32> = vec3<f32>(1.0);
  var finalColor: vec3<f32>;
  var alpha: f32 = 1.0;

  let vMaterialIndex = input.vMaterialIndex;
  {{fragmentStoreAccess}}

  {{fragmentMaterial}}

  finalColor = albedo;

  {{fragmentLighting}}

  finalColor *= inputExposure(global.uExposure, global.uDisplayExposure);

  {{fragmentEnd}}

  outputs.color = vec4<f32>(finalColor * alpha, alpha);

  {{fragmentWriteOutputs}}
}
`;
const layoutBit = {
  name: "layout",
  outputs: { color: "vec4<f32>" },
  interStage: {
    vNormal: "vec3<f32>",
    vUV: "vec2<f32>",
    vPosition: "vec3<f32>",
    vMaterialIndex: "u32"
  }
};
const template = {
  bindGroups: [
    {
      name: "global",
      ubo: true
    },
    "camera",
    "pipe",
    "batch"
  ],
  gpu: gpuTemplate
};
const BUDGETED_STAGES = [[ShaderStage.VERTEX, "vertex"], [ShaderStage.FRAGMENT, "fragment"]];
function assertStageBindingBudget(layout, materialGroup, limits, material, bits) {
  const { maxSamplersPerShaderStage, maxSampledTexturesPerShaderStage, maxStorageBuffersPerShaderStage } = limits;
  for (const [stage, stageName] of BUDGETED_STAGES) {
    let textures = 0;
    let samplers = 0;
    let materialTextures = 0;
    let materialSamplers = 0;
    let storageBuffers = 0;
    for (let g = 0; g < layout.length; g++) {
      const entries = layout[g];
      if (!entries) continue;
      for (const entry of entries) {
        if (!(entry.visibility & stage)) continue;
        if (entry.texture) {
          textures++;
          if (g === materialGroup) materialTextures++;
        }
        if (entry.sampler) {
          samplers++;
          if (g === materialGroup) materialSamplers++;
        }
        if (entry.buffer && entry.buffer.type !== "uniform") storageBuffers++;
      }
    }
    if (storageBuffers > maxStorageBuffersPerShaderStage) throw new Error(`[MaterialSystemGpu] ${material.constructor.name}'s shader binds ${storageBuffers} storage buffers in the ${stageName} stage, but this device allows ${maxStorageBuffersPerShaderStage} (maxStorageBuffersPerShaderStage). Remove a storage binding from its bits, or tag one that a single stage reads with that stage's \`visibility\`.`);
    const samplersOver = samplers > maxSamplersPerShaderStage;
    if (!samplersOver && textures <= maxSampledTexturesPerShaderStage) continue;
    const samplerCount = `${samplers} samplers`;
    const samplerLimit = `${maxSamplersPerShaderStage} (maxSamplersPerShaderStage)`;
    const textureCount = `${textures} sampled textures`;
    const textureLimit = `${maxSampledTexturesPerShaderStage} (maxSampledTexturesPerShaderStage)`;
    const [over, overLimit, other] = samplersOver ? [
      samplerCount,
      samplerLimit,
      `Sampled textures: ${textures} of ${textureLimit}`
    ] : [
      textureCount,
      textureLimit,
      `Samplers: ${samplers} of ${samplerLimit}`
    ];
    const names = collectTextureNames(bits);
    throw new Error(`[MaterialSystemGpu] ${material.constructor.name}'s shader binds ${over} in the ${stageName} stage, but this device allows ${overLimit}. ${other}. The engine's globals take ${samplers - materialSamplers} samplers and ${textures - materialTextures} sampled textures, and the material's ${names.length} texture slots take ${materialSamplers} samplers and ${materialTextures} sampled textures: ${names.join(", ")}. Turn off a feature group or remove a texture slot.`);
  }
}
var MaterialSystemGpu = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGPUSystem],
    name: "material3d"
  };
  _destroyed = false;
  _renderer;
  /** @internal */
  _shaderCache = /* @__PURE__ */ new Map();
  /**
  * `null` until something reads `materialStoreBuffer`; a view skips the store's upload until then
  * @internal
  */
  _materialStoreBuffer = null;
  /** @internal */
  constructor(renderer) {
    this._renderer = renderer;
  }
  /**
  * Every material's data, which each view uploads and binds as `uMaterialStorage` in its global group before it draws;
  * see {@link MaterialDataStoreBuffer}. Made on first read, since it needs the renderer's limits, and kept across a
  * device restore, since materials hold rows in it
  * @advanced
  */
  get materialStoreBuffer() {
    return this._materialStoreBuffer ??= new MaterialDataStoreBuffer({
      alignment: this._renderer.limits.minUniformBufferOffsetAlignment,
      rendererType: this._renderer.type
    });
  }
  /**
  * Compiles a shader that draws in a {@link View3D}, from a template and bits of your own
  *
  * The compiler adds the engine's `global` and `camera` bind groups, so the code reads
  * `camera.uViewProjectionMatrix` or `global.uExposure` in WGSL, and `uViewProjectionMatrix` or
  * `uExposure` in GLSL, and declares neither. The template lists them first, as
  * `{ name: 'global', ubo: true }` and `'camera'`, then its own groups. Before each draw, set
  * `shader.groups[0]` to {@link RenderSession#globalBindGroup}, `shader.groups[1]` to the
  * {@link CameraData#bindGroup | bindGroup} of the camera to draw from, and the rest to bind
  * groups of your own; the shader is for this renderer only, so compile it once and keep it.
  * @example
  * ```ts
  * const myBit: ShaderBit = {
  *   name: 'myPipe',
  *   attributes: { aPosition: 'float32x3' },
  *   bindings: { mine: { uColor: 'vec3<f32>' } },
  * };
  *
  * const myTemplate: ShaderBitTemplate = {
  *   bindGroups: [{ name: 'global', ubo: true }, 'camera', 'mine'],
  *   gpu: `
  *     {{header}}
  *     @vertex fn mainVertex(input: VertexInput) -> VertexOutput {
  *       var output: VertexOutput;
  *       output.position = camera.uViewProjectionMatrix * vec4<f32>(input.aPosition, 1.0);
  *       return output;
  *     }
  *     @fragment fn mainFragment(input: FragmentInput) -> @location(0) vec4<f32> {
  *       return vec4<f32>(mine.uColor, 1.0);
  *     }
  *   `,
  *   gl: {
  *     vertex: `#version 300 es
  *       {{header}}
  *       void main() {
  *         gl_Position = uViewProjectionMatrix * vec4(aPosition, 1.0);
  *       }
  *     `,
  *     fragment: `#version 300 es
  *       {{header}}
  *       out vec4 fragColor;
  *       void main() {
  *         fragColor = vec4(uColor, 1.0);
  *       }
  *     `,
  *   },
  * };
  *
  * const shader = session.renderer.material3d.compileViewShader([myBit], myTemplate);
  *
  * shader.groups[0] = session.globalBindGroup;
  * shader.groups[1] = options.cameraData.bindGroup;
  * shader.groups[2] = myBindGroup;
  * session.renderer.encoder.draw({ geometry: myGeometry, shader, state: myState });
  * ```
  * @param bits - The shader's bits, in the order their code fills the template's slots
  * @param template - The shader's entry points and bind groups
  * @returns The compiled shader, with no bind group set
  */
  compileViewShader(bits, template2) {
    const gpu = compileWgslSource({
      bits: [
        globalBitGpu,
        cameraBit,
        ...bits
      ],
      template: template2
    });
    assertBindGroups(gpu.bits, template2);
    return Shader.from({ gpu });
  }
  /**
  * Compiles the shader that draws a material in one pass, from vertices your own code fetches
  *
  * A {@link DrawPipe} that wants a material's colour, lighting, shadows, fog and tone mapping
  * writes only where its vertices come from. Give that code as a bit's `vertex.fetch`: the
  * engine's vertex stage runs it first, then the material's bits, the world transform and the
  * pass's outputs. The same bit declares its attributes, and its own values in a bind group
  * named `pipe`.
  *
  * A material whose bits read instance data throws here, since only the mesh pipe supplies instance data. So
  * does a pass that draws the material with a shader of its own that has no template, unless the
  * pass has a `level`.
  *
  * Calls that compile the same bits get the same shader, and each call works those bits out
  * again, so call it on a pass's first draw and keep the shader. Compile again after your pipe's
  * {@link DrawPipe#onShaderSettingsChanged | onShaderSettingsChanged}, and after a change to the
  * material that picks other bits, such as its `alphaMode`. Another draw may share the shader, so
  * before each draw {@link MaterialSystemGpu#bindMaterial | bindMaterial} binds the material; then
  * set `shader.groups[0]` to {@link RenderSession#globalBindGroup}, `shader.groups[1]` to the
  * camera's {@link CameraData#bindGroup | bindGroup} and `shader.groups[2]` to your `pipe` group,
  * and draw straight away.
  *
  * `options.inputs` names the standard attributes your geometry carries, such as `aNormal` and
  * `aUV`. The engine's bits declare and read each one, as they do for a mesh, so your bit lists
  * only the attributes its own code reads. See {@link MaterialShaderInputs}. `options.form` picks
  * whether a draw draws one material or many; see {@link MaterialShaderForm}.
  *
  * The fetch sets these locals, which start as follows: `position` at the origin, `normal` at +Z, `tangent` and `uv`
  * at zero, `modelMatrix` at identity and, for the merged form, `vMaterialIndex` at 0. It reads the instance and
  * vertex number as `instanceIndex` and `vertexIndex` in WGSL,
  * `gl_InstanceID` and `gl_VertexID` in GLSL. Later slots see its locals, and the
  * `afterTransform` slot may overwrite `worldNormal`.
  *
  * On WebGPU a bit's `fragment.fetch` runs first in the fragment stage and may write any field of
  * `input`, such as `input.vNormal` or `input.frontFacing`, before the material's bits read it. A
  * varying the fetch leaves alone keeps the vertex stage's value. A texture's mip follows how fast
  * the UV the fetch wrote changes between pixels, so pixels along a jump in that UV sample a
  * blurrier mip. WebGL has no such slot, so there the material shades the vertex stage's values.
  * @example
  * ```ts
  * const groundBit: ShaderBit = {
  *   name: 'ground',
  *   attributes: { aPosition: 'float32x3' },
  *   bindings: { pipe: { uGroundMatrix: 'mat4x4<f32>' } },
  *   gpu: {
  *     vertex: {
  *       fetch: `
  *         position = vec4<f32>(input.aPosition, 1.0);
  *         normal = vec3<f32>(0.0, 1.0, 0.0);
  *         modelMatrix = pipe.uGroundMatrix;
  *       `,
  *     },
  *   },
  *   gl: {
  *     vertex: {
  *       fetch: `
  *         position = vec4(aPosition, 1.0);
  *         normal = vec3(0.0, 1.0, 0.0);
  *         modelMatrix = uGroundMatrix;
  *       `,
  *     },
  *   },
  * };
  *
  * const groundInputs: MaterialShaderInputs = { uv: 'float32x2' };
  * const materialSystem = session.renderer.material3d;
  * const view3d = session.view3d;
  * const pass = view3d.passByBit[options.passBit];
  *
  * groundShader ??= materialSystem.compilePassShader(material, pass, view3d, [groundBit], {
  *   inputs: groundInputs,
  * }).shader;
  * materialSystem.bindMaterial(groundShader, material);
  *
  * groundShader.groups[0] = session.globalBindGroup;
  * groundShader.groups[1] = options.cameraData.bindGroup;
  * groundShader.groups[2] = groundBindGroup;
  * session.renderer.encoder.draw({ geometry: groundGeometry, shader: groundShader, state: material.state });
  * ```
  * @param material - The material to draw
  * @param pass - The pass to draw in: {@link View3D#passByBit} at the draw's {@link PipeDrawOptions#passBit | passBit}
  * @param view3d - The view being drawn, as {@link RenderSession#view3d} gives it
  * @param pipeBits - The pipe's bits: its fetch and what that reads
  * @param options - The pipe's inputs and the shader's form
  * @returns The shader, with the material's bind group set, and whether it reads the material
  */
  compilePassShader(material, pass, view3d, pipeBits, options = {}) {
    const { inputs, form = "direct", bind = true, plugins, instanceLayout } = options;
    const descriptor = this._buildPassDescriptor(material, pass, view3d, inputs);
    if (!plugins) {
      assertNoInstanceReads(pipeBits);
      assertNoInstanceReads(descriptor.bitsGpu);
    }
    if (bind) {
      const store = this.materialStoreBuffer;
      store.register(material);
      store.update();
    }
    const compiled = this.compileShader(pipeBits, descriptor, material, plugins, instanceLayout, form);
    if (bind && compiled.bindsMaterial) compiled.shader.groups[3] = form === "merged" ? material._getMergedBindGroup() : material._getBindGroup();
    return compiled;
  }
  /**
  * Sets the material's bind group on a direct-form shader from
  * {@link MaterialSystemGpu#compilePassShader | compilePassShader}
  *
  * Call it before each draw, since materials of one kind share a shader.
  * @param shader - The shader `compilePassShader` returned
  * @param material - The material to draw
  */
  bindMaterial(shader, material) {
    if (!!!shader.groups[3]) return;
    material._refreshTextureBindings();
    shader.groups[3] = material._getBindGroup();
  }
  /** @internal */
  compileIsolatedShader(bits, template2, groups) {
    return Shader.from({
      gpu: compileWgslSource({
        bits,
        template: template2
      }),
      groups
    });
  }
  /**
  * Every bit added here, the layout bit's name and the form join the key, so a material is checked only at
  * compile. Plugins don't: the only one, the mesh pipe's instance reader, changes only shaders keyed on the instance
  * layout. Names the program by the key, so the browser's warning about the failed pipeline lists the bits
  * @internal
  */
  compileShader(pipeBits, descriptor, material, pipePlugins = [], instanceLayout, form = "direct") {
    const finalBits = [...pipeBits];
    let key = "";
    for (let i = 0; i < pipeBits.length; i++) {
      assertBitIdentity(pipeBits[i]);
      key += `${pipeBits[i].name}|`;
    }
    if (descriptor.includeGlobal ?? true) {
      finalBits.push(globalBitGpu);
      key += `${globalBitGpu.name}|`;
    }
    if (descriptor.includeCamera ?? true) {
      finalBits.push(cameraBit);
      key += `${cameraBit.name}|`;
    }
    const bits = descriptor.bitsGpu;
    const materialLayoutBit = material._materialLayoutBit;
    const readingBit = firstBitReadingMaterial(bits);
    const readsMaterial = readingBit >= 0;
    let readsUv1 = false;
    for (let i = 0; i < bits.length; i++) {
      if (i === readingBit) finalBits.push(materialLayoutBit);
      finalBits.push(bits[i]);
      readsUv1 ||= bits[i].interStage?.vUV1 !== void 0;
    }
    key += descriptor.keyGpu;
    if (instanceLayout && readsInstanceData(finalBits)) key += `|inst:${instanceLayout.key}`;
    const textureUvSets = readsMaterial && readsUv1 ? material._textureUvSets : void 0;
    if (textureUvSets) key += `|uvSets:${textureUvSets.join("")}`;
    if (readsMaterial) key += `|${materialLayoutBit.name}|${form}`;
    let entry = this._shaderCache.get(key);
    if (!entry) {
      const gpu = compileWgslSource({
        bits: finalBits,
        template: descriptor.template,
        extraPlugins: [...readsMaterial ? MATERIAL_PLUGINS[form] : [], ...pipePlugins],
        inputs: {
          instanceLayout,
          textureUvSets
        },
        outputLocations: descriptor.outputLocations
      });
      assertBindGroups(gpu.bits, descriptor.template);
      assertStageBindingBudget(gpu.gpuLayout, resolveBindGroups(descriptor.template).findIndex((group) => group.name === "batch"), this._renderer.gpu.device.limits, material, gpu.bits);
      if (readsMaterial) {
        const layout = getMaterialLayout(gpu.bits);
        validateMaterialTextureSlots(layout, material);
        validateMaterialStruct(layout, material);
      }
      entry = {
        shader: Shader.from({
          gpu: {
            ...gpu,
            name: key
          },
          overrides: descriptor.overrides
        }),
        bindsMaterial: readsMaterial
      };
      this._shaderCache.set(key, entry);
    }
    return entry;
  }
  /**
  * Bits share slots and run in list order, here and in `MaterialSystemGl`: normals, billboard, the geometry's bits,
  * the material's bits, fog, tone mapping and the pass's output bits, all of which a `level` filters, then the pass's
  * shader bits and `extraBits`, which no `level` drops. An attribute `inputs` leaves out gets no bit, since the
  * drawing pipe's own fetch sets it
  * @returns The own shader, or `scratchDescriptor`, which the next call overwrites
  */
  _buildPassDescriptor(material, pass, view3d, inputs) {
    const ownDescriptor = material._passes[pass.bit]?.shaderDescriptor || pass.descriptor?.shaderDescriptor;
    if (ownDescriptor?.template) return ownDescriptor;
    if (ownDescriptor && !pass.level) throw new Error(`[MaterialSystemGpu] The '${pass.name}' pass draws ${material.constructor.name} with a shader that has no template. Give the pass a \`level\`, such as 'shape', to draw it with the material's own bits, or give the shader a template of its own.`);
    const fogBit = material.fog ? view3d._fogBit : null;
    const toneBit = view3d._toneMappingBit;
    const vertexColored = !!inputs?.color && material.vertexColors;
    const colorSpaceBit = selectColorSpaceBit(material, toneBit, !!fogBit || vertexColored);
    const materialDescriptor = material.getPrimaryDescriptor(view3d);
    const bitsGpu = [
      globalBitGpu,
      layoutBit,
      colorSpaceBit
    ];
    const templateBitCount = bitsGpu.length;
    if (inputs?.normal) bitsGpu.push(normalBit);
    const uvSets = material._textureUvSets;
    if (inputs?.uv) bitsGpu.push(getUvsBit(inputs.uv));
    if (inputs?.uv1 && uvSets.includes(1)) bitsGpu.push(getUvs1Bit(inputs.uv1));
    if (material.doubleSided) bitsGpu.push(doubleSidedNormalBit);
    if (material.flatShading) bitsGpu.push(flatShadingBit);
    const normalTexture = material.textures.normal;
    const hasTangent = !!inputs?.tangent;
    const normalHasUvs = !!inputs?.uv || !!inputs?.uv1 && uvSets[material._slotByName.normal] === 1;
    if (normalTexture && normalTexture !== NORMAL_MAP && normalHasUvs) bitsGpu.push(hasTangent ? tangentNormalMappingBit : normalMappingBit);
    if (vertexColored) bitsGpu.push(vertexColorBit);
    const lit = material.lit;
    if (inputs?.billboardBit) bitsGpu.push(inputs.billboardBit);
    const shapeBits = inputs?.shapeBits;
    if (shapeBits) for (let i = 0; i < shapeBits.length; i++) bitsGpu.push(shapeBits[i]);
    for (let i = 0; i < materialDescriptor.bitsGpu.length; i++) {
      const bit = materialDescriptor.bitsGpu[i];
      bitsGpu.push(hasTangent ? anisotropyTangentVariant(bit) : bit);
    }
    if (material.alphaMode === "opaque") bitsGpu.push(alphaOpaqueBit);
    if (fogBit) bitsGpu.push(fogBit);
    if (colorSpaceBit !== displayColorSpaceBit && toneBit) bitsGpu.push(material._skipsToneCurve ? srgbEncodeBit : toneBit);
    if (lit) bitsGpu.push(inputs?.receiveShadow !== false && view3d._hasShadows ? shadowBitsGpu[view3d.shadowFilter] : noShadowBit, decodeToLinearBit(toneBit !== null));
    const level = pass.level;
    const filtered = level !== void 0 && level !== "color";
    const ownTemplate = filtered ? void 0 : materialDescriptor.template;
    const outputLocations = addPassMaterialBits(bitsGpu, pass, !!ownTemplate);
    const materialOverrides = materialDescriptor.overrides;
    if (filtered) {
      let kept = templateBitCount;
      for (let i = templateBitCount; i < bitsGpu.length; i++) if (isBitInLevel(bitsGpu[i], level)) bitsGpu[kept++] = bitsGpu[i];
      bitsGpu.length = kept;
    }
    if (ownDescriptor) for (let i = 0; i < ownDescriptor.bitsGpu.length; i++) bitsGpu.push(ownDescriptor.bitsGpu[i]);
    const extraBits = material._passes[pass.bit]?.extraBits;
    if (extraBits) for (let i = 0; i < extraBits.length; i++) bitsGpu.push(extraBits[i]);
    return scratchDescriptor.update({
      bitsGpu,
      template: ownTemplate ?? template,
      overrides: {
        ...filtered && materialOverrides ? declaredOverrides(materialOverrides, bitsGpu) : materialOverrides,
        ...ownDescriptor?.overrides
      },
      outputLocations,
      includeGlobal: false
    });
  }
  /**
  * Leaves the programs, which pixi's process-wide program cache owns
  * @internal
  */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    for (const { shader } of this._shaderCache.values()) shader.destroy();
    this._shaderCache = null;
    this._materialStoreBuffer?.destroy();
    this._materialStoreBuffer = null;
  }
};
var ShadowRenderPassGpu = class extends ShadowRenderPassBase {
  constructor(options) {
    const shadowState = stateFor3D();
    shadowState.depthTest = true;
    shadowState.depthMask = true;
    shadowState.culling = true;
    shadowState.clockwiseFrontFace = false;
    shadowState.blend = false;
    super({
      renderer: options.renderer,
      name: "shadow",
      description: "Renders shadow-casting scene geometry into each light shadow map.",
      bit: RenderPassBit.SHADOW,
      shadowMapHandle: options.shadowMapHandle,
      level: "cutout",
      descriptor: {
        state: shadowState,
        shaderDescriptor: { bitsGpu: [shadowDepthClampBit] }
      }
    });
  }
  _applyZRangeFix = true;
  /** Binds the shadow map before anything claims a bundle version, since binding a new map re-records every bundle */
  prepare(session) {
    this._bindShadowSource(session.view3d, this.renderTarget.depthStencilTexture);
    super.prepare(session);
  }
  /**
  * Binds each layer rather than pushing it, and resets `activeTarget`, as the next pass binds its own;
  * cascade camera buffers opt out of pixi's GC, which can't see bundles use them, and
  * `releaseShadow` frees them. `uShadowMap` holds `DEPTH_EMPTY` while the cascades draw, as
  * WebGPU rejects sampling a depth attachment; both swaps are unwatched, so they move no listener
  */
  render(session) {
    const { view3d, lights } = session;
    const renderer = this.pipe.renderer;
    const pipeline = renderer.pipeline;
    const pipes = view3d._pipesByMode[this._drawOptions.mode];
    const options = this._drawOptions;
    const { group, slot } = this._shadowMapBinding;
    const shadowMapIndex = group.layout[slot];
    group.setResourceUnwatched(DEPTH_EMPTY.source, shadowMapIndex);
    pipeline.setColorMask(0);
    for (const light of lights) {
      if (!castsShadowThisFrame(light)) continue;
      const cascadeCount = cascadeCountFor(light);
      for (let c = 0; c < cascadeCount; c++) {
        const cascade = this._cascadeSlot(light, c);
        if (!cascade.needsRender) continue;
        renderer.renderTarget.bind({
          target: this.renderTarget,
          clear: true,
          layer: light._shadowDataIndex + c
        });
        renderer.ubo.updateUniformGroup(cascade.cameraData.uniformGroup);
        cascade.cameraData.uniformGroup.buffer.autoGarbageCollect = false;
        options.passUid = cascade.uid;
        options.cameraData = cascade.cameraData;
        options.cullFrustum = cascade.cameraData.frustum;
        for (let p = 0; p < pipes.length; p++) pipes[p].draw(options, session);
      }
      this._completeShadowUpdate(light);
    }
    pipeline.setColorMask(15);
    group.setResourceUnwatched(this.renderTarget.depthStencilTexture, shadowMapIndex);
    session.activeTarget = null;
  }
};
const DEFAULT_FOG_COLOR = 13421772;
const scratchFogColor = new Color();
const scratchCopyRegion = new Rectangle();
const scratchCopyDest = {
  x: 0,
  y: 0
};
var View3DPipeGpu = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGPUPipes],
    name: "view3d"
  };
  renderer;
  /** `RenderSession.viewport` for every view, since views render one at a time */
  _viewport = new Rectangle();
  _managedViews;
  _destroyed = false;
  _colorOutputDraw = null;
  constructor(renderer) {
    this.renderer = renderer;
    this._managedViews = new View3DGCRegistry(renderer);
  }
  createShadowPass(options) {
    return new ShadowRenderPassGpu({
      renderer: this.renderer,
      shadowMapHandle: options.shadowMapHandle
    });
  }
  /** Casts, since pixi's encoder reads only the rect's four numbers */
  setViewport(viewport) {
    this.renderer.encoder.setViewport(viewport);
  }
  _depthClearShader = null;
  _depthClearState = null;
  /** Draws at the far plane with colour masked off, clipped by the viewport the executor already set */
  clearDepth(_session) {
    if (!this._depthClearShader) this._buildDepthClear();
    const { encoder, pipeline } = this.renderer;
    pipeline.setColorMask(0);
    encoder.draw({
      geometry: fullscreenTriangleGeometry(),
      shader: this._depthClearShader,
      state: this._depthClearState
    });
    pipeline.setColorMask(15);
  }
  /** `depthTest: false` is pixi's compare `'always'`, so with `depthMask` every pixel takes the far plane */
  _buildDepthClear() {
    const state = new State();
    state.depthTest = false;
    state.depthMask = true;
    state.culling = false;
    state.blend = false;
    this._depthClearState = state;
    this._depthClearShader = Shader.from({ gpu: {
      vertex: {
        entryPoint: "mainVertex",
        source: `
            struct VertexOutput { @builtin(position) position: vec4<f32> };

            @vertex
            fn mainVertex(@location(0) aPosition: vec2<f32>) -> VertexOutput {
              var output: VertexOutput;
              output.position = vec4<f32>(aPosition, 1.0, 1.0);
              return output;
            }
          `
      },
      fragment: {
        entryPoint: "mainFragment",
        source: `
            @fragment
            fn mainFragment() -> @location(0) vec4<f32> {
              return vec4<f32>(0.0, 0.0, 0.0, 1.0);
            }
          `
      }
    } });
  }
  /** Closes the open pass, since WebGPU can't copy inside one, and nulls `activeTarget` for the executor to reopen */
  copyColor(source, dest, session) {
    const { target, viewport } = source;
    if (!target.colorTexture) return;
    this.renderer.renderTarget.finishRenderPass();
    const frame = dest.frame;
    const resolution = dest.source.resolution;
    scratchCopyDest.x = Math.round(frame.x * resolution);
    scratchCopyDest.y = Math.round(frame.y * resolution);
    this.renderer.renderTarget.copyToTexture(target, dest, scratchCopyRegion.copyFrom(viewport), scratchCopyRegion, scratchCopyDest);
    session.activeTarget = null;
  }
  /** Closes the open pass, as `copyColor` does */
  outputColor(source, dest, session, toneMapping) {
    if (!source.target.colorTexture) return;
    this.renderer.renderTarget.finishRenderPass();
    (this._colorOutputDraw ??= new ColorOutputDraw(this.renderer)).draw(this, source, dest, toneMapping);
    session.activeTarget = null;
  }
  /** Closes the pass an effect may have left open, as `MipChainSystemGpu` begins passes of its own */
  generateMips(handle, session) {
    const source = session.view3d._graph.getTexture(handle, session).source;
    this.renderer.renderTarget.finishRenderPass();
    session.activeTarget = null;
    this.renderer.mipChain3d.generate(source);
  }
  /** WebGPU resolves into the texture when the render pass ends */
  resolveColor() {
  }
  /** Closes the open pass, as `copyColor` does */
  copyDepth(source, dest, session) {
    const { target, viewport } = source;
    if (!target.depthStencilTexture) return;
    this.renderer.renderTarget.finishRenderPass();
    scratchCopyDest.x = 0;
    scratchCopyDest.y = 0;
    this.renderer.renderTarget.copyDepthTexture(target, dest, scratchCopyRegion.copyFrom(viewport), scratchCopyRegion, scratchCopyDest);
    session.activeTarget = null;
  }
  validateRenderable() {
    return false;
  }
  addRenderable(view3d, instructionSet) {
    this.renderer.renderPipes.batch.break(instructionSet);
    instructionSet.add(view3d);
  }
  updateRenderable() {
  }
  /**
  * Re-records the bundles when the environment cube changes, and re-binds the material store every frame once
  * something has made it, after the pipes' update may have grown it; its reallocation rebuilds every pipe's draw data
  */
  execute(view3d) {
    if (!view3d.isRenderable) return;
    const gpuData = getGlobalGpuData(view3d, this.renderer);
    const defaultTarget = this.renderer.renderTarget.renderTarget;
    view3d._ensureInitialized(this.renderer, gpuData, defaultTarget.colorTexture.source.resolution);
    this._managedViews.track(view3d);
    const env = view3d.environment;
    if (env) gpuData.globalBindGroup.setResource(this.renderer.environment3d.getBrdfLut().source, "uBrdfLutTexture");
    const environmentSource = this.renderer.environment3d.getPrefilteredEnvironment(env);
    if (gpuData.globalBindGroup.getResource("uEnvironmentTexture") !== environmentSource) {
      gpuData.globalBindGroup.setResource(environmentSource, "uEnvironmentTexture");
      view3d._invalidateBundleCaches();
    }
    const renderSession = {
      view3d,
      lights: view3d.lights,
      defaultTarget,
      defaultFrontFaceInverted: false,
      activeTarget: null,
      needsDepthClear: true,
      viewport: this._viewport,
      activeViewport: this._viewport,
      globalBindGroup: gpuData.globalBindGroup,
      renderer: this.renderer
    };
    if (!updateView3DScene(view3d, renderSession)) return;
    const pipes = view3d._pipes;
    for (let i = 0; i < pipes.length; i++) pipes[i].update?.(renderSession);
    const materialStore = this.renderer.material3d._materialStoreBuffer;
    if (materialStore) {
      materialStore.update();
      if (gpuData.lastMaterialStoreBufferVersion !== materialStore.bufferVersion) {
        gpuData.lastMaterialStoreBufferVersion = materialStore.bufferVersion;
        view3d._invalidateDrawCaches();
      }
      gpuData.globalBindGroup.setResource(materialStore.texture.source, "uMaterialStorage");
    }
    this.prepareView(renderSession);
    view3d._graph.run(renderSession);
  }
  /** Unloads the views first, so their bind groups go before what they bind */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._managedViews.destroy();
    this._colorOutputDraw?.destroy();
    this._colorOutputDraw = null;
    this._depthClearShader?.destroy();
    this._depthClearShader = null;
    this._depthClearState = null;
  }
  prepareView(session) {
    const { view3d, lights } = session;
    prepareLights(view3d, lights, getGlobalGpuData(view3d, this.renderer));
    this._updateGlobalUniforms(view3d);
  }
  /**
  * Uploads the static group itself, since bundles replay without pixi's per-draw sync, and rewrites the
  * fog colour every frame, since it carries `exposure`, which can change alone
  */
  _updateGlobalUniforms(view3d) {
    const { fog } = view3d;
    const globalUniformGroup = getGlobalGpuData(view3d, this.renderer).globalUniformGroup;
    const globalUniforms = globalUniformGroup.uniforms;
    globalUniforms.uTime = performance.now() / 1e3;
    globalUniforms.uExposure = view3d.exposure;
    globalUniforms.uDisplayExposure = Math.pow(view3d.exposure, 1 / 2.2);
    if (fog) {
      scratchFogColor.setValue(fog.color ?? DEFAULT_FOG_COLOR);
      writeLinearRgb(globalUniforms.uFogColor, 0, scratchFogColor, view3d.exposure);
      const fogParams = globalUniforms.uFogParams;
      fogParams[0] = fog.near || 0;
      fogParams[1] = fog.far || 99999999;
      fogParams[2] = fog.density || 0;
    }
    globalUniformGroup.update();
    this.renderer.ubo.updateUniformGroup(globalUniformGroup);
  }
};
extensions.add(ComputeSystemGpu, EnvironmentSystem, MeshSystemGpu, MipChainSystemGpu, MaterialSystemGpu, View3DPipeGpu);
export {
  ComputeSystemGpu,
  CullResult,
  CullResults,
  EMPTY_BUFFER_RESOURCE,
  GPU_VISIBILITY_MIN,
  MaterialSystemGpu,
  Mesh3DBatcherGpu,
  MeshAdaptorGpu,
  MeshSystemGpu,
  MipChainSystemGpu,
  ShadowRenderPassGpu,
  View3DPipeGpu,
  buildWgslBindingMap,
  collectBindings,
  compileWgslSource,
  createMeshPipeBindGroupGpu,
  createTexturesPluginGpu,
  emitBindingsWgsl,
  generateWgslStructAccessor,
  getGlobalGpuData,
  globalBitGpu,
  instanceAccessPlugin,
  materialTextureAccessPlugin,
  meshPipePluginsGpu,
  meshPipeVertexBitGpu,
  meshShaderBitsGpu,
  morphTargetBitGpu,
  morphTargetNormalBitGpu,
  prefixSlotName,
  produceCpuCompaction,
  produceVisibilityCompaction,
  shadowBitsGpu,
  skinningBitGpu,
  wgslAttributesPlugin,
  wgslBindingsPlugin,
  wgslFragmentOutputsPlugin,
  wgslHeadersPlugin,
  wgslInterStagePlugin,
  wgslOverridesPlugin,
  wgslStageSlotsPlugin
};
