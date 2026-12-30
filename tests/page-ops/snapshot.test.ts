import { describe, expect, it } from 'vitest';
import { takeSnapshot } from '../../src/page-ops/snapshot';
import { createV7MaskData, createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin, withPixiVersion } from '../helpers/win';

describe('takeSnapshot', () =>
{
    it('reads v8 tree labels from label', () =>
    {
        const child = createV8Node({ label: 'logo' });
        const stage = createV8Node({ label: 'stage', children: [child] });
        const win = createWin({ __PIXI_STAGE__: stage });

        withPixiVersion(win, '8.24.0', () =>
        {
            const snapshot = takeSnapshot(win);

            expect(snapshot.ok).toBe(true);

            if (snapshot.ok === true)
            {
                expect(snapshot.tree.label).toBe('stage');
                expect(snapshot.tree.children[0]?.label).toBe('logo');
            }
        });
    });

    it('reads v7 tree labels from name', () =>
    {
        const child = createV7Node({ name: 'logo' });
        const stage = createV7Node({ name: 'stage', children: [child] });
        const win = createWin({ __PIXI_STAGE__: stage });

        withPixiVersion(win, '7.4.2', () =>
        {
            const snapshot = takeSnapshot(win);

            expect(snapshot.ok).toBe(true);

            if (snapshot.ok === true)
            {
                expect(snapshot.tree.label).toBe('stage');
                expect(snapshot.tree.children[0]?.label).toBe('logo');
            }
        });
    });

    it('marks cachedAsTexture from isCachedAsTexture and cacheAsBitmap', () =>
    {
        const v8 = createV8Node({ isCachedAsTexture: true });
        const v7 = createV7Node({ cacheAsBitmap: true });

        const win8 = createWin({ __PIXI_STAGE__: v8 });

        withPixiVersion(win8, '8.24.0', () =>
        {
            const snapshot = takeSnapshot(win8);

            expect(snapshot.ok && snapshot.tree.cachedAsTexture).toBe(true);
        });

        const win7 = createWin({ __PIXI_STAGE__: v7 });

        withPixiVersion(win7, '7.4.2', () =>
        {
            const snapshot = takeSnapshot(win7);

            expect(snapshot.ok && snapshot.tree.cachedAsTexture).toBe(true);
        });
    });

    it('reports hasMask and isMask for v7 MaskData and v8 display masks', () =>
    {
        const v7Mask = createV7Node({ name: 'mask' });
        const v7 = createV7Node({
            name     : 'host',
            mask     : createV7MaskData({ maskObject: v7Mask, type: 2 }),
            children : [v7Mask],
        });
        const v8Mask = createV8Node({ label: 'mask' });
        const v8 = createV8Node({
            label    : 'host',
            mask     : v8Mask,
            children : [v8Mask],
        });
        const win7 = createWin({ __PIXI_STAGE__: v7 });
        const win8 = createWin({ __PIXI_STAGE__: v8 });

        withPixiVersion(win7, '7.4.2', () =>
        {
            const snapshot = takeSnapshot(win7);

            expect(snapshot.ok).toBe(true);

            if (snapshot.ok === true)
            {
                expect(snapshot.tree.hasMask).toBe(true);
                expect(snapshot.tree.children[0]?.isMask).toBe(true);
            }
        });

        withPixiVersion(win8, '8.24.0', () =>
        {
            const snapshot = takeSnapshot(win8);

            expect(snapshot.ok).toBe(true);

            if (snapshot.ok === true)
            {
                expect(snapshot.tree.hasMask).toBe(true);
                expect(snapshot.tree.children[0]?.isMask).toBe(true);
            }
        });
    });

    it('copies visible, renderable and cullable flags', () =>
    {
        const stage = createV8Node({
            visible    : false,
            renderable : false,
            cullable   : true,
        });
        const win = createWin({ __PIXI_STAGE__: stage });

        withPixiVersion(win, '8.24.0', () =>
        {
            const snapshot = takeSnapshot(win);

            expect(snapshot.ok).toBe(true);

            if (snapshot.ok === true)
            {
                expect(snapshot.tree.visible).toBe(false);
                expect(snapshot.tree.renderable).toBe(false);
                expect(snapshot.tree.cullable).toBe(true);
            }
        });
    });

    it('returns ok false with a hint when the root is missing', () =>
    {
        const win = createWin({
            PIXI: { VERSION: '8.24.0' },
        });
        const snapshot = takeSnapshot(win);

        expect(snapshot.ok).toBe(false);

        if (snapshot.ok === false)
        {
            expect(snapshot.reason).toContain('PIXI global present');
        }
    });

    it('walks a small tree', () =>
    {
        const stage = createV8Node({
            children: [createV8Node(), createV8Node()],
        });
        const win = createWin({ __PIXI_STAGE__: stage });
        const snapshot = takeSnapshot(win);

        expect(snapshot.ok).toBe(true);

        if (snapshot.ok === true)
        {
            expect(snapshot.tree.children).toHaveLength(2);
        }
    });
});
