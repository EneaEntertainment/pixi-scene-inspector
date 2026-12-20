import { resolveTextureByName, textureNameOf } from './texture';
import { isPixiTexture } from './texture/is-texture';

import type { PageGlobals, PixiNode, PixiTexture } from './pixi-node';

export const MATERIAL_ALPHA_MODES = new Set(['opaque', 'mask', 'blend']);

export type MaterialKind = 'pbr' | 'phong' | 'flat' | 'toon' | 'other';

export type MaterialTextureSlot =
    | 'baseColor'
    | 'metallicRoughness'
    | 'normal'
    | 'occlusion'
    | 'emissive'
    | 'specular'
    | 'clearcoat'
    | 'clearcoatRoughness'
    | 'clearcoatNormal'
    | 'sheen'
    | 'transmission'
    | 'thickness'
    | 'iridescence'
    | 'anisotropy'
    | 'lightMap';

export const MATERIAL_TEXTURE_SLOTS: Array<MaterialTextureSlot> = [
    'baseColor',
    'metallicRoughness',
    'normal',
    'occlusion',
    'emissive',
    'specular',
    'clearcoat',
    'clearcoatRoughness',
    'clearcoatNormal',
    'sheen',
    'transmission',
    'thickness',
    'iridescence',
    'anisotropy',
    'lightMap',
];

export type EmissiveLike = {
    color: unknown;
    strength: number;
    texture?: unknown;
};

export type SpecularGroupLike = {
    factor: number;
    color: unknown;
    texture?: unknown;
};

export type ClearcoatLike = {
    factor: number;
    roughness: number;
    normalScale: number;
    texture?: unknown;
    roughnessTexture?: unknown;
    normalTexture?: unknown;
};

export type SheenLike = {
    color: unknown;
    roughness: number;
    texture?: unknown;
};

export type TransmissionLike = {
    factor: number;
    thickness: number;
    attenuationDistance: number;
    attenuationColor: unknown;
    texture?: unknown;
    thicknessTexture?: unknown;
};

export type IridescenceLike = {
    factor: number;
    ior: number;
    thicknessMinimum: number;
    thicknessMaximum: number;
    texture?: unknown;
};

export type AnisotropyLike = {
    strength: number;
    rotation: number;
    texture?: unknown;
};

export type LightMapLike = {
    intensity: number;
    texture?: unknown;
};

export type UvTransformLike = {
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
};

type MaterialTexturesLike = {
    [slot: string]: unknown;
};

type MaterialDataLike = {
    uvTransformRow0?: unknown;
    bands?: number;
    specularSize?: number;
    rimPower?: number;
    rimIntensity?: number;
};

export type Material3DLike = {
    destroyed?: boolean;
    label?: unknown;
    baseColor: unknown;
    alpha: number;
    alphaMode: string;
    alphaCutoff: number;
    metallic?: number;
    roughness?: number;
    normalScale?: number;
    occlusionStrength?: number;
    ior?: number;
    shininess?: number;
    specularColor?: unknown;
    specularStrength?: number;
    doubleSided?: boolean;
    flatShading?: boolean;
    fog?: boolean;
    vertexColors?: boolean;
    emissive?: EmissiveLike;
    specular?: SpecularGroupLike;
    clearcoat?: ClearcoatLike;
    sheen?: SheenLike;
    transmission?: TransmissionLike;
    iridescence?: IridescenceLike;
    anisotropy?: AnisotropyLike;
    lightMap?: LightMapLike;
    uvTransform?: UvTransformLike | null;
    data?: MaterialDataLike;
    textures?: MaterialTexturesLike;
    constructor?: { name?: string; EMPTY?: unknown };
    _textureInput?: (slot: string) => unknown;
};

type MeshMaterialHost = PixiNode & {
    material?: unknown;
    invalidate?: () => void;
};

function asHost(node: PixiNode): MeshMaterialHost
{
    return node as MeshMaterialHost;
}

function isEmptyMaterial(material: Material3DLike): boolean
{
    const empty = material.constructor?.EMPTY;

    return empty !== undefined && empty !== null && empty === material;
}

function materialCtorName(material: Material3DLike): string
{
    return material.constructor?.name ?? '';
}

function isColorSourceLike(value: unknown): boolean
{
    if (typeof value === 'number')
    {
        return Number.isFinite(value);
    }

    if (typeof value === 'string')
    {
        return value.trim() !== '';
    }

    if (Array.isArray(value))
    {
        return value.length >= 3
            && value.length <= 4
            && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry));
    }

    if (
        value instanceof Float32Array
        || value instanceof Uint8Array
        || value instanceof Uint8ClampedArray
    )
    {
        return value.length >= 3 && value.length <= 4;
    }

    if (!value || typeof value !== 'object')
    {
        return false;
    }

    const record = value as Record<string, unknown>;

    return typeof record.toNumber === 'function' || typeof record.toHex === 'function';
}

function isUvTransformLike(value: unknown): value is UvTransformLike
{
    if (!value || typeof value !== 'object')
    {
        return false;
    }

    const matrix = value as UvTransformLike;

    return typeof matrix.a === 'number'
        && typeof matrix.b === 'number'
        && typeof matrix.c === 'number'
        && typeof matrix.d === 'number'
        && typeof matrix.tx === 'number'
        && typeof matrix.ty === 'number';
}

function isMaterial3DLike(value: unknown): value is Material3DLike
{
    if (!value || typeof value !== 'object')
    {
        return false;
    }

    const material = value as Material3DLike;

    if (material.destroyed === true)
    {
        return false;
    }

    if (!isColorSourceLike(material.baseColor))
    {
        return false;
    }

    if (typeof material.alpha !== 'number')
    {
        return false;
    }

    if (typeof material.alphaMode !== 'string' || !MATERIAL_ALPHA_MODES.has(material.alphaMode))
    {
        return false;
    }

    if (typeof material.alphaCutoff !== 'number')
    {
        return false;
    }

    return !isEmptyMaterial(material);
}

export function readMaterial3D(node: PixiNode | null | undefined): Material3DLike | null
{
    if (!node)
    {
        return null;
    }

    const material = asHost(node).material;

    return isMaterial3DLike(material) ? material : null;
}

export function materialKind(material: Material3DLike): MaterialKind
{
    const name = materialCtorName(material);

    if (name === 'Material3D')
    {
        return 'pbr';
    }

    if (name === 'PhongMaterial')
    {
        return 'phong';
    }

    if (name === 'FlatMaterial')
    {
        return 'flat';
    }

    if (name === 'ToonMaterial')
    {
        return 'toon';
    }

    if (typeof material.metallic === 'number' && typeof material.roughness === 'number')
    {
        return 'pbr';
    }

    if (typeof material.shininess === 'number')
    {
        return 'phong';
    }

    const data = material.data;

    if (data && typeof data.bands === 'number')
    {
        return 'toon';
    }

    return 'other';
}

function readTypedGroup<T extends object>(
    value: T | null | undefined,
    accepts: (record: T) => boolean,
): T | null
{
    if (value === undefined || value === null || typeof value !== 'object')
    {
        return null;
    }

    if (!accepts(value))
    {
        return null;
    }

    return value;
}

export function readEmissive(material: Material3DLike): EmissiveLike | null
{
    return readTypedGroup(material.emissive, (record) => typeof record.strength === 'number');
}

export function readSpecularGroup(material: Material3DLike): SpecularGroupLike | null
{
    return readTypedGroup(material.specular, (record) => typeof record.factor === 'number');
}

export function readClearcoat(material: Material3DLike): ClearcoatLike | null
{
    return readTypedGroup(
        material.clearcoat,
        (record) => typeof record.factor === 'number' && typeof record.roughness === 'number',
    );
}

export function readSheen(material: Material3DLike): SheenLike | null
{
    return readTypedGroup(material.sheen, (record) => typeof record.roughness === 'number');
}

export function readTransmission(material: Material3DLike): TransmissionLike | null
{
    return readTypedGroup(
        material.transmission,
        (record) => typeof record.factor === 'number' && typeof record.thickness === 'number',
    );
}

export function readIridescence(material: Material3DLike): IridescenceLike | null
{
    return readTypedGroup(
        material.iridescence,
        (record) => typeof record.factor === 'number' && typeof record.ior === 'number',
    );
}

export function readAnisotropy(material: Material3DLike): AnisotropyLike | null
{
    return readTypedGroup(
        material.anisotropy,
        (record) => typeof record.strength === 'number' && typeof record.rotation === 'number',
    );
}

export function readLightMap(material: Material3DLike): LightMapLike | null
{
    return readTypedGroup(material.lightMap, (record) => typeof record.intensity === 'number');
}

export function materialSupportsUvTransform(material: Material3DLike): boolean
{
    const data = material.data;

    return !!data && typeof data === 'object' && 'uvTransformRow0' in data;
}

export function readUvTransform(material: Material3DLike): UvTransformLike
{
    const current = material.uvTransform;

    if (isUvTransformLike(current))
    {
        return current;
    }

    return { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
}

export function writeUvTransform(material: Material3DLike, patch: Partial<UvTransformLike>)
{
    if (!materialSupportsUvTransform(material))
    {
        return;
    }

    const current = readUvTransform(material);

    material.uvTransform = {
        a  : patch.a ?? current.a,
        b  : patch.b ?? current.b,
        c  : patch.c ?? current.c,
        d  : patch.d ?? current.d,
        tx : patch.tx ?? current.tx,
        ty : patch.ty ?? current.ty,
    };
}

export function readToonData(material: Material3DLike): MaterialDataLike | null
{
    if (materialKind(material) !== 'toon')
    {
        return null;
    }

    const data = material.data;

    if (!data || typeof data !== 'object')
    {
        return null;
    }

    return data;
}

export function invalidateMaterialHost(node: PixiNode)
{
    const host = asHost(node);

    if (typeof host.invalidate === 'function')
    {
        host.invalidate();
    }
}

export function materialHasTextureSlot(material: Material3DLike, slot: MaterialTextureSlot): boolean
{
    const textures = material.textures;

    if (!textures || typeof textures !== 'object')
    {
        return false;
    }

    try
    {
        return slot in textures;
    }
    catch
    {
        return false;
    }
}

function readMaterialTexture(
    material: Material3DLike,
    slot: MaterialTextureSlot,
): PixiTexture | undefined
{
    if (!materialHasTextureSlot(material, slot))
    {
        return undefined;
    }

    try
    {
        const value = material.textures?.[slot];

        return isPixiTexture(value) ? value : undefined;
    }
    catch
    {
        return undefined;
    }
}

export function materialTextureName(
    material: Material3DLike,
    slot: MaterialTextureSlot,
    win: PageGlobals = globalThis as PageGlobals,
): string
{
    return textureNameOf(readMaterialTexture(material, slot), win);
}

export function materialTextureUvSet(
    material: Material3DLike,
    slot: MaterialTextureSlot,
): string | undefined
{
    if (!materialHasTextureSlot(material, slot))
    {
        return undefined;
    }

    try
    {
        const input = typeof material._textureInput === 'function'
            ? material._textureInput(slot)
            : undefined;

        if (input === undefined || input === null || isPixiTexture(input))
        {
            return '0';
        }

        if (typeof input === 'object')
        {
            const uvSet = (input as { uvSet?: unknown }).uvSet;

            if (typeof uvSet === 'number')
            {
                return String(uvSet);
            }
        }

        return '0';
    }
    catch
    {
        return '0';
    }
}

export function setMaterialTextureByName(
    material: Material3DLike,
    slot: MaterialTextureSlot,
    name: string,
    win: PageGlobals = globalThis as PageGlobals,
): boolean
{
    if (!materialHasTextureSlot(material, slot))
    {
        return false;
    }

    const next = resolveTextureByName(name, win);

    if (!next)
    {
        return false;
    }

    const current = readMaterialTexture(material, slot);

    if (current === next)
    {
        return true;
    }

    try
    {
        if (!material.textures)
        {
            return false;
        }

        material.textures[slot] = next;

        return true;
    }
    catch
    {
        return false;
    }
}
