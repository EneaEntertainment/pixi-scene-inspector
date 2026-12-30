import { describe, expect, it } from 'vitest';
import { pick3DNodesAt } from '../../src/page-ops/pick-3d';
import { createV8Node } from '../helpers/nodes-v8';

import type { View3DNode } from '../../src/page-ops/node-3d';
import type { PixiNode } from '../../src/page-ops/pixi-node';

function pickable(label: string, extras: Record<string, unknown> = {}): PixiNode
{
    const node = createV8Node({ label });

    node.hitVolume = { type: 'box' };
    Object.assign(node, extras);

    return node;
}

function viewWith(
    root: PixiNode,
    raycast?: View3DNode['raycast'],
): View3DNode
{
    const view = createV8Node() as View3DNode;

    view.root = root;
    view.raycast = raycast;

    return view;
}

describe('pick3DNodesAt', () =>
{
    it('returns an empty list without raycast', () =>
    {
        const root = createV8Node({ children: [pickable('mesh')] });

        expect(pick3DNodesAt(viewWith(root), { x: 1, y: 1 }, false)).toEqual([]);
    });

    it('temporarily sets eventMode to static and restores it', () =>
    {
        const mesh = pickable('mesh', { eventMode: 'passive' });
        const root = createV8Node({ children: [mesh] });
        let seen: string | undefined;
        const view = viewWith(root, () =>
        {
            if (seen === undefined)
            {
                seen = mesh.eventMode;
            }

            if (mesh.eventMode === 'none')
            {
                return null;
            }

            return { node: mesh };
        });

        expect(pick3DNodesAt(view, { x: 4, y: 5 }, false)).toEqual([mesh]);
        expect(seen).toBe('static');
        expect(mesh.eventMode).toBe('passive');
    });

    it('suppresses a repeated hit and then restores eventMode', () =>
    {
        const first = pickable('a', { eventMode: 'static' });
        const second = pickable('b', { eventMode: 'static' });
        const root = createV8Node({ children: [first, second] });
        const seenModes: Array<string | undefined> = [];
        const view = viewWith(root, () =>
        {
            seenModes.push(first.eventMode);

            if (first.eventMode !== 'none')
            {
                return { node: first };
            }

            if (second.eventMode !== 'none')
            {
                return { node: second };
            }

            return null;
        });

        expect(pick3DNodesAt(view, { x: 0, y: 0 }, false)).toEqual([first, second]);
        expect(seenModes).toContain('none');
        expect(first.eventMode).toBe('static');
        expect(second.eventMode).toBe('static');
    });

    it('reveals hidden world visibility when includeHidden is true', () =>
    {
        const mesh = pickable('mesh', { eventMode: 'static', visible: false });

        (mesh as PixiNode & { _worldVisible: number })._worldVisible = 0;

        const root = createV8Node({ children: [mesh] });
        let seen: number | undefined;
        const view = viewWith(root, () =>
        {
            seen = (mesh as PixiNode & { _worldVisible?: number })._worldVisible;

            if (mesh.eventMode === 'none')
            {
                return null;
            }

            return { node: mesh };
        });

        expect(pick3DNodesAt(view, { x: 0, y: 0 }, true)).toEqual([mesh]);
        expect(seen).toBe(1);
        expect((mesh as PixiNode & { _worldVisible?: number })._worldVisible).toBe(0);
    });

    it('does not pick invisible or unrenderable nodes without includeHidden', () =>
    {
        const hidden = pickable('hidden', { visible: false, eventMode: 'static' });
        const silent = pickable('silent', { renderable: false, eventMode: 'static' });
        const root = createV8Node({ children: [hidden, silent] });
        let called = 0;
        const view = viewWith(root, () =>
        {
            called += 1;

            return { node: hidden };
        });

        expect(pick3DNodesAt(view, { x: 0, y: 0 }, false)).toEqual([]);
        expect(called).toBe(0);
    });

    it('stops after a few raycast hits', () =>
    {
        const a = pickable('a', { eventMode: 'static' });
        const b = pickable('b', { eventMode: 'static' });
        const c = pickable('c', { eventMode: 'static' });
        const root = createV8Node({ children: [a, b, c] });
        const order = [a, b, c];
        let index = 0;
        const view = viewWith(root, () =>
        {
            const node = order[index];

            index += 1;

            return node ? { node } : null;
        });

        expect(pick3DNodesAt(view, { x: 0, y: 0 }, false)).toEqual([a, b, c]);
    });
});
