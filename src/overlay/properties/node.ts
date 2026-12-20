import {
    animatedSpritePlaybackInfo,
    animatedSpriteSetFrame,
    animatedSpriteSetLoop,
    animatedSpriteSetSpeed,
    isAnimatedSpriteLike,
} from '../../page-ops/animated-sprite';
import {
    hitAreaTypeLabel,
    readHitArea,
    writeHitAreaNumber,
} from '../../page-ops/hit-area';
import {
    maskTargetLabel,
    readMaskInfo,
    setMaskChannel,
    setMaskClipping,
    setMaskInverse,
} from '../../page-ops/mask';
import {
    model3dAnimationNames,
    model3dAnimationSelection,
    model3dPlay,
    model3dPlaybackInfo,
    model3dSetAnimationSelection,
    model3dSetAnimationSpeed,
    model3dSetLoop,
    resolveModel3DPlayerHost,
} from '../../page-ops/model-3d';
import { isNode3D } from '../../page-ops/node-3d';
import { isNodeAlive, type PageGlobals, type PixiNode, type PixiPoint } from '../../page-ops/pixi-node';
import { classifyNode } from '../../page-ops/props-3d';
import { isParticleNode } from '../../page-ops/root';
import {
    readEffectiveEulerRadians,
    setEulerAxisRadians,
} from '../../page-ops/rotation-3d';
import {
    isSpineLike,
    spineAnimationNames,
    spineAnimationSelection,
    spinePlay,
    spinePlaybackInfo,
    spineSetAnimationSelection,
    spineSetLoop,
    spineSetTimeScale,
} from '../../page-ops/spine';
import { nodeHasTexture, nodeTextureName, setNodeTextureByName } from '../../page-ops/texture';
import { isPixi8 } from '../../page-ops/types';
import { isHideBlocked } from '../../page-ops/visibility';
import { colorToString, parseColorString } from '../text/colors';
import {
    directBoolean,
    directNumber,
    directString,
    type PropertyMapping,
    takeMaps,
} from './map-helpers';
import { appendThreeDPropertyMaps } from './maps-3d';
import { shouldMapProp } from './prop-policy';

import type { BooleanPropertyKey, NumberPropertyKey, StringPropertyKey } from './property-keys';

export type { BooleanPropertyKey, NumberPropertyKey, StringPropertyKey } from './property-keys';

function isPoint(value: unknown): value is PixiPoint
{
    return (
        typeof value === 'object'
        && value !== null
        && typeof (value as PixiPoint).x === 'number'
        && typeof (value as PixiPoint).y === 'number'
    );
}

function hitVolumeSelectValue(value: unknown): string
{
    if (value === null || value === undefined)
    {
        return 'default';
    }

    if (value === 'box' || value === 'geometry')
    {
        return value;
    }

    if (typeof value === 'object')
    {
        const type = (value as { type?: unknown }).type;

        if (type === 'box')
        {
            return 'Box';
        }

        if (type === 'sphere')
        {
            return 'Sphere';
        }

        if (typeof (value as { raycast?: unknown }).raycast === 'function')
        {
            return 'custom';
        }

        return 'Geometry3D';
    }

    return 'custom';
}

function pointHasAxis(point: PixiPoint, axis: 'x' | 'y' | 'z'): boolean
{
    return typeof point[axis] === 'number';
}

const BLEND_MODE_FROM_V7: Array<string | undefined> = [
    'normal',
    'add',
    'multiply',
    'screen',
    'overlay',
    'darken',
    'lighten',
    'color-dodge',
    'color-burn',
    'hard-light',
    'soft-light',
    'difference',
    'exclusion',
    'hue',
    'saturation',
    'color',
    'luminosity',
    'normal-npm',
    'add-npm',
    'screen-npm',
    'none',
    'src-in',
    'src-out',
    'src-atop',
    'dst-over',
    'dst-in',
    'erase',
    'dst-atop',
    'subtract',
    'xor',
];

const BLEND_MODE_TO_V7: Record<string, number> = {
    normal        : 0,
    'src-over'    : 0,
    add           : 1,
    multiply      : 2,
    screen        : 3,
    overlay       : 4,
    darken        : 5,
    lighten       : 6,
    'color-dodge' : 7,
    'color-burn'  : 8,
    'hard-light'  : 9,
    'soft-light'  : 10,
    difference    : 11,
    exclusion     : 12,
    hue           : 13,
    saturation    : 14,
    color         : 15,
    luminosity    : 16,
    'normal-npm'  : 17,
    'add-npm'     : 18,
    'screen-npm'  : 19,
    none          : 20,
    'src-in'      : 21,
    'src-out'     : 22,
    'src-atop'    : 23,
    'dst-over'    : 24,
    'dst-in'      : 25,
    erase         : 26,
    'dst-out'     : 26,
    'dst-atop'    : 27,
    subtract      : 28,
    xor           : 29,
};

function readIdentityString(value: unknown): string
{
    if (typeof value === 'string')
    {
        return value;
    }

    if (value === null || value === undefined)
    {
        return '';
    }

    return String(value);
}

function identityStringMaps(node: PixiNode): Array<PropertyMapping<string>>
{
    const win = globalThis as PageGlobals;

    if (isParticleNode(node, win))
    {
        return [];
    }

    const useLabel = isPixi8(node, win);

    if (useLabel)
    {
        return [
            {
                key: 'label',

                get: () => readIdentityString(node.label),

                set: (value) =>
                {
                    node.label = value;
                },
            },
        ];
    }

    return [
        {
            key: 'name',

            get: () => readIdentityString(node.name),

            set: (value) =>
            {
                node.name = value;
            },
        },
    ];
}

function blendModeMaps(node: PixiNode): Array<PropertyMapping<string>>
{
    const current = node.blendMode;

    if (typeof current === 'string')
    {
        return [
            {
                key: 'blendMode',

                get: () =>
                {
                    const value = node.blendMode;

                    return typeof value === 'string' ? value : undefined;
                },

                set: (value) =>
                {
                    node.blendMode = value;
                },
            },
        ];
    }

    if (typeof current === 'number')
    {
        return [
            {
                key: 'blendMode',

                get: () =>
                {
                    const value = node.blendMode;

                    if (typeof value !== 'number')
                    {
                        return undefined;
                    }

                    if (value >= 0 && value < BLEND_MODE_FROM_V7.length)
                    {
                        return BLEND_MODE_FROM_V7[value] ?? String(value);
                    }

                    return String(value);
                },

                set: (value) =>
                {
                    const mapped = BLEND_MODE_TO_V7[value];

                    if (typeof mapped === 'number')
                    {
                        node.blendMode = mapped;
                    }
                },
            },
        ];
    }

    return [];
}

function pointAxis(
    node: PixiNode,
    nested: 'position' | 'scale' | 'anchor' | 'pivot' | 'skew' | 'rotation' | 'angle' | 'tilePosition' | 'tileScale',
    axis: 'x' | 'y' | 'z',
    key: NumberPropertyKey,
    fallbackGet?: () => number | undefined,
    fallbackSet?: (value: number) => void,
): Array<PropertyMapping<number>>
{
    const point = node[nested];

    if (isPoint(point) && pointHasAxis(point, axis))
    {
        return [
            {
                key,

                get: () => point[axis] as number,

                set: (value) =>
                {
                    point[axis] = value;
                },
            },
        ];
    }

    if (fallbackGet && fallbackSet && typeof fallbackGet() === 'number')
    {
        return [
            {
                key,
                get : fallbackGet,
                set : fallbackSet,
            },
        ];
    }

    return [];
}

function eulerAxis(
    node: PixiNode,
    nested: 'rotation' | 'angle',
    axis: 'x' | 'y' | 'z',
    key: NumberPropertyKey,
): Array<PropertyMapping<number>>
{
    if (!isNode3D(node))
    {
        return pointAxis(node, nested, axis, key);
    }

    const point = node[nested];

    if (!isPoint(point) || !pointHasAxis(point, axis))
    {
        return [];
    }

    const asDegrees = nested === 'angle';

    return [
        {
            key,

            get: () =>
            {
                const euler = readEffectiveEulerRadians(node);

                if (!euler)
                {
                    return point[axis] as number;
                }

                const radians = euler[axis];

                return asDegrees ? radians * (180 / Math.PI) : radians;
            },

            set: (value) =>
            {
                const radians = asDegrees ? value * (Math.PI / 180) : value;

                if (!setEulerAxisRadians(node, axis, radians))
                {
                    point[axis] = value;
                }
            },
        },
    ];
}

function originAxis(node: PixiNode, axis: 'x' | 'y' | 'z', key: NumberPropertyKey): Array<PropertyMapping<number>>
{
    const origin = node._origin;

    if (!isPoint(origin) || !pointHasAxis(origin, axis))
    {
        return [];
    }

    return [
        {
            key,

            get: () => origin[axis] as number,

            set: (value) =>
            {
                origin[axis] = value;
            },
        },
    ];
}

export type NodePropertyMaps = {
    numbers: Array<PropertyMapping<number>>;
    booleans: Array<PropertyMapping<boolean>>;
    strings: Array<PropertyMapping<string>>;
};

function appendAnimationMaps(
    node: PixiNode,
    allow: (key: string) => boolean,
    strings: Array<PropertyMapping<string>>,
    booleans: Array<PropertyMapping<boolean>>,
    numbers: Array<PropertyMapping<number>>,
)
{
    if (isSpineLike(node))
    {
        const names = spineAnimationNames(node);

        if (names.length === 0)
        {
            return;
        }

        if (allow('animation.name'))
        {
            strings.push({
                key: 'animation.name',

                get: () =>
                {
                    const selection = spineAnimationSelection(node);

                    if (selection)
                    {
                        return selection.name;
                    }

                    const info = spinePlaybackInfo(node);

                    if (info.animationName && names.includes(info.animationName))
                    {
                        return info.animationName;
                    }

                    return names[0];
                },

                set: (value) =>
                {
                    if (!names.includes(value))
                    {
                        return;
                    }

                    const info = spinePlaybackInfo(node);
                    const selection = spineAnimationSelection(node);
                    const loop = selection?.loop ?? (info.animationName ? info.loop : false);

                    spineSetAnimationSelection(node, value, loop);

                    spinePlay(node, value, loop, () =>
                    {
                        void 0;
                    });
                },
            });
        }

        if (allow('animation.loop'))
        {
            booleans.push({
                key: 'animation.loop',

                get: () =>
                {
                    const selection = spineAnimationSelection(node);

                    if (selection)
                    {
                        return selection.loop;
                    }

                    const info = spinePlaybackInfo(node);

                    return info.animationName ? info.loop : false;
                },

                set: (value) =>
                {
                    const info = spinePlaybackInfo(node);
                    const selection = spineAnimationSelection(node);
                    const name = selection?.name
                        ?? (info.animationName && names.includes(info.animationName)
                            ? info.animationName
                            : names[0]);

                    if (!name)
                    {
                        return;
                    }

                    spineSetAnimationSelection(node, name, value);
                    spineSetLoop(node, value);
                },
            });
        }

        if (allow('animation.timeScale'))
        {
            numbers.push({
                key: 'animation.timeScale',

                get: () => spinePlaybackInfo(node).timeScale,

                set: (value) =>
                {
                    spineSetTimeScale(node, value);
                },
            });
        }

        return;
    }

    const host = resolveModel3DPlayerHost(node);

    if (host)
    {
        const names = model3dAnimationNames(host);

        if (names.length === 0)
        {
            return;
        }

        if (allow('animation.name'))
        {
            strings.push({
                key: 'animation.name',

                get: () =>
                {
                    const selection = model3dAnimationSelection(host);

                    if (selection)
                    {
                        return selection.name;
                    }

                    const info = model3dPlaybackInfo(host);

                    if (info.animationName && names.includes(info.animationName))
                    {
                        return info.animationName;
                    }

                    return names[0];
                },

                set: (value) =>
                {
                    if (!names.includes(value))
                    {
                        return;
                    }

                    const info = model3dPlaybackInfo(host);
                    const selection = model3dAnimationSelection(host);
                    const loop = selection?.loop ?? (info.animationName ? info.loop : true);

                    model3dSetAnimationSelection(host, value, loop);
                    model3dPlay(host, value, loop, () =>
                    {
                        void 0;
                    });
                },
            });
        }

        if (allow('animation.loop'))
        {
            booleans.push({
                key: 'animation.loop',

                get: () =>
                {
                    const selection = model3dAnimationSelection(host);

                    if (selection)
                    {
                        return selection.loop;
                    }

                    const info = model3dPlaybackInfo(host);

                    return info.animationName ? info.loop : true;
                },

                set: (value) =>
                {
                    const info = model3dPlaybackInfo(host);
                    const selection = model3dAnimationSelection(host);

                    const name = selection?.name
                        ?? (info.animationName && names.includes(info.animationName)
                            ? info.animationName
                            : names[0]);

                    if (!name)
                    {
                        return;
                    }

                    model3dSetAnimationSelection(host, name, value);
                    model3dSetLoop(host, value);
                },
            });
        }

        if (allow('animation.animationSpeed'))
        {
            numbers.push({
                key: 'animation.animationSpeed',

                get: () => model3dPlaybackInfo(host).animationSpeed,

                set: (value) =>
                {
                    model3dSetAnimationSpeed(host, value);
                },
            });
        }

        return;
    }

    if (!isAnimatedSpriteLike(node))
    {
        return;
    }

    if (allow('animation.loop'))
    {
        booleans.push({
            key: 'animation.loop',

            get: () => animatedSpritePlaybackInfo(node).loop,

            set: (value) =>
            {
                animatedSpriteSetLoop(node, value);
            },
        });
    }

    if (allow('animation.speed'))
    {
        numbers.push({
            key: 'animation.speed',

            get: () => animatedSpritePlaybackInfo(node).speed,

            set: (value) =>
            {
                animatedSpriteSetSpeed(node, value);
            },
        });
    }

    if (allow('animation.frame'))
    {
        numbers.push({
            key: 'animation.frame',

            get: () => animatedSpritePlaybackInfo(node).frame,

            set: (value) =>
            {
                animatedSpriteSetFrame(node, value);
            },
        });
    }
}

export function mapsForNode(node: PixiNode | null | undefined): NodePropertyMaps
{
    if (!isNodeAlive(node))
    {
        return { numbers: [], booleans: [], strings: [] };
    }

    const kind = classifyNode(node);
    const allow = (key: string) => shouldMapProp(kind, key, node);

    const numbers: Array<PropertyMapping<number>> = [];
    const booleans: Array<PropertyMapping<boolean>> = [];
    const strings: Array<PropertyMapping<string>> = [];

    strings.push(...takeMaps(allow, identityStringMaps(node)));

    if (allow('texture') && nodeHasTexture(node))
    {
        strings.push({
            key: 'texture',

            get: () => nodeTextureName(node),

            set: (value) =>
            {
                setNodeTextureByName(node, value);
            },
        });
    }

    appendAnimationMaps(node, allow, strings, booleans, numbers);

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'position',
                'x',
                'position.x',
                () => node.x,
                (value) =>
                {
                    node.x = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'position',
                'y',
                'position.y',
                () => node.y,
                (value) =>
                {
                    node.y = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'position',
                'z',
                'position.z',
                () => node.z,
                (value) =>
                {
                    node.z = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'width',
                () => node.width,
                (value) =>
                {
                    node.width = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'height',
                () => node.height,
                (value) =>
                {
                    node.height = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'leftWidth',
                () => node.leftWidth,
                (value) =>
                {
                    node.leftWidth = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'rightWidth',
                () => node.rightWidth,
                (value) =>
                {
                    node.rightWidth = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'topHeight',
                () => node.topHeight,
                (value) =>
                {
                    node.topHeight = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'bottomHeight',
                () => node.bottomHeight,
                (value) =>
                {
                    node.bottomHeight = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'depth',
                () => node.depth,
                (value) =>
                {
                    node.depth = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'rotation',
                () => (typeof node.rotation === 'number' ? node.rotation : undefined),
                (value) =>
                {
                    node.rotation = value;
                },
            ),
        ),
    );

    numbers.push(...takeMaps(allow, eulerAxis(node, 'rotation', 'x', 'rotation.x')));
    numbers.push(...takeMaps(allow, eulerAxis(node, 'rotation', 'y', 'rotation.y')));
    numbers.push(...takeMaps(allow, eulerAxis(node, 'rotation', 'z', 'rotation.z')));

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'angle',
                () => (typeof node.angle === 'number' ? node.angle : undefined),
                (value) =>
                {
                    node.angle = value;
                },
            ),
        ),
    );

    numbers.push(...takeMaps(allow, eulerAxis(node, 'angle', 'x', 'angle.x')));
    numbers.push(...takeMaps(allow, eulerAxis(node, 'angle', 'y', 'angle.y')));
    numbers.push(...takeMaps(allow, eulerAxis(node, 'angle', 'z', 'angle.z')));

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'scale',
                'x',
                'scale.x',
                () => node.scaleX,
                (value) =>
                {
                    node.scaleX = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'scale',
                'y',
                'scale.y',
                () => node.scaleY,
                (value) =>
                {
                    node.scaleY = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'scale',
                'z',
                'scale.z',
                () => node.scaleZ,
                (value) =>
                {
                    node.scaleZ = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'anchor',
                'x',
                'anchor.x',
                () => node.anchorX,
                (value) =>
                {
                    node.anchorX = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            pointAxis(
                node,
                'anchor',
                'y',
                'anchor.y',
                () => node.anchorY,
                (value) =>
                {
                    node.anchorY = value;
                },
            ),
        ),
    );

    numbers.push(...takeMaps(allow, pointAxis(node, 'pivot', 'x', 'pivot.x')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'pivot', 'y', 'pivot.y')));
    numbers.push(...takeMaps(allow, originAxis(node, 'x', 'origin.x')));
    numbers.push(...takeMaps(allow, originAxis(node, 'y', 'origin.y')));
    numbers.push(...takeMaps(allow, originAxis(node, 'z', 'origin.z')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'skew', 'x', 'skew.x')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'skew', 'y', 'skew.y')));

    numbers.push(...takeMaps(allow, pointAxis(node, 'tilePosition', 'x', 'tilePosition.x')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'tilePosition', 'y', 'tilePosition.y')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'tileScale', 'x', 'tileScale.x')));
    numbers.push(...takeMaps(allow, pointAxis(node, 'tileScale', 'y', 'tileScale.y')));

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'tileRotation',
                () => node.tileRotation,
                (value) =>
                {
                    node.tileRotation = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'clampMargin',
                () => node.clampMargin,
                (value) =>
                {
                    node.clampMargin = value;
                },
            ),
        ),
    );

    if (allow('applyAnchorToTexture'))
    {
        if (typeof node.applyAnchorToTexture === 'boolean')
        {
            booleans.push({
                key: 'applyAnchorToTexture',

                get: () => node.applyAnchorToTexture,

                set: (value) =>
                {
                    node.applyAnchorToTexture = value;
                },
            });
        }
        else if (typeof node.uvRespectAnchor === 'boolean')
        {
            booleans.push({
                key: 'applyAnchorToTexture',

                get: () => node.uvRespectAnchor,

                set: (value) =>
                {
                    node.uvRespectAnchor = value;
                },
            });
        }
    }

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'alpha',
                () => node.alpha,
                (value) =>
                {
                    node.alpha = value;
                },
            ),
        ),
    );

    if (allow('tint') && colorToString(node.tint) !== undefined)
    {
        strings.push({
            key: 'tint',

            get: () => colorToString(node.tint),

            set: (value) =>
            {
                try
                {
                    node.tint = parseColorString(value);
                }
                catch
                {
                    void 0;
                }
            },
        });
    }

    if (allow('visible'))
    {
        booleans.push(
            ...directBoolean(
                'visible',
                () => node.visible,
                (value) =>
                {
                    if (!value && isHideBlocked(node))
                    {
                        return;
                    }

                    node.visible = value;
                },
            ),
        );
    }

    booleans.push(
        ...takeMaps(
            allow,
            directBoolean(
                'sortableChildren',
                () => node.sortableChildren,
                (value) =>
                {
                    node.sortableChildren = value;
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'zIndex',
                () => node.zIndex,
                (value) =>
                {
                    node.zIndex = value;
                },
            ),
        ),
    );

    booleans.push(
        ...takeMaps(
            allow,
            directBoolean(
                'cullable',
                () => node.cullable,
                (value) =>
                {
                    node.cullable = value;
                },
            ),
        ),
    );

    booleans.push(
        ...takeMaps(
            allow,
            directBoolean(
                'renderable',
                () => node.renderable,
                (value) =>
                {
                    node.renderable = value;
                },
            ),
        ),
    );

    booleans.push(
        ...takeMaps(
            allow,
            directBoolean(
                'roundPixels',
                () => node.roundPixels,
                (value) =>
                {
                    node.roundPixels = value;
                },
            ),
        ),
    );

    strings.push(...takeMaps(allow, blendModeMaps(node)));

    booleans.push(
        ...takeMaps(
            allow,
            directBoolean(
                'interactiveChildren',
                () => node.interactiveChildren,
                (value) =>
                {
                    node.interactiveChildren = value;
                },
            ),
        ),
    );

    if (typeof node.eventMode === 'string')
    {
        strings.push(
            ...takeMaps(
                allow,
                directString(
                    'eventMode',
                    () => node.eventMode,
                    (value) =>
                    {
                        node.eventMode = value;
                    },
                ),
            ),
        );

        if (isNode3D(node) && allow('hitVolume') && 'hitVolume' in node)
        {
            strings.push({
                key: 'hitVolume',

                get: () => hitVolumeSelectValue(node.hitVolume),

                set: (value) =>
                {
                    if (value === 'default')
                    {
                        node.hitVolume = null;
                    }
                    else if (value === 'box' || value === 'geometry')
                    {
                        node.hitVolume = value;
                    }
                },
            });
        }

        if (allow('cursor'))
        {
            strings.push({
                key: 'cursor',

                get: () =>
                {
                    const cursor = node.cursor;

                    return typeof cursor === 'string' ? cursor : '';
                },

                set: (value) =>
                {
                    node.cursor = value === '' ? undefined : value;
                },
            });
        }
    }
    else
    {
        booleans.push(
            ...takeMaps(
                allow,
                directBoolean(
                    'interactive',
                    () => node.interactive,
                    (value) =>
                    {
                        node.interactive = value;
                    },
                ),
            ),
        );

        booleans.push(
            ...takeMaps(
                allow,
                directBoolean(
                    'buttonMode',
                    () => node.buttonMode,
                    (value) =>
                    {
                        node.buttonMode = value;
                    },
                ),
            ),
        );
    }

    const hitArea = readHitArea(node);

    if (hitArea && allow('hitArea.type'))
    {
        strings.push({
            key: 'hitArea.type',

            get: () =>
            {
                const next = readHitArea(node);

                return next ? hitAreaTypeLabel(next) : undefined;
            },

            set: () =>
            {
                void 0;
            },
        });

        if (hitArea.kind === 'circle')
        {
            if (allow('hitArea.x'))
            {
                numbers.push({
                    key: 'hitArea.x',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'circle' ? next.x : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'x', value);
                    },
                });
            }

            if (allow('hitArea.y'))
            {
                numbers.push({
                    key: 'hitArea.y',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'circle' ? next.y : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'y', value);
                    },
                });
            }

            if (allow('hitArea.radius'))
            {
                numbers.push({
                    key: 'hitArea.radius',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'circle' ? next.radius : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'radius', value);
                    },
                });
            }
        }
        else if (hitArea.kind === 'rectangle')
        {
            if (allow('hitArea.x'))
            {
                numbers.push({
                    key: 'hitArea.x',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'rectangle' ? next.x : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'x', value);
                    },
                });
            }

            if (allow('hitArea.y'))
            {
                numbers.push({
                    key: 'hitArea.y',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'rectangle' ? next.y : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'y', value);
                    },
                });
            }

            if (allow('hitArea.width'))
            {
                numbers.push({
                    key: 'hitArea.width',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'rectangle' ? next.width : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'width', value);
                    },
                });
            }

            if (allow('hitArea.height'))
            {
                numbers.push({
                    key: 'hitArea.height',

                    get: () =>
                    {
                        const next = readHitArea(node);

                        return next?.kind === 'rectangle' ? next.height : undefined;
                    },

                    set: (value) =>
                    {
                        writeHitAreaNumber(node, 'height', value);
                    },
                });
            }
        }
    }

    const maskInfo = readMaskInfo(node);

    if (maskInfo.present)
    {
        if (allow('mask.enabled'))
        {
            booleans.push({
                key: 'mask.enabled',

                get: () => readMaskInfo(node).clipping,

                set: (value) =>
                {
                    setMaskClipping(node, value);
                },
            });
        }

        if (allow('mask.type'))
        {
            strings.push({
                key: 'mask.type',

                get: () => readMaskInfo(node).kind,

                set: () =>
                {
                    void 0;
                },
            });
        }

        if (allow('mask.target'))
        {
            strings.push({
                key: 'mask.target',

                get: () => maskTargetLabel(node),

                set: () =>
                {
                    void 0;
                },
            });
        }

        if (maskInfo.inverse !== null && allow('mask.inverse'))
        {
            booleans.push({
                key: 'mask.inverse',

                get: () =>
                {
                    const next = readMaskInfo(node).inverse;

                    return next === null ? undefined : next;
                },

                set: (value) =>
                {
                    setMaskInverse(node, value);
                },
            });
        }

        if (maskInfo.channel !== null && allow('mask.channel'))
        {
            strings.push({
                key: 'mask.channel',

                get: () =>
                {
                    const next = readMaskInfo(node).channel;

                    return next === null ? undefined : next;
                },

                set: (value) =>
                {
                    if (value === 'red' || value === 'alpha')
                    {
                        setMaskChannel(node, value);
                    }
                },
            });
        }
    }

    appendThreeDPropertyMaps(node, allow, numbers, booleans, strings);

    return { numbers, booleans, strings };
}

export function findNumberMap(maps: NodePropertyMaps, key: NumberPropertyKey): PropertyMapping<number> | undefined
{
    return maps.numbers.find((entry) => entry.key === key);
}

export function findBooleanMap(maps: NodePropertyMaps, key: BooleanPropertyKey): PropertyMapping<boolean> | undefined
{
    return maps.booleans.find((entry) => entry.key === key);
}

export function findStringMap(maps: NodePropertyMaps, key: StringPropertyKey): PropertyMapping<string> | undefined
{
    return maps.strings.find((entry) => entry.key === key);
}
