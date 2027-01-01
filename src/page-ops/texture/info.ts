import { readPixiRenderer } from '../pixi-hooks';
import { atlasFrameOf, atlasNameForTexture } from './atlas';
import { isPixiTexture, textureBaseTexture } from './is-texture';

import type { PageGlobals, PixiRendererHandle, PixiTexture, PixiTextureGpuData, PixiTextureStyle } from '../pixi-node';

export type TextureInfo = {
    width?: number;
    height?: number;
    format?: string;
    mem?: string;
    mipmapLevels?: number;
    minFilter?: string;
    magFilter?: string;
    wrap?: string;
    wrapS?: string;
    wrapT?: string;
    wrapR?: string;
    anisotropy?: number;
    internalFormat?: string;
    atlas?: string;
    frameX?: number;
    frameY?: number;
    frameWidth?: number;
    frameHeight?: number;
};

type TextureMem = {
    base: number;
    mipmap: number;
};

const UNCOMPRESSED_BYTES: Record<string, number> = {
    r8unorm           : 1,
    r8snorm           : 1,
    r8uint            : 1,
    r8sint            : 1,
    r16uint           : 2,
    r16sint           : 2,
    r16float          : 2,
    rg8unorm          : 2,
    rg8snorm          : 2,
    rg8uint           : 2,
    rg8sint           : 2,
    r32uint           : 4,
    r32sint           : 4,
    r32float          : 4,
    rg16uint          : 4,
    rg16sint          : 4,
    rg16float         : 4,
    rgba8unorm        : 4,
    'rgba8unorm-srgb' : 4,
    rgba8snorm        : 4,
    rgba8uint         : 4,
    rgba8sint         : 4,
    bgra8unorm        : 4,
    'bgra8unorm-srgb' : 4,
    rgb9e5ufloat      : 4,
    rgb10a2unorm      : 4,
    rg11b10ufloat     : 4,
    rg32uint          : 8,
    rg32sint          : 8,
    rg32float         : 8,
    rgba16uint        : 8,
    rgba16sint        : 8,
    rgba16float       : 8,
    rgba32uint        : 16,
    rgba32sint        : 16,
    rgba32float       : 16,
};

const GL_FORMAT_NAMES: Record<number, string> = {
    6402  : 'DEPTH_COMPONENT',
    6406  : 'ALPHA',
    6407  : 'RGB',
    6408  : 'RGBA',
    6409  : 'LUMINANCE',
    6410  : 'LUMINANCE_ALPHA',
    32819 : 'UNSIGNED_SHORT_4_4_4_4',
    32820 : 'UNSIGNED_SHORT_5_5_5_1',
    33635 : 'UNSIGNED_SHORT_5_6_5',
    32854 : 'RGBA4',
    32855 : 'RGB5_A1',
    32856 : 'RGBA8',
    32849 : 'RGB8',
    35905 : 'SRGB8',
    36194 : 'RGB565',
    34041 : 'DEPTH_STENCIL',
    34836 : 'RGBA32F',
    34837 : 'RGB32F',
    34842 : 'RGBA16F',
    34843 : 'RGB16F',
    35898 : 'R11F_G11F_B10F',
    35901 : 'RGB9_E5',
    36220 : 'RGBA8UI',
    36221 : 'RGB8UI',
    33321 : 'R8',
    33323 : 'RG8',
    33325 : 'R16F',
    33326 : 'R32F',
    33327 : 'RG16F',
    33328 : 'RG32F',
    33330 : 'R8UI',
    35904 : 'SRGB_EXT',
    35906 : 'SRGB_ALPHA_EXT',
    33776 : 'COMPRESSED_RGB_S3TC_DXT1_EXT',
    33778 : 'COMPRESSED_RGBA_S3TC_DXT3_EXT',
    33779 : 'COMPRESSED_RGBA_S3TC_DXT5_EXT',
    37488 : 'COMPRESSED_R11_EAC',
    37489 : 'COMPRESSED_SIGNED_R11_EAC',
    37490 : 'COMPRESSED_RG11_EAC',
    37491 : 'COMPRESSED_SIGNED_RG11_EAC',
    37492 : 'COMPRESSED_RGB8_ETC2',
    37493 : 'COMPRESSED_RGBA8_ETC2_EAC',
    37494 : 'COMPRESSED_SRGB8_ETC2',
    37495 : 'COMPRESSED_SRGB8_ALPHA8_ETC2_EAC',
    37496 : 'COMPRESSED_RGB8_PUNCHTHROUGH_ALPHA1_ETC2',
    37497 : 'COMPRESSED_SRGB8_PUNCHTHROUGH_ALPHA1_ETC2',
    35840 : 'COMPRESSED_RGB_PVRTC_4BPPV1_IMG',
    35842 : 'COMPRESSED_RGBA_PVRTC_4BPPV1_IMG',
    35841 : 'COMPRESSED_RGB_PVRTC_2BPPV1_IMG',
    35843 : 'COMPRESSED_RGBA_PVRTC_2BPPV1_IMG',
    36196 : 'COMPRESSED_RGB_ETC1_WEBGL',
    35986 : 'COMPRESSED_RGB_ATC_WEBGL',
    34798 : 'COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL',
};

const V7_BYTES_PER_FORMAT: Record<number, number> = {
    33321 : 1,
    33325 : 2,
    33326 : 4,
    33330 : 1,
    33323 : 2,
    33327 : 4,
    33328 : 8,
    6406  : 1,
    6407  : 3,
    6408  : 4,
    6409  : 1,
    6410  : 2,
    6402  : 1,
    34041 : 2,
    35904 : 3,
    35906 : 4,
    32849 : 3,
    35905 : 3,
    36194 : 2,
    35898 : 4,
    35901 : 2,
    34843 : 6,
    34837 : 12,
    36221 : 3,
    32856 : 4,
    32854 : 2,
    32855 : 2,
    34842 : 8,
    34836 : 16,
    36220 : 4,
};

function resolvePixiRenderer(win: PageGlobals): PixiRendererHandle | undefined
{
    return readPixiRenderer(win);
}

function finiteNumber(value: unknown): number | undefined
{
    if (typeof value === 'number' && Number.isFinite(value))
    {
        return value;
    }

    return undefined;
}

function nonEmptyString(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
}

function glName(value: unknown): string | undefined
{
    const asString = nonEmptyString(value);

    if (asString !== undefined)
    {
        return asString;
    }

    const asNumber = finiteNumber(value);

    if (asNumber === undefined)
    {
        return undefined;
    }

    return GL_FORMAT_NAMES[asNumber] ?? String(asNumber);
}

export function formatSize(bytes: number): string
{
    if (bytes < 1024)
    {
        return `${bytes} B`;
    }

    if (bytes < 1024 * 1024)
    {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMem(mem: TextureMem): string | undefined
{
    if (!Number.isFinite(mem.base) || mem.base < 0)
    {
        return undefined;
    }

    if (mem.mipmap > 0)
    {
        return `${formatSize(mem.base)} + ${formatSize(mem.mipmap)}`;
    }

    return formatSize(mem.base);
}

function mipLevelsFromSize(width: number, height: number): number
{
    const maxSide = Math.max(width, height);

    if (maxSide < 1)
    {
        return 1;
    }

    return Math.floor(Math.log2(maxSide)) + 1;
}

function mipChainBytes(width: number, height: number, bytesPerPixel: number, lodCap?: number): number
{
    let total = 0;
    let w = width;
    let h = height;
    let lod = 0;

    while ((w > 1 || h > 1) && (lodCap === undefined || lod < lodCap))
    {
        w = Math.max(1, Math.floor(w / 2));
        h = Math.max(1, Math.floor(h / 2));
        total += w * h * bytesPerPixel;
        lod += 1;
    }

    return total;
}

function isUint8ArrayList(value: unknown): value is Array<Uint8Array>
{
    if (!Array.isArray(value) || value.length === 0)
    {
        return false;
    }

    return value.every((entry) => entry instanceof Uint8Array);
}

function sourceResolution(texture: PixiTexture): number
{
    const candidates: Array<number | undefined> = [
        texture.source?.resolution,
        texture.source?._resolution,
    ];

    if (texture.source === undefined)
    {
        candidates.push(textureBaseTexture(texture)?.resolution);
    }

    for (const value of candidates)
    {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0)
        {
            return value;
        }
    }

    return 1;
}

function v8PixelSize(texture: PixiTexture): { width: number; height: number } | undefined
{
    const source = texture.source;

    if (source === undefined)
    {
        return undefined;
    }

    const pixelWidth = finiteNumber(source.pixelWidth);
    const pixelHeight = finiteNumber(source.pixelHeight);

    if (pixelWidth !== undefined && pixelHeight !== undefined)
    {
        return { width: pixelWidth, height: pixelHeight };
    }

    const resolution = sourceResolution(texture);
    const width = finiteNumber(source.width);
    const height = finiteNumber(source.height);

    if (width === undefined || height === undefined)
    {
        return undefined;
    }

    return {
        width  : width * resolution,
        height : height * resolution,
    };
}

function v7PixelSize(texture: PixiTexture): { width: number; height: number } | undefined
{
    const base = textureBaseTexture(texture);

    if (base === undefined)
    {
        return undefined;
    }

    const realWidth = finiteNumber(base.realWidth);
    const realHeight = finiteNumber(base.realHeight);

    if (realWidth !== undefined && realHeight !== undefined)
    {
        return { width: realWidth, height: realHeight };
    }

    const resolution = sourceResolution(texture);
    const width = finiteNumber(base.width);
    const height = finiteNumber(base.height);

    if (width === undefined || height === undefined)
    {
        return undefined;
    }

    return {
        width  : width * resolution,
        height : height * resolution,
    };
}

function v8BytesPerPixel(format: string | undefined): number
{
    if (format === undefined)
    {
        return 4;
    }

    return UNCOMPRESSED_BYTES[format] ?? 4;
}

function v7FormatNumber(texture: PixiTexture): number | undefined
{
    const base = textureBaseTexture(texture);
    const resourceFormat = finiteNumber(base?.resource?.format);

    if (resourceFormat !== undefined)
    {
        return resourceFormat;
    }

    return finiteNumber(base?.format);
}

function v7TypeNumber(texture: PixiTexture): number | undefined
{
    const base = textureBaseTexture(texture);
    const resourceType = finiteNumber(base?.resource?.type);

    if (resourceType !== undefined)
    {
        return resourceType;
    }

    return finiteNumber(base?.type);
}

function v7BytesPerPixel(texture: PixiTexture): number
{
    let format = v7FormatNumber(texture);
    const type = v7TypeNumber(texture);

    if (format === 6408)
    {
        if (type === 5126)
        {
            format = 34836;
        }
        else if (type === 36193)
        {
            format = 34842;
        }
        else if (type === 32819)
        {
            format = 32854;
        }
        else if (type === 32820)
        {
            format = 32855;
        }
    }

    if (format === 6407 && type === 33635)
    {
        format = 36194;
    }

    if (format === undefined)
    {
        return 4;
    }

    return V7_BYTES_PER_FORMAT[format] ?? 4;
}

function v8CompressedBuffers(texture: PixiTexture): Array<Uint8Array> | undefined
{
    const source = texture.source;

    if (source === undefined)
    {
        return undefined;
    }

    if (isUint8ArrayList(source.resource))
    {
        return source.resource;
    }

    if (source.uploadMethodId === 'compressed' && Array.isArray(source.resource))
    {
        const buffers: Array<Uint8Array> = [];

        for (const entry of source.resource)
        {
            if (entry instanceof Uint8Array)
            {
                buffers.push(entry);
            }
        }

        return buffers.length > 0 ? buffers : undefined;
    }

    return undefined;
}

function v7CompressedLevelBytes(texture: PixiTexture): Array<number> | undefined
{
    const buffers = textureBaseTexture(texture)?.resource?.levelBuffers;

    if (!Array.isArray(buffers) || buffers.length === 0)
    {
        return undefined;
    }

    const sizes: Array<number> = [];

    for (const entry of buffers)
    {
        const byteLength = finiteNumber(entry?.levelBuffer?.byteLength);

        if (byteLength === undefined)
        {
            return undefined;
        }

        sizes.push(byteLength);
    }

    return sizes;
}

function v8MipLevelCount(texture: PixiTexture, width: number, height: number): number
{
    const source = texture.source;
    const counted = finiteNumber(source?.mipLevelCount);
    const generated = source?.autoGenerateMipmaps === true
        ? mipLevelsFromSize(width, height)
        : 1;

    if (counted !== undefined && counted > 1)
    {
        return counted;
    }

    if (generated > 1)
    {
        return generated;
    }

    if (counted !== undefined && counted > 0)
    {
        return counted;
    }

    return 1;
}

function isPowerOfTwo(value: number): boolean
{
    return value > 0 && (value & (value - 1)) === 0;
}

function v7MipmapOff(texture: PixiTexture, width: number, height: number): boolean
{
    const mipmap = textureBaseTexture(texture)?.mipmap;

    if (mipmap === 0 || mipmap === 'OFF' || mipmap === 'off')
    {
        return true;
    }

    if (
        (mipmap === 1 || mipmap === 'POW2' || mipmap === 'pow2')
        && (isPowerOfTwo(width) === false || isPowerOfTwo(height) === false)
    )
    {
        return true;
    }

    return false;
}

function v7MipLevelCount(texture: PixiTexture, width: number, height: number): number
{
    const levels = finiteNumber(textureBaseTexture(texture)?.resource?.levels);

    if (levels !== undefined && levels > 0)
    {
        return levels;
    }

    if (v7MipmapOff(texture, width, height))
    {
        return 1;
    }

    return mipLevelsFromSize(width, height);
}

function v8Mem(texture: PixiTexture, width: number, height: number): TextureMem
{
    const compressed = v8CompressedBuffers(texture);

    if (compressed !== undefined)
    {
        let mipmap = 0;

        for (let i = 1; i < compressed.length; i++)
        {
            mipmap += compressed[i].byteLength;
        }

        return {
            base: compressed[0]?.byteLength ?? 0,
            mipmap,
        };
    }

    const bytes = v8BytesPerPixel(nonEmptyString(texture.source?.format));
    const mipLevelCount = v8MipLevelCount(texture, width, height);
    const generate = texture.source?.autoGenerateMipmaps === true;
    let mipmap = 0;

    if (generate || mipLevelCount > 1)
    {
        mipmap = mipChainBytes(width, height, bytes, Math.max(0, mipLevelCount - 1));
    }

    return {
        base: width * height * bytes,
        mipmap,
    };
}

function v7Mem(texture: PixiTexture, width: number, height: number): TextureMem
{
    const compressed = v7CompressedLevelBytes(texture);

    if (compressed !== undefined)
    {
        let mipmap = 0;

        for (let i = 1; i < compressed.length; i++)
        {
            mipmap += compressed[i];
        }

        return {
            base: compressed[0] ?? 0,
            mipmap,
        };
    }

    const bytes = v7BytesPerPixel(texture);
    const mipmap = v7MipmapOff(texture, width, height) ? 0 : mipChainBytes(width, height, bytes);

    return {
        base: width * height * bytes,
        mipmap,
    };
}

function v8FilterName(value: unknown): string | undefined
{
    const named = nonEmptyString(value);

    if (named !== undefined)
    {
        return named;
    }

    if (value === 0)
    {
        return 'nearest';
    }

    if (value === 1)
    {
        return 'linear';
    }

    return undefined;
}

function v7FilterName(value: unknown): string | undefined
{
    if (value === 0 || value === 'nearest' || value === 'NEAREST')
    {
        return 'NEAREST';
    }

    if (value === 1 || value === 'linear' || value === 'LINEAR')
    {
        return 'LINEAR';
    }

    return nonEmptyString(value);
}

function v7WrapName(value: unknown): string | undefined
{
    if (value === 33071 || value === 'clamp' || value === 'CLAMP')
    {
        return 'CLAMP';
    }

    if (value === 10497 || value === 'repeat' || value === 'REPEAT')
    {
        return 'REPEAT';
    }

    if (value === 33648 || value === 'mirrored-repeat' || value === 'MIRRORED_REPEAT')
    {
        return 'MIRRORED_REPEAT';
    }

    return nonEmptyString(value);
}

function wrapFields(
    u: string | undefined,
    v: string | undefined,
    w: string | undefined,
): Pick<TextureInfo, 'wrap' | 'wrapS' | 'wrapT' | 'wrapR'>
{
    if (u !== undefined && v !== undefined && (w === undefined || w === u) && u === v)
    {
        return { wrap: u };
    }

    const fields: Pick<TextureInfo, 'wrap' | 'wrapS' | 'wrapT' | 'wrapR'> = {};

    if (u !== undefined)
    {
        fields.wrapS = u;
    }

    if (v !== undefined)
    {
        fields.wrapT = v;
    }

    if (w !== undefined)
    {
        fields.wrapR = w;
    }

    return fields;
}

function sourceStyle(texture: PixiTexture): PixiTextureStyle | undefined
{
    const style = texture.source?.style;

    if (style === undefined || typeof style !== 'object')
    {
        return undefined;
    }

    return style;
}

function gpuDataEntry(
    table: Record<string, PixiTextureGpuData | undefined> | undefined,
    key: number | undefined,
): PixiTextureGpuData | undefined
{
    if (table === undefined || key === undefined)
    {
        return undefined;
    }

    return table[String(key)];
}

function readInternalFormat(texture: PixiTexture, win: PageGlobals): string | undefined
{
    const renderer = resolvePixiRenderer(win);

    if (renderer === undefined)
    {
        return undefined;
    }

    if (texture.source !== undefined && typeof texture.source === 'object')
    {
        const gpu = gpuDataEntry(texture.source._gpuData, finiteNumber(renderer.uid));

        return glName(gpu?.internalFormat ?? gpu?.format);
    }

    const base = textureBaseTexture(texture);
    const gpu = gpuDataEntry(base?._glTextures, finiteNumber(renderer.CONTEXT_UID));

    return glName(gpu?.internalFormat ?? gpu?.format);
}

function applyAtlasFrame(info: TextureInfo, texture: PixiTexture, win: PageGlobals)
{
    const frame = atlasFrameOf(texture);

    if (frame === undefined)
    {
        return;
    }

    const atlas = atlasNameForTexture(texture, win);

    if (atlas !== undefined)
    {
        info.atlas = atlas;
    }

    info.frameX = frame.x;
    info.frameY = frame.y;
    info.frameWidth = frame.width;
    info.frameHeight = frame.height;
}

function v8Format(texture: PixiTexture): string | undefined
{
    return nonEmptyString(texture.source?.format);
}

function v7Format(texture: PixiTexture): string | undefined
{
    const base = textureBaseTexture(texture);
    const resourceNamed = glName(base?.resource?.format);

    if (resourceNamed !== undefined)
    {
        return resourceNamed;
    }

    return glName(base?.format);
}

function infoFromV8(texture: PixiTexture, win: PageGlobals): TextureInfo | null
{
    const size = v8PixelSize(texture);

    if (size === undefined)
    {
        return null;
    }

    const style = sourceStyle(texture);
    const info: TextureInfo = {
        width          : size.width,
        height         : size.height,
        format         : v8Format(texture),
        mem            : formatMem(v8Mem(texture, size.width, size.height)),
        mipmapLevels   : v8MipLevelCount(texture, size.width, size.height),
        minFilter      : v8FilterName(style?.minFilter),
        magFilter      : v8FilterName(style?.magFilter),
        anisotropy     : finiteNumber(texture.source?.maxAnisotropy) ?? finiteNumber(style?.maxAnisotropy),
        internalFormat : readInternalFormat(texture, win),
    };

    Object.assign(info, wrapFields(
        nonEmptyString(texture.source?.addressModeU) ?? nonEmptyString(style?.addressModeU),
        nonEmptyString(texture.source?.addressModeV) ?? nonEmptyString(style?.addressModeV),
        nonEmptyString(texture.source?.addressModeW) ?? nonEmptyString(style?.addressModeW),
    ));

    applyAtlasFrame(info, texture, win);

    return info;
}

function infoFromV7(texture: PixiTexture, win: PageGlobals): TextureInfo | null
{
    const size = v7PixelSize(texture);

    if (size === undefined)
    {
        return null;
    }

    const filter = v7FilterName(textureBaseTexture(texture)?.scaleMode);
    const wrap = v7WrapName(textureBaseTexture(texture)?.wrapMode);
    const info: TextureInfo = {
        width          : size.width,
        height         : size.height,
        format         : v7Format(texture),
        mem            : formatMem(v7Mem(texture, size.width, size.height)),
        mipmapLevels   : v7MipLevelCount(texture, size.width, size.height),
        minFilter      : filter,
        magFilter      : filter,
        anisotropy     : finiteNumber(textureBaseTexture(texture)?.anisotropicLevel),
        internalFormat : readInternalFormat(texture, win),
    };

    if (wrap !== undefined)
    {
        info.wrap = wrap;
    }

    applyAtlasFrame(info, texture, win);

    return info;
}

export function textureMemoryBytes(
    texture: PixiTexture | null | undefined,
): { base: number; mipmap: number } | null
{
    if (texture === undefined || texture === null || !isPixiTexture(texture))
    {
        return null;
    }

    if (texture.source !== undefined && typeof texture.source === 'object')
    {
        const size = v8PixelSize(texture);

        if (size === undefined)
        {
            return null;
        }

        return v8Mem(texture, size.width, size.height);
    }

    if (textureBaseTexture(texture) !== undefined)
    {
        const size = v7PixelSize(texture);

        if (size === undefined)
        {
            return null;
        }

        return v7Mem(texture, size.width, size.height);
    }

    return null;
}

export function textureInfo(
    texture: PixiTexture | null | undefined,
    win: PageGlobals = globalThis as PageGlobals,
): TextureInfo | null
{
    if (texture === undefined || texture === null || !isPixiTexture(texture))
    {
        return null;
    }

    if (texture.source !== undefined && typeof texture.source === 'object')
    {
        return infoFromV8(texture, win);
    }

    if (textureBaseTexture(texture) !== undefined)
    {
        return infoFromV7(texture, win);
    }

    return null;
}
