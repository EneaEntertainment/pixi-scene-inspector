import { describe, expect, it } from 'vitest';
import { listManagedGpuTextures } from '../../src/page-ops/texture/gpu-textures';
import { createV7Texture } from '../helpers/nodes-v7';
import { createV8Texture } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('listManagedGpuTextures', () =>
{
    it('lists v8 managed texture sources', () =>
    {
        const texture = createV8Texture({ width: 8, height: 8, label: 'gpu' });
        const win = createWin({
            __PIXI_RENDERER__: {
                texture: {
                    managedTextures: [texture.source],
                },
            },
        });
        const snapshot = listManagedGpuTextures(win);

        expect(snapshot?.count).toBe(1);
        expect(snapshot?.rows[0]?.width).toBe(8);
    });

    it('lists v7 managed base textures', () =>
    {
        const texture = createV7Texture({ width: 4, height: 4 });
        const win = createWin({
            __PIXI_RENDERER__: {
                texture: {
                    _managedTextures: [texture.baseTexture],
                },
            },
        });
        const snapshot = listManagedGpuTextures(win);

        expect(snapshot?.count).toBe(1);
        expect(snapshot?.rows[0]?.height).toBe(4);
    });

    it('returns null without a renderer', () =>
    {
        expect(listManagedGpuTextures(createWin())).toBeNull();
    });
});
