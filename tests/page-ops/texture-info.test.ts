import { describe, expect, it } from 'vitest';
import { formatSize, textureInfo, textureMemoryBytes } from '../../src/page-ops/texture/info';
import { createV7Texture } from '../helpers/nodes-v7';
import { createV8Texture } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('textureInfo', () =>
{
    it('reads v8 source size, format, filters, wrap, anisotropy and mip', () =>
    {
        const texture = createV8Texture({
            width         : 32,
            height        : 16,
            format        : 'rgba8unorm',
            minFilter     : 'nearest',
            magFilter     : 'linear',
            addressModeU  : 'repeat',
            addressModeV  : 'repeat',
            addressModeW  : 'repeat',
            maxAnisotropy : 4,
            mipLevelCount : 3,
            uid           : 9,
            gpuFormat     : 'rgba8unorm',
        });
        const win = createWin({
            __PIXI_RENDERER__: { uid: 9 },
        });
        const info = textureInfo(texture, win);

        expect(info?.width).toBe(32);
        expect(info?.height).toBe(16);
        expect(info?.format).toBe('rgba8unorm');
        expect(info?.minFilter).toBe('nearest');
        expect(info?.magFilter).toBe('linear');
        expect(info?.wrap).toBe('repeat');
        expect(info?.wrapS).toBeUndefined();
        expect(info?.wrapT).toBeUndefined();
        expect(info?.wrapR).toBeUndefined();
        expect(info?.anisotropy).toBe(4);
        expect(info?.mipmapLevels).toBe(3);
        expect(info?.internalFormat).toBe('rgba8unorm');
    });

    it('reads v7 baseTexture scaleMode, wrapMode, mipmap and anisotropy', () =>
    {
        const texture = createV7Texture({
            width            : 20,
            height           : 10,
            scaleMode        : 0,
            wrapMode         : 10497,
            mipmap           : 0,
            anisotropicLevel : 2,
            contextUid       : 3,
            gpuFormat        : 6408,
        });
        const win = createWin({
            __PIXI_RENDERER__: { CONTEXT_UID: 3 },
        });
        const info = textureInfo(texture, win);

        expect(info?.width).toBe(20);
        expect(info?.height).toBe(10);
        expect(info?.minFilter).toBe('NEAREST');
        expect(info?.magFilter).toBe('NEAREST');
        expect(info?.wrap).toBe('REPEAT');
        expect(info?.anisotropy).toBe(2);
        expect(info?.mipmapLevels).toBe(1);
        expect(info?.internalFormat).toBe('RGBA');
    });

    it('maps v7 GL wrap constants and default clamp', () =>
    {
        expect(textureInfo(createV7Texture({ wrapMode: 33071 }), createWin())?.wrap).toBe('CLAMP');
        expect(textureInfo(createV7Texture({ wrapMode: 10497 }), createWin())?.wrap).toBe('REPEAT');
        expect(textureInfo(createV7Texture({ wrapMode: 33648 }), createWin())?.wrap).toBe('MIRRORED_REPEAT');
    });

    it('counts v8 mip levels from autoGenerateMipmaps before GPU upload', () =>
    {
        const texture = createV8Texture({
            width               : 32,
            height              : 16,
            mipLevelCount       : 1,
            autoGenerateMipmaps : true,
        });
        const info = textureInfo(texture, createWin());

        expect(info?.mipmapLevels).toBe(6);
        expect(textureMemoryBytes(texture)?.mipmap).toBeGreaterThan(0);
    });

    it('skips v7 POW2 mipmaps on non-power-of-two textures', () =>
    {
        const texture = createV7Texture({ width: 20, height: 10, mipmap: 1 });
        const info = textureInfo(texture, createWin());

        expect(info?.mipmapLevels).toBe(1);
        expect(textureMemoryBytes(texture)?.mipmap).toBe(0);
    });

    it('copies atlas frame fields when the frame is a sub-rect', () =>
    {
        const texture = createV8Texture({
            width  : 64,
            height : 64,
            frame  : { x: 8, y: 4, width: 16, height: 12 },
            label  : 'hero.png',
        });
        const info = textureInfo(texture, createWin());

        expect(info?.frameX).toBe(8);
        expect(info?.frameY).toBe(4);
        expect(info?.frameWidth).toBe(16);
        expect(info?.frameHeight).toBe(12);
    });

    it('reads distinct wrap U, V and W modes', () =>
    {
        const texture = createV8Texture({
            addressModeU : 'repeat',
            addressModeV : 'clamp-to-edge',
            addressModeW : 'mirror-repeat',
        });
        const info = textureInfo(texture, createWin());

        expect(info?.wrap).toBeUndefined();
        expect(info?.wrapS).toBe('repeat');
        expect(info?.wrapT).toBe('clamp-to-edge');
        expect(info?.wrapR).toBe('mirror-repeat');
    });

    it('computes memory and formats sizes', () =>
    {
        const v8 = textureMemoryBytes(createV8Texture({ width: 2, height: 2, format: 'rgba8unorm' }));
        const v7 = textureMemoryBytes(createV7Texture({ width: 2, height: 2, format: 6408, mipmap: 0 }));

        expect(v8?.base).toBe(16);
        expect(v7?.base).toBe(16);
        expect(formatSize(512)).toBe('512 B');
        expect(formatSize(2048)).toBe('2.0 KB');
    });
});
