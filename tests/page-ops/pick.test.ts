import { describe, expect, it } from 'vitest';
import { pickPathIdAt } from '../../src/page-ops/pick';
import { applyMatrix, computeWorldMatrix } from '../helpers/matrix';
import { createV8Node } from '../helpers/nodes-v8';
import { createPickNode, mountPickScene, pickAt, type PickVersion } from '../helpers/pick-scene';
import { createWin } from '../helpers/win';

import type { DuckNode } from '../helpers/tree';

function hideBoundsFallbacks(node: DuckNode)
{
    node.getBounds = undefined;
    node.getLocalBounds = () => ({});
}

function hideLocalBoundsFallback(node: DuckNode)
{
    node.getLocalBounds = () => ({});
}

const VERSIONS: Array<PickVersion> = ['v7', 'v8'];

describe.each(VERSIONS)('pickPathIdAt %s', (version) =>
{
    it('picks the logo instead of the queens board', () =>
    {
        const board = createPickNode(version, {
            x      : 250,
            width  : 605,
            height : 400,
        });
        const logo = createPickNode(version, {
            x      : 40,
            y      : 40,
            width  : 80,
            height : 80,
        });
        const stage = createPickNode(version, {
            width    : 800,
            height   : 600,
            children : [logo, board],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 80, 80)).toBe('0.0');
    });

    it('picks the queens logo through containsPoint without bounds fallbacks', () =>
    {
        const board = createPickNode(version, {
            x             : 250,
            width         : 605,
            height        : 400,
            withGetBounds : false,
        });
        const logo = createPickNode(version, {
            x             : 40,
            y             : 40,
            width         : 80,
            height        : 80,
            withGetBounds : false,
        });
        const stage = createPickNode(version, {
            width             : 800,
            height            : 600,
            withContainsPoint : false,
            withGetBounds     : false,
            children          : [logo, board],
        });

        hideBoundsFallbacks(board);
        hideBoundsFallbacks(logo);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 80, 80)).toBe('0.0');
    });

    it('hits inside world bounds of a node shifted to x=200', () =>
    {
        const node = createPickNode(version, {
            x      : 200,
            width  : 100,
            height : 100,
        });
        const stage = createPickNode(version, {
            width             : 5,
            height            : 5,
            withContainsPoint : false,
            children          : [node],
        });

        hideBoundsFallbacks(node);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 250, 50)).toBe('0.0');
    });

    it('misses outside world bounds of a node shifted to x=200', () =>
    {
        const node = createPickNode(version, {
            x      : 200,
            width  : 100,
            height : 100,
        });
        const stage = createPickNode(version, {
            width             : 10,
            height            : 10,
            withContainsPoint : false,
            children          : [node],
        });

        hideBoundsFallbacks(node);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 50, 50)).toBeNull();
    });

    it('hits and misses a rotated and scaled node', () =>
    {
        const node = createPickNode(version, {
            x        : 100,
            y        : 100,
            rotation : Math.PI / 2,
            scaleX   : 2,
            scaleY   : 2,
            width    : 20,
            height   : 10,
        });
        const stage = createPickNode(version, {
            width             : 5,
            height            : 5,
            withContainsPoint : false,
            children          : [node],
        });

        hideBoundsFallbacks(node);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 90, 120)).toBe('0.0');
        expect(pickAt(scene, 100, 90)).toBeNull();
    });

    it('misses a 45 degree node inside its AABB when only containsPoint can hit', () =>
    {
        const node = createPickNode(version, {
            x             : 100,
            y             : 100,
            rotation      : Math.PI / 4,
            width         : 40,
            height        : 40,
            withGetBounds : false,
        });
        const stage = createPickNode(version, {
            width             : 5,
            height            : 5,
            withContainsPoint : false,
            withGetBounds     : false,
            children          : [node],
        });

        hideBoundsFallbacks(node);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version, stage });
        const matrix = computeWorldMatrix(node);
        const inside = applyMatrix(matrix, 20, 20);
        const aabbCorner = applyMatrix(matrix, -8, 20);

        expect(pickAt(scene, inside.x, inside.y)).toBe('0.0');
        expect(pickAt(scene, aabbCorner.x, aabbCorner.y)).toBeNull();
    });

    it('falls back to getBounds when containsPoint is missing', () =>
    {
        const node = createPickNode(version, {
            withContainsPoint : false,
            x                 : 30,
            y                 : 30,
            width             : 40,
            height            : 40,
        });
        const stage = createPickNode(version, {
            width             : 800,
            height            : 600,
            withContainsPoint : false,
            children          : [node],
        });

        hideLocalBoundsFallback(node);
        hideLocalBoundsFallback(stage);

        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 50, 50)).toBe('0.0');
    });

    it('falls back to local bounds world corners', () =>
    {
        const node = createPickNode(version, {
            withContainsPoint : false,
            withGetBounds     : false,
            x                 : 10,
            y                 : 10,
            width             : 30,
            height            : 30,
        });
        const stage = createPickNode(version, {
            withContainsPoint : false,
            withGetBounds     : false,
            width             : 5,
            height            : 5,
            children          : [node],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 20, 20)).toBe('0.0');
    });

    it('uses unmasked local bounds when the mask sits outside the node', () =>
    {
        const mask = createPickNode(version, {
            width  : 10,
            height : 10,
        });
        const node = createPickNode(version, {
            withContainsPoint : false,
            withGetBounds     : false,
            x                 : 10,
            y                 : 10,
            width             : 40,
            height            : 40,
            maskedWidth       : 10,
            maskedHeight      : 10,
            mask,
        });
        const stage = createPickNode(version, {
            withContainsPoint : false,
            withGetBounds     : false,
            width             : 5,
            height            : 5,
            children          : [node, mask],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 40, 40)).toBe('0.0');
        expect(node.mask).toBe(mask);
    });

    it('skips invisible nodes unless includeHidden is true', () =>
    {
        const node = createPickNode(version, {
            visible : false,
            width   : 40,
            height  : 40,
        });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [node],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 10, 10)).toBeNull();
        expect(pickAt(scene, 10, 10, null, true, { includeHidden: true })).toBe('0.0');
    });

    it('skips unrenderable nodes unless includeHidden is true', () =>
    {
        const node = createPickNode(version, {
            renderable : false,
            width      : 40,
            height     : 40,
        });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [node],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 10, 10)).toBeNull();
        expect(pickAt(scene, 10, 10, null, true, { includeHidden: true })).toBe('0.0');
    });

    it('drops the root hit when a deeper hit exists', () =>
    {
        const child = createPickNode(version, { width: 40, height: 40 });
        const stage = createPickNode(version, {
            width    : 800,
            height   : 600,
            children : [child],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 10, 10)).toBe('0.0');
        expect(pickAt(scene, 10, 10, '0.0', false)).toBe('0.0');
    });

    it('cycles to the next hit when the pointer did not move', () =>
    {
        const back = createPickNode(version, { width: 40, height: 40 });
        const front = createPickNode(version, { width: 40, height: 40 });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [back, front],
        });
        const scene = mountPickScene({ version, stage });
        const top = pickAt(scene, 10, 10, null, true);

        expect(top).toBe('0.1');
        expect(pickAt(scene, 10, 10, top, false)).toBe('0.0');
        expect(pickAt(scene, 10, 10, top, true)).toBe('0.1');
    });

    it('cycles in reverse', () =>
    {
        const back = createPickNode(version, { width: 40, height: 40 });
        const mid = createPickNode(version, { width: 40, height: 40 });
        const front = createPickNode(version, { width: 40, height: 40 });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [back, mid, front],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 10, 10, '0.1', false)).toBe('0.0');
        expect(pickAt(scene, 10, 10, '0.2', false, { reverse: true })).toBe('0.0');
        expect(pickAt(scene, 10, 10, '0.0', false, { reverse: true })).toBe('0.1');
    });

    it('maps CSS canvas center to world screen center', () =>
    {
        const node = createPickNode(version, {
            x      : 350,
            y      : 250,
            width  : 100,
            height : 100,
        });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [node],
        });
        const scene = mountPickScene({
            version,
            stage,
            canvasRect : { left: 0, top: 0, width: 400, height: 300 },
            screen     : { width: 800, height: 600 },
        });

        expect(pickAt(scene, 200, 150)).toBe('0.0');
    });

    it('respects canvas rect left and top offsets', () =>
    {
        const node = createPickNode(version, { width: 40, height: 40 });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [node],
        });
        const scene = mountPickScene({
            version,
            stage,
            canvasRect: { left: 20, top: 30, width: 800, height: 600 },
        });

        expect(pickAt(scene, 30, 40)).toBe('0.0');
        expect(pickAt(scene, 10, 10)).toBeNull();
    });

    it('limits picking to rootPathId', () =>
    {
        const inner = createPickNode(version, { width: 40, height: 40 });
        const branch = createPickNode(version, {
            width    : 40,
            height   : 40,
            children : [inner],
        });
        const other = createPickNode(version, {
            x      : 0,
            y      : 0,
            width  : 40,
            height : 40,
        });
        const stage = createPickNode(version, {
            width    : 5,
            height   : 5,
            children : [branch, other],
        });
        const scene = mountPickScene({ version, stage });

        expect(pickAt(scene, 10, 10)).toBe('0.1');
        expect(pickAt(scene, 10, 10, null, true, { rootPathId: '0.0' })).toBe('0.0.0');
    });
});

describe('pickPathIdAt canvas failures', () =>
{
    it('returns null without a canvas', () =>
    {
        const win = createWin({
            __PIXI_APP__: { stage: createV8Node() },
        });

        expect(pickPathIdAt(10, 10, null, true, win)).toBeNull();
    });

    it('returns null for a zero-size canvas rect', () =>
    {
        const stage = createV8Node();
        const scene = mountPickScene({
            version    : 'v8',
            stage,
            canvasRect : { left: 0, top: 0, width: 0, height: 0 },
        });

        expect(pickAt(scene, 10, 10)).toBeNull();
    });
});

describe('pickPathIdAt v8 toLocal fallback', () =>
{
    it('still picks a v8 node without toLocal through the inverse matrix', () =>
    {
        const node = createV8Node({
            x             : 200,
            width         : 80,
            height        : 80,
            withToLocal   : false,
            withGetBounds : false,
        });
        const stage = createV8Node({
            width             : 5,
            height            : 5,
            withContainsPoint : false,
            withGetBounds     : false,
            children          : [node],
        });

        hideBoundsFallbacks(node);
        hideBoundsFallbacks(stage);

        const scene = mountPickScene({ version: 'v8', stage });

        expect(pickAt(scene, 220, 20)).toBe('0.0');
        expect(pickAt(scene, 50, 20)).toBeNull();
    });
});
