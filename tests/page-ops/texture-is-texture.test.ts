import { describe, expect, it } from 'vitest';
import {
    isPixiTexture,
    nodeHasTexture,
    nodeTexture,
    textureBaseTexture,
} from '../../src/page-ops/texture/is-texture';
import { createV7Node, createV7Texture } from '../helpers/nodes-v7';
import { createV8Node, createV8Texture } from '../helpers/nodes-v8';

describe('texture identity', () =>
{
    it('returns undefined baseTexture for a v8 source texture', () =>
    {
        const texture = createV8Texture();

        expect(textureBaseTexture(texture)).toBeUndefined();
        expect(isPixiTexture(texture)).toBe(true);
    });

    it('reads v7 baseTexture', () =>
    {
        const texture = createV7Texture();

        expect(textureBaseTexture(texture)).toBe(texture.baseTexture);
        expect(isPixiTexture(texture)).toBe(true);
    });

    it('accepts isTexture true and node texture helpers', () =>
    {
        const texture = { isTexture: true };
        const node = createV8Node({ texture: createV8Texture() });
        const empty = createV7Node();

        expect(isPixiTexture(texture)).toBe(true);
        expect(nodeTexture(node)).toBe(node.texture);
        expect(nodeHasTexture(node)).toBe(true);
        expect(nodeHasTexture(empty)).toBe(false);
    });
});
