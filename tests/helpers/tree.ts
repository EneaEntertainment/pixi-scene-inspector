import { computeWorldMatrix } from './matrix';

import type { PixiNode } from '../../src/page-ops/pixi-node';

export type DuckNode = PixiNode & {
    children: Array<PixiNode>;
    containsPoint?: (point: { x: number; y: number }) => boolean;
    localBox: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    maskedLocalBox?: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    fov?: number;
    near?: number;
    far?: number;
};

export function attachChildren(parent: DuckNode, children: Array<PixiNode>)
{
    parent.children = children;

    for (const child of children)
    {
        child.parent = parent;
    }
}

export function installChildOps(node: DuckNode)
{
    node.addChild = (...added: Array<PixiNode>) =>
    {
        for (const child of added)
        {
            node.addChildAt?.(child, node.children.length);
        }

        return added[0];
    };

    node.addChildAt = (child: PixiNode, index: number) =>
    {
        const currentParent = child.parent as DuckNode | null | undefined;

        if (currentParent !== undefined && currentParent !== null && Array.isArray(currentParent.children))
        {
            const at = currentParent.children.indexOf(child);

            if (at >= 0)
            {
                currentParent.children.splice(at, 1);
            }
        }

        const clamped = Math.max(0, Math.min(index, node.children.length));

        node.children.splice(clamped, 0, child);
        child.parent = node;

        return child;
    };

    node.removeChild = (...removed: Array<PixiNode>) =>
    {
        for (const child of removed)
        {
            const at = node.children.indexOf(child);

            if (at >= 0)
            {
                node.children.splice(at, 1);
            }

            if (child.parent === node)
            {
                child.parent = null;
            }
        }

        return removed[0];
    };
}

export function bindWorldTransform(node: DuckNode)
{
    Object.defineProperty(node, 'worldTransform', {
        configurable : true,
        enumerable   : true,
        get          : () => computeWorldMatrix(node),
    });
}

export function currentLocalBox(node: DuckNode): DuckNode['localBox']
{
    if (node.mask !== undefined && node.mask !== null && node.maskedLocalBox !== undefined)
    {
        return node.maskedLocalBox;
    }

    return node.localBox;
}
