import { describe, expect, it } from 'vitest';
import {
    readDropShadowColor,
    readDropShadowEnabled,
    readDropShadowNumber,
    writeDropShadowColor,
    writeDropShadowEnabled,
    writeDropShadowNumber,
} from '../../src/overlay/text/drop-shadow';
import {
    readFillGradientType,
    readFillStops,
    writeFillGradientType,
    writeFillStops,
} from '../../src/overlay/text/fill';
import { findTextStringMap, textMapsForNode } from '../../src/overlay/text/maps';
import {
    readStrokeColor,
    readStrokeJoin,
    readStrokeMiterLimit,
    readStrokeWidth,
    writeStrokeColor,
    writeStrokeJoin,
    writeStrokeMiterLimit,
    writeStrokeWidth,
} from '../../src/overlay/text/stroke';
import { createV7Node, v7TextStyle } from '../helpers/nodes-v7';
import { createV8Node, v8TextStyle } from '../helpers/nodes-v8';
import { createWin, withPixiVersion } from '../helpers/win';

describe('fill stroke and dropShadow', () =>
{
    it('reads and writes solid and gradient fills', () =>
    {
        const v7 = v7TextStyle({ fill: 0xff0000 });
        const gradient = v7TextStyle({
            fill              : [0xff0000, 0x0000ff],
            fillGradientStops : [0, 1],
        });

        expect(readFillStops(v7)).toEqual([{ color: '#ff0000', offset: 0 }]);
        writeFillStops(v7, [{ color: '#00ff00', offset: 0 }], false);
        expect(readFillStops(v7)?.[0]?.color).toBe('#00ff00');

        const stops = readFillStops(gradient);

        expect(stops).toHaveLength(2);
        writeFillStops(gradient, [
            { color: '#ffffff', offset: 0 },
            { color: '#000000', offset: 1 },
        ], false);
        expect(gradient.fill).toEqual(['#ffffff', '#000000']);

        const v8Solid = v8TextStyle({ fill: '#ff0000' });
        const v8Gradient = {
            colorStops: [
                { offset: 0, color: '#ff0000' },
                { offset: 1, color: '#0000ff' },
            ],
            type  : 'linear',
            start : { x: 0, y: 0 },
            end   : { x: 0, y: 1 },
            addColorStop(offset: number, color: string)
            {
                v8Gradient.colorStops.push({ offset, color });
            },
        };
        const v8 = v8TextStyle({ fill: v8Gradient });

        expect(readFillStops(v8Solid)).toEqual([{ color: '#ff0000', offset: 0 }]);
        writeFillStops(v8Solid, [{ color: '#00ff00', offset: 0 }], true);
        expect(readFillStops(v8Solid)?.[0]?.color).toBe('#00ff00');

        const v8Stops = readFillStops(v8);

        expect(v8Stops).toHaveLength(2);
        writeFillStops(v8, [
            { color: '#ffffff', offset: 0 },
            { color: '#000000', offset: 1 },
        ], true);
        expect(readFillStops(v8)).toEqual([
            { color: '#ffffff', offset: 0 },
            { color: '#000000', offset: 1 },
        ]);
    });

    it('reads and writes fill gradient type', () =>
    {
        const v7 = v7TextStyle({
            fill              : [0xff0000, 0x00ff00],
            fillGradientStops : [0, 1],
            fillGradientType  : 0,
        });
        const gradient = {
            colorStops: [
                { offset: 0, color: '#ff0000' },
                { offset: 1, color: '#00ff00' },
            ],
            type  : 'linear',
            start : { x: 0, y: 0 },
            end   : { x: 0, y: 1 },
            addColorStop(offset: number, color: string)
            {
                gradient.colorStops.push({ offset, color });
            },
        };
        const v8 = v8TextStyle({
            fill: gradient,
        });

        expect(readFillGradientType(v7, false)).toBe('vertical');
        writeFillGradientType(v7, 'horizontal', false);
        expect(v7.fillGradientType).toBe(1);
        expect(readFillGradientType(v8, true)).toBe('vertical');
        writeFillGradientType(v8, 'horizontal', true);
        expect(readFillGradientType(v8, true)).toBe('horizontal');
    });

    it('reads and writes stroke color, width, join and miter', () =>
    {
        const v7 = v7TextStyle();
        const v8 = v8TextStyle();

        expect(readStrokeColor(v7, false)).toBe('#00ff00');
        writeStrokeColor(v7, '#0000ff', false);
        expect(v7.stroke).toBe('#0000ff');
        expect(readStrokeWidth(v7, false)).toBe(2);
        writeStrokeWidth(v7, 5, false);
        expect(v7.strokeThickness).toBe(5);
        expect(readStrokeJoin(v7, false)).toBe('miter');
        writeStrokeJoin(v7, 'round', false);
        expect(v7.lineJoin).toBe('round');
        expect(readStrokeMiterLimit(v7, false)).toBe(10);
        writeStrokeMiterLimit(v7, 4, false);
        expect(v7.miterLimit).toBe(4);

        expect(readStrokeColor(v8, true)).toBe('#00ff00');
        writeStrokeColor(v8, '#abcdef', true);
        expect((v8.stroke as { color: unknown }).color).toBe('#abcdef');
        writeStrokeWidth(v8, 7, true);
        expect(readStrokeWidth(v8, true)).toBe(7);
        writeStrokeJoin(v8, 'bevel', true);
        expect(readStrokeJoin(v8, true)).toBe('bevel');
        writeStrokeMiterLimit(v8, 3, true);
        expect(readStrokeMiterLimit(v8, true)).toBe(3);
    });

    it('reads and writes drop shadow fields for v7 and v8', () =>
    {
        const v7 = v7TextStyle();
        const v8 = v8TextStyle();

        expect(readDropShadowEnabled(v7, false)).toBe(true);
        expect(readDropShadowNumber(v7, false, 'alpha', 'dropShadowAlpha')).toBe(0.5);
        expect(readDropShadowColor(v7, false)).toBe('#000000');
        writeDropShadowEnabled(v7, false, false);
        expect(v7.dropShadow).toBe(false);
        writeDropShadowNumber(v7, false, 'alpha', 'dropShadowAlpha', 0.2);
        expect(v7.dropShadowAlpha).toBe(0.2);
        writeDropShadowColor(v7, '#ffffff', false);
        expect(v7.dropShadowColor).toBe('#ffffff');

        expect(readDropShadowEnabled(v8, true)).toBe(true);
        expect(readDropShadowNumber(v8, true, 'alpha', 'dropShadowAlpha')).toBe(0.5);
        expect(readDropShadowColor(v8, true)).toBe('#000000');
        writeDropShadowNumber(v8, true, 'alpha', 'dropShadowAlpha', 0.25);
        expect((v8.dropShadow as { alpha: number }).alpha).toBe(0.25);
        writeDropShadowColor(v8, '#111111', true);
        expect((v8.dropShadow as { color: unknown }).color).toBe('#111111');
        writeDropShadowEnabled(v8, false, true);
        expect(v8.dropShadow).toBeNull();
    });
});

describe('textMapsForNode', () =>
{
    it('reads v7 fill and stroke through maps', () =>
    {
        const win = createWin();
        const node = createV7Node();

        node.text = 'Hi';
        node.style = v7TextStyle();

        withPixiVersion(win, '7.4.2', () =>
        {
            const maps = textMapsForNode(node);

            expect(maps.fillStops?.get()?.[0]?.color).toBe('#ff0000');
            expect(findTextStringMap(maps, 'style.strokeColor')?.get()).toBe('#00ff00');
        });
    });

    it('reads v8 fill and stroke through maps', () =>
    {
        const win = createWin();
        const node = createV8Node();

        node.text = 'Hi';
        node.style = v8TextStyle();

        withPixiVersion(win, '8.24.0', () =>
        {
            const maps = textMapsForNode(node);

            expect(maps.fillStops?.get()?.[0]?.color).toBe('#ff0000');
            expect(findTextStringMap(maps, 'style.strokeColor')?.get()).toBe('#00ff00');
        });
    });
});
