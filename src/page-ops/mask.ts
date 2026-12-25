import { invalidateLocalBoundsCache } from './geometry';
import {
    isDisplayMaskObject,
    isMaskData,
    readRawMask,
    resolveMaskObject,
} from './mask-object';
import { isPixi8, typeNameOf } from './types';

import type { PageGlobals, PixiNode } from './pixi-node';

export { resolveMaskObject };

export type MaskKind = 'stencil' | 'alpha' | 'color' | 'unknown';

export type MaskInfo = {
    present: boolean;
    clipping: boolean;
    kind: MaskKind;
    maskObject: PixiNode | null;
    colorMask: number | null;
    inverse: boolean | null;
    channel: 'red' | 'alpha' | null;
};

type MaskStash = {
    mode: 'v7-raw' | 'v8';
    maskValue: unknown;
    inverse?: boolean;
    channel?: string;
    renderable?: boolean;
};

const V7_MASK_SCISSOR = 1;
const V7_MASK_STENCIL = 2;
const V7_MASK_SPRITE = 3;
const V7_MASK_COLOR = 4;

const stashes = new WeakMap<PixiNode, MaskStash>();

function kindFromV7Type(type: number | undefined): MaskKind
{
    if (type === V7_MASK_SPRITE)
    {
        return 'alpha';
    }

    if (type === V7_MASK_COLOR)
    {
        return 'color';
    }

    if (type === V7_MASK_STENCIL || type === V7_MASK_SCISSOR)
    {
        return 'stencil';
    }

    return 'unknown';
}

function kindFromObject(maskObject: PixiNode, win: PageGlobals): MaskKind
{
    const typeName = typeNameOf(maskObject, win);

    if (
        typeName === 'Sprite'
        || typeName === 'NineSliceSprite'
        || typeName === 'NineSlicePlane'
        || typeName === 'TilingSprite'
        || typeName === 'AnimatedSprite'
        || typeName === 'GifSprite'
    )
    {
        return 'alpha';
    }

    if (typeName === 'Graphics' || typeName === 'Container')
    {
        return 'stencil';
    }

    return 'unknown';
}

function kindFromEffectPipe(pipe: string | undefined): MaskKind | null
{
    if (pipe === 'alphaMask')
    {
        return 'alpha';
    }

    if (pipe === 'stencilMask')
    {
        return 'stencil';
    }

    if (pipe === 'colorMask')
    {
        return 'color';
    }

    return null;
}

function readChannel(value: unknown): 'red' | 'alpha' | null
{
    if (value === 'red' || value === 'alpha')
    {
        return value;
    }

    return null;
}

function emptyInfo(): MaskInfo
{
    return {
        present    : false,
        clipping   : false,
        kind       : 'unknown',
        maskObject : null,
        colorMask  : null,
        inverse    : null,
        channel    : null,
    };
}

function captureRenderable(maskObject: PixiNode | null): boolean | undefined
{
    if (!maskObject || typeof maskObject.renderable !== 'boolean')
    {
        return undefined;
    }

    return maskObject.renderable;
}

function hideMaskObject(maskObject: PixiNode | null, pixi8: boolean)
{
    if (!maskObject)
    {
        return;
    }

    if (pixi8)
    {
        if (typeof maskObject.includeInBuild === 'boolean')
        {
            maskObject.includeInBuild = false;
        }

        return;
    }

    if (typeof maskObject.renderable === 'boolean')
    {
        maskObject.renderable = false;
    }
}

function restoreMaskObjectAfterEnable(node: PixiNode, stash: MaskStash)
{
    const maskObject = isDisplayMaskObject(stash.maskValue) ? stash.maskValue : null;

    if (!maskObject)
    {
        return;
    }

    if (stash.mode === 'v8' && node._maskEffect?.pipe === 'stencilMask')
    {
        maskObject.renderable = true;

        return;
    }

    if (typeof stash.renderable === 'boolean')
    {
        maskObject.renderable = stash.renderable;
    }
}

export function nodeIsMask(node: PixiNode): boolean
{
    return node.isMask === true;
}

export function readMaskInfo(node: PixiNode, win: PageGlobals = globalThis as PageGlobals): MaskInfo
{
    const stash = stashes.get(node);
    const pixi8 = isPixi8(node, win);
    const raw = readRawMask(node);

    if (pixi8)
    {
        if (raw !== null && raw !== undefined)
        {
            if (stash)
            {
                stashes.delete(node);
            }

            if (typeof raw === 'number')
            {
                return {
                    present    : true,
                    clipping   : true,
                    kind       : 'color',
                    maskObject : null,
                    colorMask  : raw,
                    inverse    : typeof node._maskOptions?.inverse === 'boolean' ? node._maskOptions.inverse : false,
                    channel    : null,
                };
            }

            const maskObject = isDisplayMaskObject(raw) ? raw : null;
            const pipeKind = kindFromEffectPipe(node._maskEffect?.pipe);
            const kind = pipeKind ?? (maskObject ? kindFromObject(maskObject, win) : 'unknown');
            const channel = kind === 'alpha' ? readChannel(node._maskOptions?.channel) ?? 'red' : null;

            return {
                present   : true,
                clipping  : true,
                kind,
                maskObject,
                colorMask : null,
                inverse   : typeof node._maskOptions?.inverse === 'boolean' ? node._maskOptions.inverse : false,
                channel,
            };
        }

        if (stash && stash.mode === 'v8')
        {
            const maskValue = stash.maskValue;

            if (typeof maskValue === 'number')
            {
                return {
                    present    : true,
                    clipping   : false,
                    kind       : 'color',
                    maskObject : null,
                    colorMask  : maskValue,
                    inverse    : typeof stash.inverse === 'boolean' ? stash.inverse : false,
                    channel    : null,
                };
            }

            const maskObject = isDisplayMaskObject(maskValue) ? maskValue : null;
            const kind = maskObject ? kindFromObject(maskObject, win) : 'unknown';
            const channel = kind === 'alpha' ? readChannel(stash.channel) ?? 'red' : null;

            return {
                present   : true,
                clipping  : false,
                kind,
                maskObject,
                colorMask : null,
                inverse   : typeof stash.inverse === 'boolean' ? stash.inverse : false,
                channel,
            };
        }

        return emptyInfo();
    }

    if (isMaskData(raw))
    {
        if (stash)
        {
            stashes.delete(node);
        }

        const maskObject = isDisplayMaskObject(raw.maskObject) ? raw.maskObject : null;
        const enabled = raw.enabled !== false;
        let kind: MaskKind = 'unknown';

        if (raw.type === V7_MASK_COLOR)
        {
            kind = 'color';
        }
        else
        {
            const fromType = kindFromV7Type(raw.type);

            if (fromType !== 'unknown')
            {
                kind = fromType;
            }
            else if (maskObject)
            {
                kind = kindFromObject(maskObject, win);
            }
        }

        return {
            present   : true,
            clipping  : enabled,
            kind,
            maskObject,
            colorMask : typeof raw.colorMask === 'number' ? raw.colorMask : null,
            inverse   : null,
            channel   : null,
        };
    }

    if (isDisplayMaskObject(raw))
    {
        if (stash)
        {
            stashes.delete(node);
        }

        return {
            present    : true,
            clipping   : true,
            kind       : kindFromObject(raw, win),
            maskObject : raw,
            colorMask  : null,
            inverse    : null,
            channel    : null,
        };
    }

    if (stash && stash.mode === 'v7-raw')
    {
        const maskObject = isDisplayMaskObject(stash.maskValue) ? stash.maskValue : null;

        return {
            present   : true,
            clipping  : false,
            kind      : maskObject ? kindFromObject(maskObject, win) : 'unknown',
            maskObject,
            colorMask : null,
            inverse   : null,
            channel   : null,
        };
    }

    return emptyInfo();
}

export function setMaskClipping(node: PixiNode, clipping: boolean, win: PageGlobals = globalThis as PageGlobals): boolean
{
    const info = readMaskInfo(node, win);

    if (!info.present)
    {
        return false;
    }

    if (info.clipping === clipping)
    {
        return true;
    }

    const pixi8 = isPixi8(node, win);
    const raw = readRawMask(node);

    if (!clipping)
    {
        if (!pixi8 && isMaskData(raw))
        {
            raw.enabled = false;
            invalidateLocalBoundsCache(node);

            return true;
        }

        if (pixi8)
        {
            const maskValue = raw;
            const hideTarget = resolveMaskObject(node);
            const inverse = node._maskOptions?.inverse;
            const channel = node._maskOptions?.channel;
            const renderable = captureRenderable(hideTarget);

            node.mask = null;
            hideMaskObject(hideTarget, true);

            stashes.set(node, {
                mode: 'v8',
                maskValue,
                inverse,
                channel,
                renderable,
            });
            invalidateLocalBoundsCache(node);

            return true;
        }

        if (isDisplayMaskObject(raw))
        {
            const renderable = captureRenderable(raw);

            node.mask = null;
            hideMaskObject(raw, false);

            stashes.set(node, {
                mode      : 'v7-raw',
                maskValue : raw,
                renderable,
            });
            invalidateLocalBoundsCache(node);

            return true;
        }

        return false;
    }

    if (!pixi8 && isMaskData(raw))
    {
        raw.enabled = true;
        invalidateLocalBoundsCache(node);

        return true;
    }

    const stash = stashes.get(node);

    if (!stash)
    {
        return false;
    }

    node.mask = stash.maskValue as PixiNode['mask'];

    if (stash.mode === 'v8' && typeof node.setMask === 'function')
    {
        const options: { inverse?: boolean; channel?: string } = {};

        if (typeof stash.inverse === 'boolean')
        {
            options.inverse = stash.inverse;
        }

        if (typeof stash.channel === 'string')
        {
            options.channel = stash.channel;
        }

        if (Object.keys(options).length > 0)
        {
            node.setMask(options);
        }
    }

    restoreMaskObjectAfterEnable(node, stash);
    stashes.delete(node);
    invalidateLocalBoundsCache(node);

    return true;
}

export function setMaskInverse(node: PixiNode, inverse: boolean, win: PageGlobals = globalThis as PageGlobals): boolean
{
    if (!isPixi8(node, win))
    {
        return false;
    }

    const stash = stashes.get(node);

    if (stash && stash.mode === 'v8')
    {
        stash.inverse = inverse;

        return true;
    }

    const info = readMaskInfo(node, win);

    if (!info.present || !info.clipping)
    {
        return false;
    }

    if (typeof node.setMask !== 'function')
    {
        if (!node._maskOptions)
        {
            node._maskOptions = { inverse: false, channel: 'red' };
        }

        node._maskOptions.inverse = inverse;

        return true;
    }

    node.setMask({ inverse });

    return true;
}

export function setMaskChannel(
    node: PixiNode,
    channel: 'red' | 'alpha',
    win: PageGlobals = globalThis as PageGlobals,
): boolean
{
    if (!isPixi8(node, win))
    {
        return false;
    }

    const stash = stashes.get(node);

    if (stash && stash.mode === 'v8')
    {
        stash.channel = channel;

        return true;
    }

    const info = readMaskInfo(node, win);

    if (!info.present || !info.clipping || info.kind !== 'alpha')
    {
        return false;
    }

    if (typeof node.setMask !== 'function')
    {
        if (!node._maskOptions)
        {
            node._maskOptions = { inverse: false, channel: 'red' };
        }

        node._maskOptions.channel = channel;

        return true;
    }

    node.setMask({ channel });

    return true;
}

export function maskTargetLabel(node: PixiNode, win: PageGlobals = globalThis as PageGlobals): string | undefined
{
    const info = readMaskInfo(node, win);

    if (!info.present)
    {
        return undefined;
    }

    if (info.kind === 'color')
    {
        const value = info.colorMask;

        return value === null ? 'color' : `color 0x${(value >>> 0).toString(16)}`;
    }

    const maskObject = info.maskObject;

    if (!maskObject)
    {
        return 'none';
    }

    const typeName = typeNameOf(maskObject, win);
    let label = '';

    if (typeof maskObject.label === 'string' && maskObject.label)
    {
        label = maskObject.label;
    }
    else if (typeof maskObject.name === 'string' && maskObject.name)
    {
        label = maskObject.name;
    }

    return label ? `${label} (${typeName})` : typeName;
}
