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

const TEXT_STYLE_KINDS = new Set([
    'Text',
    'BitmapText',
    'HTMLText',
    'SplitText',
    'SplitBitmapText',
]);

function textStyleKindOf(node: PixiNode): string
{
    const typeName = typeNameOf(node);

    if (TEXT_STYLE_KINDS.has(typeName))
    {
        return typeName;
    }

    if (cloneableStyleOf(node) === undefined)
    {
        return '';
    }

    const text = node.text;

    if (typeof text !== 'string' && typeof text !== 'number')
    {
        return '';
    }

    if (!node.style || typeof node.style !== 'object')
    {
        return '';
    }

    const shape = node as PixiNode & {
        chars?: unknown;
        split?: unknown;
        fontName?: unknown;
        _svgRoot?: unknown;
        _foreignObject?: unknown;
    };

    if (Array.isArray(shape.chars) && typeof shape.split === 'function')
    {
        return typeof shape.fontName === 'string' ? 'SplitBitmapText' : 'SplitText';
    }

    if (shape._svgRoot !== undefined || shape._foreignObject !== undefined)
    {
        return 'HTMLText';
    }

    if ('cssOverrides' in node.style || '_cssOverrides' in node.style)
    {
        return 'HTMLText';
    }

    if (typeof shape.fontName === 'string')
    {
        return 'BitmapText';
    }

    return 'Text';
}

function stylesCompatible(live: CloneableStyle, copied: CloneableStyle): boolean
{
    if (live.constructor === copied.constructor)
    {
        return true;
    }

    try
    {
        if (live instanceof (copied.constructor as new (...args: Array<never>) => unknown))
        {
            return true;
        }

        if (copied instanceof (live.constructor as new (...args: Array<never>) => unknown))
        {
            return true;
        }
    }
    catch
    {
        void 0;
    }

    return typeof live.clone === 'function'
        && typeof copied.clone === 'function'
        && 'fontSize' in live
        && 'fontSize' in copied;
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

    const kind = textStyleKindOf(node);

    return {
        typeName : kind !== '' ? kind : typeNameOf(node),
        style    : snapshot,
    };
}

export function canPasteTextStyle(copied: CopiedTextStyle | undefined, node: PixiNode | null | undefined): boolean
{
    if (copied === undefined || !isNodeAlive(node))
    {
        return false;
    }

    const style = cloneableStyleOf(node);
    const kind = textStyleKindOf(node);

    return style !== undefined
        && kind !== ''
        && kind === copied.typeName
        && stylesCompatible(style, copied.style);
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
