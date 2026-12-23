import { trackEdit } from '../edit-history';
import { isHideBlockedTypeName } from '../node-type-config';
import { isScene3D } from './node-3d';
import {
    ctorName,
    hasAncestor,
    isNodeAlive,
    type PageGlobals,
    type PixiNode,
    walkConstructorNames,
} from './pixi-node';
import { resolveByPath } from './root';

function typeNameBlocked(node: PixiNode): boolean
{
    let blocked = false;

    walkConstructorNames(node, (raw) =>
    {
        blocked = isHideBlockedTypeName(raw);

        return blocked;
    });

    if (blocked)
    {
        return true;
    }

    const ctor = ctorName(node);

    return ctor !== '' && isHideBlockedTypeName(ctor);
}

export function isHideBlocked(node: PixiNode): boolean
{
    if (typeNameBlocked(node))
    {
        return true;
    }

    if (isScene3D(node))
    {
        return true;
    }

    const view = node._view3d;

    if (view?.camera && hasAncestor(view.camera, node, true))
    {
        return true;
    }

    return false;
}

export function canEditVisibleState(visible: boolean | undefined, hideBlocked: boolean): boolean
{
    if (visible !== true)
    {
        return true;
    }

    return !hideBlocked;
}

export function canMapVisibleProp(node: PixiNode): boolean
{
    return canEditVisibleState(node.visible, isHideBlocked(node));
}

export function toggleNodeVisible(pathId: string, win: PageGlobals = globalThis as PageGlobals): boolean
{
    const node = resolveByPath(pathId, win);

    if (!node)
    {
        return false;
    }

    if (!canEditVisibleState(node.visible, isHideBlocked(node)))
    {
        return false;
    }

    trackEdit(
        {
            read  : () => (isNodeAlive(node) ? node.visible : undefined),
            write : (value) =>
            {
                node.visible = value;
            },
            equals: Object.is,
        },
        () =>
        {
            node.visible = !node.visible;
        },
    );
    win.$pixi = node;

    return true;
}
