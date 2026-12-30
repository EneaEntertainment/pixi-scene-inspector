import { describe, expect, it } from 'vitest';
import { createCanvas } from './canvas';
import { createV7Node } from './nodes-v7';
import { createV8Node } from './nodes-v8';
import { createWin } from './win';

describe('fixture contracts', () =>
{
    it('v7 containsPoint uses world coordinates on a node shifted to x=200', () =>
    {
        const node = createV7Node({
            x      : 200,
            localX : -50,
            localY : 50,
            width  : 100,
            height : 100,
        });
        const containsPoint = node.containsPoint;
        const local = node.toLocal?.({ x: 196, y: 100 }) as { x: number; y: number };

        expect(containsPoint?.({ x: 196, y: 100 })).toBe(true);
        expect(local.x).not.toBe(196);
        expect(containsPoint?.(local)).toBe(false);
    });

    it('v8 containsPoint uses local coordinates on the same layout', () =>
    {
        const node = createV8Node({
            x      : 200,
            localX : -50,
            localY : 50,
            width  : 100,
            height : 100,
        });
        const containsPoint = node.containsPoint;

        expect(containsPoint?.({ x: 196, y: 100 })).toBe(false);
        expect(containsPoint?.({ x: 0, y: 100 })).toBe(true);
    });

    it('v7 getLocalBounds has no containsPoint and v8 does', () =>
    {
        const v7Bounds = createV7Node().getLocalBounds?.() as Record<string, unknown>;
        const v8Bounds = createV8Node().getLocalBounds?.() as Record<string, unknown>;

        expect('containsPoint' in v7Bounds).toBe(false);
        expect(typeof v8Bounds.containsPoint).toBe('function');
    });

    it('v7 canvas is view and v8 canvas is canvas', () =>
    {
        const view = createCanvas();
        const canvas = createCanvas();
        const v7 = createWin({
            __PIXI_APP__: { view },
        });
        const v8 = createWin({
            __PIXI_APP__: { canvas },
        });

        expect(v7.__PIXI_APP__?.view).toBe(view);
        expect(v7.__PIXI_APP__?.canvas).toBeUndefined();
        expect(v8.__PIXI_APP__?.canvas).toBe(canvas);
        expect(v8.__PIXI_APP__?.view).toBeUndefined();
    });
});
