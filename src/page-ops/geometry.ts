import { resolveMaskObject } from './mask-object';
import { readPixiApp, readPixiRenderer } from './pixi-hooks';
import { hasAncestor, type PageGlobals, type PixiNode } from './pixi-node';

export type MatrixLike = {
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
};

export type LocalBounds = {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
};

export function asFiniteNumber(value: unknown): number | null
{
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function finiteNumber(value: unknown): number | undefined
{
    const number = asFiniteNumber(value);

    return number === null ? undefined : number;
}

export function readFlatPoints(value: unknown): Array<number> | undefined
{
    if (!Array.isArray(value) || value.length < 2)
    {
        return undefined;
    }

    if (value.every((entry) => typeof entry === 'number' && Number.isFinite(entry)))
    {
        return value.length % 2 === 0 ? value.slice() : undefined;
    }

    const flat: Array<number> = [];

    for (const entry of value)
    {
        if (entry === undefined || entry === null || typeof entry !== 'object')
        {
            return undefined;
        }

        const point = entry as { x?: unknown; y?: unknown };
        const x = finiteNumber(point.x);
        const y = finiteNumber(point.y);

        if (x === undefined || y === undefined)
        {
            return undefined;
        }

        flat.push(x, y);
    }

    return flat.length >= 2 ? flat : undefined;
}

function parseLocalBounds(bounds: Record<string, unknown> | null | undefined): LocalBounds | null
{
    if (!bounds || typeof bounds !== 'object')
    {
        return null;
    }

    const minX = asFiniteNumber(bounds.minX) ?? asFiniteNumber(bounds.x);
    const minY = asFiniteNumber(bounds.minY) ?? asFiniteNumber(bounds.y);

    if (minX === null || minY === null)
    {
        return null;
    }

    const maxX = asFiniteNumber(bounds.maxX);
    const maxY = asFiniteNumber(bounds.maxY);

    if (maxX !== null && maxY !== null)
    {
        return { minX, minY, maxX, maxY };
    }

    const width = asFiniteNumber(bounds.width);
    const height = asFiniteNumber(bounds.height);

    if (width === null || height === null)
    {
        return null;
    }

    return {
        minX,
        minY,
        maxX : minX + width,
        maxY : minY + height,
    };
}

export function readLocalBounds(node: PixiNode): LocalBounds | null
{
    if (typeof node.getLocalBounds !== 'function')
    {
        return null;
    }

    try
    {
        return parseLocalBounds(node.getLocalBounds() as Record<string, unknown> | null | undefined);
    }
    catch
    {
        return null;
    }
}

export function invalidateLocalBoundsCache(node: PixiNode)
{
    if (typeof node._didViewChangeTick === 'number')
    {
        node._didViewChangeTick += 1;
    }

    if ('_localBoundsCacheData' in node)
    {
        node._localBoundsCacheData = null;
    }

    if (typeof node._boundsID === 'number')
    {
        node._boundsID += 1;
    }
}

export function readLocalBoundsForHighlight(node: PixiNode): LocalBounds | null
{
    const maskObject = resolveMaskObject(node);

    if (!maskObject || hasAncestor(maskObject, node, false))
    {
        return readLocalBounds(node);
    }

    const saved = node.mask;

    try
    {
        node.mask = null;
        invalidateLocalBoundsCache(node);

        return readLocalBounds(node);
    }
    finally
    {
        node.mask = saved;
        invalidateLocalBoundsCache(node);
    }
}

export function readMaskObjectLocalBounds(maskObject: PixiNode): LocalBounds | null
{
    const measurable = maskObject.measurable;
    const hadMeasurable = typeof measurable === 'boolean';

    if (hadMeasurable)
    {
        maskObject.measurable = true;
    }

    try
    {
        return readLocalBounds(maskObject);
    }
    finally
    {
        if (hadMeasurable)
        {
            maskObject.measurable = measurable;
        }
    }
}

export function readWorldTransform(node: PixiNode): MatrixLike | null
{
    const matrix = node.worldTransform;

    if (!matrix)
    {
        return null;
    }

    const a = asFiniteNumber(matrix.a);
    const b = asFiniteNumber(matrix.b);
    const c = asFiniteNumber(matrix.c);
    const d = asFiniteNumber(matrix.d);
    const tx = asFiniteNumber(matrix.tx);
    const ty = asFiniteNumber(matrix.ty);

    if (
        a === null
        || b === null
        || c === null
        || d === null
        || tx === null
        || ty === null
    )
    {
        return null;
    }

    return { a, b, c, d, tx, ty };
}

function asCanvas(value: unknown): HTMLCanvasElement | null
{
    return value instanceof HTMLCanvasElement ? value : null;
}

export function findPixiCanvas(win: PageGlobals): HTMLCanvasElement | null
{
    const app = readPixiApp(win);
    const renderer = readPixiRenderer(win);

    return asCanvas(app?.canvas)
        ?? asCanvas(renderer?.canvas)
        ?? asCanvas(app?.view)
        ?? asCanvas(renderer?.view);
}

export function readScreenSize(win: PageGlobals, canvas: HTMLCanvasElement): { width: number; height: number }
{
    const app = readPixiApp(win);
    const screenW = asFiniteNumber(app?.screen?.width);
    const screenH = asFiniteNumber(app?.screen?.height);

    if (screenW !== null && screenH !== null && screenW > 0 && screenH > 0)
    {
        return { width: screenW, height: screenH };
    }

    const renderer = readPixiRenderer(win);
    const rendererScreenW = asFiniteNumber(renderer?.screen?.width);
    const rendererScreenH = asFiniteNumber(renderer?.screen?.height);

    if (
        rendererScreenW !== null
        && rendererScreenH !== null
        && rendererScreenW > 0
        && rendererScreenH > 0
    )
    {
        return { width: rendererScreenW, height: rendererScreenH };
    }

    const resolution = asFiniteNumber(renderer?.resolution) ?? 1;
    const rendererW = asFiniteNumber(renderer?.width);
    const rendererH = asFiniteNumber(renderer?.height);

    if (
        rendererW !== null
        && rendererH !== null
        && resolution > 0
        && rendererW > 0
        && rendererH > 0
    )
    {
        const bufferW = canvas.width;
        const widthLooksLikeBuffer = bufferW > 0
            && Math.abs(bufferW - rendererW) <= Math.abs(bufferW - (rendererW * resolution));

        if (widthLooksLikeBuffer)
        {
            return {
                width  : rendererW / resolution,
                height : rendererH / resolution,
            };
        }

        return { width: rendererW, height: rendererH };
    }

    const cssW = canvas.clientWidth || canvas.getBoundingClientRect().width;
    const cssH = canvas.clientHeight || canvas.getBoundingClientRect().height;

    return {
        width  : cssW > 0 ? cssW : 1,
        height : cssH > 0 ? cssH : 1,
    };
}

export function hasAnchor(node: PixiNode): boolean
{
    const anchor = node.anchor;

    if (!anchor)
    {
        return false;
    }

    return asFiniteNumber(anchor.x) !== null && asFiniteNumber(anchor.y) !== null;
}

export function readPivot(node: PixiNode): { x: number; y: number } | null
{
    const pivot = node.pivot;

    if (!pivot)
    {
        return null;
    }

    const x = asFiniteNumber(pivot.x);
    const y = asFiniteNumber(pivot.y);

    if (x === null || y === null)
    {
        return null;
    }

    return { x, y };
}

export function worldCorners(bounds: LocalBounds, matrix: MatrixLike): Array<{ x: number; y: number }>
{
    const points = [
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
    ];

    return points.map((point) => ({
        x : (matrix.a * point.x) + (matrix.c * point.y) + matrix.tx,
        y : (matrix.b * point.x) + (matrix.d * point.y) + matrix.ty,
    }));
}
