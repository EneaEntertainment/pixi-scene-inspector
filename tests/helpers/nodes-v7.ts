import {
    applyMatrix,
    boxContains,
    computeWorldMatrix,
    invertMatrix,
    worldAabb,
} from './matrix';
import {
    attachChildren,
    bindWorldTransform,
    currentLocalBox,
    type DuckNode,
    installChildOps,
} from './tree';

import type { PixiNode, PixiTexture } from '../../src/page-ops/pixi-node';

export type V7NodeOptions = {
    name?: string;
    x?: number;
    y?: number;
    rotation?: number;
    scaleX?: number;
    scaleY?: number;
    localX?: number;
    localY?: number;
    width?: number;
    height?: number;
    visible?: boolean;
    renderable?: boolean;
    cullable?: boolean;
    children?: Array<PixiNode>;
    withContainsPoint?: boolean;
    withGetBounds?: boolean;
    withToLocal?: boolean;
    cacheAsBitmap?: boolean;
    mask?: unknown;
    maskedWidth?: number;
    maskedHeight?: number;
    measurable?: boolean;
    hitArea?: unknown;
    texture?: PixiTexture;
    blendMode?: number;
    tint?: number;
    interactive?: boolean;
    eventMode?: string;
    geometry?: unknown;
    context?: unknown;
};

export function createV7Node(options: V7NodeOptions = {}): DuckNode
{
    const node = {
        name          : options.name,
        x             : options.x ?? 0,
        y             : options.y ?? 0,
        rotation      : options.rotation ?? 0,
        scale         : { x: options.scaleX ?? 1, y: options.scaleY ?? 1 },
        visible       : options.visible ?? true,
        renderable    : options.renderable ?? true,
        cullable      : options.cullable ?? false,
        cacheAsBitmap : options.cacheAsBitmap,
        mask          : options.mask,
        measurable    : options.measurable,
        hitArea       : options.hitArea,
        texture       : options.texture,
        blendMode     : options.blendMode,
        tint          : options.tint,
        interactive   : options.interactive,
        eventMode     : options.eventMode,
        geometry      : options.geometry,
        context       : options.context,
        children      : [] as Array<PixiNode>,
        parent        : null,
        _boundsID     : 1,
        localBox      : {
            x      : options.localX ?? 0,
            y      : options.localY ?? 0,
            width  : options.width ?? 100,
            height : options.height ?? 100,
        },
        maskedLocalBox: options.maskedWidth !== undefined
            ? {
                x      : options.localX ?? 0,
                y      : options.localY ?? 0,
                width  : options.maskedWidth,
                height : options.maskedHeight ?? options.maskedWidth,
            }
            : undefined,
    } as DuckNode & { geometry?: unknown; context?: unknown };

    bindWorldTransform(node);
    installChildOps(node);

    node.getLocalBounds = () =>
    {
        if (node.measurable === false)
        {
            return { x: 0, y: 0, width: 0, height: 0 };
        }

        const box = currentLocalBox(node);

        return {
            x      : box.x,
            y      : box.y,
            width  : box.width,
            height : box.height,
        };
    };

    if (options.withGetBounds !== false)
    {
        node.getBounds = () =>
        {
            const box = currentLocalBox(node);
            const world = worldAabb(box, computeWorldMatrix(node));

            return {
                x        : world.x,
                y        : world.y,
                width    : world.width,
                height   : world.height,
                contains : (x: number, y: number) => boxContains(world, x, y),
            };
        };
    }

    if (options.withToLocal !== false)
    {
        node.toLocal = (position: { x: number; y: number }) =>
        {
            const inverse = invertMatrix(computeWorldMatrix(node));

            if (inverse === null)
            {
                return { x: Number.NaN, y: Number.NaN };
            }

            return applyMatrix(inverse, position.x, position.y);
        };
    }

    if (options.withContainsPoint !== false)
    {
        (node as DuckNode & { containsPoint: (point: { x: number; y: number }) => boolean }).containsPoint = (
            globalPoint: { x: number; y: number },
        ) =>
        {
            const inverse = invertMatrix(computeWorldMatrix(node));

            if (inverse === null)
            {
                return false;
            }

            const local = applyMatrix(inverse, globalPoint.x, globalPoint.y);

            return boxContains(currentLocalBox(node), local.x, local.y);
        };
    }

    if (options.children !== undefined)
    {
        attachChildren(node, options.children);
    }

    return node;
}

export function createV7MaskData(options: {
    maskObject?: PixiNode | null;
    enabled?: boolean;
    type?: number;
    colorMask?: number;
} = {})
{
    return {
        isMaskData : true as const,
        maskObject : options.maskObject ?? null,
        enabled    : options.enabled ?? true,
        type       : options.type,
        colorMask  : options.colorMask,
    };
}

export function createV7Texture(options: {
    width?: number;
    height?: number;
    scaleMode?: number | string;
    wrapMode?: number | string;
    mipmap?: number | string;
    anisotropicLevel?: number;
    format?: number;
    frame?: { x: number; y: number; width: number; height: number };
    label?: string;
    cacheIds?: Array<string>;
    gpuFormat?: number | string;
    contextUid?: number;
} = {}): PixiTexture
{
    const width = options.width ?? 32;
    const height = options.height ?? 16;
    const contextUid = options.contextUid ?? 1;

    return {
        isTexture       : true,
        label           : options.label,
        frame           : options.frame,
        textureCacheIds : options.cacheIds,
        baseTexture     : {
            width,
            height,
            realWidth        : width,
            realHeight       : height,
            resolution       : 1,
            format           : options.format ?? 6408,
            scaleMode        : options.scaleMode ?? 1,
            wrapMode         : options.wrapMode ?? 33071,
            mipmap           : options.mipmap ?? 1,
            anisotropicLevel : options.anisotropicLevel ?? 1,
            textureCacheIds  : options.cacheIds,
            _glTextures      : {
                [String(contextUid)]: {
                    internalFormat : options.gpuFormat ?? 6408,
                    format         : options.gpuFormat ?? 6408,
                },
            },
        },
    };
}

export function v7HitArea(type: number, extra: Record<string, unknown> = {})
{
    return { type, ...extra };
}

export function v7TextStyle(overrides: Record<string, unknown> = {})
{
    return {
        fill               : 0xff0000,
        stroke             : 0x00ff00,
        strokeThickness    : 2,
        lineJoin           : 'miter',
        miterLimit         : 10,
        dropShadow         : true,
        dropShadowAlpha    : 0.5,
        dropShadowAngle    : 0.4,
        dropShadowBlur     : 2,
        dropShadowColor    : 0x000000,
        dropShadowDistance : 4,
        fillGradientStops  : [0, 1],
        fillGradientType   : 0,
        ...overrides,
    };
}
