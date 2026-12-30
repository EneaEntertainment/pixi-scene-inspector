import { describe, expect, it } from 'vitest';
import { typeNameFromShape } from '../../src/page-ops/detect-node-type';
import { createWin, withPixiVersion } from '../helpers/win';

import type { PixiNode } from '../../src/page-ops/pixi-node';

function detect(node: PixiNode, version: '7.4.2' | '8.24.0'): string
{
    const win = createWin();

    return withPixiVersion(win, version, () => typeNameFromShape(node));
}

function shape(node: Record<string, unknown>): PixiNode
{
    return node as PixiNode;
}

describe('typeNameFromShape', () =>
{
    it('detects Sprite from texture and anchor', () =>
    {
        expect(detect({
            texture : { isTexture: true },
            anchor  : { x: 0.5, y: 0.5 },
        }, '8.24.0')).toBe('Sprite');
    });

    it('detects TilingSprite from tilePosition and tileScale', () =>
    {
        expect(detect({
            tilePosition : { x: 0, y: 0 },
            tileScale    : { x: 1, y: 1 },
        }, '7.4.2')).toBe('TilingSprite');
    });

    it('detects NineSlicePlane on v7 when geometry is present', () =>
    {
        expect(detect(shape({
            leftWidth    : 4,
            rightWidth   : 4,
            topHeight    : 4,
            bottomHeight : 4,
            geometry     : {},
        }), '7.4.2')).toBe('NineSlicePlane');
    });

    it('detects NineSliceSprite on v8 without geometry', () =>
    {
        expect(detect({
            leftWidth    : 4,
            rightWidth   : 4,
            topHeight    : 4,
            bottomHeight : 4,
        }, '8.24.0')).toBe('NineSliceSprite');
    });

    it('detects SimpleRope on v7 and MeshRope on v8', () =>
    {
        const node = shape({ geometry: { points: [0, 0, 10, 0] } });

        expect(detect(node, '7.4.2')).toBe('SimpleRope');
        expect(detect(node, '8.24.0')).toBe('MeshRope');
    });

    it('detects SimplePlane on v7 and MeshPlane on v8', () =>
    {
        const node = shape({ geometry: { verticesX: 4, verticesY: 4 } });

        expect(detect(node, '7.4.2')).toBe('SimplePlane');
        expect(detect(node, '8.24.0')).toBe('MeshPlane');
    });

    it('detects SimpleMesh on v7 and MeshSimple on v8', () =>
    {
        const node = shape({
            geometry : {},
            vertices : new Float32Array([0, 0, 1, 0, 1, 1]),
        });

        expect(detect(node, '7.4.2')).toBe('SimpleMesh');
        expect(detect(node, '8.24.0')).toBe('MeshSimple');
    });

    it('detects Graphics from v7 geometry.graphicsData', () =>
    {
        expect(detect(shape({
            geometry: { graphicsData: [{ shape: { type: 'rectangle' } }] },
        }), '7.4.2')).toBe('Graphics');
    });

    it('detects Graphics from v8 context.instructions or renderPipeId', () =>
    {
        expect(detect(shape({
            context: { instructions: [] },
        }), '8.24.0')).toBe('Graphics');
        expect(detect({
            renderPipeId: 'graphics',
        }, '8.24.0')).toBe('Graphics');
    });

    it('detects ParticleContainer from particleChildren on v8', () =>
    {
        expect(detect({
            particleChildren: [],
        }, '8.24.0')).toBe('ParticleContainer');
    });

    it('detects ParticleContainer from v7 setProperties contract', () =>
    {
        expect(detect(shape({
            setProperties : () => undefined,
            _maxSize      : 10,
            baseTexture   : {},
        }), '7.4.2')).toBe('ParticleContainer');
    });

    it('detects BitmapText from fontName or _activePagesMeshData', () =>
    {
        expect(detect({
            fontName : 'GameFont',
            text     : 'Hi',
        }, '7.4.2')).toBe('BitmapText');
        expect(detect({
            _activePagesMeshData : [{ mesh: {} }],
            text                 : 'Hi',
        }, '8.24.0')).toBe('BitmapText');
    });
});
