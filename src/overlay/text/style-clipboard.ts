import { isNodeAlive } from '../../page-ops/pixi-node';
import { typeNameOf } from '../../page-ops/types';
import { cloneFillGradient, gradientFromFill } from './fill';

import type { PixiNode } from '../../page-ops/pixi-node';
import type { StyleRecord } from './types';

type CloneableStyle = StyleRecord & { clone: () => unknown };

export type CopiedTextStyle = {
    typeName: string;
    style: CloneableStyle;
};

export type TextStyleCommand = {
    apply: () => void;
    revert: () => void;
};

function isCloneableStyle(value: unknown): value is CloneableStyle
{
    return value !== null
        && typeof value === 'object'
        && typeof (value as StyleRecord).clone === 'function';
}

function cloneableStyleOf(node: PixiNode): CloneableStyle | undefined
{
    const style = node.style;

    return isCloneableStyle(style) ? style : undefined;
}

function detachGradient(style: StyleRecord, key: 'fill' | 'stroke')
{
    const current = style[key];
    const gradient = gradientFromFill(current);

    if (gradient === null)
    {
        return;
    }

    const copy = cloneFillGradient(gradient);

    if (copy === null)
    {
        return;
    }

    style[key] = current === gradient
        ? copy
        : { ...(current as StyleRecord), fill: copy };
}

function detachedClone(style: CloneableStyle): CloneableStyle | undefined
{
    const cloned = style.clone();

    if (!isCloneableStyle(cloned))
    {
        return undefined;
    }

    detachGradient(cloned, 'fill');
    detachGradient(cloned, 'stroke');

    if (Array.isArray(cloned.fontFamily))
    {
        cloned.fontFamily = [...cloned.fontFamily];
    }

    return cloned;
}

export function canCopyTextStyle(node: PixiNode | null | undefined): boolean
{
    return isNodeAlive(node) && cloneableStyleOf(node) !== undefined;
}

export function copyTextStyle(node: PixiNode | null | undefined): CopiedTextStyle | undefined
{
    if (!isNodeAlive(node))
    {
        return undefined;
    }

    const style = cloneableStyleOf(node);

    if (style === undefined)
    {
        return undefined;
    }

    const snapshot = detachedClone(style);

    if (snapshot === undefined)
    {
        return undefined;
    }

    return { typeName: typeNameOf(node), style: snapshot };
}

export function canPasteTextStyle(copied: CopiedTextStyle | undefined, node: PixiNode | null | undefined): boolean
{
    if (copied === undefined || !isNodeAlive(node))
    {
        return false;
    }

    const style = cloneableStyleOf(node);

    return style !== undefined
        && style.constructor === copied.style.constructor
        && typeNameOf(node) === copied.typeName;
}

export function createTextStylePaste(
    copied: CopiedTextStyle | undefined,
    node: PixiNode | null | undefined,
): TextStyleCommand | undefined
{
    if (copied === undefined || !isNodeAlive(node) || !canPasteTextStyle(copied, node))
    {
        return undefined;
    }

    const previous = node.style;
    const next = detachedClone(copied.style);

    if (next === undefined)
    {
        return undefined;
    }

    return {
        apply: () =>
        {
            if (isNodeAlive(node))
            {
                node.style = next;
            }
        },

        revert: () =>
        {
            if (isNodeAlive(node))
            {
                node.style = previous;
            }
        },
    };
}
