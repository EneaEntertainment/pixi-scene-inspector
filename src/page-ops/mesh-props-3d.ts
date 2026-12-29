import { isCamera3D } from './camera-3d';
import { isLight3D } from './light-3d';
import { isView3D } from './node-3d';

import type { PixiNode } from './pixi-node';

type MeshShadowLike = PixiNode & {
    castShadow?: boolean;
    receiveShadow?: boolean;
    invalidate?: () => void;
};

type BillboardLike = PixiNode & {
    billboardMode: string;
};

type MeshNodeLike = PixiNode & {
    renderOrder?: number;
    layers?: number;
    geometry?: unknown;
};

type GeometryLike = {
    attributes?: Record<string, unknown>;
    widthUnits?: unknown;
};

function asMesh(node: PixiNode): MeshShadowLike
{
    return node as MeshShadowLike;
}

function asMeshNode(node: PixiNode): MeshNodeLike
{
    return node as MeshNodeLike;
}

function readGeometry3D(node: PixiNode): GeometryLike | null
{
    const geometry = asMeshNode(node).geometry;

    if (!geometry || typeof geometry !== 'object')
    {
        return null;
    }

    return geometry as GeometryLike;
}

export function isMeshShadow3D(node: PixiNode | null | undefined): node is MeshShadowLike
{
    if (!node?._view3d)
    {
        return false;
    }

    if (isLight3D(node) || isCamera3D(node) || isView3D(node))
    {
        return false;
    }

    const mesh = asMesh(node);

    return typeof mesh.castShadow === 'boolean' || typeof mesh.receiveShadow === 'boolean';
}

export function isBillboard3D(node: PixiNode | null | undefined): node is BillboardLike
{
    return typeof node?.billboardMode === 'string';
}

export function readMeshShadow3D(node: PixiNode): MeshShadowLike | null
{
    return isMeshShadow3D(node) ? asMesh(node) : null;
}

export function readBillboard3D(node: PixiNode): BillboardLike | null
{
    return isBillboard3D(node) ? node : null;
}

export function readMeshRenderOrder(node: PixiNode): number | null
{
    const value = asMeshNode(node).renderOrder;

    return typeof value === 'number' ? value : null;
}

export function readMeshLayers(node: PixiNode): number | null
{
    const value = asMeshNode(node).layers;

    return typeof value === 'number' ? value : null;
}

export function writeMeshRenderOrder(node: PixiNode, value: number)
{
    const mesh = asMeshNode(node);

    if (typeof mesh.renderOrder === 'number')
    {
        mesh.renderOrder = Math.round(value);
    }
}

export function writeMeshLayers(node: PixiNode, value: number)
{
    const mesh = asMeshNode(node);

    if (typeof mesh.layers === 'number')
    {
        mesh.layers = Math.round(value);
    }
}

export function readMeshHasUvs1(node: PixiNode): boolean | null
{
    const geometry = readGeometry3D(node);

    if (!geometry)
    {
        return null;
    }

    const attributes = geometry.attributes;

    if (!attributes || typeof attributes !== 'object')
    {
        return false;
    }

    const uvs1 = attributes.aUV1;

    return uvs1 !== undefined && uvs1 !== null;
}

export function readMeshRibbonWidthUnits(node: PixiNode): string | null
{
    const geometry = readGeometry3D(node);

    if (!geometry)
    {
        return null;
    }

    return typeof geometry.widthUnits === 'string' ? geometry.widthUnits : null;
}
