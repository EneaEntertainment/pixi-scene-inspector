import {
    isMinifiedLikeName,
    KNOWN_NODE_TYPE_NAMES,
    matchKnownTypeName,
    NODE_TYPE_INSTANCEOF_ORDER,
} from '../node-type-config';
import { typeNameFromShape } from './detect-node-type';
import { isScene3D } from './node-3d';
import { ctorName, type PageGlobals, type PixiNode, walkConstructorNames } from './pixi-node';
import { isSpineLike } from './spine';

const KNOWN = new Set(KNOWN_NODE_TYPE_NAMES);

function typeNameFromPrototype(node: PixiNode): string
{
    let found = '';

    walkConstructorNames(node, (raw) =>
    {
        const name = matchKnownTypeName(raw, KNOWN);

        if (name === '')
        {
            return false;
        }

        found = name;

        return true;
    });

    return found;
}

function typeNameFromPixiGlobal(node: PixiNode, win: PageGlobals): string
{
    const P = win.PIXI;

    if (!P)
    {
        return '';
    }

    for (let i = 0; i < NODE_TYPE_INSTANCEOF_ORDER.length; i++)
    {
        const name = NODE_TYPE_INSTANCEOF_ORDER[i];
        const Ctor = P[name];

        if (typeof Ctor === 'function')
        {
            try
            {
                if (node instanceof (Ctor as new (...args: Array<never>) => unknown))
                {
                    return name;
                }
            }
            catch
            {
                void 0;
            }
        }
    }

    return '';
}

export function typeNameOf(node: PixiNode | null | undefined, win: PageGlobals = globalThis as PageGlobals): string
{
    if (!node)
    {
        return 'Object';
    }

    if (isScene3D(node))
    {
        return 'Scene3D';
    }

    const ctor = ctorName(node);
    const fromShape = typeNameFromShape(node);

    return (
        typeNameFromPrototype(node)
    || typeNameFromPixiGlobal(node, win)
    || matchKnownTypeName(ctor, KNOWN)
    || fromShape
    || (isSpineLike(node) ? 'Spine' : '')
    || (isMinifiedLikeName(ctor) ? '' : ctor)
    || 'Object'
    );
}

export function isPixi8(root: PixiNode | null | undefined, win: PageGlobals = globalThis as PageGlobals): boolean
{
    const ver = win.PIXI?.VERSION;

    if (typeof ver === 'string')
    {
        const major = parseInt(ver, 10);

        if (!Number.isNaN(major))
        {
            return major >= 8;
        }
    }

    if (root !== undefined && root !== null && 'label' in root)
    {
        return true;
    }

    if (root !== undefined && root !== null && typeof root.getLocalBounds === 'function')
    {
        try
        {
            const bounds = root.getLocalBounds();

            if (
                bounds !== undefined
                && bounds !== null
                && typeof bounds === 'object'
                && 'containsPoint' in bounds
            )
            {
                return true;
            }
        }
        catch
        {
            void 0;
        }
    }

    return false;
}

export function customLabelOf(
    node: PixiNode | null | undefined,
    useLabel: boolean,
    win: PageGlobals = globalThis as PageGlobals,
): string
{
    if (!node)
    {
        return '';
    }

    const typeName = typeNameOf(node, win);
    let raw = '';

    if (useLabel)
    {
        if ('label' in node && node.label)
        {
            raw = String(node.label);
        }
    }
    else if ('name' in node && node.name)
    {
        raw = String(node.name);
    }

    if (raw)
    {
        return raw;
    }

    const ctor = ctorName(node);

    if (
        ctor
    && ctor !== typeName
    && !isMinifiedLikeName(ctor)
    && !matchKnownTypeName(ctor, KNOWN)
    && !KNOWN.has(ctor)
    )
    {
        return String(ctor);
    }

    return '';
}
