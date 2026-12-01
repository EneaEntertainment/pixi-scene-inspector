import type { PixiNode } from './pixi-node';

export type HitAreaKind =
    | 'circle'
    | 'rectangle'
    | 'ellipse'
    | 'roundedRectangle'
    | 'polygon'
    | 'custom';

export type HitAreaCircle = {
    kind: 'circle';
    raw: Record<string, unknown>;
    x: number;
    y: number;
    radius: number;
};

export type HitAreaRectangle = {
    kind: 'rectangle';
    raw: Record<string, unknown>;
    x: number;
    y: number;
    width: number;
    height: number;
};

export type HitAreaEllipse = {
    kind: 'ellipse';
    raw: Record<string, unknown>;
    x: number;
    y: number;
    halfWidth: number;
    halfHeight: number;
};

export type HitAreaRoundedRectangle = {
    kind: 'roundedRectangle';
    raw: Record<string, unknown>;
    x: number;
    y: number;
    width: number;
    height: number;
    radius: number;
};

export type HitAreaPolygon = {
    kind: 'polygon';
    raw: Record<string, unknown>;
    points: Array<number>;
};

export type HitAreaCustom = {
    kind: 'custom';
    raw: Record<string, unknown>;
};

export type ParsedHitArea =
    | HitAreaCircle
    | HitAreaRectangle
    | HitAreaEllipse
    | HitAreaRoundedRectangle
    | HitAreaPolygon
    | HitAreaCustom;

const V7_POLY = 0;
const V7_RECT = 1;
const V7_CIRC = 2;
const V7_ELIP = 3;
const V7_RREC = 4;

function asFiniteNumber(value: unknown): number | undefined
{
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readType(raw: Record<string, unknown>): HitAreaKind | undefined
{
    const type = raw.type;

    if (typeof type === 'string')
    {
        if (
            type === 'circle'
            || type === 'rectangle'
            || type === 'ellipse'
            || type === 'roundedRectangle'
            || type === 'polygon'
        )
        {
            return type;
        }

        return undefined;
    }

    if (typeof type === 'number')
    {
        if (type === V7_CIRC)
        {
            return 'circle';
        }

        if (type === V7_RECT)
        {
            return 'rectangle';
        }

        if (type === V7_ELIP)
        {
            return 'ellipse';
        }

        if (type === V7_POLY)
        {
            return 'polygon';
        }

        if (type === V7_RREC)
        {
            return 'roundedRectangle';
        }
    }

    return undefined;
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

function fromDeclaredType(raw: Record<string, unknown>, kind: HitAreaKind): ParsedHitArea | undefined
{
    if (kind === 'circle')
    {
        const x = asFiniteNumber(raw.x) ?? 0;
        const y = asFiniteNumber(raw.y) ?? 0;
        const radius = asFiniteNumber(raw.radius) ?? 0;

        return { kind, raw, x, y, radius };
    }

    if (kind === 'rectangle')
    {
        const x = asFiniteNumber(raw.x) ?? 0;
        const y = asFiniteNumber(raw.y) ?? 0;
        const width = asFiniteNumber(raw.width) ?? 0;
        const height = asFiniteNumber(raw.height) ?? 0;

        return { kind, raw, x, y, width, height };
    }

    if (kind === 'ellipse')
    {
        const x = asFiniteNumber(raw.x) ?? 0;
        const y = asFiniteNumber(raw.y) ?? 0;
        const halfWidth = asFiniteNumber(raw.halfWidth)
            ?? ((asFiniteNumber(raw.width) ?? 0) / 2);
        const halfHeight = asFiniteNumber(raw.halfHeight)
            ?? ((asFiniteNumber(raw.height) ?? 0) / 2);

        return { kind, raw, x, y, halfWidth, halfHeight };
    }

    if (kind === 'roundedRectangle')
    {
        const x = asFiniteNumber(raw.x) ?? 0;
        const y = asFiniteNumber(raw.y) ?? 0;
        const width = asFiniteNumber(raw.width) ?? 0;
        const height = asFiniteNumber(raw.height) ?? 0;
        const radius = asFiniteNumber(raw.radius) ?? 0;

        return { kind, raw, x, y, width, height, radius };
    }

    if (kind === 'polygon')
    {
        const points = readFlatPoints(raw.points);

        if (!points)
        {
            return { kind: 'custom', raw };
        }

        return { kind, raw, points };
    }

    return { kind: 'custom', raw };
}

function fromDuckType(raw: Record<string, unknown>): ParsedHitArea
{
    const points = readFlatPoints(raw.points);

    if (points)
    {
        return { kind: 'polygon', raw, points };
    }

    const halfWidth = asFiniteNumber(raw.halfWidth);
    const halfHeight = asFiniteNumber(raw.halfHeight);

    if (halfWidth !== undefined || halfHeight !== undefined)
    {
        return {
            kind       : 'ellipse',
            raw,
            x          : asFiniteNumber(raw.x) ?? 0,
            y          : asFiniteNumber(raw.y) ?? 0,
            halfWidth  : halfWidth ?? 0,
            halfHeight : halfHeight ?? 0,
        };
    }

    const width = asFiniteNumber(raw.width);
    const height = asFiniteNumber(raw.height);
    const radius = asFiniteNumber(raw.radius);

    if (width !== undefined && height !== undefined && radius !== undefined)
    {
        return {
            kind : 'roundedRectangle',
            raw,
            x    : asFiniteNumber(raw.x) ?? 0,
            y    : asFiniteNumber(raw.y) ?? 0,
            width,
            height,
            radius,
        };
    }

    if (radius !== undefined && width === undefined)
    {
        return {
            kind : 'circle',
            raw,
            x    : asFiniteNumber(raw.x) ?? 0,
            y    : asFiniteNumber(raw.y) ?? 0,
            radius,
        };
    }

    if (width !== undefined && height !== undefined)
    {
        return {
            kind : 'rectangle',
            raw,
            x    : asFiniteNumber(raw.x) ?? 0,
            y    : asFiniteNumber(raw.y) ?? 0,
            width,
            height,
        };
    }

    return { kind: 'custom', raw };
}

export function readHitArea(node: PixiNode): ParsedHitArea | undefined
{
    const value = node.hitArea;

    if (value === null || value === undefined || typeof value !== 'object')
    {
        return undefined;
    }

    const raw = value as Record<string, unknown>;
    const declared = readType(raw);

    if (declared)
    {
        return fromDeclaredType(raw, declared);
    }

    return fromDuckType(raw);
}

export function hitAreaTypeLabel(parsed: ParsedHitArea): string
{
    if (parsed.kind === 'circle')
    {
        return 'Circle';
    }

    if (parsed.kind === 'rectangle')
    {
        return 'Rectangle';
    }

    if (parsed.kind === 'ellipse')
    {
        return 'Ellipse';
    }

    if (parsed.kind === 'roundedRectangle')
    {
        return 'RoundedRectangle';
    }

    if (parsed.kind === 'polygon')
    {
        return `Polygon (${parsed.points.length / 2})`;
    }

    return 'Custom';
}

export function writeHitAreaNumber(
    node: PixiNode,
    key: 'x' | 'y' | 'radius' | 'width' | 'height',
    value: number,
): boolean
{
    if (!Number.isFinite(value))
    {
        return false;
    }

    const parsed = readHitArea(node);

    if (!parsed)
    {
        return false;
    }

    if (parsed.kind === 'circle')
    {
        if (key === 'width' || key === 'height')
        {
            return false;
        }

        parsed.raw[key] = value;

        return true;
    }

    if (parsed.kind === 'rectangle')
    {
        if (key === 'radius')
        {
            return false;
        }

        parsed.raw[key] = value;

        return true;
    }

    return false;
}
