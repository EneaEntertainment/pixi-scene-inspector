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

export type V8NodeOptions = {
    label?: string;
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
    includeInBuild?: boolean;
    children?: Array<PixiNode>;
    withContainsPoint?: boolean;
    withGetBounds?: boolean;
    withToLocal?: boolean;
    isCachedAsTexture?: boolean;
    mask?: unknown;
    maskedWidth?: number;
    maskedHeight?: number;
    measurable?: boolean;
    hitArea?: unknown;
    texture?: PixiTexture;
    blendMode?: string;
    tint?: unknown;
    eventMode?: string;
    context?: unknown;
    renderPipeId?: string;
    particleChildren?: Array<PixiNode>;
    _maskOptions?: { inverse?: boolean; channel?: string };
    _maskEffect?: { mask?: unknown; pipe?: string };
    setMask?: boolean;
};

export function createV8Node(options: V8NodeOptions = {}): DuckNode
{
    const node = {
        label                 : options.label,
        x                     : options.x ?? 0,
        y                     : options.y ?? 0,
        rotation              : options.rotation ?? 0,
        scale                 : { x: options.scaleX ?? 1, y: options.scaleY ?? 1 },
        visible               : options.visible ?? true,
        renderable            : options.renderable ?? true,
        cullable              : options.cullable ?? false,
        includeInBuild        : options.includeInBuild ?? true,
        isCachedAsTexture     : options.isCachedAsTexture,
        mask                  : options.mask,
        measurable            : options.measurable,
        hitArea               : options.hitArea,
        texture               : options.texture,
        blendMode             : options.blendMode,
        tint                  : options.tint,
        eventMode             : options.eventMode,
        context               : options.context,
        renderPipeId          : options.renderPipeId,
        particleChildren      : options.particleChildren,
        _maskOptions          : options._maskOptions,
        _maskEffect           : options._maskEffect,
        children              : [] as Array<PixiNode>,
        parent                : null,
        _didViewChangeTick    : 1,
        _localBoundsCacheData : { cached: true },
        localBox              : {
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
    } as DuckNode & { context?: unknown };

    bindWorldTransform(node);
    installChildOps(node);

    node.getLocalBounds = () =>
    {
        if (node.measurable === false)
        {
            return {
                minX : 0,
                minY : 0,
                maxX : 0,
                maxY : 0,
            };
        }

        const box = currentLocalBox(node);
        const minX = box.x;
        const minY = box.y;
        const maxX = box.x + box.width;
        const maxY = box.y + box.height;

        return {
            minX,
            minY,
            maxX,
            maxY,
            containsPoint: (x: number, y: number) => boxContains(box, x, y),
        };
    };

    if (options.withGetBounds !== false)
    {
        node.getBounds = () =>
        {
            const box = currentLocalBox(node);
            const world = worldAabb(box, computeWorldMatrix(node));
            const minX = world.x;
            const minY = world.y;
            const maxX = world.x + world.width;
            const maxY = world.y + world.height;

            return {
                minX,
                minY,
                maxX,
                maxY,
                containsPoint: (x: number, y: number) => x >= minX && y >= minY && x <= maxX && y <= maxY,
            };
        };
    }

    if (options.withToLocal !== false)
    {
        node.toLocal = (world: { x: number; y: number }) =>
        {
            const inverse = invertMatrix(computeWorldMatrix(node));

            if (inverse === null)
            {
                return { x: Number.NaN, y: Number.NaN };
            }

            return applyMatrix(inverse, world.x, world.y);
        };
    }

    if (options.withContainsPoint !== false)
    {
        (node as DuckNode & { containsPoint: (point: { x: number; y: number }) => boolean }).containsPoint = (
            localPoint: { x: number; y: number },
        ) => boxContains(currentLocalBox(node), localPoint.x, localPoint.y);
    }

    if (options.setMask !== false)
    {
        node.setMask = (maskOptions: { mask?: unknown; inverse?: boolean; channel?: string }) =>
        {
            if (maskOptions.mask !== undefined)
            {
                node.mask = maskOptions.mask;
            }

            node._maskOptions = {
                inverse : maskOptions.inverse ?? node._maskOptions?.inverse ?? false,
                channel : maskOptions.channel ?? node._maskOptions?.channel ?? 'red',
            };
        };
    }

    if (options.children !== undefined)
    {
        attachChildren(node, options.children);
    }

    if (options.particleChildren !== undefined)
    {
        for (const particle of options.particleChildren)
        {
            particle.parent = node;
        }
    }

    return node;
}

export function createV8Texture(options: {
    width?: number;
    height?: number;
    format?: string;
    minFilter?: string;
    magFilter?: string;
    addressModeU?: string;
    addressModeV?: string;
    addressModeW?: string;
    maxAnisotropy?: number;
    mipLevelCount?: number;
    autoGenerateMipmaps?: boolean;
    frame?: { x: number; y: number; width: number; height: number };
    label?: string;
    cacheIds?: Array<string>;
    gpuFormat?: string;
    uid?: number;
} = {}): PixiTexture
{
    const width = options.width ?? 32;
    const height = options.height ?? 16;
    const uid = options.uid ?? 7;

    return {
        isTexture       : true,
        label           : options.label,
        frame           : options.frame,
        textureCacheIds : options.cacheIds,
        source          : {
            uid,
            width,
            height,
            pixelWidth          : width,
            pixelHeight         : height,
            resolution          : 1,
            format              : options.format ?? 'rgba8unorm',
            mipLevelCount       : options.mipLevelCount ?? 1,
            autoGenerateMipmaps : options.autoGenerateMipmaps ?? false,
            maxAnisotropy       : options.maxAnisotropy ?? 1,
            addressModeU        : options.addressModeU ?? 'clamp-to-edge',
            addressModeV        : options.addressModeV ?? 'clamp-to-edge',
            addressModeW        : options.addressModeW ?? 'clamp-to-edge',
            style               : {
                minFilter     : options.minFilter ?? 'linear',
                magFilter     : options.magFilter ?? 'linear',
                addressModeU  : options.addressModeU ?? 'clamp-to-edge',
                addressModeV  : options.addressModeV ?? 'clamp-to-edge',
                addressModeW  : options.addressModeW ?? 'clamp-to-edge',
                maxAnisotropy : options.maxAnisotropy ?? 1,
            },
            _gpuData: {
                [String(uid)]: {
                    internalFormat : options.gpuFormat ?? 'rgba8unorm',
                    format         : options.gpuFormat ?? 'rgba8unorm',
                },
            },
        },
    };
}

export function createV8AssetCache(entries: Record<string, unknown>)
{
    const map = new Map<unknown, unknown>(Object.entries(entries));

    return {
        _cache : map,
        has    : (key: string) => map.has(key),
        get    : (key: string) => map.get(key),
    };
}

export function v8TextStyle(overrides: Record<string, unknown> = {})
{
    return {
        fill   : '#ff0000',
        stroke : {
            color      : '#00ff00',
            width      : 2,
            join       : 'miter',
            miterLimit : 10,
        },
        dropShadow: {
            alpha    : 0.5,
            angle    : 0.4,
            blur     : 2,
            color    : '#000000',
            distance : 4,
        },
        ...overrides,
    };
}

export function v8GraphicsFillRect(x: number, y: number, width: number, height: number)
{
    return {
        instructions: [
            {
                action : 'fill',
                data   : {
                    path: {
                        instructions: [
                            {
                                action : 'rect',
                                data   : [x, y, width, height, null],
                            },
                        ],
                    },
                },
            },
        ],
    };
}

export function v8GraphicsFillCircle(x: number, y: number, radius: number)
{
    return {
        instructions: [
            {
                action : 'fill',
                data   : {
                    path: {
                        instructions: [
                            {
                                action : 'circle',
                                data   : [x, y, radius, null],
                            },
                        ],
                    },
                },
            },
        ],
    };
}
