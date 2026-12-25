import { forEachResolvedCacheEntry, resolveTextureCaches } from './cache';
import { isPixiTexture, textureBaseTexture } from './is-texture';
import { basename } from './names';
import { isFullSourceFrame } from './omit-atlas-sheets';

import type { PageGlobals, PixiTexture, PixiTextureFrame } from '../pixi-node';
import type { ResolvedTextureCaches } from './cache';

type SpritesheetLike = {
    textures?: unknown;
    textureSource?: unknown;
    _textureSource?: unknown;
    baseTexture?: unknown;
};

function textureSourceRef(texture: PixiTexture): object | undefined
{
    if (texture.source && typeof texture.source === 'object')
    {
        return texture.source;
    }

    const base = textureBaseTexture(texture);

    if (base && typeof base === 'object')
    {
        return base;
    }

    return undefined;
}

function validFrame(texture: PixiTexture): PixiTextureFrame | undefined
{
    const frame = texture.frame;

    if (!frame)
    {
        return undefined;
    }

    if (
        !Number.isFinite(frame.x)
        || !Number.isFinite(frame.y)
        || !Number.isFinite(frame.width)
        || !Number.isFinite(frame.height)
        || frame.width <= 0
        || frame.height <= 0
    )
    {
        return undefined;
    }

    return frame;
}

export function atlasFrameOf(texture: PixiTexture): PixiTextureFrame | undefined
{
    const frame = validFrame(texture);

    if (!frame || isFullSourceFrame(texture))
    {
        return undefined;
    }

    return frame;
}

function nonEmptyName(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    if (trimmed === '' || trimmed === 'WHITE' || trimmed === 'EMPTY')
    {
        return undefined;
    }

    const withoutQuery = trimmed.split('?')[0] ?? trimmed;

    if (withoutQuery.startsWith('blob:') || withoutQuery.startsWith('data:'))
    {
        return undefined;
    }

    const name = basename(withoutQuery.replace(/\\/g, '/'));

    return name === '' ? undefined : name;
}

function isSpritesheetLike(value: unknown): value is SpritesheetLike
{
    if (!value || typeof value !== 'object')
    {
        return false;
    }

    const sheet = value as SpritesheetLike;

    return !!sheet.textures && typeof sheet.textures === 'object';
}

function spritesheetTextureValues(sheet: SpritesheetLike): Array<unknown>
{
    const textures = sheet.textures;

    if (!textures || typeof textures !== 'object')
    {
        return [];
    }

    if (Array.isArray(textures))
    {
        return textures;
    }

    return Object.values(textures as Record<string, unknown>);
}

function spritesheetOwnsTexture(sheet: SpritesheetLike, texture: PixiTexture): boolean
{
    for (const value of spritesheetTextureValues(sheet))
    {
        if (value === texture)
        {
            return true;
        }
    }

    const source = textureSourceRef(texture);

    if (!source)
    {
        return false;
    }

    return sheet.textureSource === source
        || sheet._textureSource === source
        || sheet.baseTexture === source;
}

function preferAtlasKey(current: string | undefined, next: string): string
{
    if (current === undefined)
    {
        return next;
    }

    const currentJson = (/\.json$/i).test(current);
    const nextJson = (/\.json$/i).test(next);

    if (nextJson && !currentJson)
    {
        return next;
    }

    return current;
}

function spritesheetAtlasName(texture: PixiTexture, caches: ResolvedTextureCaches): string | undefined
{
    let found: string | undefined;

    forEachResolvedCacheEntry(caches, (key, value) =>
    {
        if (!isSpritesheetLike(value) || !spritesheetOwnsTexture(value, texture))
        {
            return;
        }

        const name = nonEmptyName(key);

        if (name !== undefined)
        {
            found = preferAtlasKey(found, name);
        }
    });

    return found;
}

function fullFrameSiblingName(texture: PixiTexture, caches: ResolvedTextureCaches): string | undefined
{
    const source = textureSourceRef(texture);

    if (!source)
    {
        return undefined;
    }

    let found: string | undefined;

    forEachResolvedCacheEntry(caches, (key, value) =>
    {
        if (!isPixiTexture(value) || value === texture)
        {
            return;
        }

        if (textureSourceRef(value) !== source || !isFullSourceFrame(value))
        {
            return;
        }

        const name = nonEmptyName(key);

        if (name !== undefined && found === undefined)
        {
            found = name;
        }
    });

    return found;
}

function v7BaseTextureCacheName(texture: PixiTexture, win: PageGlobals): string | undefined
{
    const base = textureBaseTexture(texture);

    if (!base)
    {
        return undefined;
    }

    const utils = win.PIXI?.utils;

    if (!utils || typeof utils !== 'object')
    {
        return undefined;
    }

    const cache = (utils as { BaseTextureCache?: Record<string, unknown> }).BaseTextureCache;

    if (!cache || typeof cache !== 'object')
    {
        return undefined;
    }

    for (const key of Object.keys(cache))
    {
        if (cache[key] === base)
        {
            const name = nonEmptyName(key);

            if (name !== undefined)
            {
                return name;
            }
        }
    }

    return undefined;
}

function sourceAtlasName(texture: PixiTexture): string | undefined
{
    const base = textureBaseTexture(texture);

    return nonEmptyName(texture.source?._sourceOrigin)
        ?? nonEmptyName(texture.source?.label)
        ?? nonEmptyName(base?.label)
        ?? nonEmptyName(base?.resource?.url)
        ?? nonEmptyName(base?.resource?.src);
}

export function atlasNameForTexture(
    texture: PixiTexture,
    win: PageGlobals = globalThis as PageGlobals,
): string | undefined
{
    const caches = resolveTextureCaches(win);

    return spritesheetAtlasName(texture, caches)
        ?? fullFrameSiblingName(texture, caches)
        ?? v7BaseTextureCacheName(texture, win)
        ?? sourceAtlasName(texture);
}
