import { describe, expect, it } from 'vitest';
import { customLabelOf, isPixi8, typeNameOf } from '../../src/page-ops/types';
import { createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin, withPixiVersion } from '../helpers/win';

describe('isPixi8', () =>
{
    it('returns true for VERSION 8.x', () =>
    {
        const win = createWin({ PIXI: { VERSION: '8.24.0' } });

        expect(isPixi8(null, win)).toBe(true);
    });

    it('returns false for VERSION 7.x', () =>
    {
        const win = createWin({ PIXI: { VERSION: '7.4.2' } });

        expect(isPixi8(null, win)).toBe(false);
    });

    it('returns true without VERSION when getLocalBounds has containsPoint', () =>
    {
        const win = createWin();
        const root = createV7Node();

        root.getLocalBounds = () => ({
            minX          : 0,
            minY          : 0,
            maxX          : 10,
            maxY          : 10,
            containsPoint : () => true,
        });

        expect('label' in root).toBe(false);
        expect(isPixi8(root, win)).toBe(true);
    });

    it('returns true without VERSION when bounds lack containsPoint but root has label', () =>
    {
        const win = createWin();
        const root = createV8Node({ withContainsPoint: true });

        root.getLocalBounds = () => ({ x: 0, y: 0, width: 10, height: 10 });

        expect('label' in root).toBe(true);
        expect(isPixi8(root, win)).toBe(true);
    });

    it('does not call getLocalBounds when the node has label', () =>
    {
        const win = createWin();
        const root = createV8Node({ label: 'Spinning0', mask: createV8Node({ label: 'SlotMask' }) });
        let calls = 0;
        const original = root.getLocalBounds;

        root.getLocalBounds = () =>
        {
            calls += 1;

            return original?.();
        };

        expect(isPixi8(root, win)).toBe(true);
        expect(calls).toBe(0);
    });

    it('returns false without VERSION, label, or containsPoint bounds', () =>
    {
        const win = createWin();
        const root = createV7Node();

        expect(isPixi8(root, win)).toBe(false);
    });
});

describe('customLabelOf', () =>
{
    it('reads label and ignores name in v8', () =>
    {
        const win = createWin();
        const node = createV8Node({ label: 'hero' });

        node.name = 'ignored';

        expect(customLabelOf(node, true, win)).toBe('hero');
    });

    it('reads name in v7', () =>
    {
        const win = createWin();
        const node = createV7Node({ name: 'board' });

        expect(customLabelOf(node, false, win)).toBe('board');
    });

    it('falls back according to customLabelOf when label is empty', () =>
    {
        const win = createWin();
        const node = createV8Node({ label: '' });

        expect(customLabelOf(node, true, win)).toBe('Object');
    });
});

describe('typeNameOf', () =>
{
    it('uses a known prototype name', () =>
    {
        class Sprite
        {
        }

        const node = Object.assign(new Sprite(), createV8Node());
        const win = createWin();

        expect(typeNameOf(node, win)).toBe('Sprite');
    });

    it('uses instanceof against win.PIXI.Sprite', () =>
    {
        class SpriteCtor
        {
        }

        Object.defineProperty(SpriteCtor, 'name', { value: 'x' });

        const node = new SpriteCtor() as unknown as ReturnType<typeof createV8Node>;
        const win = createWin({
            PIXI: { Sprite: SpriteCtor },
        });

        expect(typeNameOf(node, win)).toBe('Sprite');
    });

    it('falls back to typeNameFromShape', () =>
    {
        const win = createWin();
        const node = createV8Node();

        withPixiVersion(win, '8.24.0', () =>
        {
            node.texture = { isTexture: true, source: { width: 8, height: 8 } };
            node.anchor = { x: 0, y: 0 };

            expect(typeNameOf(node, win)).toBe('Sprite');
        });
    });
});
