import { describe, expect, it } from 'vitest';
import { applyRendererInfo, readRendererInfo } from '../../src/page-ops/renderer-info';
import { createCanvas } from '../helpers/canvas';
import { createWin } from '../helpers/win';

function rowValue(rows: ReturnType<typeof readRendererInfo>, key: string): string | undefined
{
    return rows.find((row) => row.key === key)?.value;
}

describe('readRendererInfo', () =>
{
    it('reads v8 canvas size and webgl2 type', () =>
    {
        const canvas = createCanvas({ width: 800, height: 600 });
        const win = createWin({
            __PIXI_APP__      : { canvas },
            __PIXI_RENDERER__ : {
                canvas,
                resolution : 1,
                gl         : { webGLVersion: 2 },
            },
        });
        const rows = readRendererInfo(win);

        expect(rowValue(rows, 'width')).toBe('800');
        expect(rowValue(rows, 'height')).toBe('600');
        expect(rowValue(rows, 'type')).toBe('webgl2');
    });

    it('reads a v7 renderer.view canvas', () =>
    {
        const view = createCanvas({ width: 320, height: 240 });
        const win = createWin({
            __PIXI_RENDERER__: {
                view,
                gl: { webGLVersion: 1 },
            },
        });
        const rows = readRendererInfo(win);

        expect(rowValue(rows, 'width')).toBe('320');
        expect(rowValue(rows, 'type')).toBe('webgl');
    });

    it('maps v7 canvas, v8 webgpu and v8 canvas renderer types', () =>
    {
        const v7Canvas = readRendererInfo(createWin({
            __PIXI_RENDERER__: { type: 2, CONTEXT_UID: 1 },
        }));
        const v8Webgpu = readRendererInfo(createWin({
            __PIXI_RENDERER__: { type: 2, uid: 4 },
        }));
        const v8Canvas = readRendererInfo(createWin({
            __PIXI_RENDERER__: { type: 4, uid: 5 },
        }));

        expect(rowValue(v7Canvas, 'type')).toBe('canvas');
        expect(rowValue(v8Webgpu, 'type')).toBe('webgpu');
        expect(rowValue(v8Canvas, 'type')).toBe('canvas');
    });

    it('formats a v7 numeric background color', () =>
    {
        const rows = readRendererInfo(createWin({
            __PIXI_RENDERER__: {
                background: { color: 0xff0000, alpha: 1 },
            },
        }));

        expect(rowValue(rows, 'background')).toBe('#ff0000');
    });

    it('roundtrips a writable boolean and number', () =>
    {
        const canvas = createCanvas();
        const renderer = {
            canvas,
            resolution : 1,
            background : {
                alpha             : 1,
                clearBeforeRender : true,
            },
            render: () => undefined,
        };
        const win = createWin({
            __PIXI_APP__      : { canvas, renderer, render: () => undefined },
            __PIXI_RENDERER__ : renderer,
        });

        expect(applyRendererInfo('clearBeforeRender', false, win)).toBe(true);
        expect(renderer.background.clearBeforeRender).toBe(false);
        expect(applyRendererInfo('resolution', 2, win)).toBe(true);
        expect(renderer.resolution).toBe(2);
    });
});
