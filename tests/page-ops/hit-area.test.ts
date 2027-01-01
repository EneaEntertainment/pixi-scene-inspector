import { describe, expect, it } from 'vitest';
import { hitAreaTypeLabel, readHitArea, writeHitAreaNumber } from '../../src/page-ops/hit-area';
import { createV7Node, v7HitArea } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';

describe('readHitArea', () =>
{
    it('reads v7 numeric types 0 through 4', () =>
    {
        expect(readHitArea(
            createV7Node({ hitArea: v7HitArea(0, { points: [0, 0, 4, 0, 4, 4] }) }),
        )?.kind).toBe('polygon');
        expect(readHitArea(
            createV7Node({ hitArea: v7HitArea(1, { x: 1, y: 2, width: 3, height: 4 }) }),
        )?.kind).toBe('rectangle');
        expect(readHitArea(createV7Node({ hitArea: v7HitArea(2, { x: 0, y: 0, radius: 5 }) }))?.kind)
            .toBe('circle');
        expect(readHitArea(
            createV7Node({ hitArea: v7HitArea(3, { x: 0, y: 0, width: 4, height: 2 }) }),
        )).toEqual({
            kind       : 'ellipse',
            raw        : { type: 3, x: 0, y: 0, width: 4, height: 2 },
            x          : 0,
            y          : 0,
            halfWidth  : 4,
            halfHeight : 2,
        });
        expect(readHitArea(
            createV7Node({ hitArea: v7HitArea(4, { x: 0, y: 0, width: 8, height: 6, radius: 2 }) }),
        )?.kind).toBe('roundedRectangle');
    });

    it('reads v8 string types', () =>
    {
        expect(readHitArea(createV8Node({
            hitArea: { type: 'circle', x: 0, y: 0, radius: 3 },
        }))?.kind).toBe('circle');
        expect(readHitArea(createV8Node({
            hitArea: { type: 'rectangle', width: 4, height: 5 },
        }))?.kind).toBe('rectangle');
        expect(readHitArea(createV8Node({
            hitArea: { type: 'ellipse', halfWidth: 2, halfHeight: 3 },
        }))?.kind).toBe('ellipse');
        expect(readHitArea(createV8Node({
            hitArea: { type: 'roundedRectangle', width: 8, height: 8, radius: 1 },
        }))?.kind).toBe('roundedRectangle');
        expect(readHitArea(createV8Node({
            hitArea: { type: 'polygon', points: [0, 0, 1, 0, 1, 1] },
        }))?.kind).toBe('polygon');
    });

    it('infers duck shapes without a type field', () =>
    {
        expect(readHitArea(createV8Node({ hitArea: { points: [0, 0, 2, 0, 2, 2] } }))?.kind).toBe('polygon');
        expect(readHitArea(createV8Node({ hitArea: { halfWidth: 3, halfHeight: 1 } }))?.kind).toBe('ellipse');
        expect(readHitArea(createV8Node({ hitArea: { width: 8, height: 6, radius: 2 } }))?.kind).toBe('roundedRectangle');
        expect(readHitArea(createV8Node({ hitArea: { radius: 4 } }))?.kind).toBe('circle');
        expect(readHitArea(createV8Node({ hitArea: { width: 8, height: 6 } }))?.kind).toBe('rectangle');
    });

    it('labels parsed hit areas', () =>
    {
        const circle = readHitArea(createV8Node({ hitArea: { type: 'circle', radius: 2 } }));
        const polygon = readHitArea(createV8Node({ hitArea: { type: 'polygon', points: [0, 0, 1, 1] } }));

        expect(circle && hitAreaTypeLabel(circle)).toBe('Circle');
        expect(polygon && hitAreaTypeLabel(polygon)).toBe('Polygon (2)');
    });

    it('writes circle and rectangle numbers and rejects a bad key', () =>
    {
        const circle = createV8Node({ hitArea: { type: 'circle', x: 0, y: 0, radius: 2 } });
        const rectangle = createV8Node({ hitArea: { type: 'rectangle', x: 0, y: 0, width: 4, height: 5 } });

        expect(writeHitAreaNumber(circle, 'radius', 9)).toBe(true);
        expect((circle.hitArea as { radius: number }).radius).toBe(9);
        expect(writeHitAreaNumber(circle, 'width', 3)).toBe(false);
        expect(writeHitAreaNumber(rectangle, 'width', 11)).toBe(true);
        expect((rectangle.hitArea as { width: number }).width).toBe(11);
        expect(writeHitAreaNumber(rectangle, 'radius', 2)).toBe(false);
    });
});
