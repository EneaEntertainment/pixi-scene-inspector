import { readMaskObjectLocalBounds } from './geometry';

import type { PixiNode } from './pixi-node';

export type MaskOutlineCircle = {
    kind: 'circle';
    x: number;
    y: number;
    radius: number;
};

export type MaskOutlineRectangle = {
    kind: 'rectangle';
    x: number;
    y: number;
    width: number;
    height: number;
};

export type MaskOutlineEllipse = {
    kind: 'ellipse';
    x: number;
    y: number;
    halfWidth: number;
    halfHeight: number;
};

export type MaskOutlineRoundedRectangle = {
    kind: 'roundedRectangle';
    x: number;
    y: number;
    width: number;
    height: number;
    radius: number;
};

export type MaskOutlinePolygon = {
    kind: 'polygon';
    points: Array<number>;
};

export type MaskOutlinePath = {
    kind: 'path';
    d: string;
};

export type MaskOutlineShape =
    | MaskOutlineCircle
    | MaskOutlineRectangle
    | MaskOutlineEllipse
    | MaskOutlineRoundedRectangle
    | MaskOutlinePolygon
    | MaskOutlinePath;

type PathInstructionLike = {
    action?: unknown;
    data?: unknown;
};

type ShapePrimitiveLike = {
    type?: unknown;
    x?: unknown;
    y?: unknown;
    radius?: unknown;
    width?: unknown;
    height?: unknown;
    halfWidth?: unknown;
    halfHeight?: unknown;
    points?: unknown;
    closePath?: unknown;
};

type ShapePrimitiveEntry = {
    shape?: ShapePrimitiveLike;
    transform?: { isIdentity?: () => boolean } | null;
};

function asFiniteNumber(value: unknown): number | undefined
{
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function formatNumber(value: number): string
{
    return Number.isInteger(value) ? String(value) : String(parseFloat(value.toFixed(3)));
}

function readFlatPoints(value: unknown): Array<number> | undefined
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
        if (!entry || typeof entry !== 'object')
        {
            return undefined;
        }

        const x = asFiniteNumber((entry as { x?: unknown }).x);
        const y = asFiniteNumber((entry as { y?: unknown }).y);

        if (x === undefined || y === undefined)
        {
            return undefined;
        }

        flat.push(x, y);
    }

    return flat.length >= 2 ? flat : undefined;
}

function matrixIsIdentity(matrix: unknown): boolean
{
    if (!matrix || typeof matrix !== 'object')
    {
        return true;
    }

    const maybe = matrix as { isIdentity?: () => boolean };

    if (typeof maybe.isIdentity === 'function')
    {
        try
        {
            return maybe.isIdentity() === true;
        }
        catch
        {
            return false;
        }
    }

    const a = asFiniteNumber((matrix as { a?: unknown }).a) ?? 1;
    const b = asFiniteNumber((matrix as { b?: unknown }).b) ?? 0;
    const c = asFiniteNumber((matrix as { c?: unknown }).c) ?? 0;
    const d = asFiniteNumber((matrix as { d?: unknown }).d) ?? 1;
    const tx = asFiniteNumber((matrix as { tx?: unknown }).tx) ?? 0;
    const ty = asFiniteNumber((matrix as { ty?: unknown }).ty) ?? 0;

    return a === 1 && b === 0 && c === 0 && d === 1 && tx === 0 && ty === 0;
}

function shapeFromPrimitive(shape: ShapePrimitiveLike): MaskOutlineShape | undefined
{
    const type = shape.type;

    if (type === 'circle')
    {
        return {
            kind   : 'circle',
            x      : asFiniteNumber(shape.x) ?? 0,
            y      : asFiniteNumber(shape.y) ?? 0,
            radius : asFiniteNumber(shape.radius) ?? 0,
        };
    }

    if (type === 'ellipse')
    {
        return {
            kind       : 'ellipse',
            x          : asFiniteNumber(shape.x) ?? 0,
            y          : asFiniteNumber(shape.y) ?? 0,
            halfWidth  : asFiniteNumber(shape.halfWidth) ?? 0,
            halfHeight : asFiniteNumber(shape.halfHeight) ?? 0,
        };
    }

    if (type === 'rectangle')
    {
        return {
            kind   : 'rectangle',
            x      : asFiniteNumber(shape.x) ?? 0,
            y      : asFiniteNumber(shape.y) ?? 0,
            width  : asFiniteNumber(shape.width) ?? 0,
            height : asFiniteNumber(shape.height) ?? 0,
        };
    }

    if (type === 'roundedRectangle')
    {
        return {
            kind   : 'roundedRectangle',
            x      : asFiniteNumber(shape.x) ?? 0,
            y      : asFiniteNumber(shape.y) ?? 0,
            width  : asFiniteNumber(shape.width) ?? 0,
            height : asFiniteNumber(shape.height) ?? 0,
            radius : asFiniteNumber(shape.radius) ?? 0,
        };
    }

    if (type === 'polygon')
    {
        const points = readFlatPoints(shape.points);

        if (!points)
        {
            return undefined;
        }

        return { kind: 'polygon', points };
    }

    return undefined;
}

function shapeFromPathInstruction(inst: PathInstructionLike): MaskOutlineShape | undefined
{
    if (typeof inst.action !== 'string' || !Array.isArray(inst.data))
    {
        return undefined;
    }

    const data = inst.data;

    if (inst.action === 'circle')
    {
        if (!matrixIsIdentity(data[3]))
        {
            return undefined;
        }

        return {
            kind   : 'circle',
            x      : asFiniteNumber(data[0]) ?? 0,
            y      : asFiniteNumber(data[1]) ?? 0,
            radius : asFiniteNumber(data[2]) ?? 0,
        };
    }

    if (inst.action === 'ellipse')
    {
        if (!matrixIsIdentity(data[4]))
        {
            return undefined;
        }

        return {
            kind       : 'ellipse',
            x          : asFiniteNumber(data[0]) ?? 0,
            y          : asFiniteNumber(data[1]) ?? 0,
            halfWidth  : asFiniteNumber(data[2]) ?? 0,
            halfHeight : asFiniteNumber(data[3]) ?? 0,
        };
    }

    if (inst.action === 'rect')
    {
        if (!matrixIsIdentity(data[4]))
        {
            return undefined;
        }

        return {
            kind   : 'rectangle',
            x      : asFiniteNumber(data[0]) ?? 0,
            y      : asFiniteNumber(data[1]) ?? 0,
            width  : asFiniteNumber(data[2]) ?? 0,
            height : asFiniteNumber(data[3]) ?? 0,
        };
    }

    if (inst.action === 'roundRect')
    {
        if (!matrixIsIdentity(data[5]))
        {
            return undefined;
        }

        return {
            kind   : 'roundedRectangle',
            x      : asFiniteNumber(data[0]) ?? 0,
            y      : asFiniteNumber(data[1]) ?? 0,
            width  : asFiniteNumber(data[2]) ?? 0,
            height : asFiniteNumber(data[3]) ?? 0,
            radius : asFiniteNumber(data[4]) ?? 0,
        };
    }

    if (inst.action === 'poly')
    {
        if (!matrixIsIdentity(data[2]))
        {
            return undefined;
        }

        const points = readFlatPoints(data[0]);

        if (!points)
        {
            return undefined;
        }

        return { kind: 'polygon', points };
    }

    return undefined;
}

function pathFromShape(shape: MaskOutlineShape): string
{
    if (shape.kind === 'circle')
    {
        const { x, y, radius: r } = shape;

        return [
            `M${formatNumber(x - r)} ${formatNumber(y)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 1 1 ${formatNumber(x + r)} ${formatNumber(y)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 1 1 ${formatNumber(x - r)} ${formatNumber(y)}`,
            'Z',
        ].join('');
    }

    if (shape.kind === 'ellipse')
    {
        const { x, y, halfWidth: rx, halfHeight: ry } = shape;

        return [
            `M${formatNumber(x - rx)} ${formatNumber(y)}`,
            `A${formatNumber(rx)} ${formatNumber(ry)} 0 1 1 ${formatNumber(x + rx)} ${formatNumber(y)}`,
            `A${formatNumber(rx)} ${formatNumber(ry)} 0 1 1 ${formatNumber(x - rx)} ${formatNumber(y)}`,
            'Z',
        ].join('');
    }

    if (shape.kind === 'rectangle')
    {
        const { x, y, width, height } = shape;

        return [
            `M${formatNumber(x)} ${formatNumber(y)}`,
            `L${formatNumber(x + width)} ${formatNumber(y)}`,
            `L${formatNumber(x + width)} ${formatNumber(y + height)}`,
            `L${formatNumber(x)} ${formatNumber(y + height)}`,
            'Z',
        ].join('');
    }

    if (shape.kind === 'roundedRectangle')
    {
        const { x, y, width, height } = shape;
        const r = Math.max(0, Math.min(shape.radius, Math.abs(width) / 2, Math.abs(height) / 2));

        if (r <= 0)
        {
            return pathFromShape({ kind: 'rectangle', x, y, width, height });
        }

        return [
            `M${formatNumber(x + r)} ${formatNumber(y)}`,
            `L${formatNumber(x + width - r)} ${formatNumber(y)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x + width)} ${formatNumber(y + r)}`,
            `L${formatNumber(x + width)} ${formatNumber(y + height - r)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x + width - r)} ${formatNumber(y + height)}`,
            `L${formatNumber(x + r)} ${formatNumber(y + height)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x)} ${formatNumber(y + height - r)}`,
            `L${formatNumber(x)} ${formatNumber(y + r)}`,
            `A${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x + r)} ${formatNumber(y)}`,
            'Z',
        ].join('');
    }

    if (shape.kind === 'polygon')
    {
        const parts: Array<string> = [];

        for (let i = 0; i < shape.points.length; i += 2)
        {
            const px = shape.points[i];
            const py = shape.points[i + 1];

            if (px === undefined || py === undefined)
            {
                break;
            }

            parts.push(`${i === 0 ? 'M' : 'L'}${formatNumber(px)} ${formatNumber(py)}`);
        }

        parts.push('Z');

        return parts.join('');
    }

    return shape.d;
}

function pathFromInstruction(inst: PathInstructionLike): string | undefined
{
    const typed = shapeFromPathInstruction(inst);

    if (typed)
    {
        return pathFromShape(typed);
    }

    if (typeof inst.action !== 'string' || !Array.isArray(inst.data))
    {
        return undefined;
    }

    const data = inst.data;

    if (inst.action === 'moveTo')
    {
        const x = asFiniteNumber(data[0]);
        const y = asFiniteNumber(data[1]);

        return x === undefined || y === undefined ? undefined : `M${formatNumber(x)} ${formatNumber(y)}`;
    }

    if (inst.action === 'lineTo')
    {
        const x = asFiniteNumber(data[0]);
        const y = asFiniteNumber(data[1]);

        return x === undefined || y === undefined ? undefined : `L${formatNumber(x)} ${formatNumber(y)}`;
    }

    if (inst.action === 'quadraticCurveTo')
    {
        const x1 = asFiniteNumber(data[0]);
        const y1 = asFiniteNumber(data[1]);
        const x = asFiniteNumber(data[2]);
        const y = asFiniteNumber(data[3]);

        if (x1 === undefined || y1 === undefined || x === undefined || y === undefined)
        {
            return undefined;
        }

        return `Q${formatNumber(x1)} ${formatNumber(y1)} ${formatNumber(x)} ${formatNumber(y)}`;
    }

    if (inst.action === 'bezierCurveTo')
    {
        const x1 = asFiniteNumber(data[0]);
        const y1 = asFiniteNumber(data[1]);
        const x2 = asFiniteNumber(data[2]);
        const y2 = asFiniteNumber(data[3]);
        const x = asFiniteNumber(data[4]);
        const y = asFiniteNumber(data[5]);

        if (
            x1 === undefined
            || y1 === undefined
            || x2 === undefined
            || y2 === undefined
            || x === undefined
            || y === undefined
        )
        {
            return undefined;
        }

        return [
            `C${formatNumber(x1)} ${formatNumber(y1)}`,
            `${formatNumber(x2)} ${formatNumber(y2)}`,
            `${formatNumber(x)} ${formatNumber(y)}`,
        ].join(' ');
    }

    if (inst.action === 'closePath')
    {
        return 'Z';
    }

    return undefined;
}

function collectPathInstructions(path: unknown): Array<PathInstructionLike>
{
    if (!path || typeof path !== 'object')
    {
        return [];
    }

    const instructions = (path as { instructions?: unknown }).instructions;

    if (!Array.isArray(instructions))
    {
        return [];
    }

    return instructions.filter((entry): entry is PathInstructionLike => !!entry && typeof entry === 'object');
}

function collectShapePrimitives(path: unknown): Array<ShapePrimitiveEntry>
{
    if (!path || typeof path !== 'object')
    {
        return [];
    }

    const shapePath = (path as { shapePath?: unknown }).shapePath;

    if (!shapePath || typeof shapePath !== 'object')
    {
        return [];
    }

    const primitives = (shapePath as { shapePrimitives?: unknown }).shapePrimitives;

    if (!Array.isArray(primitives))
    {
        return [];
    }

    return primitives.filter((entry): entry is ShapePrimitiveEntry => !!entry && typeof entry === 'object');
}

function shapesFromGraphicsContext(node: PixiNode): Array<MaskOutlineShape>
{
    const context = (node as { context?: unknown }).context;

    if (!context || typeof context !== 'object')
    {
        return [];
    }

    const instructions = (context as { instructions?: unknown }).instructions;

    if (!Array.isArray(instructions))
    {
        return [];
    }

    const shapes: Array<MaskOutlineShape> = [];

    for (const raw of instructions)
    {
        if (!raw || typeof raw !== 'object')
        {
            continue;
        }

        const action = (raw as { action?: unknown }).action;

        if (action !== 'fill' && action !== 'stroke')
        {
            continue;
        }

        const data = (raw as { data?: unknown }).data;

        if (!data || typeof data !== 'object')
        {
            continue;
        }

        const path = (data as { path?: unknown }).path;
        const pathInstructions = collectPathInstructions(path);

        if (pathInstructions.length === 1)
        {
            const only = pathInstructions[0];
            const shape = only ? shapeFromPathInstruction(only) : undefined;

            if (shape)
            {
                shapes.push(shape);
                continue;
            }
        }

        if (pathInstructions.length > 0)
        {
            const parts: Array<string> = [];
            let ok = true;

            for (const inst of pathInstructions)
            {
                const part = pathFromInstruction(inst);

                if (part === undefined)
                {
                    ok = false;
                    break;
                }

                parts.push(part);
            }

            if (ok && parts.length > 0)
            {
                shapes.push({ kind: 'path', d: parts.join('') });
                continue;
            }
        }

        const primitives = collectShapePrimitives(path);

        for (const entry of primitives)
        {
            if (!entry.shape || !matrixIsIdentity(entry.transform))
            {
                continue;
            }

            const shape = shapeFromPrimitive(entry.shape);

            if (shape)
            {
                shapes.push(shape);
            }
        }
    }

    return shapes;
}

function shapesFromV7Graphics(node: PixiNode): Array<MaskOutlineShape>
{
    const geometry = (node as { geometry?: unknown }).geometry;

    if (!geometry || typeof geometry !== 'object')
    {
        return [];
    }

    const graphicsData = (geometry as { graphicsData?: unknown }).graphicsData;

    if (!Array.isArray(graphicsData))
    {
        return [];
    }

    const shapes: Array<MaskOutlineShape> = [];

    for (const entry of graphicsData)
    {
        if (!entry || typeof entry !== 'object')
        {
            continue;
        }

        const shape = (entry as { shape?: unknown }).shape;

        if (!shape || typeof shape !== 'object')
        {
            continue;
        }

        const parsed = shapeFromPrimitive(shape as ShapePrimitiveLike);

        if (parsed)
        {
            shapes.push(parsed);
        }
    }

    return shapes;
}

function mergeShapes(shapes: Array<MaskOutlineShape>): MaskOutlineShape | undefined
{
    if (shapes.length === 0)
    {
        return undefined;
    }

    if (shapes.length === 1)
    {
        return shapes[0];
    }

    return {
        kind : 'path',
        d    : shapes.map((shape) => pathFromShape(shape)).join(''),
    };
}

function boundsRectangle(maskObject: PixiNode): MaskOutlineRectangle | undefined
{
    const bounds = readMaskObjectLocalBounds(maskObject);

    if (!bounds)
    {
        return undefined;
    }

    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;

    if (!(width > 0) || !(height > 0))
    {
        return undefined;
    }

    return {
        kind : 'rectangle',
        x    : bounds.minX,
        y    : bounds.minY,
        width,
        height,
    };
}

export function readMaskOutlineShape(maskObject: PixiNode): MaskOutlineShape | undefined
{
    const fromContext = mergeShapes(shapesFromGraphicsContext(maskObject));

    if (fromContext)
    {
        return fromContext;
    }

    const fromV7 = mergeShapes(shapesFromV7Graphics(maskObject));

    if (fromV7)
    {
        return fromV7;
    }

    return boundsRectangle(maskObject);
}
