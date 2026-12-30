import { describe, expect, it } from 'vitest';
import {
    listCachedTextures,
    resolveTextureByName,
    setNodeTextureByName,
    textureNameOf,
} from '../../src/page-ops/texture';
import {
    findInResolvedCaches,
    hasExposedTextureCache,
    resolveTextureCaches,
} from '../../src/page-ops/texture/cache';
import { createV7Texture } from '../helpers/nodes-v7';
import { createV8AssetCache, createV8Node, createV8Texture } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('texture caches', () =>
{
    it('resolves an exposed v7 record cache', () =>
    {
        const texture = createV7Texture({ label: 'hero' });
        const win = createWin({
            __PIXI_CACHE__: { hero: texture },
        });
        const caches = resolveTextureCaches(win);

        expect(hasExposedTextureCache(win)).toBe(true);
        expect(caches.record?.hero).toBe(texture);
        expect(findInResolvedCaches('hero', caches)).toBe(texture);
        expect(textureNameOf(texture, win)).toBe('hero');
    });

    it('resolves an exposed v8 asset cache map', () =>
    {
        const texture = createV8Texture({ label: 'logo' });
        const win = createWin({
            __PIXI_CACHE__: createV8AssetCache({ logo: texture }),
        });
        const caches = resolveTextureCaches(win);

        expect(caches.asset?._cache?.get('logo')).toBe(texture);
        expect(findInResolvedCaches('logo', caches)).toBe(texture);
        expect(listCachedTextures(win).some((entry) => entry.name === 'logo')).toBe(true);
    });

    it('falls back to PIXI.utils.TextureCache', () =>
    {
        const texture = createV7Texture();
        const win = createWin({
            PIXI: { utils: { TextureCache: { sheet: texture } } },
        });

        expect(resolveTextureByName('sheet', win)).toBe(texture);
    });

    it('falls back to PIXI.Cache and Assets.cache', () =>
    {
        const texture = createV8Texture();
        const cache = createV8AssetCache({ icon: texture });
        const fromPixi = createWin({
            PIXI: { Cache: cache },
        });
        const fromAssets = createWin({
            Assets: { cache },
        });

        expect(resolveTextureByName('icon', fromPixi)).toBe(texture);
        expect(resolveTextureByName('icon', fromAssets)).toBe(texture);
    });

    it('matches a basename', () =>
    {
        const texture = createV8Texture();
        const win = createWin({
            __PIXI_CACHE__: createV8AssetCache({ 'images/hero.png': texture }),
        });

        expect(resolveTextureByName('hero.png', win)).toBe(texture);
    });

    it('returns undefined for an empty name', () =>
    {
        expect(resolveTextureByName('   ', createWin())).toBeUndefined();
    });

    it('assigns a node texture by name', () =>
    {
        const current = createV8Texture({ label: 'old' });
        const next = createV8Texture({ label: 'next' });
        const node = createV8Node({ texture: current });
        const win = createWin({
            __PIXI_CACHE__: createV8AssetCache({ next }),
        });

        expect(setNodeTextureByName(node, 'next', win)).toBe(true);
        expect(node.texture).toBe(next);
    });
});
