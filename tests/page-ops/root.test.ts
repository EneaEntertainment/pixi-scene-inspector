import { describe, expect, it } from 'vitest';
import {
    bitmapPageMeshInsertOffset,
    childrenOf,
    findRoot,
    isParticleContainerNode,
    isParticleNode,
    pathOf,
    resolveByPath,
} from '../../src/page-ops/root';
import { createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { attachChildren, type DuckNode } from '../helpers/tree';
import { createWin } from '../helpers/win';

import type { PixiNode } from '../../src/page-ops/pixi-node';

describe('findRoot', () =>
{
    it('prefers __PIXI_STAGE__', () =>
    {
        const stage = createV8Node({ label: 'stage' });
        const appStage = createV8Node({ label: 'app' });
        const win = createWin({
            __PIXI_STAGE__ : stage,
            __PIXI_APP__   : { stage: appStage },
        });

        expect(findRoot(win)).toEqual({ root: stage, source: '__PIXI_STAGE__' });
    });

    it('falls back to __PIXI_APP__.stage', () =>
    {
        const stage = createV8Node();
        const win = createWin({
            __PIXI_APP__: { stage },
        });

        expect(findRoot(win)).toEqual({ root: stage, source: '__PIXI_APP__' });
    });

    it('uses renderer lastObjectRendered', () =>
    {
        const stage = createV8Node();
        const win = createWin({
            __PIXI_RENDERER__: { lastObjectRendered: stage },
        });

        expect(findRoot(win)?.root).toBe(stage);
        expect(findRoot(win)?.source).toBe('renderer.lastObjectRendered');
    });

    it('uses renderer _lastObjectRendered', () =>
    {
        const stage = createV8Node();
        const win = createWin({
            __PIXI_RENDERER__: { _lastObjectRendered: stage },
        });

        expect(findRoot(win)?.root).toBe(stage);
        expect(findRoot(win)?.source).toBe('renderer._lastObjectRendered');
    });

    it('uses hook capture stage', () =>
    {
        const stage = createV8Node();
        const win = createWin({
            __PIXI_SCENE_INSPECTOR_CAPTURE__: { stage },
        });

        expect(findRoot(win)).toEqual({ root: stage, source: '__PIXI_APP_INIT__' });
    });

    it('uses __PIXI_DEVTOOLS__', () =>
    {
        const stage = createV8Node();
        const win = createWin({
            __PIXI_DEVTOOLS__: { stage },
        });

        expect(findRoot(win)).toEqual({ root: stage, source: '__PIXI_DEVTOOLS__' });
    });
});

describe('childrenOf', () =>
{
    it('reads a children array', () =>
    {
        const child = createV8Node({ label: 'child' });
        const parent = createV8Node({ children: [child] });

        expect(childrenOf(parent)).toEqual([child]);
    });

    it('reads children.list', () =>
    {
        const child = createV7Node({ name: 'child' });
        const parent = createV7Node() as PixiNode;

        parent.children = { list: [child] };

        expect(childrenOf(parent)).toEqual([child]);
    });

    it('reads list', () =>
    {
        const child = createV7Node();
        const parent = createV7Node() as PixiNode;

        delete parent.children;
        parent.list = [child];

        expect(childrenOf(parent)).toEqual([child]);
    });

    it('merges particleChildren without duplicates', () =>
    {
        const child = createV8Node({ label: 'child' });
        const particle = createV8Node({ label: 'particle' });
        const parent = createV8Node({
            children         : [child],
            particleChildren : [child, particle],
        });

        expect(childrenOf(parent)).toEqual([child, particle]);
    });

    it('filters BitmapText page meshes', () =>
    {
        const mesh = createV8Node({ label: 'mesh' });
        const glyph = createV8Node({ label: 'glyph' });
        const text = createV8Node({ children: [mesh, glyph] });

        text._activePagesMeshData = [{ mesh }];

        expect(childrenOf(text)).toEqual([glyph]);
    });

    it('prepends a View3D Scene3D root', () =>
    {
        const scene = createV8Node({ label: 'scene' });
        const extra = createV8Node({ label: 'extra' });
        const view = createV8Node({ children: [extra] });

        scene._view3d = { root: scene };
        scene.children = [];
        view.root = scene;
        (view as DuckNode & { raycast: () => null }).raycast = () => null;

        expect(childrenOf(view)[0]).toBe(scene);
        expect(childrenOf(view)).toContain(extra);
    });
});

describe('bitmapPageMeshInsertOffset', () =>
{
    it('counts hidden page meshes before the visible index', () =>
    {
        const mesh = createV8Node();
        const first = createV8Node({ label: 'a' });
        const second = createV8Node({ label: 'b' });
        const parent = createV8Node({ children: [mesh, first, second] });

        parent._activePagesMeshData = [{ mesh }];

        expect(bitmapPageMeshInsertOffset(parent, 1, second)).toBe(1);
    });
});

describe('pathOf and resolveByPath', () =>
{
    it('uses 0 for the root and child indices', () =>
    {
        const child = createV8Node({ label: 'child' });
        const stage = createV8Node({ children: [child] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(pathOf(stage, win)).toBe('0');
        expect(pathOf(child, win)).toBe('0.0');
        expect(resolveByPath('0.0', win)).toBe(child);
    });

    it('returns null for a missing path', () =>
    {
        const stage = createV8Node();
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(resolveByPath('0.4', win)).toBeNull();
    });

    it('roundtrips pathOf(resolveByPath(id))', () =>
    {
        const grandchild = createV8Node({ label: 'g' });
        const child = createV8Node({ children: [grandchild] });
        const stage = createV8Node({ children: [child] });
        const win = createWin({ __PIXI_STAGE__: stage });
        const id = '0.0.0';

        expect(pathOf(resolveByPath(id, win) as DuckNode, win)).toBe(id);
    });
});

describe('particle helpers', () =>
{
    it('detects particle containers and particle nodes', () =>
    {
        const particle = createV8Node({ label: 'p' });
        const container = createV8Node({ particleChildren: [particle] });
        const stage = createV8Node({ children: [container] });
        const win = createWin({ __PIXI_STAGE__: stage });

        attachChildren(container, []);

        expect(isParticleContainerNode(container)).toBe(true);
        expect(isParticleNode(particle, win)).toBe(true);
        expect(isParticleNode(container, win)).toBe(false);
    });
});
