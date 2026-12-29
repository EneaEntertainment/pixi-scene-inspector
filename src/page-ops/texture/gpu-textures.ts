import { finiteNumber } from '../geometry';
import { readPixiRenderer } from '../pixi-hooks';
import { findRoot } from '../root';
import { textureInfo, textureMemoryBytes } from './info';
import { isPixiTexture } from './is-texture';

import type {
    PageGlobals,
    PixiNode,
    PixiRendererHandle,
    PixiTexture,
    PixiTextureSource,
} from '../pixi-node';

export type GpuTextureRow = {
    uid: number | undefined;
    name: string;
    width: number | undefined;
    height: number | undefined;
    format: string | undefined;
    mem: string | undefined;
    memBytes: number;
    mipmapLevels: number | undefined;
    texture: PixiTexture;
};

export type GpuTextureSnapshot = {
    rows: Array<GpuTextureRow>;
    count: number;
    baseBytes: number;
    mipmapBytes: number;
};

type TextureCtor = {
    new (value: unknown): unknown;
    from?: (value: unknown, skipCache?: boolean) => unknown;
};

type GpuTextureBuild = {
    row: GpuTextureRow;
    base: number;
    mipmap: number;
};

const texturesFromSource = new WeakMap<object, PixiTexture>();
const texturesFromBase = new WeakMap<object, PixiTexture>();

function nonEmptyString(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
}

function isObject(value: unknown): value is Record<string, unknown>
{
    return typeof value === 'object' && value !== null;
}

function listedFromUnknown(value: unknown): Array<unknown> | null
{
    if (Array.isArray(value))
    {
        return value;
    }

    if (!isObject(value))
    {
        return null;
    }

    if (Array.isArray(value.items) || isObject(value.items))
    {
        if (Array.isArray(value.items))
        {
            return value.items;
        }

        return Object.values(value.items);
    }

    return Object.values(value);
}

function listedManagedSources(renderer: PixiRendererHandle): Array<unknown> | null
{
    const textureSystem = renderer.texture;

    if (textureSystem === undefined)
    {
        return null;
    }

    if (Array.isArray(textureSystem.managedTextures))
    {
        return [...textureSystem.managedTextures];
    }

    return listedFromUnknown(textureSystem._managedTextures);
}

function nodeChildren(node: PixiNode): Array<PixiNode>
{
    if (Array.isArray(node.children))
    {
        return node.children;
    }

    if (node.children !== undefined && Array.isArray(node.children.list))
    {
        return node.children.list;
    }

    if (Array.isArray(node.list))
    {
        return node.list;
    }

    return [];
}

function textureCtorFromValue(value: unknown): TextureCtor | undefined
{
    if (!isObject(value))
    {
        return undefined;
    }

    const ctor = value.constructor;

    if (typeof ctor !== 'function')
    {
        return undefined;
    }

    return ctor as TextureCtor;
}

function findTextureCtor(node: PixiNode | null | undefined, seen: Set<PixiNode>): TextureCtor | undefined
{
    if (node === undefined || node === null || seen.has(node))
    {
        return undefined;
    }

    seen.add(node);

    const fromTexture = textureCtorFromValue(node.texture);

    if (fromTexture !== undefined)
    {
        return fromTexture;
    }

    const root = node._view3d?.root;

    if (root !== undefined && root !== node)
    {
        const fromRoot = findTextureCtor(root, seen);

        if (fromRoot !== undefined)
        {
            return fromRoot;
        }
    }

    for (const child of nodeChildren(node))
    {
        const found = findTextureCtor(child, seen);

        if (found !== undefined)
        {
            return found;
        }
    }

    return undefined;
}

function hasTextureStatics(value: unknown): value is TextureCtor
{
    if (typeof value !== 'function')
    {
        return false;
    }

    const ctor = value as TextureCtor;

    return typeof ctor.from === 'function' && 'WHITE' in ctor;
}

function baseTextureCtor(ctor: TextureCtor): TextureCtor
{
    let current: TextureCtor = ctor;

    while (hasTextureStatics(current))
    {
        const parent: unknown = Object.getPrototypeOf(current);

        if (!hasTextureStatics(parent))
        {
            return current;
        }

        current = parent;
    }

    return ctor;
}

function resolveTextureCtor(win: PageGlobals): TextureCtor | undefined
{
    const pixiTexture = win.PIXI?.Texture;

    if (typeof pixiTexture === 'function')
    {
        return pixiTexture as TextureCtor;
    }

    const foundRoot = findRoot(win);

    if (foundRoot === null)
    {
        return undefined;
    }

    const found = findTextureCtor(foundRoot.root, new Set<PixiNode>());

    if (found === undefined)
    {
        return undefined;
    }

    return baseTextureCtor(found);
}

function liveCachedTexture(
    cache: WeakMap<object, PixiTexture>,
    key: object,
): PixiTexture | undefined
{
    const cached = cache.get(key);

    if (cached === undefined)
    {
        return undefined;
    }

    if (cached.destroyed === true)
    {
        cache.delete(key);

        return undefined;
    }

    return cached;
}

function textureFromCtor(Ctor: TextureCtor, value: unknown): PixiTexture | undefined
{
    try
    {
        const created = new Ctor(value);

        if (isPixiTexture(created))
        {
            return created;
        }
    }
    catch
    {
        return undefined;
    }

    return undefined;
}

function textureFromSourceCtor(Ctor: TextureCtor, source: PixiTextureSource): PixiTexture | undefined
{
    const fromSource = textureFromCtor(Ctor, source);

    if (fromSource !== undefined)
    {
        return fromSource;
    }

    return textureFromCtor(Ctor, { source });
}

function textureFromSource(source: PixiTextureSource, win: PageGlobals): PixiTexture
{
    const cached = liveCachedTexture(texturesFromSource, source);

    if (cached !== undefined)
    {
        return cached;
    }

    const ctor = resolveTextureCtor(win);

    if (ctor !== undefined)
    {
        const created = textureFromSourceCtor(ctor, source);

        if (created !== undefined)
        {
            texturesFromSource.set(source, created);

            return created;
        }
    }

    return { source };
}

function textureFromBase(base: NonNullable<PixiTexture['baseTexture']>, win: PageGlobals): PixiTexture
{
    const cached = liveCachedTexture(texturesFromBase, base);

    if (cached !== undefined)
    {
        return cached;
    }

    const ctor = resolveTextureCtor(win);

    if (ctor !== undefined)
    {
        const created = textureFromCtor(ctor, base);

        if (created !== undefined)
        {
            texturesFromBase.set(base, created);

            return created;
        }
    }

    return { baseTexture: base };
}

function isV7BaseTexture(entry: Record<string, unknown>): boolean
{
    if (isObject(entry._glTextures))
    {
        return true;
    }

    if (finiteNumber(entry.realWidth) !== undefined || finiteNumber(entry.realHeight) !== undefined)
    {
        return true;
    }

    return entry.resource !== undefined
        && entry.pixelWidth === undefined
        && entry.uploadMethodId === undefined
        && entry._gpuData === undefined
        && entry.source === undefined;
}

function asTexture(entry: unknown, win: PageGlobals): PixiTexture | null
{
    if (!isObject(entry))
    {
        return null;
    }

    if (entry.destroyed === true)
    {
        return null;
    }

    if (isPixiTexture(entry) && (entry.isTexture === true || isObject(entry.baseTexture)))
    {
        return entry as PixiTexture;
    }

    if (isV7BaseTexture(entry))
    {
        return textureFromBase(entry as NonNullable<PixiTexture['baseTexture']>, win);
    }

    return textureFromSource(entry as PixiTextureSource, win);
}

function sourceOf(texture: PixiTexture): PixiTextureSource | undefined
{
    const source = texture.source;

    if (source === undefined || typeof source !== 'object')
    {
        return undefined;
    }

    return source;
}

function firstCacheId(ids: Array<string> | undefined): string | undefined
{
    if (ids === undefined || ids.length === 0)
    {
        return undefined;
    }

    return nonEmptyString(ids[0]);
}

function rowName(texture: PixiTexture): string
{
    const source = sourceOf(texture);
    const base = texture.baseTexture;
    const label = nonEmptyString(source?.label)
        ?? nonEmptyString(texture.label)
        ?? nonEmptyString(base?.label);

    if (label !== undefined)
    {
        return label;
    }

    const origin = nonEmptyString(source?._sourceOrigin);

    if (origin !== undefined)
    {
        return origin;
    }

    const cacheId = firstCacheId(texture.textureCacheIds) ?? firstCacheId(base?.textureCacheIds);

    if (cacheId !== undefined)
    {
        return cacheId;
    }

    const uid = finiteNumber(source?.uid);

    if (uid !== undefined)
    {
        return String(uid);
    }

    return '(unnamed)';
}

function rowFromTexture(
    texture: PixiTexture,
    win: PageGlobals,
): GpuTextureBuild
{
    const info = textureInfo(texture, win);
    const memory = textureMemoryBytes(texture);
    const source = sourceOf(texture);
    const base = memory?.base ?? 0;
    const mipmap = memory?.mipmap ?? 0;

    return {
        row: {
            uid          : finiteNumber(source?.uid),
            name         : rowName(texture),
            width        : info?.width,
            height       : info?.height,
            format       : info?.format ?? nonEmptyString(source?.format),
            mem          : info?.mem,
            memBytes     : base + mipmap,
            mipmapLevels : info?.mipmapLevels,
            texture,
        },
        base,
        mipmap,
    };
}

export function listManagedGpuTextures(
    win: PageGlobals = globalThis as PageGlobals,
): GpuTextureSnapshot | null
{
    const renderer = readPixiRenderer(win);

    if (renderer === undefined)
    {
        return null;
    }

    const listed = listedManagedSources(renderer);

    if (listed === null)
    {
        return null;
    }

    const rows: Array<GpuTextureRow> = [];
    let baseBytes = 0;
    let mipmapBytes = 0;

    for (const entry of listed)
    {
        if (entry === null || entry === undefined)
        {
            continue;
        }

        const texture = asTexture(entry, win);

        if (texture === null)
        {
            continue;
        }

        const built = rowFromTexture(texture, win);

        rows.push(built.row);
        baseBytes += built.base;
        mipmapBytes += built.mipmap;
    }

    rows.sort((left, right) => right.memBytes - left.memBytes);

    return {
        rows,
        count: rows.length,
        baseBytes,
        mipmapBytes,
    };
}
