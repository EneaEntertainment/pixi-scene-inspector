import { numbersEqual, trackEdit } from '../edit-history';
import { isNode3D } from '../page-ops/node-3d';
import { isNodeAlive } from '../page-ops/pixi-node';
import { snapshotQuaternion, writeQuaternion } from '../page-ops/rotation-3d';
import { nodeTexture } from '../page-ops/texture/is-texture';
import { restoreNodeSnapshots, snapshotNodesKeys } from './selection-highlight/transform-snapshot';

import type { EditMergeKey, EditTarget } from '../edit-history';
import type { PixiNode, PixiTexture } from '../page-ops/pixi-node';
import type { QuaternionLike } from '../page-ops/rotation-3d';
import type { NumberPropertyKey } from './properties/node';
import type { NodeSnapshot } from './selection-highlight/types';
import type { FillColorStop } from './text/types';

type ValueMapping<T> = {
    get: () => T | undefined;
    set: (value: T) => void;
};

function mappingTarget<T>(
    node: PixiNode,
    mapping: ValueMapping<T>,
    equals: (left: T, right: T) => boolean,
): EditTarget<T>
{
    return {
        read  : () => (isNodeAlive(node) ? mapping.get() : undefined),
        write : (value) => mapping.set(value),
        equals,
    };
}

export function valueMappingTarget<T>(node: PixiNode, mapping: ValueMapping<T>): EditTarget<T>
{
    return mappingTarget(node, mapping, Object.is);
}

function quaternionsEqual(left: QuaternionLike, right: QuaternionLike): boolean
{
    const same = numbersEqual(left.x, right.x)
        && numbersEqual(left.y, right.y)
        && numbersEqual(left.z, right.z)
        && numbersEqual(left.w, right.w);

    return same
        || (
            numbersEqual(left.x, -right.x)
            && numbersEqual(left.y, -right.y)
            && numbersEqual(left.z, -right.z)
            && numbersEqual(left.w, -right.w)
        );
}

export function quaternionTarget(node: PixiNode): EditTarget<QuaternionLike>
{
    return {
        read   : () => (isNodeAlive(node) ? snapshotQuaternion(node) ?? undefined : undefined),
        write  : (value) => writeQuaternion(node, value),
        equals : quaternionsEqual,
    };
}

function isRotationKey3D(node: PixiNode, key: string): boolean
{
    return isNode3D(node) && (key.startsWith('rotation.') || key.startsWith('angle.'));
}

export function trackNodeNumberEdit(
    node: PixiNode,
    key: string,
    mapping: ValueMapping<number>,
    mutate: () => void,
    mergeKey?: EditMergeKey,
)
{
    if (isRotationKey3D(node, key) && snapshotQuaternion(node) !== null)
    {
        trackEdit(quaternionTarget(node), mutate, mergeKey);

        return;
    }

    trackEdit(mappingTarget(node, mapping, numbersEqual), mutate, mergeKey);
}

function stopsEqual(left: Array<FillColorStop>, right: Array<FillColorStop>): boolean
{
    return left.length === right.length
        && left.every((stop, index) => stop.color === right[index].color && numbersEqual(stop.offset, right[index].offset));
}

export function fillStopsTarget(
    node: PixiNode,
    mapping: ValueMapping<Array<FillColorStop>>,
): EditTarget<Array<FillColorStop>>
{
    return mappingTarget(node, mapping, stopsEqual);
}

export function textureTarget(node: PixiNode): EditTarget<PixiTexture>
{
    return {
        read: () => (isNodeAlive(node) ? nodeTexture(node) : undefined),

        write: (value) =>
        {
            node.texture = value;
        },

        equals: Object.is,
    };
}

export function textStyleTarget(node: PixiNode): EditTarget<Record<string, unknown>>
{
    return {
        read: () => (isNodeAlive(node) ? node.style : undefined),

        write: (value) =>
        {
            node.style = value;
        },

        equals: Object.is,
    };
}

function snapshotsEqual(left: Array<NodeSnapshot>, right: Array<NodeSnapshot>): boolean
{
    if (left.length !== right.length)
    {
        return false;
    }

    return left.every((entry, index) =>
    {
        const other = right[index];

        if (entry.node !== other.node || entry.values.size !== other.values.size)
        {
            return false;
        }

        for (const [key, value] of entry.values)
        {
            const otherValue = other.values.get(key);

            if (otherValue === undefined || !numbersEqual(value, otherValue))
            {
                return false;
            }
        }

        return true;
    });
}

export function nodeSnapshotsTarget(nodes: Array<PixiNode>, keys: Array<NumberPropertyKey>): EditTarget<Array<NodeSnapshot>>
{
    return {
        read   : () => (nodes.every((node) => isNodeAlive(node)) ? snapshotNodesKeys(nodes, keys) : undefined),
        write  : restoreNodeSnapshots,
        equals : snapshotsEqual,
    };
}
