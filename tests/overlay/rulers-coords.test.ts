import { describe, expect, it } from 'vitest';
import {
    IDENTITY_STAGE_MATRIX,
    readRulerStageMatrix,
    screenToStage,
    stageToScreen,
} from '../../src/overlay/rulers/coords';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('ruler coords', () =>
{
    it('returns identity without a root transform', () =>
    {
        expect(readRulerStageMatrix(createWin())).toEqual(IDENTITY_STAGE_MATRIX);
    });

    it('reads axis-aligned stage scale and translate', () =>
    {
        const stage = createV8Node({ x: 10, y: 20, scaleX: 2, scaleY: 3 });
        const win = createWin({ __PIXI_STAGE__: stage });
        const matrix = readRulerStageMatrix(win);

        expect(matrix.a).toBe(2);
        expect(matrix.d).toBe(3);
        expect(matrix.tx).toBe(10);
        expect(matrix.ty).toBe(20);
    });

    it('falls back to identity for rotation or negative scale', () =>
    {
        const rotated = createV8Node({ rotation: Math.PI / 2 });
        const flipped = createV8Node({ scaleX: -1, scaleY: 1 });

        expect(readRulerStageMatrix(createWin({ __PIXI_STAGE__: rotated }))).toEqual(IDENTITY_STAGE_MATRIX);
        expect(readRulerStageMatrix(createWin({ __PIXI_STAGE__: flipped }))).toEqual(IDENTITY_STAGE_MATRIX);
    });

    it('roundtrips screen to stage to screen', () =>
    {
        const matrix = { a: 2, b: 0, c: 0, d: 4, tx: 10, ty: 20 };
        const stageX = screenToStage('vertical', 30, matrix);
        const stageY = screenToStage('horizontal', 40, matrix);

        expect(stageToScreen('vertical', stageX, matrix)).toBe(30);
        expect(stageToScreen('horizontal', stageY, matrix)).toBe(40);
    });
});
