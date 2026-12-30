export type Matrix2D = {
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
};

export type LocalBox = {
    x: number;
    y: number;
    width: number;
    height: number;
};

export function identityMatrix(): Matrix2D
{
    return {
        a  : 1,
        b  : 0,
        c  : 0,
        d  : 1,
        tx : 0,
        ty : 0,
    };
}

export function localMatrixOf(node: {
    x?: number;
    y?: number;
    rotation?: number | { x?: number };
    scale?: { x?: number; y?: number };
    scaleX?: number;
    scaleY?: number;
}): Matrix2D
{
    const rotation = typeof node.rotation === 'number' ? node.rotation : 0;
    const scaleX = node.scale?.x ?? node.scaleX ?? 1;
    const scaleY = node.scale?.y ?? node.scaleY ?? 1;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);

    return {
        a  : cos * scaleX,
        b  : sin * scaleX,
        c  : -sin * scaleY,
        d  : cos * scaleY,
        tx : node.x ?? 0,
        ty : node.y ?? 0,
    };
}

export function multiplyMatrix(parent: Matrix2D, local: Matrix2D): Matrix2D
{
    return {
        a  : (parent.a * local.a) + (parent.c * local.b),
        b  : (parent.b * local.a) + (parent.d * local.b),
        c  : (parent.a * local.c) + (parent.c * local.d),
        d  : (parent.b * local.c) + (parent.d * local.d),
        tx : (parent.a * local.tx) + (parent.c * local.ty) + parent.tx,
        ty : (parent.b * local.tx) + (parent.d * local.ty) + parent.ty,
    };
}

export function invertMatrix(matrix: Matrix2D): Matrix2D | null
{
    const det = (matrix.a * matrix.d) - (matrix.b * matrix.c);

    if (Math.abs(det) <= 1e-12)
    {
        return null;
    }

    return {
        a  : matrix.d / det,
        b  : -matrix.b / det,
        c  : -matrix.c / det,
        d  : matrix.a / det,
        tx : ((matrix.c * matrix.ty) - (matrix.d * matrix.tx)) / det,
        ty : ((matrix.b * matrix.tx) - (matrix.a * matrix.ty)) / det,
    };
}

export function applyMatrix(matrix: Matrix2D, x: number, y: number): { x: number; y: number }
{
    return {
        x : (matrix.a * x) + (matrix.c * y) + matrix.tx,
        y : (matrix.b * x) + (matrix.d * y) + matrix.ty,
    };
}

export function boxContains(box: LocalBox, x: number, y: number): boolean
{
    return x >= box.x
        && y >= box.y
        && x <= box.x + box.width
        && y <= box.y + box.height;
}

export function worldAabb(box: LocalBox, matrix: Matrix2D): LocalBox
{
    const corners = [
        applyMatrix(matrix, box.x, box.y),
        applyMatrix(matrix, box.x + box.width, box.y),
        applyMatrix(matrix, box.x + box.width, box.y + box.height),
        applyMatrix(matrix, box.x, box.y + box.height),
    ];
    let minX = corners[0]?.x ?? 0;
    let minY = corners[0]?.y ?? 0;
    let maxX = minX;
    let maxY = minY;

    for (const corner of corners)
    {
        if (corner.x < minX)
        {
            minX = corner.x;
        }

        if (corner.y < minY)
        {
            minY = corner.y;
        }

        if (corner.x > maxX)
        {
            maxX = corner.x;
        }

        if (corner.y > maxY)
        {
            maxY = corner.y;
        }
    }

    return {
        x      : minX,
        y      : minY,
        width  : maxX - minX,
        height : maxY - minY,
    };
}

export function computeWorldMatrix(node: {
    parent?: unknown;
    worldTransform?: unknown;
    x?: number;
    y?: number;
    rotation?: number | { x?: number };
    scale?: { x?: number; y?: number };
    scaleX?: number;
    scaleY?: number;
}): Matrix2D
{
    const local = localMatrixOf(node);
    const parent = node.parent as typeof node | null | undefined;

    if (parent === undefined || parent === null)
    {
        return local;
    }

    return multiplyMatrix(computeWorldMatrix(parent), local);
}
