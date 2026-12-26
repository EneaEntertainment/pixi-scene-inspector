import { readPixiRenderer } from '../pixi-hooks';
import { resolveTextureCaches } from './cache';
import { isPixiTexture, nodeTexture } from './is-texture';
import { spinePreviewPages } from './spine-preview';

import type { PageGlobals, PixiNode, PixiRendererHandle, PixiTexture } from '../pixi-node';
import type { ResolvedTextureCaches } from './cache';

export type NodePreviewPage = {
    texture: PixiTexture;
    atlas?: string;
};

function resolvePixiRenderer(win: PageGlobals): PixiRendererHandle | undefined
{
    return readPixiRenderer(win);
}

function pixiTextureCtor(win: PageGlobals): { WHITE?: unknown; EMPTY?: unknown } | undefined
{
    const ctor = win.PIXI?.Texture;

    if (!ctor || (typeof ctor !== 'object' && typeof ctor !== 'function'))
    {
        return undefined;
    }

    return ctor as { WHITE?: unknown; EMPTY?: unknown };
}

function textureLabels(texture: PixiTexture): Array<string>
{
    const labels: Array<string> = [];

    if (typeof texture.label === 'string')
    {
        labels.push(texture.label);
    }

    if (typeof texture.source?.label === 'string')
    {
        labels.push(texture.source.label);
    }

    if (typeof texture.baseTexture?.label === 'string')
    {
        labels.push(texture.baseTexture.label);
    }

    return labels;
}

function isPlaceholderTexture(texture: PixiTexture, win: PageGlobals): boolean
{
    const ctor = pixiTextureCtor(win);

    if (ctor !== undefined && (texture === ctor.WHITE || texture === ctor.EMPTY))
    {
        return true;
    }

    for (const label of textureLabels(texture))
    {
        if (label === 'WHITE' || label === 'EMPTY')
        {
            return true;
        }
    }

    return false;
}

export function usableTexture(value: unknown): PixiTexture | undefined
{
    if (!isPixiTexture(value))
    {
        return undefined;
    }

    if (value.label === 'EMPTY')
    {
        return undefined;
    }

    const width = typeof value.width === 'number' ? value.width : value.frame?.width;
    const height = typeof value.height === 'number' ? value.height : value.frame?.height;

    if (typeof width === 'number' && width <= 0)
    {
        return undefined;
    }

    if (typeof height === 'number' && height <= 0)
    {
        return undefined;
    }

    return value;
}

function fontFamilyOf(node: PixiNode): string
{
    const style = node._style ?? node.style;
    const family = style?.fontFamily;

    if (typeof family === 'string' && family.trim() !== '')
    {
        return family.trim();
    }

    if (Array.isArray(family))
    {
        for (const entry of family)
        {
            if (typeof entry === 'string' && entry.trim() !== '')
            {
                return entry.trim();
            }
        }
    }

    if (typeof node.fontName === 'string' && node.fontName.trim() !== '')
    {
        return node.fontName.trim();
    }

    if (typeof node._fontName === 'string' && node._fontName.trim() !== '')
    {
        return node._fontName.trim();
    }

    return '';
}

function isBitmapTextLike(node: PixiNode): boolean
{
    if (node.renderPipeId === 'bitmapText')
    {
        return true;
    }

    if (typeof node.fontName === 'string' || typeof node._fontName === 'string')
    {
        return true;
    }

    if (Array.isArray(node._activePagesMeshData))
    {
        return true;
    }

    const sample = Array.isArray(node.chars) ? node.chars[0] : undefined;

    if (!sample)
    {
        return false;
    }

    return sample.renderPipeId === 'bitmapText'
        || typeof sample.fontName === 'string'
        || typeof sample._fontName === 'string'
        || Array.isArray(sample._activePagesMeshData);
}

function pageTextureOf(page: unknown): PixiTexture | undefined
{
    const direct = usableTexture(page);

    if (direct)
    {
        return direct;
    }

    if (!page || typeof page !== 'object')
    {
        return undefined;
    }

    return usableTexture((page as { texture?: unknown }).texture);
}

function firstFontPageTexture(font: unknown): PixiTexture | undefined
{
    if (!font || typeof font !== 'object')
    {
        return undefined;
    }

    const record = font as {
        pages?: unknown;
        pageTextures?: unknown;
    };

    let pages: Array<unknown> | null = null;

    if (Array.isArray(record.pages))
    {
        pages = record.pages;
    }
    else if (Array.isArray(record.pageTextures))
    {
        pages = record.pageTextures;
    }

    if (!pages)
    {
        return undefined;
    }

    for (const page of pages)
    {
        const texture = pageTextureOf(page);

        if (texture)
        {
            return texture;
        }
    }

    return undefined;
}

function cacheValue(caches: ResolvedTextureCaches, key: string): unknown
{
    if (caches.asset)
    {
        if (typeof caches.asset.get === 'function')
        {
            try
            {
                if (typeof caches.asset.has !== 'function' || caches.asset.has(key))
                {
                    return caches.asset.get(key);
                }
            }
            catch
            {
                return undefined;
            }
        }

        return caches.asset._cache?.get(key);
    }

    if (caches.record)
    {
        return caches.record[key];
    }

    return undefined;
}

function cacheEntries(caches: ResolvedTextureCaches): Array<[unknown, unknown]>
{
    if (caches.asset?._cache && typeof caches.asset._cache.entries === 'function')
    {
        return Array.from(caches.asset._cache.entries());
    }

    if (caches.record)
    {
        return Object.entries(caches.record);
    }

    return [];
}

function bitmapFontFromCache(fontFamily: string, win: PageGlobals): unknown
{
    if (fontFamily === '')
    {
        return undefined;
    }

    const caches = resolveTextureCaches(win);
    const installed = cacheValue(caches, `${fontFamily}-bitmap`);

    if (installed)
    {
        return installed;
    }

    for (const [, value] of cacheEntries(caches))
    {
        if (!value || typeof value !== 'object')
        {
            continue;
        }

        const font = value as {
            fontFamily?: unknown;
            chars?: unknown;
            pages?: unknown;
            pageTextures?: unknown;
        };

        if (!font.chars || (!font.pages && !font.pageTextures))
        {
            continue;
        }

        if (font.fontFamily === fontFamily)
        {
            return font;
        }
    }

    return undefined;
}

function bitmapFontAvailable(fontFamily: string, win: PageGlobals): unknown
{
    if (fontFamily === '')
    {
        return undefined;
    }

    const BitmapFont = win.PIXI?.BitmapFont;

    if (!BitmapFont || (typeof BitmapFont !== 'object' && typeof BitmapFont !== 'function'))
    {
        return undefined;
    }

    const available = (BitmapFont as { available?: unknown }).available;

    if (!available || typeof available !== 'object')
    {
        return undefined;
    }

    return (available as Record<string, unknown>)[fontFamily];
}

const pageTextureBySource = new WeakMap<object, PixiTexture>();

function textureSourceObject(texture: PixiTexture): object | undefined
{
    if (texture.source && typeof texture.source === 'object')
    {
        return texture.source;
    }

    const base = texture.baseTexture;

    if (base && typeof base === 'object')
    {
        return base;
    }

    return undefined;
}

function sourcePixelSize(source: object): { width?: number; height?: number }
{
    const record = source as { width?: unknown; height?: unknown };

    return {
        width  : typeof record.width === 'number' ? record.width : undefined,
        height : typeof record.height === 'number' ? record.height : undefined,
    };
}

function textureCoversSource(texture: PixiTexture, source: object): boolean
{
    const size = sourcePixelSize(source);
    const frame = texture.frame;

    if (size.width === undefined || size.height === undefined)
    {
        return false;
    }

    if (frame === undefined)
    {
        return true;
    }

    return frame.x === 0
        && frame.y === 0
        && frame.width === size.width
        && frame.height === size.height;
}

function fullPageTexture(texture: PixiTexture): PixiTexture
{
    const source = textureSourceObject(texture);

    if (source === undefined)
    {
        return texture;
    }

    const cached = pageTextureBySource.get(source);

    if (cached !== undefined)
    {
        return cached;
    }

    if (textureCoversSource(texture, source))
    {
        pageTextureBySource.set(source, texture);

        return texture;
    }

    const Ctor = (texture as PixiTexture & {
        constructor?: new (options: { source?: unknown; label?: string }) => unknown;
    }).constructor;

    if (typeof Ctor === 'function')
    {
        try
        {
            const created = usableTexture(new Ctor({
                source,
                label: typeof texture.source?.label === 'string' ? texture.source.label : texture.label,
            }));

            if (created !== undefined)
            {
                pageTextureBySource.set(source, created);

                return created;
            }
        }
        catch
        {
            void 0;
        }
    }

    pageTextureBySource.set(source, texture);

    return texture;
}

function textureFromGraphicsContext(value: unknown): PixiTexture | undefined
{
    if (!value || typeof value !== 'object')
    {
        return undefined;
    }

    const instructions = (value as { instructions?: unknown }).instructions;

    if (!Array.isArray(instructions))
    {
        return undefined;
    }

    for (const raw of instructions)
    {
        if (!raw || typeof raw !== 'object')
        {
            continue;
        }

        const instruction = raw as { action?: unknown; data?: unknown };

        if (instruction.action !== 'texture' || !instruction.data || typeof instruction.data !== 'object')
        {
            continue;
        }

        const glyph = usableTexture((instruction.data as { image?: unknown }).image);

        if (glyph)
        {
            return fullPageTexture(glyph);
        }
    }

    return undefined;
}

function textureFromGpuRenderable(value: unknown): PixiTexture | undefined
{
    if (!value || typeof value !== 'object')
    {
        return undefined;
    }

    const record = value as { texture?: unknown; context?: unknown };
    const direct = usableTexture(record.texture);

    if (direct)
    {
        return fullPageTexture(direct);
    }

    return textureFromGraphicsContext(record.context);
}

function bitmapGpuPageTexture(node: PixiNode, win: PageGlobals): PixiTexture | undefined
{
    const gpuData = node._gpuData;

    if (!gpuData || typeof gpuData !== 'object')
    {
        return undefined;
    }

    const renderer = resolvePixiRenderer(win);
    const uid = renderer?.uid;

    if (typeof uid === 'number')
    {
        const current = textureFromGpuRenderable(gpuData[String(uid)]);

        if (current)
        {
            return current;
        }
    }

    for (const value of Object.values(gpuData))
    {
        const texture = textureFromGpuRenderable(value);

        if (texture)
        {
            return texture;
        }
    }

    return undefined;
}

function bitmapMeshPageTexture(node: PixiNode): PixiTexture | undefined
{
    const pages = node._activePagesMeshData;

    if (!Array.isArray(pages))
    {
        return undefined;
    }

    for (const page of pages)
    {
        if (!page || typeof page !== 'object')
        {
            continue;
        }

        const mesh = (page as { mesh?: PixiNode }).mesh;
        const texture = usableTexture(mesh?.texture) ?? pageTextureOf(page);

        if (texture)
        {
            return fullPageTexture(texture);
        }
    }

    return undefined;
}

function bitmapTextLocalTexture(
    node: PixiNode,
    win: PageGlobals,
): PixiTexture | undefined
{
    const fromGpu = bitmapGpuPageTexture(node, win);

    if (fromGpu)
    {
        return fromGpu;
    }

    const fromMeshes = bitmapMeshPageTexture(node);

    if (fromMeshes)
    {
        return fromMeshes;
    }

    if (!Array.isArray(node.chars))
    {
        return undefined;
    }

    for (const child of node.chars)
    {
        if (!child || typeof child !== 'object')
        {
            continue;
        }

        const nested = bitmapTextLocalTexture(child, win);

        if (nested)
        {
            return nested;
        }
    }

    return undefined;
}

function bitmapFontTexture(node: PixiNode, win: PageGlobals): PixiTexture | undefined
{
    const fromNode = firstFontPageTexture(node._font) ?? firstFontPageTexture(node.font);

    if (fromNode)
    {
        return fromNode;
    }

    const fromLocal = bitmapTextLocalTexture(node, win);

    if (fromLocal)
    {
        return fromLocal;
    }

    const fontFamily = fontFamilyOf(node);
    const fromAvailable = firstFontPageTexture(bitmapFontAvailable(fontFamily, win));

    if (fromAvailable)
    {
        return fromAvailable;
    }

    return firstFontPageTexture(bitmapFontFromCache(fontFamily, win));
}

function gpuDataTexture(node: PixiNode, win: PageGlobals): PixiTexture | undefined
{
    const gpuData = node._gpuData;

    if (!gpuData || typeof gpuData !== 'object')
    {
        return undefined;
    }

    const renderer = resolvePixiRenderer(win);
    const uid = renderer?.uid;

    if (typeof uid === 'number')
    {
        const current = gpuData[String(uid)];
        const texture = usableTexture(
            current && typeof current === 'object'
                ? (current as { texture?: unknown }).texture
                : undefined,
        );

        if (texture)
        {
            return texture;
        }
    }

    for (const value of Object.values(gpuData))
    {
        if (!value || typeof value !== 'object')
        {
            continue;
        }

        const texture = usableTexture((value as { texture?: unknown }).texture);

        if (texture)
        {
            return texture;
        }
    }

    return undefined;
}

function managedTextTexture(node: PixiNode, win: PageGlobals): PixiTexture | undefined
{
    const styleKey = typeof node.styleKey === 'string' ? node.styleKey : '';

    if (styleKey === '')
    {
        return undefined;
    }

    const renderer = resolvePixiRenderer(win);
    const canvasEntry = renderer?.canvasText?._activeTextures?.[styleKey];
    const htmlEntry = renderer?.htmlText?._activeTextures?.[styleKey];

    return usableTexture(canvasEntry?.texture) ?? usableTexture(htmlEntry?.texture);
}

function unwrapTextureInput(value: unknown): unknown
{
    if (isPixiTexture(value))
    {
        return value;
    }

    if (value === undefined || value === null || typeof value !== 'object')
    {
        return value;
    }

    return (value as { texture?: unknown }).texture;
}

function materialBaseColorTexture(node: PixiNode, win: PageGlobals): PixiTexture | undefined
{
    const material = node.material;

    if (material === undefined || material === null || typeof material !== 'object')
    {
        return undefined;
    }

    const textures = (material as { textures?: unknown }).textures;

    if (textures === undefined || textures === null || typeof textures !== 'object')
    {
        return undefined;
    }

    let value: unknown;

    try
    {
        value = (textures as { baseColor?: unknown }).baseColor;
    }
    catch
    {
        return undefined;
    }

    const texture = usableTexture(unwrapTextureInput(value));

    if (texture === undefined || isPlaceholderTexture(texture, win))
    {
        return undefined;
    }

    return texture;
}

function singlePreviewTexture(
    node: PixiNode,
    win: PageGlobals,
): PixiTexture | undefined
{
    const spriteTexture = usableTexture(nodeTexture(node));

    if (spriteTexture)
    {
        return spriteTexture;
    }

    if (isBitmapTextLike(node))
    {
        return bitmapFontTexture(node, win);
    }

    const textTexture = gpuDataTexture(node, win) ?? managedTextTexture(node, win);

    if (textTexture !== undefined)
    {
        return textTexture;
    }

    return materialBaseColorTexture(node, win);
}

export function nodePreviewTextures(
    node: PixiNode | null | undefined,
    win: PageGlobals = globalThis as PageGlobals,
): Array<NodePreviewPage>
{
    if (!node)
    {
        return [];
    }

    const texture = singlePreviewTexture(node, win);

    if (texture !== undefined)
    {
        return [{ texture }];
    }

    const pages: Array<NodePreviewPage> = [];

    for (const page of spinePreviewPages(node, win))
    {
        const preview: NodePreviewPage = { texture: page.texture };

        if (page.pageName !== undefined)
        {
            preview.atlas = page.pageName;
        }

        pages.push(preview);
    }

    return pages;
}

export function nodePreviewTexture(
    node: PixiNode | null | undefined,
    win: PageGlobals = globalThis as PageGlobals,
): PixiTexture | undefined
{
    return nodePreviewTextures(node, win)[0]?.texture;
}

export function nodeHasPreviewTexture(
    node: PixiNode | null | undefined,
    win: PageGlobals = globalThis as PageGlobals,
): boolean
{
    return nodePreviewTextures(node, win).length > 0;
}
