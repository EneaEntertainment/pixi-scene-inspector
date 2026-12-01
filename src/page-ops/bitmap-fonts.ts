import { resolveTextureCaches } from './texture/cache';

import type { PageGlobals } from './pixi-node';

function isBitmapFontAsset(value: unknown): value is {
    fontFamily?: unknown;
    chars: unknown;
    pages: unknown;
}
{
    if (!value || typeof value !== 'object')
    {
        return false;
    }

    const asset = value as {
        pages?: unknown;
        chars?: unknown;
    };

    return !!asset.chars && !!asset.pages;
}

function nameFromCacheKey(key: unknown): string | undefined
{
    if (typeof key !== 'string' || key === '')
    {
        return undefined;
    }

    if (!key.endsWith('-bitmap'))
    {
        return undefined;
    }

    const base = key.slice(0, -'-bitmap'.length).trim();

    return base !== '' ? base : undefined;
}

function addName(out: Set<string>, name: string | undefined)
{
    const trimmed = typeof name === 'string' ? name.trim() : '';

    if (trimmed === '')
    {
        return;
    }

    out.add(trimmed);
}

function collectFromAssetCache(win: PageGlobals, out: Set<string>)
{
    const map = resolveTextureCaches(win).asset?._cache;

    if (!map || typeof map.entries !== 'function')
    {
        return;
    }

    for (const [key, value] of map.entries())
    {
        if (!isBitmapFontAsset(value))
        {
            continue;
        }

        if (typeof value.fontFamily === 'string' && value.fontFamily.trim() !== '')
        {
            addName(out, value.fontFamily);

            continue;
        }

        addName(out, nameFromCacheKey(key));
    }
}

function collectFromAvailable(win: PageGlobals, out: Set<string>)
{
    const BitmapFont = win.PIXI?.BitmapFont;

    if (
        !BitmapFont
        || (typeof BitmapFont !== 'object' && typeof BitmapFont !== 'function')
    )
    {
        return;
    }

    const available = (BitmapFont as { available?: unknown }).available;

    if (!available || typeof available !== 'object')
    {
        return;
    }

    for (const name of Object.keys(available as Record<string, unknown>))
    {
        addName(out, name);
    }
}

export function listInstalledBitmapFonts(win: PageGlobals = globalThis as PageGlobals): Array<string>
{
    const names = new Set<string>();

    collectFromAssetCache(win, names);
    collectFromAvailable(win, names);

    return Array.from(names).sort((left, right) => left.localeCompare(right));
}
