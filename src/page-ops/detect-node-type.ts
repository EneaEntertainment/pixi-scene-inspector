import { isNode3D, isView3D, readMatrix4Elements } from './node-3d';
import { isSpineLike } from './spine';

import type { PixiNode } from './pixi-node';

type ShapeNode = PixiNode & {
    renderPipeId?: unknown;
    play?: unknown;
    stop?: unknown;
    playing?: unknown;
    currentFrame?: unknown;
    totalFrames?: unknown;
    textures?: unknown;
    progress?: unknown;
    duration?: unknown;
    _source?: unknown;
    tilePosition?: unknown;
    tileScale?: unknown;
    leftWidth?: unknown;
    rightWidth?: unknown;
    topHeight?: unknown;
    bottomHeight?: unknown;
    canvas?: unknown;
    fontName?: unknown;
    _fontName?: unknown;
    _svgRoot?: unknown;
    _foreignObject?: unknown;
    _gpuData?: unknown;
    context?: unknown;
    geometry?: unknown;
    shader?: unknown;
    material?: unknown;
    vertices?: unknown;
    drawMode?: unknown;
    pluginName?: unknown;
    element?: unknown;
    render?: unknown;
    addBounds?: unknown;
    attach?: unknown;
    renderLayerChildren?: unknown;
    particleChildren?: unknown;
    setProperties?: unknown;
    _maxSize?: unknown;
    baseTexture?: unknown;
    chars?: unknown;
    words?: unknown;
    lines?: unknown;
    split?: unknown;
    fov?: unknown;
    near?: unknown;
    far?: unknown;
    intensity?: unknown;
    pixelSize?: unknown;
    quaternion?: unknown;
    hitVolume?: unknown;
    capacity?: unknown;
    setParticleAt?: unknown;
    batch?: unknown;
    source?: unknown;
    skeletons?: unknown;
    transform?: unknown;
    anchorX?: unknown;
    anchorY?: unknown;
};

type GeometryLike = {
    graphicsData?: unknown;
    points?: unknown;
    verticesX?: unknown;
    verticesY?: unknown;
    segWidth?: unknown;
    segHeight?: unknown;
    corners?: unknown;
    setCorners?: unknown;
};

const LIGHT_TYPE_TO_NAME: Record<string, string> = {
    directional : 'DirectionalLight',
    point       : 'PointLight',
    spot        : 'SpotLight',
    ambient     : 'AmbientLight',
};

const PIPE_TO_TYPE: Record<string, string> = {
    sprite          : 'Sprite',
    tilingSprite    : 'TilingSprite',
    nineSliceSprite : 'NineSliceSprite',
    text            : 'Text',
    bitmapText      : 'BitmapText',
    htmlText        : 'HTMLText',
    graphics        : 'Graphics',
    smoothGraphics  : 'SmoothGraphics',
    mesh            : 'Mesh',
    particle        : 'ParticleContainer',
    customRender    : 'RenderContainer',
    dom             : 'DOMContainer',
    spine           : 'Spine',
    view3d          : 'View3D',
};

function asShape(node: PixiNode): ShapeNode
{
    return node as ShapeNode;
}

function read(node: ShapeNode, key: keyof ShapeNode): unknown
{
    try
    {
        return node[key];
    }
    catch
    {
        return undefined;
    }
}

function isFn(value: unknown): value is (...args: Array<never>) => unknown
{
    return typeof value === 'function';
}

function isNum(value: unknown): value is number
{
    return typeof value === 'number';
}

function isStr(value: unknown): value is string
{
    return typeof value === 'string';
}

function isObj(value: unknown): value is Record<string, unknown>
{
    return !!value && typeof value === 'object';
}

function isPointLike(value: unknown): boolean
{
    return isObj(value) && isNum(value.x) && isNum(value.y);
}

function pixi8Like(node: ShapeNode): boolean
{
    if (isStr(read(node, 'renderPipeId')))
    {
        return true;
    }

    const version = (globalThis as { PIXI?: { VERSION?: unknown } }).PIXI?.VERSION;

    if (typeof version !== 'string')
    {
        return false;
    }

    const major = parseInt(version, 10);

    return !Number.isNaN(major) && major >= 8;
}

function geometryOf(node: ShapeNode): GeometryLike | null
{
    const geometry = read(node, 'geometry');

    if (!isObj(geometry))
    {
        return null;
    }

    return geometry as GeometryLike;
}

function hasTextContent(node: ShapeNode): boolean
{
    const text = node.text;

    return (typeof text === 'string' || typeof text === 'number')
        && isObj(node.style);
}

function isAnimatedLike(node: ShapeNode): boolean
{
    return isFn(read(node, 'play'))
        && isFn(read(node, 'stop'))
        && typeof read(node, 'playing') === 'boolean'
        && isNum(read(node, 'currentFrame'))
        && isNum(read(node, 'totalFrames'));
}

function animatedTypeName(node: ShapeNode): string
{
    if (!isAnimatedLike(node))
    {
        return '';
    }

    if (Array.isArray(read(node, 'textures')))
    {
        return 'AnimatedSprite';
    }

    if (
        isNum(read(node, 'progress'))
        || read(node, '_source') !== undefined
        || isObj(read(node, 'source'))
    )
    {
        return 'GifSprite';
    }

    return 'AnimatedSprite';
}

function isHtmlText(node: ShapeNode): boolean
{
    if (read(node, '_svgRoot') !== undefined || read(node, '_foreignObject') !== undefined)
    {
        return true;
    }

    const style = node.style;

    return isObj(style) && ('cssOverrides' in style || '_cssOverrides' in style);
}

function isBitmapText(node: ShapeNode): boolean
{
    if (isStr(node.fontName) || isStr(read(node, '_fontName')))
    {
        return true;
    }

    return Array.isArray(node._activePagesMeshData);
}

function splitTypeName(node: ShapeNode): string
{
    if (
        !Array.isArray(read(node, 'chars'))
        || !Array.isArray(read(node, 'words'))
        || !Array.isArray(read(node, 'lines'))
        || !isFn(read(node, 'split'))
        || !hasTextContent(node)
    )
    {
        return '';
    }

    const chars = read(node, 'chars') as Array<PixiNode>;
    const sample = chars[0];

    if (sample && isBitmapText(asShape(sample)))
    {
        return 'SplitBitmapText';
    }

    if (sample && isStr(asShape(sample).renderPipeId) && asShape(sample).renderPipeId === 'bitmapText')
    {
        return 'SplitBitmapText';
    }

    return 'SplitText';
}

function meshTypeName(node: ShapeNode): string
{
    const geometry = geometryOf(node);
    const v8 = pixi8Like(node);

    if (!geometry && read(node, 'shader') === undefined && read(node, 'material') === undefined)
    {
        return '';
    }

    if (geometry)
    {
        if (Array.isArray(geometry.corners) || isFn(geometry.setCorners))
        {
            return 'PerspectiveMesh';
        }

        if (Array.isArray(geometry.points))
        {
            return v8 ? 'MeshRope' : 'SimpleRope';
        }

        if (isNum(geometry.verticesX) && isNum(geometry.verticesY))
        {
            return v8 ? 'MeshPlane' : 'SimplePlane';
        }

        if (isNum(geometry.segWidth) && isNum(geometry.segHeight))
        {
            return 'SimplePlane';
        }
    }

    if (read(node, 'vertices') !== undefined && isFn(read(node, 'vertices')) === false)
    {
        const vertices = read(node, 'vertices');

        if (vertices instanceof Float32Array || Array.isArray(vertices))
        {
            return v8 ? 'MeshSimple' : 'SimpleMesh';
        }
    }

    if (
        geometry
        && (
            read(node, 'shader') !== undefined
            || read(node, 'material') !== undefined
            || isNum(read(node, 'drawMode'))
        )
    )
    {
        return 'Mesh';
    }

    return '';
}

function graphicsTypeName(node: ShapeNode): string
{
    const pipe = read(node, 'renderPipeId');

    if (pipe === 'smoothGraphics')
    {
        return 'SmoothGraphics';
    }

    if (pipe === 'graphics')
    {
        return 'Graphics';
    }

    const context = read(node, 'context');

    if (isObj(context) && (isFn(context.clear) || Array.isArray(context.instructions)))
    {
        return 'Graphics';
    }

    const geometry = geometryOf(node);

    if (geometry && Array.isArray(geometry.graphicsData))
    {
        return 'Graphics';
    }

    return '';
}

function typeNameFromPipe(node: ShapeNode): string
{
    const pipe = read(node, 'renderPipeId');

    if (!isStr(pipe) || pipe === '')
    {
        return '';
    }

    if (pipe === 'sprite')
    {
        return animatedTypeName(node) || 'Sprite';
    }

    if (pipe === 'mesh')
    {
        return meshTypeName(node) || 'Mesh';
    }

    return PIPE_TO_TYPE[pipe] ?? '';
}

function typeNameFrom3D(node: ShapeNode): string
{
    const pixi = node as PixiNode;

    if (isView3D(pixi) || read(node, 'renderPipeId') === 'view3d')
    {
        return 'View3D';
    }

    if (node._view3d?.camera === node)
    {
        return 'Camera3D';
    }

    if (isNum(read(node, 'fov')) && isNum(read(node, 'near')) && isNum(read(node, 'far')))
    {
        return 'Camera3D';
    }

    const lightType = node.type;
    const intensity = read(node, 'intensity');

    if (isNum(intensity) && isStr(lightType) && LIGHT_TYPE_TO_NAME[lightType])
    {
        return LIGHT_TYPE_TO_NAME[lightType];
    }

    const matrix4 = readMatrix4Elements(pixi) !== null;
    const spatial3d = matrix4 || isObj(read(node, 'quaternion')) || isNode3D(pixi);

    if (!spatial3d)
    {
        return '';
    }

    if (isNum(read(node, 'pixelSize')))
    {
        return 'Sprite3D';
    }

    if (isFn(read(node, 'setParticleAt')) && isNum(read(node, 'capacity')))
    {
        return 'ParticleContainer3D';
    }

    if (isObj(read(node, 'batch')))
    {
        return 'BatchedMesh3D';
    }

    if (Array.isArray(read(node, 'skeletons')) && read(node, 'source') !== undefined)
    {
        return 'Model3D';
    }

    if (geometryOf(node) && (read(node, 'material') !== undefined || read(node, 'shader') !== undefined))
    {
        return 'Mesh3D';
    }

    return 'Container3D';
}

function typeNameFromParticle(node: ShapeNode): string
{
    if (typeof node.addChild === 'function')
    {
        return '';
    }

    if (
        node.texture !== undefined
        && isNum(read(node, 'anchorX'))
        && isNum(read(node, 'anchorY'))
        && isNum(node.x)
        && isNum(node.y)
    )
    {
        return 'Particle';
    }

    return '';
}

export function typeNameFromShape(node: PixiNode): string
{
    const shape = asShape(node);
    const particle = typeNameFromParticle(shape);

    if (particle)
    {
        return particle;
    }

    const from3d = typeNameFrom3D(shape);

    if (from3d)
    {
        return from3d;
    }

    if (isSpineLike(node) || read(shape, 'renderPipeId') === 'spine')
    {
        return 'Spine';
    }

    const split = splitTypeName(shape);

    if (split)
    {
        return split;
    }

    if (Array.isArray(read(shape, 'renderLayerChildren')) && isFn(read(shape, 'attach')))
    {
        return 'RenderLayer';
    }

    const element = read(shape, 'element');

    if (typeof HTMLElement !== 'undefined' && element instanceof HTMLElement)
    {
        return 'DOMContainer';
    }

    if (isFn(read(shape, 'render')) && isFn(read(shape, 'addBounds')))
    {
        return 'RenderContainer';
    }

    if (Array.isArray(read(shape, 'particleChildren')))
    {
        return 'ParticleContainer';
    }

    if (
        isFn(read(shape, 'setProperties'))
        && isNum(read(shape, '_maxSize'))
        && 'baseTexture' in shape
    )
    {
        return 'ParticleContainer';
    }

    const animated = animatedTypeName(shape);

    if (animated)
    {
        return animated;
    }

    if (isPointLike(read(shape, 'tilePosition')) && isPointLike(read(shape, 'tileScale')))
    {
        return 'TilingSprite';
    }

    if (
        isNum(read(shape, 'leftWidth'))
        && isNum(read(shape, 'rightWidth'))
        && isNum(read(shape, 'topHeight'))
        && isNum(read(shape, 'bottomHeight'))
    )
    {
        return geometryOf(shape) ? 'NineSlicePlane' : 'NineSliceSprite';
    }

    const fromPipe = typeNameFromPipe(shape);

    if (fromPipe && fromPipe !== 'Sprite' && fromPipe !== 'Mesh')
    {
        return fromPipe;
    }

    if (
        isBitmapText(shape)
        && (typeof shape.text === 'string' || typeof shape.text === 'number')
    )
    {
        return 'BitmapText';
    }

    if (hasTextContent(shape))
    {
        if (isHtmlText(shape))
        {
            return 'HTMLText';
        }

        return 'Text';
    }

    const graphics = graphicsTypeName(shape);

    if (graphics)
    {
        return graphics;
    }

    const mesh = meshTypeName(shape);

    if (mesh)
    {
        return mesh;
    }

    if (fromPipe)
    {
        return fromPipe;
    }

    if (shape.texture !== undefined && isPointLike(shape.anchor))
    {
        return 'Sprite';
    }

    if (Array.isArray(shape.children) && typeof shape.addChild === 'function')
    {
        return 'Container';
    }

    if (isObj(read(shape, 'transform')) && shape.worldTransform !== undefined)
    {
        return 'DisplayObject';
    }

    return '';
}
