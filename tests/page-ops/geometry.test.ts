import { describe, expect, it } from 'vitest';
import {
    findPixiCanvas,
    hasAnchor,
    invalidateLocalBoundsCache,
    readFlatPoints,
    readLocalBounds,
    readLocalBoundsForHighlight,
    readMaskObjectLocalBounds,
    readPivot,
    readScreenSize,
    readWorldTransform,
    worldCorners,
} from '../../src/page-ops/geometry';
import { createCanvas } from '../helpers/canvas';
import { createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('readLocalBounds', () =>
{
    it('reads v7 Rectangle x,y,width,height', () =>
    {
        const node = createV7Node({ localX: 4, localY: 6, width: 20, height: 10 });

        expect(readLocalBounds(node)).toEqual({
            minX : 4,
            minY : 6,
            maxX : 24,
            maxY : 16,
        });
    });

    it('reads v8 Bounds minX,minY,maxX,maxY', () =>
    {
        const node = createV8Node({ localX: 1, localY: 2, width: 8, height: 9 });

        expect(readLocalBounds(node)).toEqual({
            minX : 1,
            minY : 2,
            maxX : 9,
            maxY : 11,
        });
    });

    it('returns null for invalid or throwing bounds', () =>
    {
        const invalid = createV7Node();
        const throwing = createV7Node();

        invalid.getLocalBounds = () => ({});
        throwing.getLocalBounds = () =>
        {
            throw new Error('bounds');
        };

        expect(readLocalBounds(invalid)).toBeNull();
        expect(readLocalBounds(throwing)).toBeNull();
    });
});

describe('readWorldTransform', () =>
{
    it('reads a complete matrix', () =>
    {
        const node = createV8Node({ x: 12, y: 8 });

        const matrix = readWorldTransform(node);

        expect(matrix?.a).toBe(1);
        expect(matrix?.b).toBe(0);
        expect(matrix?.c).toBeCloseTo(0);
        expect(matrix?.d).toBe(1);
        expect(matrix?.tx).toBe(12);
        expect(matrix?.ty).toBe(8);
    });

    it('returns null when tx is missing', () =>
    {
        const node = createV8Node();

        Object.defineProperty(node, 'worldTransform', {
            configurable : true,
            value        : { a: 1, b: 0, c: 0, d: 1, ty: 0 },
        });

        expect(readWorldTransform(node)).toBeNull();
    });
});

describe('worldCorners', () =>
{
    const bounds = { minX: 0, minY: 0, maxX: 10, maxY: 4 };

    it('maps identity', () =>
    {
        expect(worldCorners(bounds, { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 })).toEqual([
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 4 },
            { x: 0, y: 4 },
        ]);
    });

    it('maps translate', () =>
    {
        expect(worldCorners(bounds, { a: 1, b: 0, c: 0, d: 1, tx: 5, ty: 7 })).toEqual([
            { x: 5, y: 7 },
            { x: 15, y: 7 },
            { x: 15, y: 11 },
            { x: 5, y: 11 },
        ]);
    });

    it('maps scale', () =>
    {
        expect(worldCorners(bounds, { a: 2, b: 0, c: 0, d: 3, tx: 0, ty: 0 })).toEqual([
            { x: 0, y: 0 },
            { x: 20, y: 0 },
            { x: 20, y: 12 },
            { x: 0, y: 12 },
        ]);
    });

    it('maps rotate 90 degrees', () =>
    {
        expect(worldCorners(bounds, { a: 0, b: 1, c: -1, d: 0, tx: 0, ty: 0 })).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: 10 },
            { x: -4, y: 10 },
            { x: -4, y: 0 },
        ]);
    });
});

describe('invalidateLocalBoundsCache', () =>
{
    it('bumps v8 cache fields', () =>
    {
        const node = createV8Node();

        invalidateLocalBoundsCache(node);

        expect(node._didViewChangeTick).toBe(2);
        expect(node._localBoundsCacheData).toBeNull();
    });

    it('bumps v7 _boundsID', () =>
    {
        const node = createV7Node();

        invalidateLocalBoundsCache(node);

        expect(node._boundsID).toBe(2);
    });
});

describe('readLocalBoundsForHighlight', () =>
{
    it('clears an external mask while reading and restores it', () =>
    {
        const mask = createV8Node({ label: 'mask' });
        const node = createV8Node({
            mask,
            width        : 80,
            height       : 40,
            maskedWidth  : 10,
            maskedHeight : 10,
        });
        let seenMask: unknown = mask;

        const original = node.getLocalBounds;

        node.getLocalBounds = () =>
        {
            seenMask = node.mask;

            return original?.();
        };

        const bounds = readLocalBoundsForHighlight(node);

        expect(seenMask).toBeNull();
        expect(node.mask).toBe(mask);
        expect(bounds).toEqual({
            minX : 0,
            minY : 0,
            maxX : 80,
            maxY : 40,
        });
    });
});

describe('readMaskObjectLocalBounds', () =>
{
    it('temporarily enables measurable and restores it', () =>
    {
        const mask = createV8Node({
            measurable : false,
            width      : 16,
            height     : 12,
        });
        let seenMeasurable: boolean | undefined;

        const original = mask.getLocalBounds;

        mask.getLocalBounds = () =>
        {
            seenMeasurable = mask.measurable;

            return original?.();
        };

        const bounds = readMaskObjectLocalBounds(mask);

        expect(seenMeasurable).toBe(true);
        expect(mask.measurable).toBe(false);
        expect(bounds).toEqual({
            minX : 0,
            minY : 0,
            maxX : 16,
            maxY : 12,
        });
    });
});

describe('findPixiCanvas', () =>
{
    it('prefers app.canvas, then renderer.canvas, then views', () =>
    {
        const appCanvas = createCanvas();
        const rendererCanvas = createCanvas();
        const appView = createCanvas();
        const rendererView = createCanvas();

        expect(findPixiCanvas(createWin({
            __PIXI_APP__      : { canvas: appCanvas, view: appView },
            __PIXI_RENDERER__ : { canvas: rendererCanvas, view: rendererView },
        }))).toBe(appCanvas);

        expect(findPixiCanvas(createWin({
            __PIXI_APP__      : { view: appView },
            __PIXI_RENDERER__ : { canvas: rendererCanvas, view: rendererView },
        }))).toBe(rendererCanvas);

        expect(findPixiCanvas(createWin({
            __PIXI_APP__      : { view: appView },
            __PIXI_RENDERER__ : { view: rendererView },
        }))).toBe(appView);

        expect(findPixiCanvas(createWin({
            __PIXI_RENDERER__: { view: rendererView },
        }))).toBe(rendererView);
    });

    it('returns null when the view is not a canvas', () =>
    {
        expect(findPixiCanvas(createWin({
            __PIXI_APP__: { view: { antialias: true } },
        }))).toBeNull();
    });
});

describe('readScreenSize', () =>
{
    it('reads app.screen', () =>
    {
        const canvas = createCanvas();
        const win = createWin({
            __PIXI_APP__: { canvas, screen: { width: 640, height: 360 } },
        });

        expect(readScreenSize(win, canvas)).toEqual({ width: 640, height: 360 });
    });

    it('reads renderer.screen', () =>
    {
        const canvas = createCanvas();
        const win = createWin({
            __PIXI_RENDERER__: { canvas, screen: { width: 320, height: 240 } },
        });

        expect(readScreenSize(win, canvas)).toEqual({ width: 320, height: 240 });
    });

    it('divides renderer size by resolution when canvas looks like a buffer', () =>
    {
        const canvas = createCanvas({ width: 1600, height: 1200, cssWidth: 800, cssHeight: 600 });
        const win = createWin({
            __PIXI_RENDERER__: { canvas, width: 1600, height: 1200, resolution: 2 },
        });

        expect(readScreenSize(win, canvas)).toEqual({ width: 800, height: 600 });
    });

    it('keeps renderer size when it already looks like CSS pixels', () =>
    {
        const canvas = createCanvas({ width: 1600, height: 1200, cssWidth: 800, cssHeight: 600 });
        const win = createWin({
            __PIXI_RENDERER__: { canvas, width: 800, height: 600, resolution: 2 },
        });

        expect(readScreenSize(win, canvas)).toEqual({ width: 800, height: 600 });
    });

    it('falls back to canvas.clientWidth', () =>
    {
        const canvas = createCanvas({ cssWidth: 500, cssHeight: 250 });
        const win = createWin({
            __PIXI_APP__: { canvas },
        });

        expect(readScreenSize(win, canvas)).toEqual({ width: 500, height: 250 });
    });
});

describe('anchor pivot and points', () =>
{
    it('detects a finite anchor', () =>
    {
        expect(hasAnchor({ anchor: { x: 0.5, y: 0 } })).toBe(true);
        expect(hasAnchor({})).toBe(false);
    });

    it('reads a finite pivot', () =>
    {
        expect(readPivot({ pivot: { x: 3, y: 4 } })).toEqual({ x: 3, y: 4 });
        expect(readPivot({})).toBeNull();
    });

    it('reads flat points from numbers or point objects', () =>
    {
        expect(readFlatPoints([0, 0, 10, 4])).toEqual([0, 0, 10, 4]);
        expect(readFlatPoints([{ x: 1, y: 2 }, { x: 3, y: 4 }])).toEqual([1, 2, 3, 4]);
        expect(readFlatPoints([1])).toBeUndefined();
    });
});
