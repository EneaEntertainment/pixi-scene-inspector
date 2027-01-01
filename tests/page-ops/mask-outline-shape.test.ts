import { describe, expect, it } from 'vitest';
import { readMaskOutlineShape } from '../../src/page-ops/mask-outline-shape';
import { createV7Node } from '../helpers/nodes-v7';
import { createV8Node, v8GraphicsFillCircle, v8GraphicsFillRect } from '../helpers/nodes-v8';

describe('readMaskOutlineShape', () =>
{
    it('reads v8 fill rect and circle instructions', () =>
    {
        const rect = createV8Node({ context: v8GraphicsFillRect(2, 3, 10, 12) });
        const circle = createV8Node({ context: v8GraphicsFillCircle(5, 6, 7) });

        expect(readMaskOutlineShape(rect)).toEqual({
            kind   : 'rectangle',
            x      : 2,
            y      : 3,
            width  : 10,
            height : 12,
        });
        expect(readMaskOutlineShape(circle)).toEqual({
            kind   : 'circle',
            x      : 5,
            y      : 6,
            radius : 7,
        });
    });

    it('reads v7 graphicsData rectangle, circle, ellipse and polygon', () =>
    {
        const rect = createV7Node({
            geometry: {
                graphicsData: [{ shape: { type: 1, x: 1, y: 2, width: 8, height: 9 } }],
            },
        });
        const circle = createV7Node({
            geometry: {
                graphicsData: [{ shape: { type: 2, x: 4, y: 5, radius: 6 } }],
            },
        });
        const ellipse = createV7Node({
            geometry: {
                graphicsData: [{ shape: { type: 3, x: 10, y: 20, width: 30, height: 40 } }],
            },
        });
        const polygon = createV7Node({
            geometry: {
                graphicsData: [{ shape: { type: 0, points: [0, 0, 4, 0, 4, 3] } }],
            },
        });

        expect(readMaskOutlineShape(rect)).toEqual({
            kind   : 'rectangle',
            x      : 1,
            y      : 2,
            width  : 8,
            height : 9,
        });
        expect(readMaskOutlineShape(circle)).toEqual({
            kind   : 'circle',
            x      : 4,
            y      : 5,
            radius : 6,
        });
        expect(readMaskOutlineShape(ellipse)).toEqual({
            kind       : 'ellipse',
            x          : 10,
            y          : 20,
            halfWidth  : 30,
            halfHeight : 40,
        });
        expect(readMaskOutlineShape(polygon)).toEqual({
            kind   : 'polygon',
            points : [0, 0, 4, 0, 4, 3],
        });
    });

    it('applies v7 GraphicsData translation to the outline', () =>
    {
        const rect = createV7Node({
            geometry: {
                graphicsData: [{
                    shape  : { type: 1, x: 1, y: 2, width: 8, height: 9 },
                    matrix : { a: 1, b: 0, c: 0, d: 1, tx: 5, ty: 6 },
                }],
            },
        });

        expect(readMaskOutlineShape(rect)).toEqual({
            kind   : 'rectangle',
            x      : 6,
            y      : 8,
            width  : 8,
            height : 9,
        });
    });

    it('falls back to a local bounds rectangle', () =>
    {
        const node = createV8Node({ localX: 1, localY: 2, width: 10, height: 20 });

        expect(readMaskOutlineShape(node)).toEqual({
            kind   : 'rectangle',
            x      : 1,
            y      : 2,
            width  : 10,
            height : 20,
        });
    });

    it('returns undefined for an empty node', () =>
    {
        const node = createV8Node({ width: 0, height: 0 });

        expect(readMaskOutlineShape(node)).toBeUndefined();
    });
});
