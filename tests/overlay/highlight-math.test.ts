import { describe, expect, it } from 'vitest';
import { localToRoot, worldDeltaToLocal, worldDeltaToParentLocal } from '../../src/overlay/selection-highlight/math';
import { createV8Node } from '../helpers/nodes-v8';

describe('highlight math', () =>
{
    it('maps world delta through an identity parent', () =>
    {
        expect(worldDeltaToLocal({ a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }, 4, 6)).toEqual({ x: 4, y: 6 });
    });

    it('maps world delta through a scaled parent', () =>
    {
        expect(worldDeltaToLocal({ a: 2, b: 0, c: 0, d: 4, tx: 0, ty: 0 }, 8, 8)).toEqual({ x: 4, y: 2 });
    });

    it('maps world delta through a rotated parent', () =>
    {
        const local = worldDeltaToLocal({ a: 0, b: 1, c: -1, d: 0, tx: 0, ty: 0 }, 0, 10);

        expect(local?.x).toBeCloseTo(10);
        expect(local?.y).toBeCloseTo(0);
    });

    it('maps parent-local delta through an identity parent', () =>
    {
        const child = createV8Node();
        const parent = createV8Node();

        child.parent = parent;

        expect(worldDeltaToParentLocal(child, 4, 6)).toEqual({ x: 4, y: 6 });
    });

    it('maps parent-local delta through a scaled parent', () =>
    {
        const child = createV8Node();
        const parent = createV8Node({ scaleX: 2, scaleY: 4 });

        child.parent = parent;

        expect(worldDeltaToParentLocal(child, 8, 8)).toEqual({ x: 4, y: 2 });
    });

    it('maps parent-local delta through a rotated parent', () =>
    {
        const child = createV8Node();
        const parent = createV8Node({ rotation: Math.PI / 2 });

        child.parent = parent;

        const local = worldDeltaToParentLocal(child, 0, 10);

        expect(local.x).toBeCloseTo(10);
        expect(local.y).toBeCloseTo(0);
    });

    it('returns null for a singular matrix and falls back in parent local delta', () =>
    {
        const child = createV8Node();
        const parent = createV8Node();

        child.parent = parent;
        Object.defineProperty(parent, 'worldTransform', {
            configurable : true,
            value        : { a: 0, b: 0, c: 0, d: 0, tx: 0, ty: 0 },
        });

        expect(worldDeltaToLocal({ a: 0, b: 0, c: 0, d: 0, tx: 0, ty: 0 }, 3, 5)).toBeNull();
        expect(worldDeltaToParentLocal(child, 3, 5)).toEqual({ x: 3, y: 5 });
    });

    it('maps local points into root space', () =>
    {
        expect(localToRoot({ matrix: { a: 1, b: 0, c: 0, d: 1, tx: 5, ty: 7 } }, 2, 3)).toEqual({
            x : 7,
            y : 10,
        });
    });
});
