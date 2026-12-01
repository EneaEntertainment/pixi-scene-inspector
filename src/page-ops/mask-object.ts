import type { PixiNode } from './pixi-node';

export type MaskDataLike = {
    isMaskData: true;
    maskObject?: PixiNode | null;
    enabled?: boolean;
    type?: number;
    colorMask?: number;
};

export function isMaskData(value: unknown): value is MaskDataLike
{
    return (
        typeof value === 'object'
        && value !== null
        && (value as { isMaskData?: unknown }).isMaskData === true
    );
}

export function isDisplayMaskObject(value: unknown): value is PixiNode
{
    return typeof value === 'object' && value !== null && !isMaskData(value);
}

export function readRawMask(node: PixiNode): unknown
{
    if ('mask' in node)
    {
        return node.mask;
    }

    return node._mask;
}

export function resolveMaskObject(node: PixiNode): PixiNode | null
{
    const raw = readRawMask(node);

    if (typeof raw === 'number')
    {
        return null;
    }

    if (isMaskData(raw))
    {
        const object = raw.maskObject;

        return isDisplayMaskObject(object) ? object : null;
    }

    return isDisplayMaskObject(raw) ? raw : null;
}
