import { aP as BufferResource, bt as BUFFER_CALL_BYTES, a3 as RendererType, bu as alignToDataTextureRows, T as Texture, bv as createDataTextureSource, aO as Buffer3D, q as BufferUsage, bw as uploadFloatRange, bx as BUFFER_SPAN_FLOOR_BYTES, ae as BindGroup, ag as UniformGroup, by as iblSamplingFuncsBit, b1 as fullscreenTriangleGeometry, a as State, E as ExtensionType, bz as CubeTexture, as as CUBETEXTURE_EMPTY, bA as generateIblSpecialCubemap, bB as Box, ah as Matrix4, al as MAX_SHADOW_SLOTS, aI as RenderPassBit, bC as writeHemisphere, bD as addLinearRgb, bE as toneOutputBits, aL as CLEAR, R as Rectangle, bF as RenderPass, aT as DrawModeBit, bG as createShadowRenderTarget, ar as DEPTH_EMPTY, aJ as castsShadowThisFrame, aK as cascadeCountFor, bH as CameraData, z as uid, bI as Vector3, bh as Point, bJ as SHADOW_QUALITY_SIZE, bK as cascadeRenderSkip, bL as updateRateFor, bM as updateSpotShadowMatrices, bN as warnOnce, aD as srgbEncodeBit, bO as derivativeTangentFrameBit, o as getAttributeInfoFromFormat, a5 as bindingFields, a6 as bindingType, bP as mergeMaterialStruct, bQ as createStructLayout, aq as resolveShaderBits, O as GCManagedHash, b6 as TexturePool, bR as alignTo4Bytes, bS as Geometry, f as GlobalResourceRegistry, bT as DataStoreBuffer, w as warn, bU as dataTextureSize, aa as BufferImageSource, ba as clearList, bV as Container3D, bW as prepareCamera, bX as getCameraData } from "./index-muuNlBxz.js";
import { R as RenderTexture } from "./RenderTexture-BTRrPFT0.js";
var MaterialRowResource = class extends BufferResource {
  constructor(options) {
    super(options);
    this.buffer.off("change", this.onBufferChange, this);
  }
};
const INITIAL_TEXELS = 1024;
const BYTES_PER_TEXEL = 16;
function leastCommonMultiple(a, b) {
  let x = a;
  let y = b;
  while (y) [x, y] = [y, x % y];
  return a / x * b;
}
var MaterialDataStoreBuffer = class {
  /** @internal */
  data;
  _retiredTextures = [];
  /**
  * Growth replaces it, so read it each frame rather than holding it
  * @internal
  */
  texture;
  /** The uniform view, `null` until a {@link uniformResource} call and again after growth retires it */
  _buffer = null;
  _retiredBuffers = [];
  _alignment = 0;
  _texelsPerUnit = 0;
  _end = 0;
  _freePlaces = /* @__PURE__ */ new Map();
  /** Live in the first `_dirtyCount` entries; the drain nulls each, so a queued material can be collected */
  _dirtyQueue = [];
  _dirtyCount = 0;
  _ranges = /* @__PURE__ */ new Uint32Array(64);
  /**
  * Bumped when growth replaces the GPU views, so whatever bound the old ones must bind again
  * @internal
  */
  bufferVersion = 0;
  /** Per-call fee for uniform writes; `Infinity` makes WebGL upload one span */
  _bufferCallBytes = 0;
  /** @internal */
  constructor(options) {
    const { alignment, rendererType } = options;
    if (!(alignment > 0)) throw new Error(`MaterialDataStoreBuffer: renderer.limits.minUniformBufferOffsetAlignment is ${alignment}; the limits system fills it in after the renderer has a context`);
    this._alignment = leastCommonMultiple(alignment, BYTES_PER_TEXEL);
    this._texelsPerUnit = this._alignment / BYTES_PER_TEXEL;
    this._bufferCallBytes = rendererType === RendererType.WEBGPU ? BUFFER_CALL_BYTES : Infinity;
    this.data = new Float32Array(alignToDataTextureRows(INITIAL_TEXELS * 4));
    this.texture = new Texture({ source: createDataTextureSource(this.data) });
  }
  /**
  * Does nothing once the store is destroyed, so a late `material.update()` can't leave the material
  * flagged as queued on a store that never drains
  * @internal
  */
  enqueueDirty(material) {
    if (!this.data || material._storeQueued) return;
    material._storeQueued = true;
    this._dirtyQueue[this._dirtyCount++] = material;
  }
  /**
  * Gives the material a row in the store and queues its data for the next upload
  *
  * The row's index is in {@link BaseMaterial3D#materialIndex | materialIndex} when the call returns, so your `update`
  * can write it into its own data straight away. Calling it again for a material that has a row here does nothing. A
  * material has a row in one store at a time, so this takes it out of another renderer's store.
  * @param material - The material to hold.
  */
  register(material) {
    const old = material._uploadQueue;
    if (old === this && material.materialIndex !== -1) return;
    if (old && old !== this) old.remove(material);
    material._uploadQueue = this;
    material._storeQueued = false;
    this._allocate(material);
    this.enqueueDirty(material);
  }
  /**
  * Reads the material's data for the row's length, so call it before the data is dropped; once the store is
  * destroyed it only resets the row. Clears `_uploadQueue`, so `update` skips the material if it's still queued
  * @internal
  */
  remove(material) {
    const index = material.materialIndex;
    if (index < 0) return;
    material.materialIndex = -1;
    material._uploadQueue = null;
    material._storeQueued = false;
    if (!this.data) return;
    const units = this._units(material);
    let free = this._freePlaces.get(units);
    if (!free) this._freePlaces.set(units, free = []);
    free.push(index);
  }
  /**
  * Cached on the material, and replaced once growth or a re-registration moves its row
  * @internal
  */
  uniformResource(material) {
    const buffer = this._buffer ??= new Buffer3D({
      data: this.data,
      usage: BufferUsage.UNIFORM | BufferUsage.COPY_DST,
      label: "MaterialStore"
    });
    const offset = material.materialIndex * BYTES_PER_TEXEL;
    let resource = material._uniformResource;
    if (resource && resource.buffer === buffer && resource.offset === offset) return resource;
    resource?.destroy(false);
    resource = material._uniformResource = new MaterialRowResource({
      buffer,
      offset,
      size: this._units(material) * this._alignment
    });
    return resource;
  }
  /**
  * Resets the count before the drain, so a throw can't leave it counting nulled entries; skips a
  * material whose `_uploadQueue` is no longer this store
  * @internal
  */
  update() {
    const queue = this._dirtyQueue;
    const count = this._dirtyCount;
    if (count === 0) return;
    this._dirtyCount = 0;
    const data = this.data;
    let rangeCount = 0;
    let floats = 0;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < count; i++) {
      const material = queue[i];
      queue[i] = null;
      if (material._uploadQueue !== this) continue;
      material._storeQueued = false;
      const f32 = material.data._f32;
      const start = material.materialIndex * 4;
      const end = start + f32.length;
      data.set(f32, start);
      if (rangeCount * 2 + 2 > this._ranges.length) {
        const ranges2 = new Uint32Array(this._ranges.length * 2);
        ranges2.set(this._ranges);
        this._ranges = ranges2;
      }
      this._ranges[rangeCount * 2] = start;
      this._ranges[rangeCount * 2 + 1] = end;
      rangeCount++;
      floats += end - start;
      if (start < min) min = start;
      if (end > max) max = end;
    }
    if (rangeCount === 0) return;
    const ranges = this._ranges;
    const spanBytes = (max - min) * 4;
    const rangeBytes = floats * 4;
    const source = this.texture.source;
    if (rangeCount * 16384 + rangeBytes < spanBytes) for (let r = 0; r < rangeCount; r++) uploadFloatRange(source, ranges[r * 2], ranges[r * 2 + 1]);
    else uploadFloatRange(source, min, max);
    const buffer = this._buffer;
    if (!buffer) return;
    if (spanBytes >= BUFFER_SPAN_FLOOR_BYTES && rangeCount * this._bufferCallBytes + rangeBytes < spanBytes) for (let r = 0; r < rangeCount; r++) {
      const start = ranges[r * 2];
      buffer.update((ranges[r * 2 + 1] - start) * 4, start * 4);
    }
    else buffer.update(spanBytes, min * 4);
  }
  /** @internal */
  destroy() {
    if (!this.data) return;
    this._buffer?.destroy();
    for (let i = 0; i < this._retiredBuffers.length; i++) this._retiredBuffers[i].destroy();
    for (let i = 0; i < this._retiredTextures.length; i++) this._retiredTextures[i].destroy(true);
    this.texture.destroy(true);
    this.data = null;
    this._buffer = null;
    this._retiredBuffers = null;
    this._retiredTextures = null;
    this.texture = null;
    this._freePlaces = null;
    this._dirtyQueue = null;
    this._dirtyCount = 0;
    this._ranges = null;
  }
  _units(material) {
    return Math.ceil(material.data._f32.byteLength / this._alignment);
  }
  _allocate(material) {
    if (material.materialIndex >= 0) return;
    const units = this._units(material);
    let index = this._freePlaces.get(units)?.pop();
    if (index === void 0) {
      const endBytes = (this._end + units) * this._alignment;
      if (endBytes > this.data.byteLength) this._expand(endBytes / 4);
      index = this._end * this._texelsPerUnit;
      this._end += units;
    }
    material.materialIndex = index;
  }
  /**
  * Retires the GPU views rather than destroying them, since a view that drew earlier this frame
  * still binds them; `destroy` frees them
  */
  _expand(minSize) {
    let newSize = this.data.length * 2;
    if (newSize < minSize) newSize = minSize;
    newSize = alignToDataTextureRows(newSize);
    const newData = new Float32Array(newSize);
    newData.set(this.data);
    this.data = newData;
    this._retiredTextures.push(this.texture);
    this.texture = new Texture({ source: createDataTextureSource(this.data) });
    if (this._buffer) {
      this._retiredBuffers.push(this._buffer);
      this._buffer = null;
    }
    this.bufferVersion++;
  }
};
const brdfLutGlslTemplate = {
  gl: {
    vertex: `#version 300 es
      {{header}}
      void main() {
          gl_Position = vec4(aPosition, 0.0, 1.0);
          vUv = aPosition * 0.5 + 0.5;
      }
    `,
    fragment: `#version 300 es
      {{header}}

      float geometrySchlickGGX(float NdotV, float roughness) {
          float a = roughness;
          float k = (a * a) / 2.0;
          return NdotV / (NdotV * (1.0 - k) + k);
      }

      float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
          float NdotV = max(dot(N, V), 0.0);
          float NdotL = max(dot(N, L), 0.0);
          float ggx1 = geometrySchlickGGX(NdotV, roughness);
          float ggx2 = geometrySchlickGGX(NdotL, roughness);
          return ggx1 * ggx2;
      }

      vec2 integrateBRDF(float NdotV, float roughness, uint sampleCount) {
          vec3 V = vec3(sqrt(1.0 - NdotV * NdotV), 0.0, NdotV);
          vec3 N = vec3(0.0, 0.0, 1.0);

          float A = 0.0;
          float B = 0.0;

          for(uint i = 0u; i < sampleCount; i++) {
              vec2 Xi = hammersley(i, sampleCount);
              vec3 H = importanceSampleGGX(Xi, N, roughness);
              vec3 L = normalize(2.0 * dot(V, H) * H - V);

              float NdotL = max(L.z, 0.0);
              float NdotH = max(H.z, 0.0);
              float VdotH = max(dot(V, H), 0.0);

              if(NdotL > 0.0) {
                  float G = geometrySmith(N, V, L, roughness);
                  float G_Vis = (G * VdotH) / (NdotH * NdotV);
                  float Fc = pow(1.0 - VdotH, 5.0);

                  A += (1.0 - Fc) * G_Vis;
                  B += Fc * G_Vis;
              }
          }

          return vec2(A / float(sampleCount), B / float(sampleCount));
      }

      out vec4 fragColor;

      void main() {
          float NdotV = vUv.x;
          float roughness = vUv.y;
          float clampedNdotV = max(NdotV, 0.001);
          float clampedRoughness = max(roughness, 0.01);
          
          vec2 result = integrateBRDF(clampedNdotV, clampedRoughness, uint(sampleCount));
          fragColor = vec4(result.x, result.y, 0.0, 1.0);
      }
    `
  }
};
const brdfLutWgslTemplate = {
  gpu: `
{{header}}

fn geometrySchlickGGX(NdotV: f32, roughness: f32) -> f32 {
   let a = roughness;
   let k = (a * a) / 2.0;
   
   return NdotV / (NdotV * (1.0 - k) + k);
}

fn geometrySmith(N: vec3<f32>, V: vec3<f32>, L: vec3<f32>, roughness: f32) -> f32 {
   let NdotV = max(dot(N, V), 0.0);
   let NdotL = max(dot(N, L), 0.0);
   let ggx1 = geometrySchlickGGX(NdotV, roughness);
   let ggx2 = geometrySchlickGGX(NdotL, roughness);
   
   return ggx1 * ggx2;
}

fn integrateBRDF(NdotV: f32, roughness: f32, sampleCount: u32) -> vec2<f32> {
   let V = vec3<f32>(sqrt(1.0 - NdotV * NdotV), 0.0, NdotV);
   let N = vec3<f32>(0.0, 0.0, 1.0);
   
   var A = 0.0;
   var B = 0.0;
   
   for (var i = 0u; i < sampleCount; i++) {
       let Xi = hammersley(i, sampleCount);
       let H = importanceSampleGGX(Xi, N, roughness);
       let L = normalize(2.0 * dot(V, H) * H - V);
       
       let NdotL = max(L.z, 0.0);
       let NdotH = max(H.z, 0.0);
       let VdotH = max(dot(V, H), 0.0);
       
       if NdotL > 0.0 {
           let G = geometrySmith(N, V, L, roughness);
           let G_Vis = (G * VdotH) / (NdotH * NdotV);
           let Fc = pow(1.0 - VdotH, 5.0);
           
           A += (1.0 - Fc) * G_Vis;
           B += Fc * G_Vis;
       }
   }
   
   A = A / f32(sampleCount);
   B = B / f32(sampleCount);
   
   return vec2<f32>(A, B);
}

@vertex
fn mainVertex(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.position = vec4<f32>(input.aPosition, 0.0, 1.0);
  output.vUv = vec2<f32>(input.aPosition.x * 0.5 + 0.5, -input.aPosition.y * 0.5 + 0.5);
  return output;
}

@fragment
fn mainFragment(input: FragmentInput) -> @location(0) vec4<f32> {
   let NdotV = input.vUv.x;
   let roughness = input.vUv.y;
   
   let clampedNdotV = max(NdotV, 0.001);
   
   let clampedRoughness = max(roughness, 0.01);
   
   let result = integrateBRDF(clampedNdotV, clampedRoughness, u32(local.sampleCount));
   
   return vec4<f32>(result.x, result.y, 0.0, 1.0);
}
`
};
const brdfLutTemplate = {
  bindGroups: ["local"],
  gpu: brdfLutWgslTemplate.gpu,
  gl: brdfLutGlslTemplate.gl
};
function generateBrdfLut(options) {
  const { renderer } = options;
  const size = options.size ?? 256;
  const sampleCount = options.sampleCount ?? 1024;
  const localBit = {
    name: "brdfLut",
    requires: [iblSamplingFuncsBit],
    attributes: { aPosition: "float32x2" },
    interStage: { vUv: "vec2<f32>" },
    bindings: { local: { sampleCount: "f32" } }
  };
  const local = new BindGroup({ local: new UniformGroup({ sampleCount: {
    value: sampleCount,
    type: "f32"
  } }) });
  const shader = renderer.material3d.compileIsolatedShader([localBit], brdfLutTemplate, { 0: local });
  const textureSource = RenderTexture.create({
    width: size,
    height: size,
    format: "rg16float"
  }).source;
  const texture = new Texture({ source: textureSource });
  const geometry = fullscreenTriangleGeometry();
  const savedBind = renderer.renderTarget.renderTarget ? renderer.renderTarget.getBindState() : null;
  renderer.renderTarget.bind({
    target: textureSource,
    clear: true
  });
  renderer.encoder.draw({
    geometry,
    shader,
    state: State.default2d
  });
  if (savedBind) renderer.renderTarget.bind(savedBind);
  local.destroy();
  shader.destroy();
  return texture;
}
var EnvironmentSystem = class {
  /** @ignore */
  static extension = {
    type: [ExtensionType.WebGLSystem, ExtensionType.WebGPUSystem],
    name: "environment3d"
  };
  _renderer;
  _brdfLutTexture;
  _prefilteredEnvironments = /* @__PURE__ */ new Map();
  /**
  * Unloads rather than destroys the cube, since a view's bind group may hold it until its next frame,
  * and pixi warns when a resource dies under a bind group
  */
  _onEnvironmentDestroy = (source) => {
    this._prefilteredEnvironments.get(source)?.source.unload();
    this._prefilteredEnvironments.delete(source);
  };
  constructor(renderer) {
    this._renderer = renderer;
  }
  /** The BRDF lookup texture, made the first time a view draws with an environment */
  getBrdfLut() {
    return this._brdfLutTexture ||= generateBrdfLut({ renderer: this._renderer });
  }
  /** The prefiltered copy of a cube environment, made on its first use and kept until the cube is destroyed */
  getPrefilteredEnvironment(env) {
    if (!(env instanceof CubeTexture) || env.source.destroyed) return CUBETEXTURE_EMPTY.source;
    let cube = this._prefilteredEnvironments.get(env.source);
    if (!cube) {
      cube = generateIblSpecialCubemap({
        renderer: this._renderer,
        sourceTexture: env
      });
      this._prefilteredEnvironments.set(env.source, cube);
      env.source.once("destroy", this._onEnvironmentDestroy);
    }
    return cube.source;
  }
  /** Pixi destroys the view pipes first, so their views unload before the cubes they bind go */
  destroy() {
    this._brdfLutTexture?.destroy(true);
    this._brdfLutTexture = void 0;
    for (const [source, cube] of this._prefilteredEnvironments) {
      source.off("destroy", this._onEnvironmentDestroy);
      cube.destroy(true);
    }
    this._prefilteredEnvironments = null;
  }
};
const CASCADE_BLEND_FRACTION = {
  hard: 0,
  pcf: 0.1,
  "pcf-high": 0.1
};
const _invViewProj = new Matrix4();
const _lightSpaceFromClip = new Matrix4();
const _sliceBounds = /* @__PURE__ */ new Float64Array(4);
function computeCascadeSplits(near, far, count, lambda, out) {
  out.length = count;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const log = near * Math.pow(far / near, t);
    const uniform = near + (far - near) * t;
    out[i - 1] = lambda * log + (1 - lambda) * uniform;
  }
  return out;
}
function prepareLightSpaceTransform(camera, inverseLightMatrix) {
  _invViewProj.getInverse(camera.viewProjection);
  _lightSpaceFromClip.multiplyMatrices(inverseLightMatrix, _invViewProj);
}
function getFrustumSliceBoundsInLightSpace(nearZ, farZ) {
  const e = _lightSpaceFromClip.elements;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (let k = 0; k < 2; k++) {
    const nz = k === 0 ? nearZ : farZ;
    for (let iy = -1; iy <= 1; iy += 2) for (let ix = -1; ix <= 1; ix += 2) {
      const x = e[0] * ix + e[4] * iy + e[8] * nz + e[12];
      const y = e[1] * ix + e[5] * iy + e[9] * nz + e[13];
      const z = e[2] * ix + e[6] * iy + e[10] * nz + e[14];
      const w = e[3] * ix + e[7] * iy + e[11] * nz + e[15];
      const lz = z / w;
      sumX += x / w;
      sumY += y / w;
      if (lz < minZ) minZ = lz;
      if (lz > maxZ) maxZ = lz;
    }
  }
  _sliceBounds[0] = minZ;
  _sliceBounds[1] = maxZ;
  _sliceBounds[2] = sumX * 0.125;
  _sliceBounds[3] = sumY * 0.125;
}
function distanceToNdcZ(camera, distance) {
  const proj = camera.projection.elements;
  return (proj[10] * -distance + proj[14]) / (proj[11] * -distance + proj[15]);
}
function applyOrthoZRange01(projection, near, far) {
  const te = projection.elements;
  const zScale = 1 / (near - far);
  te[10] = zScale;
  te[14] = near * zScale;
}
function snapCentreToTexel(centre, halfExtent, mapSize) {
  const texelWorld = 2 * halfExtent / mapSize;
  return Math.floor(centre / texelWorld) * texelWorld;
}
function computeCascadeMatrix(camera, splitNear, splitFar, outProjection, mapSize, applyWebGPUZRangeFix = true) {
  getFrustumSliceBoundsInLightSpace(distanceToNdcZ(camera, splitNear), distanceToNdcZ(camera, splitFar));
  const pe = camera.projection.elements;
  const perspective = camera.mode === "perspective";
  const spread = perspective ? splitFar : 1;
  const shear = perspective ? splitFar - splitNear : 0;
  const halfFarH = (spread + shear * Math.abs(camera.viewOffset.y)) / pe[5];
  const halfFarW = (spread + shear * Math.abs(camera.viewOffset.x)) / pe[0];
  const halfDepth = (splitFar - splitNear) * 0.5;
  const r = Math.sqrt(halfFarW * halfFarW + halfFarH * halfFarH + halfDepth * halfDepth);
  const near = -_sliceBounds[1] - r * DEPTH_EXTENSION;
  const far = -_sliceBounds[0];
  const centreX = snapCentreToTexel(_sliceBounds[2], r, mapSize);
  const centreY = snapCentreToTexel(_sliceBounds[3], r, mapSize);
  outProjection.makeOrthographic(centreX - r, centreX + r, centreY + r, centreY - r, near, far);
  if (applyWebGPUZRangeFix) applyOrthoZRange01(outProjection, near, far);
  return biasScale(near, far, r);
}
const _lightSpaceBox = new Box();
const DEPTH_EXTENSION = 40;
function biasScale(near, far, halfWidth) {
  const range = far - near;
  return (range - 36 * halfWidth) / range;
}
function computeFixedBoxMatrix(boundsWorld, inverseLightMatrix, outProjection, mapSize, applyWebGPUZRangeFix = true) {
  boundsWorld.applyMatrix4(inverseLightMatrix, _lightSpaceBox);
  const { min, max } = _lightSpaceBox;
  const halfX = (max.x - min.x) * 0.5 * 1.1;
  const halfY = (max.y - min.y) * 0.5 * 1.1;
  const centreX = snapCentreToTexel((min.x + max.x) * 0.5, halfX, mapSize);
  const centreY = snapCentreToTexel((min.y + max.y) * 0.5, halfY, mapSize);
  const halfMax = Math.max(halfX, halfY);
  const near = -max.z - halfMax * DEPTH_EXTENSION;
  const far = -min.z;
  outProjection.makeOrthographic(centreX - halfX, centreX + halfX, centreY + halfY, centreY - halfY, near, far);
  if (applyWebGPUZRangeFix) applyOrthoZRange01(outProjection, near, far);
  return biasScale(near, far, halfMax);
}
function createGlobalUniformGroup(lightData, shadowData, extra) {
  return new UniformGroup({
    uGlobalLightParams: {
      value: new Float32Array([
        0,
        0,
        0,
        0
      ]),
      type: "vec4<f32>"
    },
    uTime: {
      value: 0,
      type: "f32"
    },
    uFogColor: {
      value: new Float32Array([
        0,
        0,
        0
      ]),
      type: "vec3<f32>"
    },
    uDisplayExposure: {
      value: 1,
      type: "f32"
    },
    uFogParams: {
      value: new Float32Array([
        0,
        0,
        0
      ]),
      type: "vec3<f32>"
    },
    uExposure: {
      value: 1,
      type: "f32"
    },
    uHemisphereSky: {
      value: new Float32Array([
        0,
        0,
        0
      ]),
      type: "vec3<f32>"
    },
    uHemisphereGround: {
      value: new Float32Array([
        0,
        0,
        0
      ]),
      type: "vec3<f32>"
    },
    uHemisphereUp: {
      value: new Float32Array([
        0,
        1,
        0
      ]),
      type: "vec3<f32>"
    },
    ...extra,
    uLightData: {
      value: lightData,
      type: "vec4<f32>",
      size: 128
    },
    uShadowData: {
      value: shadowData,
      type: "vec4<f32>",
      size: MAX_SHADOW_SLOTS * 6
    }
  }, {
    isStatic: true,
    ubo: true
  });
}
function prepareLights(view3d, lights, globalData) {
  const shadowPass = view3d.passByBit[RenderPassBit.SHADOW];
  shadowPass?.beginFrame(view3d);
  const globalUniforms = globalData.globalUniformGroup.uniforms;
  const globalLightParams = globalUniforms.uGlobalLightParams;
  globalLightParams[0] = 0;
  globalLightParams[1] = 0;
  globalLightParams[2] = 0;
  const environment = view3d.environment;
  if (environment !== null && !(environment instanceof CubeTexture)) writeHemisphere(environment, globalUniforms.uHemisphereSky, globalUniforms.uHemisphereGround, globalUniforms.uHemisphereUp);
  const lightDataList = view3d._lightDataList;
  lightDataList.reset();
  for (let i = 0; i < lights.length; i++) {
    const light = lights[i];
    if (!light._worldVisible) continue;
    if (light.type === "ambient") {
      addLinearRgb(globalLightParams, 0, light.color, light.intensity);
      continue;
    }
    if (lightDataList.count >= 32) continue;
    shadowPass?.prepareShadow(light, view3d);
    lightDataList.add(light);
  }
  globalLightParams[3] = lightDataList.count;
}
const scratchBind = {
  target: null,
  clear: CLEAR.NONE
};
const scratchViewport = new Rectangle();
const colorOutputBit = {
  name: "colorOutputDraw",
  attributes: { aPosition: "float32x2" },
  bindings: { local: {
    uSource: "texture_2d<f32>",
    uOffset: "vec2<f32>"
  } }
};
const colorOutputTemplate = {
  bindGroups: ["local"],
  gpu: `
{{header}}

@vertex
fn mainVertex(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.position = vec4<f32>(input.aPosition, 0.0, 1.0);
  return output;
}

@fragment
fn mainFragment(input: FragmentInput) -> @location(0) vec4<f32> {
  let fxColor = textureLoad(uSource, vec2<i32>(input.position.xy + local.uOffset), 0);
  var finalColor = fxColor.rgb;
  {{fragmentEnd}}
  return vec4<f32>(finalColor, fxColor.a);
}
`,
  gl: {
    vertex: `#version 300 es

{{header}}

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`,
    fragment: `#version 300 es

{{header}}

out vec4 fragColor;

void main() {
  vec4 fxColor = texelFetch(uSource, ivec2(gl_FragCoord.xy + uOffset), 0);
  vec3 finalColor = fxColor.rgb;
  {{end}}
  fragColor = vec4(finalColor, fxColor.a);
}
`
  }
};
var ColorOutputDraw = class {
  _renderer;
  _uniforms = new UniformGroup({ uOffset: {
    value: /* @__PURE__ */ new Float32Array(2),
    type: "vec2<f32>"
  } });
  _bindGroup;
  _shaders = /* @__PURE__ */ new Map();
  _state;
  constructor(renderer) {
    this._renderer = renderer;
    this._bindGroup = new BindGroup({
      local: this._uniforms,
      uSource: Texture.WHITE.source
    });
    const state = new State();
    state.blend = false;
    state.depthTest = false;
    state.depthMask = false;
    state.culling = false;
    this._state = state;
  }
  /**
  * Clears only a `noFrame` dest, sparing tile GPUs a read-back; a clear would wipe the rest of a framed one's texture
  *
  * Puts the placeholder back after, so the bind group never keeps a pooled texture the pool may destroy.
  * @param pipe - The pipe drawing it
  * @param source - The camera's draw target and its content rect, in physical pixels
  * @param dest - The texture to fill
  * @param toneMapping - The tone mapping to apply, or `null` to change the format only
  */
  draw(pipe, source, dest, toneMapping) {
    const renderer = this._renderer;
    const { viewport } = source;
    const frame = dest.frame;
    const resolution = dest.source.resolution;
    const x = Math.round(frame.x * resolution);
    const y = Math.round(frame.y * resolution);
    const offset = this._uniforms.uniforms.uOffset;
    offset[0] = viewport.x - x;
    offset[1] = viewport.y - y;
    this._uniforms.update();
    const ubo = "uniformBatch" in renderer.renderPipes ? renderer.renderPipes.uniformBatch.getUboResource(this._uniforms) : this._uniforms;
    this._bindGroup.setResource(ubo, "local");
    this._bindGroup.setResource(source.target.colorTexture, "uSource");
    let shader = this._shaders.get(toneMapping);
    if (!shader) {
      shader = renderer.material3d.compileIsolatedShader([colorOutputBit, ...toneOutputBits(toneMapping)], colorOutputTemplate, { 0: this._bindGroup });
      this._shaders.set(toneMapping, shader);
    }
    scratchBind.target = dest;
    scratchBind.clear = dest.noFrame ? CLEAR.COLOR : CLEAR.NONE;
    renderer.renderTarget.bind(scratchBind);
    scratchBind.target = null;
    pipe.setViewport(scratchViewport.set(x, y, viewport.width, viewport.height));
    renderer.encoder.draw({
      geometry: fullscreenTriangleGeometry(),
      shader,
      state: this._state
    });
    this._bindGroup.setResource(Texture.WHITE.source, "uSource");
  }
  destroy() {
    for (const shader of this._shaders.values()) shader.destroy();
    this._shaders = null;
    this._bindGroup.destroy();
  }
};
const tempEyeMatrix = new Matrix4();
const tempEye = new Vector3();
const tempFrameSize = new Point();
const _scratchVec = new Vector3();
const FAR_PLANE_OFFSET = 16;
const NEAR_PLANE_OFFSET = 20;
const DEFAULT_SHADOW_BIAS = 1e-3;
const SPOT_SHADOW_NORMAL_BIAS = 0.15;
const SHADOW_NORMAL_BIAS_TEXELS = 3;
const DEFAULT_CASCADE_MAX_DISTANCE = 50;
const SHADOW_SOFT_TEXEL_THRESHOLD = 0.15;
const MAX_AUTO_FIT_CASTERS = 256;
const WARN_BOUNDS_WITH_CASCADES = "Shadow: shadow.bounds and shadow.cascades are both set — cascades take precedence and the bounds box is ignored. Use bounds for a fixed region or cascades for a camera-following shadow, not both.";
const WARN_SHADOW_BOX_LARGE = "Shadow auto-fit box spans a large scene, so shadows may look soft. Raise view3d.shadowQuality, set light.shadow.bounds to the area that needs shadows, or, for a scene the camera roams across, enable cascades: light.shadow.cascades = 3.";
const WARN_SHADOW_BUDGET = `Too many shadow maps for the shadow budget of ${MAX_SHADOW_SLOTS}: each shadow-casting light takes one, or one per cascade. Lights past the budget render without shadows.`;
var ShadowRenderPassBase = class extends RenderPass {
  _renderTarget = null;
  /** Layers the shadow map holds: the most slots claimed, never shrinking, since each growth re-records every bundle */
  _layerCount = 0;
  _quality = "medium";
  _frameCount = 0;
  _hasCastersValue = false;
  _hasCastersFrame = -1;
  _sceneCasterBounds = new Box();
  _sceneBoundsFrame = -1;
  _destroyed = false;
  /**
  * Bumped when the map's contents are discarded; each light's `ShadowData.targetVersion` records the
  * one its layers hold
  */
  targetVersion = 0;
  /** Kept so `unload`, `destroy` and `releaseShadow`, which run outside a frame, reach the view */
  _view3d = null;
  /** Refilled per cascade, so a frame allocates none */
  _drawOptions = {
    passBit: this.bit,
    mode: DrawModeBit.DEPTH,
    cameraData: null,
    cullFrustum: null,
    passUid: -1,
    sort: "key",
    cacheable: true
  };
  /** The graph's handle on the shadow map, imported in `createDefaultGraph3D` */
  shadowMapHandle;
  /** The view's global shadow-map slot, taken in `setup` */
  _shadowMapBinding;
  constructor(options) {
    super(options);
    this.shadowMapHandle = options.shadowMapHandle;
  }
  /** The shadow map's render target, created on first use */
  get renderTarget() {
    if (this._renderTarget === null) this._renderTarget = createShadowRenderTarget(this._quality, Math.max(this._layerCount, 1));
    return this._renderTarget;
  }
  /**
  * Grows the shadow map to cover `slots` layers; called as slots are claimed, before the graph
  * runs, so the frame that needs more layers gets them
  */
  _growAtlas(slots) {
    if (slots <= this._layerCount) return;
    this._layerCount = Math.min(slots, MAX_SHADOW_SLOTS);
    this._releaseTarget();
  }
  /** The shadow quality tier; a change frees the map, and the next access makes one at the new size */
  set quality(value) {
    if (value === this._quality) return;
    this._quality = value;
    this._releaseTarget();
  }
  get quality() {
    return this._quality;
  }
  /**
  * Start-of-frame bookkeeping; `prepareLights` calls it every frame, even when the pass is
  * skipped, and nothing is bound yet, so a new `shadowQuality` can free the map here
  */
  beginFrame(view3d) {
    this._view3d = view3d;
    this.quality = view3d.shadowQuality;
    this._frameCount++;
    view3d._shadowDataList.reset();
  }
  /**
  * Frees the shadow map and every light's cascades; the next frame that needs shadows makes them again and every
  * light re-renders
  */
  unload() {
    this._releaseAllShadows();
    this._releaseTarget();
  }
  /** Frees a light's cascades and drops its shadow data; the view calls it when the light leaves */
  releaseShadow(light) {
    if (!light._gpuShadowData) return;
    this._releaseShadowCascades(light._gpuShadowData, 0);
    light._gpuShadowData = null;
  }
  /**
  * Frees the cascades from `first` up, with their camera buffers, which pixi's GC skips on WebGPU. Each pipe of the
  * view hears `releasePass` for them, so it frees what it keeps, such as the mesh pipe's cull
  */
  _releaseShadowCascades(data, first) {
    const cascades = data.cascades;
    if (!cascades || cascades.length <= first) return;
    const pipes = this._view3d?._pipes;
    for (let i = first; i < cascades.length; i++) {
      const slot = cascades[i];
      if (!slot) continue;
      slot.cameraData.destroy();
      if (!pipes) continue;
      for (let p = 0; p < pipes.length; p++) pipes[p].releasePass?.(slot.uid);
    }
    cascades.length = first;
  }
  /**
  * Calls `releaseShadow` and then `refreshShadows()` on each of the view's lights, since a light's new data starts
  * current and a slow update rate would otherwise skip its redraw
  */
  _releaseAllShadows() {
    const lights = this._view3d?.lights;
    if (!lights) return;
    for (let i = 0; i < lights.length; i++) {
      this.releaseShadow(lights[i]);
      lights[i].refreshShadows();
    }
  }
  /**
  * Unbinds the map before destroying it, so no bundle replays the freed view; pixi's
  * `RenderTarget.destroy` leaves a depth texture it was handed
  */
  _releaseTarget() {
    const target = this._renderTarget;
    if (!target) return;
    this._renderTarget = null;
    this.targetVersion++;
    if (this._view3d) this._bindShadowSource(this._view3d, DEPTH_EMPTY.source);
    const shadowMap = target.depthStencilTexture;
    target.destroy();
    shadowMap.destroy();
  }
  /**
  * Points the view's global shadow-map slot at `source`, re-recording every bundle in the view on a
  * change; it compares with the slot itself, since the view can re-create its global group
  */
  _bindShadowSource(view3d, source) {
    const { group, slot } = this._shadowMapBinding;
    if (group.getResource(slot) === source) return;
    group.setResource(source, slot);
    view3d._invalidateBundleCaches();
  }
  /** Declares the shadow map as a produce, so the graph binds no target and the pass binds its own layers */
  setup(b) {
    b.produce(this.shadowMapHandle);
    this._shadowMapBinding = b.globalTextureBindings.shadowMap;
  }
  /** Skips the frame when no light can cast or no pipe has anything in the shadow pass, hidden or not */
  condition(session) {
    const lights = session.lights;
    for (let i = 0; i < lights.length; i++) if (lights[i].canCastShadow) return this._hasCasters(session.view3d);
    return false;
  }
  /** Whether any pipe has anything in the shadow pass this frame, hidden or not; read once per frame */
  _hasCasters(view3d) {
    if (this._hasCastersFrame === this._frameCount) return this._hasCastersValue;
    this._hasCastersFrame = this._frameCount;
    const pipes = view3d._pipesByMode[this._drawOptions.mode];
    let hasCasters = false;
    for (let i = 0; i < pipes.length && !hasCasters; i++) hasCasters = pipes[i].hasDraws(this.bit);
    this._hasCastersValue = hasCasters;
    return hasCasters;
  }
  /**
  * Asks each pipe to prepare each cascade it will draw, before any layer is bound. Each cascade's `uid` is the draw's
  * `passUid`, so the mesh pipe keeps a cull per cascade
  */
  prepare(session) {
    const { view3d, lights } = session;
    const pipes = view3d._pipesByMode[this._drawOptions.mode];
    const options = this._drawOptions;
    for (let i = 0; i < lights.length; i++) {
      const light = lights[i];
      if (!castsShadowThisFrame(light)) continue;
      const cascadeCount = cascadeCountFor(light);
      for (let c = 0; c < cascadeCount; c++) {
        const slot = this._cascadeSlot(light, c);
        if (!slot.needsRender) continue;
        options.passUid = slot.uid;
        options.cameraData = slot.cameraData;
        options.cullFrustum = slot.cameraData.frustum;
        for (let p = 0; p < pipes.length; p++) pipes[p].prepare?.(options, session);
      }
    }
  }
  /** The light's shadow data, created on first use */
  getShadowGPUData(light) {
    return light._gpuShadowData ??= {
      inverseLightMatrix: new Matrix4(),
      lightProjectionMatrix: new Matrix4(),
      /** Current from the start; a new light's first layers come from `_shadowRefreshRequested` */
      targetVersion: this.targetVersion
    };
  }
  /**
  * The light's cascade slot, created on first use with a camera group of its own: WebGPU's
  * `writeBuffer` calls all land before the bundles run, so a shared group would draw every cascade alike
  */
  _cascadeSlot(light, cascadeIndex) {
    const cascades = this.getShadowGPUData(light).cascades ??= [];
    return cascades[cascadeIndex] ??= {
      uid: uid("passUid"),
      cameraData: new CameraData(),
      bias: 0,
      biasScale: 1,
      normalBias: 0,
      mapSize: 0,
      cascadeCount: 0,
      splits: null,
      needsRender: true
    };
  }
  /**
  * Writes a fitted cascade's matrices and cull volume into its camera data, so a cascade throttled off later frames
  * keeps a frustum that matches its frozen matrices. An orthographic map culls with its far plane in place of its near
  * plane, since `shadowDepthClampBit` draws casters past the near plane. A plane with a zero normal in its place turns
  * into NaN in `transformFrustumToBatch`
  */
  _commitCascadeCamera(slot, view, projection, mapSize) {
    tempEyeMatrix.getInverse(view);
    tempEyeMatrix.extractPosition(tempEye);
    const cameraData = slot.cameraData;
    tempFrameSize.set(mapSize, mapSize);
    cameraData.set(tempEye, view, projection, tempFrameSize);
    cameraData.frustum.setFromProjectionMatrix(cameraData.viewProjection);
    if (projection.elements[15] === 1) cameraData.frustum.planesData.copyWithin(NEAR_PLANE_OFFSET, FAR_PLANE_OFFSET, 20);
  }
  /**
  * Fits a light's shadow and fills its cascade slots for `uShadowData`; a cascade its update rate
  * skips keeps its matrices, and re-renders only when the map was discarded since
  */
  updateLightShadowData(light, view3d) {
    if (!light.canCastShadow) return;
    const camera = view3d.camera;
    const shadowData = this.getShadowGPUData(light);
    const { inverseLightMatrix, lightProjectionMatrix } = shadowData;
    this._releaseShadowCascades(shadowData, cascadeCountFor(light));
    const targetStale = shadowData.targetVersion !== this.targetVersion;
    const mapSize = SHADOW_QUALITY_SIZE[this._quality];
    const forceUpdate = light._shadowRefreshRequested;
    const update = light.shadow.update;
    const bias = light.shadow.bias ?? DEFAULT_SHADOW_BIAS;
    if (light.type === "spot" || light.shadow.cascades === void 0) {
      const slot = this._cascadeSlot(light, 0);
      const renderSkip = cascadeRenderSkip(updateRateFor(update, 0), this._frameCount, forceUpdate);
      if (!renderSkip) {
        if (light.type === "spot") {
          updateSpotShadowMatrices(light, inverseLightMatrix, lightProjectionMatrix, this._applyZRangeFix);
          this._commitCascadeCamera(slot, inverseLightMatrix, lightProjectionMatrix, mapSize);
          slot.normalBias = light.shadow.normalBias ?? SPOT_SHADOW_NORMAL_BIAS;
        } else {
          const bounds = light.shadow.bounds ?? this._resolveAutoShadowBounds(light, view3d, mapSize);
          if (bounds !== void 0 && !bounds.isEmpty()) {
            inverseLightMatrix.getInverse(light.worldTransform);
            slot.biasScale = computeFixedBoxMatrix(bounds, inverseLightMatrix, lightProjectionMatrix, mapSize, this._applyZRangeFix);
            this._commitCascadeCamera(slot, inverseLightMatrix, lightProjectionMatrix, mapSize);
            slot.normalBias = this._resolveNormalBias(light, lightProjectionMatrix, mapSize);
          }
        }
      }
      slot.bias = bias * slot.biasScale;
      slot.mapSize = mapSize;
      slot.cascadeCount = 0;
      slot.splits = null;
      slot.needsRender = targetStale || !renderSkip;
      return;
    }
    if (light.shadow.bounds !== void 0) warnOnce("pixijs-3d-shadow-bounds-cascades", WARN_BOUNDS_WITH_CASCADES);
    inverseLightMatrix.getInverse(light.worldTransform);
    const cascadeCount = cascadeCountFor(light);
    const lambda = light.shadow.lambda;
    const maxDist = Math.min(light.shadow.maxDistance ?? DEFAULT_CASCADE_MAX_DISTANCE, camera.far);
    const cascade0 = this._cascadeSlot(light, 0);
    const splits = cascade0.splits ??= [];
    computeCascadeSplits(camera.near, maxDist, cascadeCount, lambda, splits);
    prepareLightSpaceTransform(camera, inverseLightMatrix);
    for (let c = 0; c < cascadeCount; c++) {
      const slot = c === 0 ? cascade0 : this._cascadeSlot(light, c);
      const renderSkip = cascadeRenderSkip(updateRateFor(update, c), this._frameCount, forceUpdate);
      if (!renderSkip) {
        const splitNear = c === 0 ? camera.near : splits[c - 1];
        slot.biasScale = computeCascadeMatrix(camera, splitNear, splits[c], lightProjectionMatrix, mapSize, this._applyZRangeFix);
        this._commitCascadeCamera(slot, inverseLightMatrix, lightProjectionMatrix, mapSize);
        slot.normalBias = this._resolveNormalBias(light, lightProjectionMatrix, mapSize);
      }
      slot.bias = bias * slot.biasScale;
      slot.mapSize = mapSize;
      slot.cascadeCount = c === 0 && cascadeCount > 1 ? cascadeCount : 0;
      if (c > 0) slot.splits = null;
      slot.needsRender = targetStale || !renderSkip;
    }
  }
  /**
  * Marks a light's layers current; the backends call it once the draws ran, so a refresh is marked
  * done only on a frame that drew the light
  */
  _completeShadowUpdate(light) {
    if (light._gpuShadowData) light._gpuShadowData.targetVersion = this.targetVersion;
    light._shadowRefreshRequested = false;
  }
  /** The auto-fit box of a directional light with no `shadow.bounds`, or `undefined` before any caster */
  _resolveAutoShadowBounds(light, view3d, mapSize) {
    const casterCount = this._countSceneCasters(view3d);
    const prev = light._autoShadowBounds;
    if (casterCount > MAX_AUTO_FIT_CASTERS && light._autoShadowBoundsFrozen) return prev ?? void 0;
    const gathered = this._ensureSceneCasterBounds(view3d);
    if (gathered.isEmpty()) return prev ?? void 0;
    const box = prev ?? (light._autoShadowBounds = new Box());
    box.copyFrom(gathered);
    if (casterCount <= MAX_AUTO_FIT_CASTERS) light._autoShadowBoundsFrozen = false;
    else {
      light._autoShadowBoundsFrozen = true;
      warnOnce("pixijs-3d-shadow-autofit-cap", `Shadow auto-fit: ${casterCount} shadow casters is over the auto-measure cap (${MAX_AUTO_FIT_CASTERS}), so the shadow box was fitted once and frozen. If casters move or spawn outside it, set shadow.bounds, enable shadow.cascades, or call light.fitShadowBounds() after changes.`);
    }
    this._warnIfShadowBoxLarge(box, mapSize);
    return box;
  }
  _countSceneCasters(view3d) {
    const pipes = view3d._pipesByMode[this._drawOptions.mode];
    let count = 0;
    for (let i = 0; i < pipes.length; i++) count += pipes[i].renderableCount?.(this.bit) ?? 0;
    return count;
  }
  /** World-space box around every visible shadow caster, gathered once per frame */
  _ensureSceneCasterBounds(view3d) {
    if (this._sceneBoundsFrame === this._frameCount) return this._sceneCasterBounds;
    this._sceneBoundsFrame = this._frameCount;
    const box = this._sceneCasterBounds.makeEmpty();
    const pipes = view3d._pipesByMode[this._drawOptions.mode];
    for (let i = 0; i < pipes.length; i++) pipes[i].renderableBounds?.(this.bit, box);
    return box;
  }
  _warnIfShadowBoxLarge(bounds, mapSize) {
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(_scratchVec);
    if (Math.max(size.x, size.y, size.z) / mapSize > SHADOW_SOFT_TEXEL_THRESHOLD) warnOnce("pixijs-3d-shadow-autofit-large", WARN_SHADOW_BOX_LARGE);
  }
  /** The light's `shadow.normalBias`, else {@link SHADOW_NORMAL_BIAS_TEXELS} at the projection's texel size */
  _resolveNormalBias(light, orthoProjection, mapSize) {
    if (light.shadow.normalBias !== void 0) return light.shadow.normalBias;
    const texelWorld = 2 / (orthoProjection.elements[0] * mapSize);
    return SHADOW_NORMAL_BIAS_TEXELS * texelWorld;
  }
  /**
  * Claims a light's shadow slots, fits it, and adds its slots to the view's shadow list; the
  * one entry point for `prepareLights`, so it never tracks shadow state
  */
  prepareShadow(light, view3d) {
    const list = view3d._shadowDataList;
    const slots = this._claimShadowSlots(light, view3d, list.count);
    if (slots === 0) return;
    this._growAtlas(list.count + slots);
    this.updateLightShadowData(light, view3d);
    const cascades = this.getShadowGPUData(light).cascades;
    for (let c = 0; c < slots; c++) list.add(cascades[c]);
  }
  /**
  * Claims this frame's slots for a light and sets its `_shadowDataIndex`, or sets -1 and returns 0
  * when it can't cast, nothing casts, or the budget is full
  */
  _claimShadowSlots(light, view3d, claimed) {
    const castsShadow = light.canCastShadow && this._hasCasters(view3d);
    const cascadeCount = cascadeCountFor(light);
    if (castsShadow && claimed + cascadeCount <= MAX_SHADOW_SLOTS) {
      light._shadowDataIndex = claimed;
      return cascadeCount;
    }
    if (castsShadow) warnOnce("pixijs-3d-shadow-budget", WARN_SHADOW_BUDGET);
    light._shadowDataIndex = -1;
    return 0;
  }
  /**
  * Releases the shadow map without unbinding it, since the view tears its global bind group down
  * before it destroys the graph
  */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._releaseAllShadows();
    this._view3d = null;
    this._releaseTarget();
    super.destroy();
  }
};
const alphaOpaqueBit = {
  name: "alphaOpaque",
  gpu: { fragment: { end: `
  alpha = 1.0;
` } },
  gl: { fragment: { end: `
  alpha = 1.0;
` } }
};
const cameraBit = {
  name: "camera",
  bindings: { camera: {
    uCameraPosition: "vec3<f32>",
    uViewMatrix: "mat4x4<f32>",
    uProjectionMatrix: "mat4x4<f32>",
    uViewProjectionMatrix: "mat4x4<f32>",
    uPreviousViewProjectionMatrix: "mat4x4<f32>",
    uViewportUVScale: "vec2<f32>",
    uFrameSize: "vec2<f32>",
    uNearFar: "vec2<f32>",
    uLightTiles: `array<vec4<i32>, 36>`,
    uLightDepthMasks: `array<vec4<i32>, 8>`,
    uLightDepthPlane: "vec4<f32>"
  } }
};
function helpers(name, color, input, frame) {
  const wgsl = `
fn decodeColor(c: vec3<f32>) -> vec3<f32> { return ${color.replace("VEC3", "vec3<f32>")}; }
fn inputTint(linearTint: vec4<f32>, displayTint: vec4<f32>) -> vec4<f32> { return ${input}Tint; }
fn inputExposure(linearExposure: f32, displayExposure: f32) -> f32 { return ${input}Exposure; }
fn decodeFrame(c: vec3<f32>) -> vec3<f32> { return ${frame.replace("VEC3", "vec3<f32>")}; }
`;
  const glsl = `
vec3 decodeColor(vec3 c) { return ${color.replace("VEC3", "vec3")}; }
vec4 inputTint(vec4 linearTint, vec4 displayTint) { return ${input}Tint; }
float inputExposure(float linearExposure, float displayExposure) { return ${input}Exposure; }
vec3 decodeFrame(vec3 c) { return ${frame.replace("VEC3", "vec3")}; }
`;
  return {
    name,
    gpu: { header: wgsl },
    gl: { header: glsl }
  };
}
const linearColorSpaceBit = helpers("colorSpaceLinear", "pow(c, VEC3(2.2))", "linear", "pow(c, VEC3(2.2))");
const linearFramesColorSpaceBit = helpers("colorSpaceLinearFrames", "pow(c, VEC3(2.2))", "linear", "c");
const displayColorSpaceBit = helpers("colorSpaceDisplay", "c", "display", "c");
function selectColorSpaceBit(material, toneBit, linearInputs) {
  if (!toneBit) return linearFramesColorSpaceBit;
  const encodeOnly = material._skipsToneCurve || toneBit === srgbEncodeBit;
  return material.colorSpace === "display" && !material.lit && encodeOnly && !linearInputs ? displayColorSpaceBit : linearColorSpaceBit;
}
const doubleSidedNormalBit = {
  name: "doubleSidedNormal",
  gpu: { fragment: { material: `
  normal = select(-normal, normal, input.frontFacing);
` } },
  gl: { fragment: { material: `
  if (!gl_FrontFacing) {
    normal = -normal;
  }
` } }
};
const flatShadingBit = {
  name: "flatShading",
  gpu: { fragment: { material: `
  let flatNormal = normalize(cross(dpdx(input.vPosition), dpdy(input.vPosition)));
  normal = select(-flatNormal, flatNormal, dot(flatNormal, normal) >= 0.0);
` } },
  gl: { fragment: { material: `
  vec3 flatNormal = normalize(cross(dFdx(vPosition), dFdy(vPosition)));
  normal = dot(flatNormal, normal) >= 0.0 ? flatNormal : -flatNormal;
` } }
};
const normalBit = {
  name: "normal",
  level: "shape",
  attributes: { aNormal: "float32x3" },
  gpu: { vertex: { input: "normal = input.aNormal;" } },
  gl: { vertex: { input: "normal = aNormal;" } }
};
const normalMappingBit = {
  name: "normalMapping",
  requires: [derivativeTangentFrameBit],
  gpu: { fragment: { material: `
  let normalMapSample = sampleNormal(normalUV).rgb;
  var tangentNormal = normalMapSample * 2.0 - 1.0;
  tangentNormal = vec3<f32>(tangentNormal.xy * material.normalScale, tangentNormal.z);
  let tbnMatrix = calculateTBN(normal, input.vPosition, normalUV);
  normal = normalize(tbnMatrix * tangentNormal);
` } },
  gl: { fragment: { material: `
  {
  vec3 normalMapSample = sampleNormal(normalUV).rgb;
  vec3 tangentNormal = normalMapSample * 2.0 - 1.0;
  tangentNormal.xy *= material.normalScale;
  mat3 tbnMatrix = calculateTBN(normal, vPosition, normalUV);
  normal = normalize(tbnMatrix * tangentNormal);
  }
` } }
};
const noShadowBit = {
  name: "no-shadow",
  gpu: { header: `
    fn calculateShadow(
      shadowDataIndex: f32,
      cascadeCount: f32,
      worldPos: vec3<f32>,
      normal: vec3<f32>,
      NdotL: f32
    ) -> f32 {
      return 1.0;
    }
    ` },
  gl: { header: `
    float calculateShadow(
      Light light,
      vec3 worldPos,
      vec3 normal,
      float NdotL
    ) {
      return 1.0;
    }
    ` }
};
const cache = /* @__PURE__ */ Object.create(null);
function getPositionBit(format) {
  const existing = cache[format];
  if (existing) return existing;
  if (getAttributeInfoFromFormat(format).size < 3) throw new Error(`[positionBit] aPosition needs three components, got ${format}`);
  const xyz = format === "float32x3" ? "aPosition" : "aPosition.xyz";
  const bit = {
    name: `position:${format}`,
    attributes: { aPosition: format },
    gpu: { vertex: { input: `position = vec4<f32>(vec3<f32>(input.${xyz}), 1.0);` } },
    gl: { vertex: { input: `position = vec4(vec3(${xyz}), 1.0);` } }
  };
  cache[format] = bit;
  return bit;
}
const RenderableStruct = {
  transform: "mat4x4<f32>",
  bonePitIndex: "u32",
  materialIndex: "u32",
  geometryDataIndex: "u32",
  visibility: "u32",
  morphWeightIndex: "u32"
};
const GeometryDataStruct = {
  boundsCenter: "vec3<f32>",
  boundsRadius: "f32",
  morphDeltaBase: "u32",
  morphTargetCount: "u32",
  baseVertex: "u32",
  _pad: "u32"
};
const RenderableInstanceStruct = { id: "u32" };
const BoneMatrixStruct = { rows: "mat3x4<f32>" };
const LightStructGpu = {
  position: "vec3<f32>",
  kind: "f32",
  color: "vec3<f32>",
  rangeSq: "f32",
  direction: "vec3<f32>",
  coneCos: "f32",
  innerConeCos: "f32",
  shadowDataIndex: "f32",
  cascadeCount: "f32",
  radiusPow4: "f32"
};
const LightStructGl = {
  position: "vec3<f32>",
  type: "f32",
  color: "vec3<f32>",
  rangeSq: "f32",
  direction: "vec3<f32>",
  coneCos: "f32",
  innerConeCos: "f32",
  shadowDataIndex: "f32",
  radiusPow4: "f32"
};
const ShadowDataStructGl = {
  lightSpaceMatrix: "mat4x4<f32>",
  shadowParams: "vec4<f32>",
  cascadeSplits: "vec4<f32>"
};
const shadowDepthClampBit = {
  name: "shadowDepthClamp",
  gpu: { vertex: { end: `
  clipPosition.z = select(clipPosition.z, max(clipPosition.z, 0.0), camera.uProjectionMatrix[3][3] == 1.0);` } },
  gl: { vertex: { end: `
  gl_Position.z = uProjectionMatrix[3][3] == 1.0 ? max(gl_Position.z, -1.0) : gl_Position.z;` } }
};
const SHADOW_TAPS = {
  hard: [[0, 0]],
  pcf: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ],
  "pcf-high": [
    [-2, -2],
    [0, -2],
    [2, -2],
    [-2, 0],
    [0, 0],
    [2, 0],
    [-2, 2],
    [0, 2],
    [2, 2]
  ]
};
const tangentNormalMappingBit = {
  name: "tangentNormalMapping",
  attributes: { aTangent: "float32x4" },
  interStage: {
    vTangent: "vec3<f32>",
    vBitangent: "vec3<f32>"
  },
  gpu: {
    vertex: {
      input: `
    tangent = input.aTangent.xyz;
  `,
      end: `
  let worldTangent = normalize(modelMatrix3 * tangent);
  let worldBitangent = cross(worldNormal, worldTangent) * input.aTangent.w;
  output.vTangent = worldTangent;
  output.vBitangent = worldBitangent;
`
    },
    fragment: { material: `
  let normalMapSample = sampleNormal(normalUV).rgb;
  var tangentNormal = normalMapSample * 2.0 - 1.0;
  tangentNormal = vec3<f32>(tangentNormal.xy * material.normalScale, tangentNormal.z);
  let tbnMatrix = mat3x3<f32>(
    normalize(input.vTangent),
    normalize(input.vBitangent),
    normal
  );
  normal = normalize(tbnMatrix * tangentNormal);
` }
  },
  gl: {
    vertex: {
      input: `
    tangent = aTangent.xyz;
  `,
      end: `
  vec3 worldTangent = normalize(modelMatrix3 * tangent);
  vec3 worldBitangent = cross(worldNormal, worldTangent) * aTangent.w;
  vTangent = worldTangent;
  vBitangent = worldBitangent;
`
    },
    fragment: { material: `
  vec3 normalMapSample = sampleNormal(normalUV).rgb;
  vec3 tangentNormal = normalMapSample * 2.0 - 1.0;
  tangentNormal.xy *= material.normalScale;
  mat3 tbnMatrix = mat3(
    normalize(vTangent),
    normalize(vBitangent),
    normal
  );
  normal = normalize(tbnMatrix * tangentNormal);
` }
  }
};
const uvsBits = /* @__PURE__ */ Object.create(null);
const uvs1Bits = /* @__PURE__ */ Object.create(null);
function getUvsBit(format) {
  return uvsBits[format] ??= {
    name: `uvs:${format}`,
    level: "shape",
    attributes: { aUV: format },
    gpu: { vertex: { input: "uv = vec2<f32>(input.aUV);" } },
    gl: { vertex: { input: "uv = vec2(aUV);" } }
  };
}
function getUvs1Bit(format) {
  return uvs1Bits[format] ??= {
    name: `uvs1:${format}`,
    level: "shape",
    attributes: { aUV1: format },
    interStage: { vUV1: "vec2<f32>" },
    gpu: { vertex: { end: "output.vUV1 = vec2<f32>(input.aUV1);" } },
    gl: { vertex: { end: "vUV1 = vec2(aUV1);" } }
  };
}
const vertexColorBit = {
  name: "vertexColor",
  level: "cutout",
  attributes: { aColor: "float32x4" },
  interStage: { vColor: "vec4<f32>" },
  gpu: {
    vertex: { end: `output.vColor = input.aColor;` },
    fragment: { material: `albedo *= input.vColor.rgb;
  alpha *= input.vColor.a;` }
  },
  gl: {
    vertex: { end: `vColor = aColor;` },
    fragment: { material: `albedo *= vColor.rgb;
  alpha *= vColor.a;` }
  }
};
function collectSlotCode(bits, platform, stage) {
  const slotCode = {};
  for (const bit of bits) {
    const stageData = bit[platform]?.[stage];
    if (!stageData) continue;
    for (const [slotName, code] of Object.entries(stageData)) {
      if (!code) continue;
      slotCode[slotName] ??= [];
      slotCode[slotName].push(code);
    }
  }
  return slotCode;
}
const SLOT_PATTERN = /\{\{(.*?)\}\}/g;
const MAX_PASSES = 8;
function fillTemplateSlots(templateSource, slotCode) {
  let result = templateSource;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const next = result.replace(SLOT_PATTERN, (_match, slotName) => {
      const code = slotCode[slotName];
      return code ? code.join("\n") : "";
    });
    if (next === result) break;
    result = next;
  }
  const survivors = result.match(SLOT_PATTERN);
  if (survivors) {
    const names = [...new Set(survivors)].join(", ");
    throw new Error(`[fillTemplateSlots] Slot markers still present after ${MAX_PASSES} substitution passes: ${names}. A slot's code reintroduces its own marker (directly or via another slot) — break the cycle.`);
  }
  return result;
}
const findSlotsRx = /\{\{(.*?)\}\}/g;
function getTemplateSlots(programSrc) {
  const slots = {};
  (programSrc.match(findSlotsRx)?.map((slot) => slot.replace(/[{()}]/g, "")) ?? []).forEach((slot) => {
    slots[slot] = [];
  });
  return slots;
}
const templateSlotCache = /* @__PURE__ */ new Map();
function getCachedTemplateSlots(templateSource) {
  let slots = templateSlotCache.get(templateSource);
  if (!slots) {
    slots = new Set(Object.keys(getTemplateSlots(templateSource)));
    templateSlotCache.set(templateSource, slots);
  }
  return slots;
}
function readsInstanceData(bits) {
  for (let i = 0; i < bits.length; i++) if (bits[i].bindings?.instance) return true;
  return false;
}
function instanceVaryingName(field) {
  return `vInstance_${field}`;
}
const INSTANCE_READ = /\binstance\b(?:\s*\.\s*([A-Za-z]\w*))?/g;
const COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
function collectStageReads(bits, platform, stage, declared, into) {
  for (const bit of bits) {
    const slots = bit[platform]?.[stage];
    if (!slots) continue;
    for (const slot in slots) {
      const code = slots[slot];
      if (!code) continue;
      for (const match of code.replace(COMMENT, "").matchAll(INSTANCE_READ)) if (match[1] === void 0) for (const name in declared) into.add(name);
      else if (match[1] in declared) into.add(match[1]);
    }
  }
}
function assertNoInstanceReads(bits) {
  const reader = bits.find((bit) => bit.bindings?.instance);
  if (!reader) return;
  throw new Error(`[instanceData] Bit "${reader.name}" reads instance data, which only the mesh pipe provides. Draw it as a BatchedMesh3D slot and declare the fields in the batch's instanceData option.`);
}
function resolveInstanceAccess(bits, platform, layout, template) {
  if (!layout) {
    const reader = bits.find((bit) => bit.bindings?.instance);
    throw new Error(`[instanceData] Bit "${reader?.name}" reads instance data, but the mesh it draws has none. Draw it as a BatchedMesh3D slot and declare the fields in the batch's instanceData option.`);
  }
  const declared = {};
  for (const bit of bits) {
    const fields = bit.bindings?.instance;
    if (!fields) continue;
    for (const { name, spec } of bindingFields(fields, "instance")) {
      const type = bindingType(spec);
      const inBatch = layout.struct[name];
      if (inBatch !== type) throw new Error(`[instanceData] Bit "${bit.name}" reads instance.${name} as ${type}, but the batch ` + (inBatch ? `declares it as ${inBatch}.` : `has no such field. Its instanceData is: ${layout.key}.`));
      declared[name] = inBatch;
    }
  }
  const fragment = /* @__PURE__ */ new Set();
  collectStageReads(bits, platform, "fragment", declared, fragment);
  const loaded = new Set(fragment);
  collectStageReads(bits, platform, "vertex", declared, loaded);
  const access = {
    layout,
    loaded,
    varyings: [...fragment]
  };
  assertInstanceSlots(template, platform, access);
  return access;
}
function assertInstanceSlots(template, platform, access) {
  const fragmentReads = access.varyings.length > 0;
  const vertex = (platform === "gpu" ? template.gpu : template.gl?.vertex) ?? "";
  let missing = null;
  if (platform === "gpu") {
    if (!vertex.includes("{{vertexStoreAccess}}")) missing = "{{vertexStoreAccess}} in its template";
    else if (fragmentReads && !template.gpu.includes("{{fragmentStoreAccess}}")) missing = "{{fragmentStoreAccess}} in its template";
  } else if (!vertex.includes("{{storeAccess}}")) missing = "{{storeAccess}} in its vertex source";
  else if (fragmentReads && !template.gl.fragment.includes("{{storeAccess}}")) missing = "{{storeAccess}} in its fragment source";
  if (missing) throw new Error(`[instanceData] A bit reads instance data, but the shader has no ${missing}. Add the slot where the draw's store row is in scope, or use the material's own template.`);
}
const materialStructPackPlugin = { preCompile(context) {
  const structs = context.data.structs;
  if (!structs?.Material) return;
  structs.Material = mergeMaterialStruct(context.bits);
} };
function texelScalar(type) {
  if (type.includes("u32")) return "u32";
  if (type.includes("i32")) return "i32";
  return "f32";
}
function layoutStructTexels(fields, read) {
  const layout = createStructLayout(fields);
  const texels = /* @__PURE__ */ new Map();
  for (const elem of layout.elements) {
    if (read && !read.has(elem.name)) continue;
    const wordOffset = elem.offset / 4;
    const texelIndex = Math.floor(wordOffset / 4);
    const componentStart = wordOffset % 4;
    const swizzle = elem.components === 4 ? "" : `.${"xyzw".slice(componentStart, componentStart + elem.components)}`;
    let entries = texels.get(texelIndex);
    if (!entries) texels.set(texelIndex, entries = []);
    entries.push({
      name: elem.name,
      type: elem.type,
      scalar: texelScalar(elem.type),
      swizzle
    });
  }
  return texels;
}
function normalizeDef(bitName, key, def) {
  const anyDef = def;
  if (!anyDef?.type) throw new Error(`[ShaderBit:${bitName}] overrideDefs.${key} missing 'type'.`);
  const hasDefault = Object.prototype.hasOwnProperty.call(anyDef, "default");
  const isRequired = anyDef.required === true;
  if (hasDefault && isRequired) throw new Error(`[ShaderBit:${bitName}] overrideDefs.${key} cannot specify both 'default' and 'required: true'.`);
  if (!hasDefault && !isRequired) throw new Error(`[ShaderBit:${bitName}] overrideDefs.${key} must specify either 'default' or 'required: true'.`);
  if (isRequired) return {
    type: anyDef.type,
    required: true
  };
  if (typeof anyDef.default !== "number" || !Number.isFinite(anyDef.default)) throw new Error(`[ShaderBit:${bitName}] overrideDefs.${key}.default must be a finite number.`);
  return {
    type: anyDef.type,
    default: anyDef.default,
    required: false
  };
}
function collectOverrideDefs(bits) {
  const defs = /* @__PURE__ */ Object.create(null);
  for (const bit of bits) {
    if (!bit.overrideDefs) continue;
    for (const [key, rawDef] of Object.entries(bit.overrideDefs)) {
      const normalized = normalizeDef(bit.name, key, rawDef);
      const existing = defs[key];
      if (existing && (existing.type !== normalized.type || existing.required !== normalized.required || !existing.required && existing.default !== normalized.default)) throw new Error(`[ShaderBit overrides] Duplicate override '${key}' has conflicting definitions.
Existing: ${JSON.stringify(existing)}
New (from '${bit.name}'): ${JSON.stringify(normalized)}`);
      defs[key] = existing ?? normalized;
    }
  }
  return defs;
}
function declaredOverrides(overrides, bits) {
  const declared = {};
  const resolved = resolveShaderBits(bits);
  for (let i = 0; i < resolved.length; i++) {
    const defs = resolved[i].overrideDefs;
    if (!defs) continue;
    for (const name in defs) if (name in overrides) declared[name] = overrides[name];
  }
  return declared;
}
function formatWgslLiteral(type, value) {
  if (type === "u32") return `${Math.trunc(value)}u`;
  if (type === "i32") return `${Math.trunc(value)}`;
  if (Number.isInteger(value)) return `${value}.0`;
  return `${value}`;
}
function emitOverridesWgsl(defs) {
  const lines = [];
  for (const key of Object.keys(defs).sort()) {
    const def = defs[key];
    if (def.required) lines.push(`override ${key}: ${def.type};`);
    else {
      const lit = formatWgslLiteral(def.type, def.default);
      lines.push(`override ${key}: ${def.type} = ${lit};`);
    }
  }
  return lines.length ? lines.join("\n") : "";
}
function formatGlslLiteral(type, value) {
  if (type === "u32") return `${Math.trunc(value)}`;
  if (type === "i32") return `${Math.trunc(value)}`;
  if (Number.isInteger(value)) return `${value}.0`;
  return `${value}`;
}
function emitOverridesGlsl(defs, values) {
  const lines = [];
  for (const key of Object.keys(defs).sort()) {
    const def = defs[key];
    const provided = values[key];
    const hasProvided = provided !== void 0;
    if (def.required && !hasProvided) throw new Error(`[glslOverrides] required override '${key}' has no value supplied via descriptor.overrides.`);
    const value = hasProvided ? provided : def.default;
    lines.push(`#define ${key} ${formatGlslLiteral(def.type, value)}`);
  }
  return lines.length ? lines.join("\n") : "";
}
function compileShader(context, plugins) {
  for (const plugin of plugins) plugin.collectData?.(context);
  for (const plugin of plugins) plugin.preCompile?.(context);
  const slotCode = {};
  for (const plugin of plugins) {
    const injected = plugin.injectCode?.(context);
    if (injected) for (const [slot, code] of Object.entries(injected)) {
      if (!code || !/\S/.test(code)) continue;
      slotCode[slot] ??= [];
      slotCode[slot].push(code);
    }
  }
  return fillTemplateSlots(context.templateString, slotCode);
}
const BIT_LEVEL_ORDER = {
  shape: 0,
  cutout: 1,
  color: 2
};
function isBitInLevel(bit, level) {
  return BIT_LEVEL_ORDER[bit.level ?? "color"] <= BIT_LEVEL_ORDER[level];
}
function validateCamera(view3d) {
  const { camera } = view3d;
  if (camera._view3d !== view3d) throw new Error("Camera3D is no longer in the View3D scene graph. Don't remove an assigned camera from its parent without reassigning view3d.camera.");
  if (camera.renderTexture) throw new Error("The View3D's own camera draws the view, not a texture. Put the render texture on a second camera and draw from it with a pass that names that camera.");
  if (!camera.visible || camera._worldVisible === 0) throw new Error("Camera3D is hidden (visible=false or an ancestor is hidden). Cannot render with a hidden camera.");
}
var View3DGCRegistry = class {
  _managedViews;
  constructor(renderer) {
    this._managedViews = new GCManagedHash({
      renderer,
      type: "renderable",
      name: "view3d"
    });
    TexturePool.on("evict", this._releasePooledTextures);
  }
  /** Reads `items` on each call, since pixi's GC sweep replaces the object */
  _releasePooledTextures = () => {
    const views = this._managedViews.items;
    for (const uid2 in views) {
      const view = views[uid2];
      if (view) view._releasePooledTextures();
    }
  };
  /** Enrols the View; does nothing for one already enrolled */
  track(view3d) {
    this._managedViews.add(view3d);
  }
  /** Unloads every enrolled View; the pipe must call it before freeing the stores their draws bind */
  destroy() {
    TexturePool.off("evict", this._releasePooledTextures);
    const views = Object.values(this._managedViews.items);
    for (let i = 0; i < views.length; i++) views[i]?.unload();
    this._managedViews.destroy();
  }
};
const DEFAULT_VERTEX_CAPACITY = 1024;
const DEFAULT_INDEX_CAPACITY = 2048;
var GeometryAtlas = class {
  uid = uid("geometryAtlas");
  attributeKey;
  vertexStride = 0;
  _vertexBuffer;
  _indexBuffer;
  /** Buffers growth replaced, kept until `destroy` because draws recorded earlier in the frame may still read them */
  _retiredBuffers = [];
  /** Kept until `destroy`, like `_retiredBuffers` */
  _retiredGeometries = [];
  _vertexCount = 0;
  _indexCount = 0;
  _deadVertexCount = 0;
  _deadIndexCount = 0;
  /** In offset order, which `defragment`'s in-place slide relies on */
  _liveAllocations = [];
  _vertexDirtyMin = Infinity;
  _vertexDirtyMax = -Infinity;
  _indexDirtyMin = Infinity;
  _indexDirtyMax = -Infinity;
  /**
  * Bumped when growth or a compaction leaves draw commands recorded against the atlas stale
  * @internal
  */
  _bufferVersion = 0;
  geometry;
  _attributeInfo;
  /** Whether `add` bakes `baseVertex` into the index values, for WebGL 2, which has no `baseVertex` draw parameter */
  rebaseIndices;
  constructor(options) {
    const { referenceGeometry, initialVertexCapacity = DEFAULT_VERTEX_CAPACITY, initialIndexCapacity = DEFAULT_INDEX_CAPACITY, rebaseIndices = false } = options;
    this.rebaseIndices = rebaseIndices;
    this.attributeKey = referenceGeometry.attributeKey;
    const attrs = referenceGeometry.attributes;
    const sortedKeys = Object.keys(attrs).sort();
    if (!sortedKeys.some((k) => !attrs[k].instance)) throw new Error("GeometryAtlas: reference geometry has no vertex attributes");
    let computedStride = 0;
    this._attributeInfo = [];
    for (const name of sortedKeys) {
      const srcAttr = attrs[name];
      if (srcAttr.instance) continue;
      const format = srcAttr.format;
      const byteSize = getAttributeInfoFromFormat(format).stride;
      computedStride = alignTo4Bytes(computedStride);
      const offset = computedStride;
      computedStride += byteSize;
      this._attributeInfo.push({
        name,
        format,
        offset,
        byteSize
      });
    }
    this.vertexStride = alignTo4Bytes(computedStride);
    this._vertexBuffer = new Buffer3D({
      data: new Uint8Array(initialVertexCapacity * this.vertexStride),
      usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
      label: "GeometryAtlas-vertex",
      shrinkToFit: false
    });
    this._indexBuffer = new Buffer3D({
      data: new Uint32Array(initialIndexCapacity),
      usage: BufferUsage.INDEX | BufferUsage.COPY_DST,
      label: "GeometryAtlas-index",
      shrinkToFit: false
    });
    this.geometry = this._buildMergedGeometry();
  }
  /**
  * Copies through `Uint32Array` views, as a float copy alters quantized normals that read as NaN. The
  * word copy is unrolled to four words, the largest vertex format, because that beats an inner loop
  */
  add(geometry) {
    const existing = geometry._geometryAtlasAllocation;
    if (existing && existing.atlas === this) return existing;
    for (const name in geometry.attributes) if (geometry.attributes[name].instance) throw new Error(`GeometryAtlas: Cannot add geometry with instance attribute "${name}". The Atlas is for merging vertex data only; instance data would be lost.`);
    if (geometry.attributeKey !== this.attributeKey) throw new Error(`GeometryAtlas: attribute structure mismatch. Expected "${this.attributeKey}", got "${geometry.attributeKey}"`);
    const vertexCount = geometry.vertexCount;
    const srcIndices = geometry.indexBuffer.data;
    const indexCount = srcIndices.length;
    const vertexCapacity = this._vertexBuffer.data.byteLength / this.vertexStride;
    const indexCapacity = this._indexBuffer.data.length;
    const needsVertexRoom = this._vertexCount + vertexCount > vertexCapacity;
    const needsIndexRoom = this._indexCount + indexCount > indexCapacity;
    if (needsVertexRoom || needsIndexRoom) {
      const liveVertices = this._vertexCount - this._deadVertexCount;
      const liveIndices = this._indexCount - this._deadIndexCount;
      const vertexFits = liveVertices + vertexCount <= vertexCapacity;
      const indexFits = liveIndices + indexCount <= indexCapacity;
      if (vertexFits && indexFits) this.defragment();
      else {
        if (this._deadVertexCount > 0 || this._deadIndexCount > 0) this.defragment();
        this._ensureVertexCapacity(this._vertexCount + vertexCount);
        this._ensureIndexCapacity(this._indexCount + indexCount);
      }
    }
    const baseVertex = this._vertexCount;
    const firstIndex = this._indexCount;
    this._vertexCount += vertexCount;
    this._indexCount += indexCount;
    const vertexData = this._vertexBuffer.data;
    const indexData = this._indexBuffer.data;
    const vertexStride = this.vertexStride;
    const dstByteOffset = baseVertex * vertexStride;
    const byteLength = vertexCount * vertexStride;
    if (this._matchesAtlasLayout(geometry)) {
      const src = geometry.attributes[this._attributeInfo[0].name].buffer.data;
      vertexData.set(new Uint8Array(src.buffer, src.byteOffset, byteLength), dstByteOffset);
    } else {
      const vertexWords = new Uint32Array(vertexData.buffer);
      for (const { name, offset, byteSize } of this._attributeInfo) {
        const attr = geometry.attributes[name];
        const data = attr.buffer.data;
        const srcStride = attr.stride ?? byteSize;
        const srcOffset = attr.offset ?? 0;
        if (((data.byteOffset | srcOffset | srcStride | byteSize) & 3) === 0) {
          const srcWords = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2);
          const srcStep = srcStride >> 2;
          const dstStep = vertexStride >> 2;
          let src = srcOffset >> 2;
          let dst = dstByteOffset + offset >> 2;
          for (let i = 0; i < vertexCount; i++) {
            vertexWords[dst] = srcWords[src];
            if (byteSize > 4) vertexWords[dst + 1] = srcWords[src + 1];
            if (byteSize > 8) vertexWords[dst + 2] = srcWords[src + 2];
            if (byteSize > 12) vertexWords[dst + 3] = srcWords[src + 3];
            src += srcStep;
            dst += dstStep;
          }
        } else {
          const srcBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
          let src = srcOffset;
          let dst = dstByteOffset + offset;
          for (let i = 0; i < vertexCount; i++) {
            for (let b = 0; b < byteSize; b++) vertexData[dst + b] = srcBytes[src + b];
            src += srcStride;
            dst += vertexStride;
          }
        }
      }
    }
    this._markVertexDirty(dstByteOffset, dstByteOffset + byteLength);
    if (this.rebaseIndices) for (let i = 0; i < indexCount; i++) indexData[firstIndex + i] = srcIndices[i] + baseVertex;
    else indexData.set(srcIndices, firstIndex);
    this._markIndexDirty(firstIndex, firstIndex + indexCount);
    const allocation = {
      atlas: this,
      baseVertex,
      firstIndex,
      indexCount,
      vertexCount
    };
    geometry._geometryAtlasAllocation = allocation;
    geometry._atlasVacated = false;
    this._liveAllocations.push(allocation);
    return allocation;
  }
  /**
  * Doesn't version the atlas, since the range keeps its bytes until a compaction; on a destroyed atlas it only
  * clears the geometry's allocation
  */
  remove(geometry) {
    const alloc = geometry._geometryAtlasAllocation;
    if (!alloc) return;
    geometry._geometryAtlasAllocation = null;
    geometry._atlasVacated = true;
    if (this._vertexBuffer === null) return;
    this._deadVertexCount += alloc.vertexCount;
    this._deadIndexCount += alloc.indexCount;
    const idx = this._liveAllocations.indexOf(alloc);
    if (idx !== -1) this._liveAllocations.splice(idx, 1);
  }
  update() {
    if (this._vertexDirtyMin < this._vertexDirtyMax) {
      const size = this._vertexDirtyMax - this._vertexDirtyMin;
      this._vertexBuffer.update(size, this._vertexDirtyMin);
      this._vertexDirtyMin = Infinity;
      this._vertexDirtyMax = -Infinity;
    }
    if (this._indexDirtyMin < this._indexDirtyMax) {
      const offsetBytes = this._indexDirtyMin * 4;
      const sizeBytes = (this._indexDirtyMax - this._indexDirtyMin) * 4;
      this._indexBuffer.update(sizeBytes, offsetBytes);
      this._indexDirtyMin = Infinity;
      this._indexDirtyMax = -Infinity;
    }
  }
  _matchesAtlasLayout(geometry) {
    const attributes = geometry.attributes;
    const buffer = attributes[this._attributeInfo[0].name].buffer;
    for (const info of this._attributeInfo) {
      const attr = attributes[info.name];
      if (attr.buffer !== buffer || attr.stride !== this.vertexStride || (attr.offset ?? 0) !== info.offset) return false;
    }
    return true;
  }
  _buildMergedGeometry() {
    const geo = new Geometry();
    for (const { name, format, offset } of this._attributeInfo) geo.addAttribute(name, {
      buffer: this._vertexBuffer,
      format,
      stride: this.vertexStride,
      offset
    });
    geo.addIndex(this._indexBuffer);
    return geo;
  }
  _markVertexDirty(startByte, endByte) {
    if (startByte < this._vertexDirtyMin) this._vertexDirtyMin = startByte;
    if (endByte > this._vertexDirtyMax) this._vertexDirtyMax = endByte;
  }
  _markIndexDirty(startIndex, endIndex) {
    if (startIndex < this._indexDirtyMin) this._indexDirtyMin = startIndex;
    if (endIndex > this._indexDirtyMax) this._indexDirtyMax = endIndex;
  }
  _retireCurrentGeometry() {
    if (this.geometry) {
      this.geometry.indexBuffer = null;
      this._retiredGeometries.push(this.geometry);
    }
  }
  _ensureVertexCapacity(requiredVertices) {
    const oldData = this._vertexBuffer.data;
    let capacity = oldData.byteLength / this.vertexStride;
    if (requiredVertices <= capacity) return;
    while (capacity < requiredVertices) capacity *= 2;
    const newData = new Uint8Array(capacity * this.vertexStride);
    newData.set(oldData);
    this._retiredBuffers.push(this._vertexBuffer);
    this._vertexBuffer = new Buffer3D({
      data: newData,
      usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
      label: "GeometryAtlas-vertex",
      shrinkToFit: false
    });
    this._markVertexDirty(0, this._vertexCount * this.vertexStride);
    this._retireCurrentGeometry();
    this.geometry = this._buildMergedGeometry();
    this._bufferVersion++;
  }
  _ensureIndexCapacity(requiredIndices) {
    const oldData = this._indexBuffer.data;
    let capacity = oldData.length;
    if (requiredIndices <= capacity) return;
    while (capacity < requiredIndices) capacity *= 2;
    const newData = new Uint32Array(capacity);
    newData.set(oldData);
    this._retiredBuffers.push(this._indexBuffer);
    this._indexBuffer = new Buffer3D({
      data: newData,
      usage: BufferUsage.INDEX | BufferUsage.COPY_DST,
      label: "GeometryAtlas-index",
      shrinkToFit: false
    });
    this._markIndexDirty(0, this._indexCount);
    this._retireCurrentGeometry();
    this.geometry = this._buildMergedGeometry();
    this._bufferVersion++;
  }
  /**
  * Destroys the merged geometries without their buffers, which they share, then each buffer once. Packed
  * geometries keep their allocations here, so `add` into another atlas copies them in afresh
  */
  destroy() {
    if (this._vertexBuffer === null) return;
    if (this.geometry) this.geometry.indexBuffer = null;
    this.geometry?.destroy(false);
    this.geometry = null;
    this._vertexBuffer.destroy();
    this._indexBuffer.destroy();
    for (let i = 0; i < this._retiredGeometries.length; i++) this._retiredGeometries[i].destroy(false);
    this._retiredGeometries = null;
    for (let i = 0; i < this._retiredBuffers.length; i++) this._retiredBuffers[i].destroy();
    this._retiredBuffers = null;
    this._vertexBuffer = null;
    this._indexBuffer = null;
    this._liveAllocations = null;
  }
  /**
  * Updates live allocations in place, and bumps `_bufferVersion` even for dead space only at the tail, which
  * the next `add` overwrites while recorded commands may still read it
  */
  defragment() {
    if (this._deadVertexCount === 0 && this._deadIndexCount === 0) return;
    const stride = this.vertexStride;
    const vertexData = this._vertexBuffer.data;
    const indexData = this._indexBuffer.data;
    let writeVertex = 0;
    let writeIndex = 0;
    const rebase = this.rebaseIndices;
    for (const alloc of this._liveAllocations) {
      const oldBaseVertex = alloc.baseVertex;
      if (oldBaseVertex !== writeVertex) {
        const srcByte = oldBaseVertex * stride;
        const dstByte = writeVertex * stride;
        const byteLen = alloc.vertexCount * stride;
        vertexData.copyWithin(dstByte, srcByte, srcByte + byteLen);
        alloc.baseVertex = writeVertex;
      }
      writeVertex += alloc.vertexCount;
      if (alloc.firstIndex !== writeIndex) {
        indexData.copyWithin(writeIndex, alloc.firstIndex, alloc.firstIndex + alloc.indexCount);
        alloc.firstIndex = writeIndex;
      }
      if (rebase && oldBaseVertex !== alloc.baseVertex) {
        const delta = alloc.baseVertex - oldBaseVertex;
        for (let i = 0; i < alloc.indexCount; i++) indexData[alloc.firstIndex + i] += delta;
      }
      writeIndex += alloc.indexCount;
    }
    this._markVertexDirty(0, writeVertex * stride);
    this._markIndexDirty(0, writeIndex);
    this._vertexCount = writeVertex;
    this._indexCount = writeIndex;
    this._deadVertexCount = 0;
    this._deadIndexCount = 0;
    this._bufferVersion++;
  }
};
const sharedPools = /* @__PURE__ */ Object.create(null);
var GeometryAtlasPool = class GeometryAtlasPool2 {
  _atlases = /* @__PURE__ */ Object.create(null);
  _rebaseIndices;
  _bufferVersion = 0;
  constructor(options) {
    this._rebaseIndices = options.rebaseIndices;
  }
  /**
  * Shared by every renderer with the same `rebaseIndices`, since a geometry holds one allocation that two
  * pools would each re-cut. No renderer destroys it; pixi's `GlobalResourceRegistry` clears it on
  * `renderer.destroy(true)`
  * @returns The shared pool
  */
  static from(options) {
    const key = options.rebaseIndices ? "rebased" : "geometryLocal";
    let pool = sharedPools[key];
    if (!pool) {
      pool = new GeometryAtlasPool2(options);
      sharedPools[key] = pool;
      GlobalResourceRegistry.register(pool);
    }
    return pool;
  }
  /** Bumped when an `allocate` grows or compacts an atlas; a removal never bumps it */
  get bufferVersion() {
    return this._bufferVersion;
  }
  /**
  * Reuses the geometry's allocation only when it's in this pool's atlas; one left in a destroyed or another
  * pool's atlas is copied in afresh
  */
  allocate(geometry) {
    const key = geometry.attributeKey;
    let atlas = this._atlases[key];
    const existing = geometry._geometryAtlasAllocation;
    if (existing && existing.atlas === atlas) return existing;
    if (!atlas) {
      atlas = new GeometryAtlas({
        referenceGeometry: geometry,
        rebaseIndices: this._rebaseIndices
      });
      this._atlases[key] = atlas;
    }
    const atlasVersion = atlas._bufferVersion;
    const allocation = atlas.add(geometry);
    if (atlas._bufferVersion !== atlasVersion) this._bufferVersion++;
    return allocation;
  }
  /** Uploads what this frame's `allocate` calls wrote, so call it after them and before drawing */
  update() {
    for (const key in this._atlases) this._atlases[key].update();
  }
  /** Destroys every atlas, leaving the pool usable; named for pixi's `Cleanable`, which the registry calls */
  clear() {
    for (const key in this._atlases) this._atlases[key].destroy();
    this._atlases = /* @__PURE__ */ Object.create(null);
  }
};
let scratchCap = 0;
let distBuf = /* @__PURE__ */ new ArrayBuffer(0);
let distF32 = new Float32Array(distBuf);
let distU32 = new Uint32Array(distBuf);
let renderOrders = /* @__PURE__ */ new Int32Array(0);
function ensureScratch(count) {
  if (count <= scratchCap) return;
  scratchCap = Math.max(256, count + (count >> 1));
  distBuf = new ArrayBuffer(scratchCap * 4);
  distF32 = new Float32Array(distBuf);
  distU32 = new Uint32Array(distBuf);
  renderOrders = new Int32Array(scratchCap);
}
function calculateTransparentDistances(renderables, transformData, cameraPos) {
  const order = renderables.beginForcedSort();
  if (!order) return;
  const count = renderables.count;
  ensureScratch(count);
  const camX = cameraPos.x;
  const camY = cameraPos.y;
  const camZ = cameraPos.z;
  const items = renderables.items;
  const dF32 = distF32;
  const first = items[order[0]];
  const firstOrder = first.renderOrder;
  let offset = first._storeIndex * 24;
  let dx = transformData[offset + 12] - camX;
  let dy = transformData[offset + 13] - camY;
  let dz = transformData[offset + 14] - camZ;
  dF32[0] = dx * dx + dy * dy + dz * dz;
  let i = 1;
  for (; i < count; i++) {
    const renderable = items[order[i]];
    if (renderable.renderOrder !== firstOrder) break;
    offset = renderable._storeIndex * 24;
    dx = transformData[offset + 12] - camX;
    dy = transformData[offset + 13] - camY;
    dz = transformData[offset + 14] - camZ;
    dF32[i] = dx * dx + dy * dy + dz * dz;
  }
  if (i === count) {
    renderables.finishForcedSort(dF32, distU32, renderOrders, firstOrder, firstOrder);
    return;
  }
  const ro = renderOrders;
  ro.fill(firstOrder, 0, i);
  let minOrder = firstOrder;
  let maxOrder = firstOrder;
  for (; i < count; i++) {
    const renderable = items[order[i]];
    const rOrder = renderable.renderOrder;
    ro[i] = rOrder;
    if (rOrder < minOrder) minOrder = rOrder;
    if (rOrder > maxOrder) maxOrder = rOrder;
    offset = renderable._storeIndex * 24;
    dx = transformData[offset + 12] - camX;
    dy = transformData[offset + 13] - camY;
    dz = transformData[offset + 14] - camZ;
    dF32[i] = dx * dx + dy * dy + dz * dz;
  }
  renderables.finishForcedSort(dF32, distU32, ro, minOrder, maxOrder);
}
function calculateDistancesFromStore(renderables, cameraPos, storeF32, batchMatrix) {
  const order = renderables.beginForcedSort();
  if (!order) return;
  const count = renderables.count;
  ensureScratch(count);
  const bm = batchMatrix.elements;
  const bm0 = bm[0];
  const bm1 = bm[1];
  const bm2 = bm[2];
  const bm4 = bm[4];
  const bm5 = bm[5];
  const bm6 = bm[6];
  const bm8 = bm[8];
  const bm9 = bm[9];
  const bm10 = bm[10];
  const tx0 = bm[12] - cameraPos.x;
  const ty0 = bm[13] - cameraPos.y;
  const tz0 = bm[14] - cameraPos.z;
  const items = renderables.items;
  const dF32 = distF32;
  const first = items[order[0]];
  const firstOrder = first.renderOrder;
  let s = first._storeIndex * 24;
  let tx = storeF32[s + 12];
  let ty = storeF32[s + 13];
  let tz = storeF32[s + 14];
  let dx = bm0 * tx + bm4 * ty + bm8 * tz + tx0;
  let dy = bm1 * tx + bm5 * ty + bm9 * tz + ty0;
  let dz = bm2 * tx + bm6 * ty + bm10 * tz + tz0;
  dF32[0] = dx * dx + dy * dy + dz * dz;
  let i = 1;
  for (; i < count; i++) {
    const renderable = items[order[i]];
    if (renderable.renderOrder !== firstOrder) break;
    s = renderable._storeIndex * 24;
    tx = storeF32[s + 12];
    ty = storeF32[s + 13];
    tz = storeF32[s + 14];
    dx = bm0 * tx + bm4 * ty + bm8 * tz + tx0;
    dy = bm1 * tx + bm5 * ty + bm9 * tz + ty0;
    dz = bm2 * tx + bm6 * ty + bm10 * tz + tz0;
    dF32[i] = dx * dx + dy * dy + dz * dz;
  }
  if (i === count) {
    renderables.finishForcedSort(dF32, distU32, renderOrders, firstOrder, firstOrder);
    return;
  }
  const ro = renderOrders;
  ro.fill(firstOrder, 0, i);
  let minOrder = firstOrder;
  let maxOrder = firstOrder;
  for (; i < count; i++) {
    const renderable = items[order[i]];
    const rOrder = renderable.renderOrder;
    ro[i] = rOrder;
    if (rOrder < minOrder) minOrder = rOrder;
    if (rOrder > maxOrder) maxOrder = rOrder;
    s = renderable._storeIndex * 24;
    tx = storeF32[s + 12];
    ty = storeF32[s + 13];
    tz = storeF32[s + 14];
    dx = bm0 * tx + bm4 * ty + bm8 * tz + tx0;
    dy = bm1 * tx + bm5 * ty + bm9 * tz + ty0;
    dz = bm2 * tx + bm6 * ty + bm10 * tz + tz0;
    dF32[i] = dx * dx + dy * dy + dz * dz;
  }
  renderables.finishForcedSort(dF32, distU32, ro, minOrder, maxOrder);
}
const copyGeometryData = (geometry, buffer, u32Buffer, _fl64Buffer, offset) => {
  const { center, radius } = geometry.boundsSphere;
  buffer[offset] = center.x;
  buffer[offset + 1] = center.y;
  buffer[offset + 2] = center.z;
  buffer[offset + 3] = geometry.dynamic ? -1 : radius + geometry._morphBoundsExpansion;
  if (geometry.morphTargetCount > 0) {
    const packed = geometry._morphDeltaBase >= 0;
    u32Buffer[offset + 4] = packed ? geometry._morphDeltaBase : 0;
    u32Buffer[offset + 5] = packed ? geometry.morphTargetCount : 0;
    u32Buffer[offset + 6] = packed ? geometry._geometryAtlasAllocation?.baseVertex || 0 : 0;
  }
};
var GeometryDataStoreBuffer = class extends DataStoreBuffer {
  constructor(initialSize = 100) {
    super({
      stride: 8,
      indexKey: "_geometryDataIndex",
      copier: copyGeometryData,
      initialSize
    });
  }
  /**
  * Never adopts another store's row, whose index may name a row here, but frees it there and takes a
  * new one, so two live renderers drawing one geometry swap its row every frame. Doesn't rewrite the row of a geometry
  * without morph targets, since that row depends only on `boundsSphere` and `dynamic`, both set at construction
  */
  set(geometry) {
    const old = geometry._geometryDataStore;
    if (old === this) {
      if (geometry._geometryDataIndex >= 0 && geometry.morphTargetCount === 0) return geometry._geometryDataIndex;
    } else {
      old?.remove(geometry);
      geometry._geometryDataStore = this;
    }
    return super.set(geometry);
  }
};
const FLOATS_PER_DELTA = 4;
var MorphStoreBuffer = class {
  data;
  _buffer = null;
  _bufferResource = null;
  /** Bumped when growth replaces the buffer, so whatever bound the old one must bind again */
  bufferVersion = 0;
  _deltaCursor = 0;
  /** The arena's capacity, which is also the weights base; weight slots are relative to it */
  _deltaCapacity = 0;
  _weightCursor = 0;
  _freeSlots = /* @__PURE__ */ new Map();
  _freeDeltaBlocks = /* @__PURE__ */ new Map();
  _minDirty = Infinity;
  _maxDirty = -Infinity;
  _retiredBuffers = [];
  _texture = null;
  _textureSource = null;
  constructor(options = {}) {
    this._deltaCapacity = options.deltaCapacity ?? 4096;
    const weightCapacity = alignWeightCapacity(this._deltaCapacity, options.weightCapacity ?? 1024);
    this.data = new Float32Array(this._deltaCapacity + weightCapacity);
  }
  get buffer() {
    return this._buffer ??= new Buffer3D({
      data: this.data,
      usage: BufferUsage.STORAGE | BufferUsage.COPY_DST | BufferUsage.COPY_SRC,
      label: "MorphStoreBuffer",
      shrinkToFit: false
    });
  }
  get bufferResource() {
    return this._bufferResource ??= new BufferResource({ buffer: this.buffer });
  }
  get texture() {
    return this._texture || this._initTexture();
  }
  /**
  * Target `i`'s delta for vertex `vid` sits at `base + (vid * targetCount + i) * stride`, as the morph
  * bits read it. Releases the raw targets, so a geometry another store packed draws unmorphed here
  */
  uploadDeltas(geometry) {
    const old = geometry._morphStore;
    if (old === this) return;
    if (old) {
      old.freeDeltas(geometry);
      warn(`MorphStoreBuffer: geometry #${geometry.uid} was packed by another renderer and draws unmorphed here`);
      return;
    }
    const targets = geometry._morphTargets;
    if (!targets || targets.length === 0) return;
    const withNormals = geometry.hasMorphNormals;
    const stride = withNormals ? 8 : FLOATS_PER_DELTA;
    const targetCount = targets.length;
    const vertexCount = targets[0].positions.length / 3;
    const floats = vertexCount * targetCount * stride;
    const recycled = this._freeDeltaBlocks.get(floats);
    let base;
    if (recycled && recycled.length > 0) base = recycled.pop();
    else {
      base = this._deltaCursor;
      if (base + floats > this._deltaCapacity) this._growArena(base + floats);
      this._deltaCursor += floats;
    }
    const maxDeltaSq = new Float64Array(targetCount);
    const data = this.data;
    for (let vid = 0; vid < vertexCount; vid++) {
      const src = vid * 3;
      for (let i = 0; i < targetCount; i++) {
        const dst = base + (vid * targetCount + i) * stride;
        const p = targets[i].positions;
        const dx = p[src];
        const dy = p[src + 1];
        const dz = p[src + 2];
        data[dst] = dx;
        data[dst + 1] = dy;
        data[dst + 2] = dz;
        data[dst + 3] = 0;
        const lengthSq = dx * dx + dy * dy + dz * dz;
        if (lengthSq > maxDeltaSq[i]) maxDeltaSq[i] = lengthSq;
        if (withNormals) {
          const n = targets[i].normals;
          data[dst + 4] = n[src];
          data[dst + 5] = n[src + 1];
          data[dst + 6] = n[src + 2];
          data[dst + 7] = 0;
        }
      }
    }
    let expansion = 0;
    for (let i = 0; i < targetCount; i++) expansion += Math.sqrt(maxDeltaSq[i]);
    geometry._morphBoundsExpansion = expansion;
    geometry._morphDeltaBase = base;
    geometry._morphDeltaFloats = floats;
    geometry._morphStore = this;
    geometry._morphTargets = null;
    this._markDirty(base, base + floats - 1);
  }
  /** The release for `uploadDeltas`, from `Geometry3D.destroy`; once the store is destroyed it only resets the geometry */
  freeDeltas(geometry) {
    const base = geometry._morphDeltaBase;
    if (base < 0) return;
    const floats = geometry._morphDeltaFloats;
    geometry._morphDeltaBase = -1;
    geometry._morphDeltaFloats = 0;
    geometry._morphStore = null;
    if (!this.data) return;
    recycle(this._freeDeltaBlocks, floats, base);
  }
  /** Packs every geometry before placing any weights, since arena growth moves the weights base */
  sync(morphedMeshes) {
    for (let i = 0; i < morphedMeshes.length; i++) this.uploadDeltas(morphedMeshes[i].geometry);
    const weightsBase = this._deltaCapacity;
    for (let i = 0; i < morphedMeshes.length; i++) {
      const mesh = morphedMeshes[i];
      const morph = mesh._morph;
      if (morph._store !== this) {
        morph._store?.freeSlot(morph);
        this.allocSlot(morph);
      }
      const absolute = weightsBase + morph._slot;
      if (morph._weightIndex !== absolute) {
        morph._weightIndex = absolute;
        mesh._markStoreDirty();
      }
      this.writeWeights(morph);
    }
    this.update();
  }
  allocSlot(morph) {
    let size = 1;
    while (size < morph.weights.length) size <<= 1;
    const free = this._freeSlots.get(size);
    let slot;
    if (free && free.length > 0) slot = free.pop();
    else {
      slot = this._weightCursor;
      if (this._deltaCapacity + slot + size > this.data.length) this._growWeights(slot + size);
      this._weightCursor += size;
    }
    morph._slot = slot;
    morph._slotSize = size;
    morph._store = this;
  }
  /** Once the store is destroyed it only resets the morph */
  freeSlot(morph) {
    const slot = morph._slot;
    if (slot < 0) return;
    const size = morph._slotSize;
    morph._slot = -1;
    morph._slotSize = 0;
    morph._store = null;
    if (!this.data) return;
    recycle(this._freeSlots, size, slot);
  }
  /**
  * Marks the slot for upload only when a copied value differs, the only change tracking weights have;
  * the copy stops at the slot's size, in case `weights` grew
  */
  writeWeights(morph) {
    const weights = morph.weights;
    const data = this.data;
    const base = this._deltaCapacity + morph._slot;
    const count = Math.min(weights.length, morph._slotSize);
    let changed = false;
    for (let i = 0; i < count; i++) {
      const value = weights[i];
      if (data[base + i] !== value) {
        data[base + i] = value;
        changed = true;
      }
    }
    if (changed) this._markDirty(base, base + count - 1);
  }
  update() {
    if (this._minDirty > this._maxDirty) return;
    this._buffer?.update((this._maxDirty - this._minDirty + 1) * 4, this._minDirty * 4);
    if (this._textureSource) uploadFloatRange(this._textureSource, this._minDirty, this._maxDirty + 1);
    this._minDirty = Infinity;
    this._maxDirty = -Infinity;
  }
  _freeRetired() {
    for (let i = 0; i < this._retiredBuffers.length; i++) this._retiredBuffers[i].destroy();
    this._retiredBuffers.length = 0;
  }
  destroy() {
    if (!this.data) return;
    this._bufferResource?.destroy(false);
    this._buffer?.destroy();
    this._freeRetired();
    this._texture?.destroy(true);
    this._texture = null;
    this._textureSource = null;
    this.data = null;
    this._buffer = null;
    this._bufferResource = null;
  }
  _markDirty(from, to) {
    if (from < this._minDirty) this._minDirty = from;
    if (to > this._maxDirty) this._maxDirty = to;
  }
  _growArena(requiredFloats) {
    let capacity = this._deltaCapacity;
    while (capacity < requiredFloats) capacity *= 2;
    this._reallocate(capacity, this.data.length - this._deltaCapacity);
  }
  _growWeights(requiredFloats) {
    let capacity = this.data.length - this._deltaCapacity;
    while (capacity < requiredFloats) capacity *= 2;
    this._reallocate(this._deltaCapacity, capacity);
  }
  /** Retires the buffer rather than destroying it, since draws recorded earlier still bind it; `destroy` frees it */
  _reallocate(newDeltaCapacity, newWeightCapacity) {
    newWeightCapacity = alignWeightCapacity(newDeltaCapacity, newWeightCapacity);
    const newData = new Float32Array(newDeltaCapacity + newWeightCapacity);
    newData.set(this.data.subarray(0, this._deltaCursor), 0);
    newData.set(this.data.subarray(this._deltaCapacity, this._deltaCapacity + this._weightCursor), newDeltaCapacity);
    this.data = newData;
    this._deltaCapacity = newDeltaCapacity;
    if (this._buffer) {
      this._retiredBuffers.push(this._buffer);
      this._buffer = null;
      this._bufferResource = null;
    }
    this.bufferVersion++;
    if (this._textureSource) {
      const { width, height } = dataTextureSize(this.data.length);
      this._textureSource.resource = this.data;
      if (this._textureSource.width !== width || this._textureSource.height !== height) this._textureSource.resize(width, height);
      this._textureSource.update();
    }
  }
  _initTexture() {
    const { width, height } = dataTextureSize(this.data.length);
    this._textureSource = new BufferImageSource({
      resource: this.data,
      width,
      height,
      format: "rgba32float",
      scaleMode: "nearest",
      alphaMode: "no-premultiply-alpha"
    });
    this._texture = new Texture({ source: this._textureSource });
    return this._texture;
  }
};
function recycle(lists, size, offset) {
  let free = lists.get(size);
  if (!free) {
    free = [];
    lists.set(size, free);
  }
  free.push(offset);
}
function alignWeightCapacity(deltaCapacity, weightCapacity) {
  const total = deltaCapacity + weightCapacity;
  return weightCapacity + (alignToDataTextureRows(total) - total);
}
const TEMP_PARENT_3D = /* @__PURE__ */ (() => {
  const p = new Container3D();
  p._worldVisible = 1;
  return p;
})();
function updateView3DTransforms(view3d) {
  const childrenToUpdate = view3d._childrenToUpdate;
  const updateTick = view3d._updateTick++;
  for (const j in childrenToUpdate) {
    const renderGroupDepth = Number(j);
    const childrenAtDepth = childrenToUpdate[j];
    const list = childrenAtDepth.list;
    const index = childrenAtDepth.index;
    for (let i = 0; i < index; i++) {
      const child = list[i];
      if (child._view3d === view3d && child._relativeSceneDepth === renderGroupDepth) updateTransformAndChildren3D(child, child.parent ?? TEMP_PARENT_3D, updateTick, false, false);
    }
    clearList(list, index);
    childrenAtDepth.index = 0;
  }
}
function updateTransformAndChildren3D(container, parent, updateTick, transformDirty, visibleDirty) {
  if (updateTick === container._updateTick) return;
  container._updateTick = updateTick;
  container.didChange = false;
  transformDirty ||= container._worldTransformDirty;
  visibleDirty ||= container._worldVisibleDirty;
  if (visibleDirty) {
    container._worldVisible = parent._worldVisible * container._visible;
    container._storeWorldVisible();
  }
  if (container._worldVisible && transformDirty) {
    if (container._localTransformDirty) {
      container.updateLocalTransform();
      container._localTransformDirty = false;
    }
    Matrix4.multiplyAffine(container.worldTransform.elements, 0, parent.worldTransform.elements, 0, container.localTransform.elements, 0);
    container._worldTransformId++;
    container._storeWorldTransform();
  }
  container._worldVisibleDirty = false;
  container._worldTransformDirty = container._worldVisible ? false : transformDirty;
  const children = container.children;
  const length = children.length;
  for (let i = 0; i < length; i++) updateTransformAndChildren3D(children[i], container, updateTick, transformDirty, visibleDirty);
}
function updateView3DScene(view3d, session) {
  updateView3DTransforms(view3d);
  validateCamera(view3d);
  prepareCamera(view3d.camera, session);
  const frame = getCameraData(view3d.camera).frame;
  if (frame.width <= 0 || frame.height <= 0) return false;
  view3d._syncShadowSampling();
  return true;
}
var View3DGlobalData = class {
  globalUniformGroup;
  globalBindGroup;
  globalTextureBindings;
  /** Last-seen `bufferVersion` of the material store; `-1` makes the first render rebuild the draw caches */
  lastMaterialStoreBufferVersion = -1;
  _destroyed = false;
  constructor(globalUniformGroup, globalBindGroup, globalTextureBindings) {
    this.globalUniformGroup = globalUniformGroup;
    this.globalBindGroup = globalBindGroup;
    this.globalTextureBindings = globalTextureBindings;
  }
  /** Destroys the bind group before the buffer it binds */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this.globalBindGroup.destroy();
    this.globalUniformGroup.buffer?.destroy();
  }
};
export {
  vertexColorBit as A,
  alphaOpaqueBit as B,
  CASCADE_BLEND_FRACTION as C,
  displayColorSpaceBit as D,
  noShadowBit as E,
  isBitInLevel as F,
  GeometryDataStoreBuffer as G,
  declaredOverrides as H,
  normalBit as I,
  ShadowRenderPassBase as J,
  shadowDepthClampBit as K,
  LightStructGl as L,
  MorphStoreBuffer as M,
  View3DGCRegistry as N,
  ColorOutputDraw as O,
  updateView3DScene as P,
  prepareLights as Q,
  EnvironmentSystem as R,
  ShadowDataStructGl as S,
  GeometryDataStruct as T,
  BoneMatrixStruct as U,
  View3DGlobalData as V,
  RenderableInstanceStruct as W,
  RenderableStruct as X,
  emitOverridesWgsl as Y,
  LightStructGpu as Z,
  resolveInstanceAccess as a,
  calculateTransparentDistances as b,
  calculateDistancesFromStore as c,
  GeometryAtlasPool as d,
  SHADOW_TAPS as e,
  emitOverridesGlsl as f,
  getPositionBit as g,
  collectOverrideDefs as h,
  instanceVaryingName as i,
  collectSlotCode as j,
  getCachedTemplateSlots as k,
  layoutStructTexels as l,
  compileShader as m,
  createGlobalUniformGroup as n,
  MaterialDataStoreBuffer as o,
  cameraBit as p,
  assertNoInstanceReads as q,
  readsInstanceData as r,
  materialStructPackPlugin as s,
  selectColorSpaceBit as t,
  getUvsBit as u,
  getUvs1Bit as v,
  doubleSidedNormalBit as w,
  flatShadingBit as x,
  tangentNormalMappingBit as y,
  normalMappingBit as z
};
