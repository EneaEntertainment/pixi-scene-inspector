import { describe, expect, it } from 'vitest';
import { paintTexturePreview } from '../../src/page-ops/texture/preview';
import { createCanvas } from '../helpers/canvas';
import { createV8Texture } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('paintTexturePreview', () =>
{
    it('does not throw when extract is missing', () =>
    {
        const canvas = createCanvas({ attach: false });
        const texture = createV8Texture();
        const win = createWin();

        expect(() => paintTexturePreview(canvas, texture, 32, win)).not.toThrow();
        expect(paintTexturePreview(canvas, texture, 32, win)).toBe(false);
    });

    it('tries to draw when extract.canvas returns a canvas', () =>
    {
        const canvas = createCanvas({ attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV8Texture();
        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () => extracted,
                },
            },
        });

        expect(() => paintTexturePreview(canvas, texture, 32, win)).not.toThrow();
    });
});
