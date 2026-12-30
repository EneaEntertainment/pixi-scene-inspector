import { describe, expect, it } from 'vitest';
import { moveNode, moveNodes } from '../../src/page-ops/move';
import { pathOf } from '../../src/page-ops/root';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('moveNodes', () =>
{
    it('reparents a node at an index', () =>
    {
        const moving = createV8Node({ label: 'move' });
        const keep = createV8Node({ label: 'keep' });
        const target = createV8Node({ label: 'target', children: [keep] });
        const stage = createV8Node({ children: [moving, target] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(moveNode('0.0', '0.1', 0, win)).toBe('0.0.0');
        expect(pathOf(moving, win)).toBe('0.0.0');
        expect(target.children[0]).toBe(moving);
    });

    it('refuses to move a node into its own descendant', () =>
    {
        const child = createV8Node({ label: 'child' });
        const parent = createV8Node({ children: [child] });
        const stage = createV8Node({ children: [parent] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(moveNode('0.0', '0.0.0', 0, win)).toBeNull();
    });

    it('skips particle nodes and particle containers', () =>
    {
        const particle = createV8Node({ label: 'p' });
        const particles = createV8Node({ particleChildren: [particle] });
        const other = createV8Node({ label: 'other' });
        const stage = createV8Node({ children: [particles, other] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(moveNode('0.0.0', '0.1', 0, win)).toBeNull();
        expect(moveNodes(['0.1'], '0.0', 0, win)).toBeNull();
        expect(moveNode('0.0', '0.1', 0, win)).toBe('0.0.0');
        expect(other.children[0]).toBe(particles);
    });

    it('moves several nodes and keeps their order', () =>
    {
        const a = createV8Node({ label: 'a' });
        const b = createV8Node({ label: 'b' });
        const target = createV8Node({ label: 'target' });
        const stage = createV8Node({ children: [a, b, target] });
        const win = createWin({ __PIXI_STAGE__: stage });
        const paths = moveNodes(['0.0', '0.1'], '0.2', 0, win);

        expect(paths).toEqual(['0.0.0', '0.0.1']);
        expect(target.children).toEqual([a, b]);
    });

    it('applies BitmapText page mesh insert offset', () =>
    {
        const mesh = createV8Node({ label: 'mesh' });
        const visible = createV8Node({ label: 'visible' });
        const moving = createV8Node({ label: 'moving' });
        const text = createV8Node({ children: [mesh, visible] });
        const stage = createV8Node({ children: [text, moving] });
        const win = createWin({ __PIXI_STAGE__: stage });

        text._activePagesMeshData = [{ mesh }];

        expect(moveNode('0.1', '0.0', 1, win)).toBe('0.0.1');
        expect(text.children.indexOf(moving)).toBe(2);
    });
});
