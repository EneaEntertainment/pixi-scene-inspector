import { type MatrixLike, readWorldTransform } from '../../page-ops/geometry';
import { findRoot } from '../../page-ops/root';

import type { PageGlobals } from '../../page-ops/pixi-node';
import type { GuideAxis } from '../selection-highlight/guide-snap';

const AXIS_EPSILON = 1e-6;

export const IDENTITY_STAGE_MATRIX: MatrixLike = {
    a  : 1,
    b  : 0,
    c  : 0,
    d  : 1,
    tx : 0,
    ty : 0,
};

export function readRulerStageMatrix(win: PageGlobals): MatrixLike
{
    const found = findRoot(win);

    if (found === null)
    {
        return IDENTITY_STAGE_MATRIX;
    }

    const matrix = readWorldTransform(found.root);

    if (matrix === null)
    {
        return IDENTITY_STAGE_MATRIX;
    }

    if (
        Math.abs(matrix.b) > AXIS_EPSILON
        || Math.abs(matrix.c) > AXIS_EPSILON
        || !(matrix.a > 0)
        || !(matrix.d > 0)
    )
    {
        return IDENTITY_STAGE_MATRIX;
    }

    return matrix;
}

export function screenToStage(axis: GuideAxis, screen: number, matrix: MatrixLike): number
{
    return axis === 'vertical'
        ? (screen - matrix.tx) / matrix.a
        : (screen - matrix.ty) / matrix.d;
}

export function stageToScreen(axis: GuideAxis, stage: number, matrix: MatrixLike): number
{
    return axis === 'vertical'
        ? (matrix.a * stage) + matrix.tx
        : (matrix.d * stage) + matrix.ty;
}
