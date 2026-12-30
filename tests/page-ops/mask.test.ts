import { describe, expect, it } from 'vitest';
import {
    maskTargetLabel,
    nodeIsMask,
    readMaskInfo,
    setMaskChannel,
    setMaskClipping,
    setMaskInverse,
} from '../../src/page-ops/mask';
import { createV7MaskData, createV7Node, createV7Texture } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin, withPixiVersion } from '../helpers/win';

describe('readMaskInfo', () =>
{
    it('reads v7 stencil, sprite and color mask types', () =>
    {
        const win = createWin();
        const stencil = createV7Node({
            mask: createV7MaskData({ maskObject: createV7Node(), type: 2, enabled: true }),
        });
        const spriteMask = createV7Node({
            texture: createV7Texture(),
        });

        spriteMask.anchor = { x: 0, y: 0 };
        const sprite = createV7Node({
            mask: createV7MaskData({ maskObject: spriteMask, type: 3, enabled: true }),
        });
        const color = createV7Node({
            mask: createV7MaskData({ type: 4, colorMask: 0xff00ff, enabled: true }),
        });

        withPixiVersion(win, '7.4.2', () =>
        {
            expect(readMaskInfo(stencil, win).kind).toBe('stencil');
            expect(readMaskInfo(sprite, win).kind).toBe('alpha');
            expect(readMaskInfo(color, win).kind).toBe('color');
            expect(readMaskInfo(createV7Node({
                mask: createV7MaskData({ maskObject: createV7Node(), type: 1, enabled: true }),
            }), win).kind).toBe('stencil');
        });
    });

    it('reports clipping false when v7 MaskData is disabled', () =>
    {
        const win = createWin();
        const node = createV7Node({
            mask: createV7MaskData({ maskObject: createV7Node(), type: 2, enabled: false }),
        });

        withPixiVersion(win, '7.4.2', () =>
        {
            expect(readMaskInfo(node, win).clipping).toBe(false);
        });
    });

    it('reads a v8 sprite mask as alpha with default red channel', () =>
    {
        const win = createWin();
        const mask = createV8Node({
            texture : { isTexture: true, source: { width: 4, height: 4 } },
            label   : 'sprite',
        });

        mask.anchor = { x: 0, y: 0 };

        const node = createV8Node({ mask });

        withPixiVersion(win, '8.24.0', () =>
        {
            const info = readMaskInfo(node, win);

            expect(info.kind).toBe('alpha');
            expect(info.channel).toBe('red');
        });
    });

    it('reads a v8 graphics mask as stencil', () =>
    {
        const win = createWin();
        const mask = createV8Node({
            context      : { instructions: [] },
            renderPipeId : 'graphics',
        });
        const node = createV8Node({ mask });

        withPixiVersion(win, '8.24.0', () =>
        {
            expect(readMaskInfo(node, win).kind).toBe('stencil');
        });
    });

    it('prefers v8 _maskEffect.pipe', () =>
    {
        const win = createWin();
        const mask = createV8Node();
        const node = createV8Node({
            mask,
            _maskEffect: { pipe: 'alphaMask' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            expect(readMaskInfo(node, win).kind).toBe('alpha');
        });
    });

    it('reads a v8 color number mask and inverse flag', () =>
    {
        const win = createWin();
        const node = createV8Node({
            mask         : 0x112233,
            _maskOptions : { inverse: true, channel: 'red' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            const info = readMaskInfo(node, win);

            expect(info.kind).toBe('color');
            expect(info.colorMask).toBe(0x112233);
            expect(info.inverse).toBe(true);
        });
    });
});

describe('setMaskClipping', () =>
{
    it('toggles v7 MaskData enabled and keeps the mask', () =>
    {
        const win = createWin();
        const data = createV7MaskData({ maskObject: createV7Node(), type: 2, enabled: true });
        const node = createV7Node({ mask: data });

        withPixiVersion(win, '7.4.2', () =>
        {
            expect(setMaskClipping(node, false, win)).toBe(true);
            expect(data.enabled).toBe(false);
            expect(node.mask).toBe(data);
            expect(setMaskClipping(node, true, win)).toBe(true);
            expect(data.enabled).toBe(true);
        });
    });

    it('detaches, stashes and restores a v7 raw display mask', () =>
    {
        const win = createWin();
        const mask = createV7Node({ name: 'mask', renderable: true });
        const node = createV7Node({ mask });

        withPixiVersion(win, '7.4.2', () =>
        {
            expect(setMaskClipping(node, false, win)).toBe(true);
            expect(node.mask).toBeNull();
            expect(mask.renderable).toBe(false);
            expect(setMaskClipping(node, true, win)).toBe(true);
            expect(node.mask).toBe(mask);
            expect(mask.renderable).toBe(true);
        });
    });

    it('clears a v8 mask, hides includeInBuild and restores through setMask', () =>
    {
        const win = createWin();
        const mask = createV8Node({ includeInBuild: true, renderable: true });
        const node = createV8Node({
            mask,
            _maskOptions: { inverse: true, channel: 'alpha' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            expect(setMaskClipping(node, false, win)).toBe(true);
            expect(node.mask).toBeNull();
            expect(mask.includeInBuild).toBe(false);
            expect(setMaskClipping(node, true, win)).toBe(true);
            expect(node.mask).toBe(mask);
            expect(node._maskOptions?.inverse).toBe(true);
            expect(node._maskOptions?.channel).toBe('alpha');
        });
    });

    it('sets renderable true on a v8 stencil mask after enable', () =>
    {
        const win = createWin();
        const mask = createV8Node({
            includeInBuild : true,
            renderable     : false,
            renderPipeId   : 'graphics',
            context        : { instructions: [] },
        });
        const node = createV8Node({
            mask,
            _maskEffect: { pipe: 'stencilMask' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            setMaskClipping(node, false, win);
            expect(setMaskClipping(node, true, win)).toBe(true);
            expect(mask.renderable).toBe(true);
        });
    });
});

describe('setMaskInverse and setMaskChannel', () =>
{
    it('returns false on v7', () =>
    {
        const win = createWin();
        const node = createV7Node({
            mask: createV7MaskData({ maskObject: createV7Node(), type: 3 }),
        });

        withPixiVersion(win, '7.4.2', () =>
        {
            expect(setMaskInverse(node, true, win)).toBe(false);
            expect(setMaskChannel(node, 'alpha', win)).toBe(false);
        });
    });

    it('writes inverse and channel while v8 clipping is on', () =>
    {
        const win = createWin();
        const mask = createV8Node();

        mask.texture = { isTexture: true, source: { width: 2, height: 2 } };
        mask.anchor = { x: 0, y: 0 };

        const node = createV8Node({
            mask,
            _maskOptions: { inverse: false, channel: 'red' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            expect(setMaskInverse(node, true, win)).toBe(true);
            expect(node._maskOptions?.inverse).toBe(true);
            expect(setMaskChannel(node, 'alpha', win)).toBe(true);
            expect(node._maskOptions?.channel).toBe('alpha');
        });
    });

    it('writes inverse and channel into the v8 stash while clipping is off', () =>
    {
        const win = createWin();
        const mask = createV8Node();

        mask.texture = { isTexture: true, source: { width: 2, height: 2 } };
        mask.anchor = { x: 0, y: 0 };

        const node = createV8Node({
            mask,
            _maskOptions: { inverse: false, channel: 'red' },
        });

        withPixiVersion(win, '8.24.0', () =>
        {
            setMaskClipping(node, false, win);
            expect(setMaskInverse(node, true, win)).toBe(true);
            expect(setMaskChannel(node, 'alpha', win)).toBe(true);
            setMaskClipping(node, true, win);
            expect(node._maskOptions?.inverse).toBe(true);
            expect(node._maskOptions?.channel).toBe('alpha');
        });
    });
});

describe('maskTargetLabel and nodeIsMask', () =>
{
    it('labels a named mask and detects isMask', () =>
    {
        const win = createWin();
        const mask = createV8Node({ label: 'clip' });
        const node = createV8Node({ mask });

        mask.isMask = true;

        withPixiVersion(win, '8.24.0', () =>
        {
            expect(maskTargetLabel(node, win)).toContain('clip');
            expect(nodeIsMask(mask)).toBe(true);
            expect(nodeIsMask(node)).toBe(false);
        });
    });
});
