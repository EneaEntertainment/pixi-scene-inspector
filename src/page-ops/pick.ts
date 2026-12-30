import {
    findPixiCanvas,
    readLocalBoundsForHighlight,
    readScreenSize,
    readWorldTransform,
    worldCorners,
} from './geometry';
import { isNode3D, isView3D } from './node-3d';
import { pick3DNodesAt } from './pick-3d';
import { childrenOf, findRoot, pathOf, resolveByPath } from './root';
import { isPixi8 } from './types';

import type { PageGlobals, PixiNode } from './pixi-node';

type IPoint = {
    x: number;
    y: number;
};

type PickOptions = {
    includeHidden?: boolean;
    rootPathId?: string | null;
    reverse?: boolean;
};

function quadHasArea(corners: Array<IPoint>): boolean
{
    let area2 = 0;

    for (let i = 0; i < 4; i++)
    {
        const a = corners[i];
        const b = corners[(i + 1) % 4];

        if (!a || !b)
        {
            return false;
        }

        area2 += (a.x * b.y) - (b.x * a.y);
    }

    return Math.abs(area2) > 1e-6;
}

function pointInQuad(point: IPoint, corners: Array<IPoint>): boolean
{
    if (corners.length < 4 || !quadHasArea(corners))
    {
        return false;
    }

    let sign = 0;

    for (let i = 0; i < 4; i++)
    {
        const a = corners[i];
        const b = corners[(i + 1) % 4];

        if (!a || !b)
        {
            return false;
        }

        const cross = ((b.x - a.x) * (point.y - a.y)) - ((b.y - a.y) * (point.x - a.x));

        if (Math.abs(cross) < 1e-9)
        {
            continue;
        }

        const next = cross > 0 ? 1 : -1;

        if (sign === 0)
        {
            sign = next;
        }
        else if (sign !== next)
        {
            return false;
        }
    }

    return true;
}

function boundsContainPoint(node: PixiNode, point: IPoint): boolean
{
    if (typeof node.getBounds !== 'function')
    {
        return false;
    }

    try
    {
        const bounds = node.getBounds() as {
            containsPoint?: (x: number, y: number) => boolean;
            contains?: (x: number, y: number) => boolean;
        } | null | undefined;

        if (!bounds || typeof bounds !== 'object')
        {
            return false;
        }

        if (typeof bounds.containsPoint === 'function')
        {
            return bounds.containsPoint(point.x, point.y) === true;
        }

        if (typeof bounds.contains === 'function')
        {
            return bounds.contains(point.x, point.y) === true;
        }
    }
    catch
    {
        return false;
    }

    return false;
}

function isFinitePoint(value: unknown): value is IPoint
{
    if (value === undefined || value === null || typeof value !== 'object')
    {
        return false;
    }

    const point = value as { x?: unknown; y?: unknown };

    return typeof point.x === 'number'
        && Number.isFinite(point.x)
        && typeof point.y === 'number'
        && Number.isFinite(point.y);
}

function worldPointToLocal(node: PixiNode, point: IPoint): IPoint | null
{
    if (typeof node.toLocal === 'function')
    {
        try
        {
            const local = node.toLocal(point);

            if (isFinitePoint(local))
            {
                return { x: local.x, y: local.y };
            }
        }
        catch
        {
            void 0;
        }
    }

    const matrix = readWorldTransform(node);

    if (matrix === null)
    {
        return null;
    }

    const det = (matrix.a * matrix.d) - (matrix.b * matrix.c);

    if (Math.abs(det) <= 1e-12)
    {
        return null;
    }

    const dx = point.x - matrix.tx;
    const dy = point.y - matrix.ty;

    return {
        x : ((matrix.d * dx) - (matrix.c * dy)) / det,
        y : ((matrix.a * dy) - (matrix.b * dx)) / det,
    };
}

function nodeContainsPoint(node: PixiNode, point: IPoint, pixi8: boolean): boolean
{
    const contains = (node as PixiNode & { containsPoint?: (value: IPoint) => boolean; }).containsPoint;

    if (typeof contains === 'function')
    {
        try
        {
            const tested = pixi8 ? worldPointToLocal(node, point) : point;

            if (tested !== null && contains.call(node, tested) === true)
            {
                return true;
            }
        }
        catch
        {
            void 0;
        }
    }

    if (boundsContainPoint(node, point))
    {
        return true;
    }

    const matrix = readWorldTransform(node);
    const local = readLocalBoundsForHighlight(node);

    if (!matrix || !local)
    {
        return false;
    }

    return pointInQuad(point, worldCorners(local, matrix));
}

function collectHits(
    point: IPoint,
    node: PixiNode,
    includeHidden: boolean,
    pixi8: boolean,
    out: Array<PixiNode>,
)
{
    if (!includeHidden && (node.visible === false || node.renderable === false))
    {
        return;
    }

    if (isView3D(node))
    {
        const hits3d = pick3DNodesAt(node, point, includeHidden);

        for (const hit of hits3d)
        {
            out.push(hit);
        }

        if (hits3d.length === 0 && boundsContainPoint(node, point))
        {
            out.push(node);
        }

        return;
    }

    if (isNode3D(node))
    {
        return;
    }

    const kids = childrenOf(node);

    for (let i = kids.length - 1; i >= 0; i -= 1)
    {
        const child = kids[i];

        if (child)
        {
            collectHits(point, child, includeHidden, pixi8, out);
        }
    }

    if (nodeContainsPoint(node, point, pixi8))
    {
        out.push(node);
    }
}

function clientToWorld(clientX: number, clientY: number, win: PageGlobals): IPoint | null
{
    const canvas = findPixiCanvas(win);

    if (!canvas)
    {
        return null;
    }

    const rect = canvas.getBoundingClientRect();

    if (!(rect.width > 0) || !(rect.height > 0))
    {
        return null;
    }

    const screen = readScreenSize(win, canvas);

    return {
        x : (clientX - rect.left) * (screen.width / rect.width),
        y : (clientY - rect.top) * (screen.height / rect.height),
    };
}

function pickNodesAt(point: IPoint, win: PageGlobals, includeHidden: boolean, rootPathId?: string | null): Array<PixiNode>
{
    const root = rootPathId ? resolveByPath(rootPathId, win) : findRoot(win)?.root;

    if (!root)
    {
        return [];
    }

    const hits: Array<PixiNode> = [];

    collectHits(point, root, includeHidden, isPixi8(root, win), hits);

    if (hits.length > 1 && hits[hits.length - 1] === root)
    {
        hits.length -= 1;
    }

    return hits;
}

function cyclePick(
    hits: Array<PixiNode>,
    current: PixiNode | null | undefined,
    moved: boolean,
    reverse: boolean,
): PixiNode
{
    if (hits.length === 1)
    {
        return hits[0];
    }

    const index = current ? hits.indexOf(current) : -1;

    if (reverse)
    {
        if (moved || index === -1)
        {
            return hits[0];
        }

        return hits[index === 0 ? hits.length - 1 : index - 1];
    }

    if (moved || index === -1 || index === hits.length - 1)
    {
        return hits[0];
    }

    return hits[index + 1];
}

export function pickPathIdAt(
    clientX: number,
    clientY: number,
    currentPathId: string | null | undefined,
    moved: boolean,
    win: PageGlobals = globalThis as PageGlobals,
    options: PickOptions = {},
): string | null
{
    const point = clientToWorld(clientX, clientY, win);

    if (!point)
    {
        return null;
    }

    const hits = pickNodesAt(point, win, options.includeHidden === true, options.rootPathId);

    if (hits.length === 0)
    {
        return null;
    }

    const current = currentPathId ? resolveByPath(currentPathId, win) : win.$pixi;

    return pathOf(cyclePick(hits, current, moved, options.reverse === true), win);
}
