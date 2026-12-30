import { describe, expect, it } from 'vitest';
import { isMaskData, readRawMask, resolveMaskObject } from '../../src/page-ops/mask-object';
import { createV7MaskData, createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';

describe('mask object helpers', () =>
{
    it('resolves a v8 display object mask', () =>
    {
        const mask = createV8Node({ label: 'mask' });
        const node = createV8Node({ mask });

        expect(readRawMask(node)).toBe(mask);
        expect(resolveMaskObject(node)).toBe(mask);
        expect(isMaskData(mask)).toBe(false);
    });

    it('returns null for a v8 color number mask', () =>
    {
        const node = createV8Node({ mask: 0xff0000 });

        expect(readRawMask(node)).toBe(0xff0000);
        expect(resolveMaskObject(node)).toBeNull();
    });

    it('resolves v7 MaskData to maskObject', () =>
    {
        const mask = createV7Node({ name: 'mask' });
        const data = createV7MaskData({ maskObject: mask, type: 2 });
        const node = createV7Node({ mask: data });

        expect(isMaskData(data)).toBe(true);
        expect(resolveMaskObject(node)).toBe(mask);
    });

    it('reads _mask when mask is absent', () =>
    {
        const mask = createV8Node({ label: 'hidden' });
        const node = createV8Node();

        delete node.mask;
        node._mask = mask;

        expect(readRawMask(node)).toBe(mask);
        expect(resolveMaskObject(node)).toBe(mask);
    });
});
