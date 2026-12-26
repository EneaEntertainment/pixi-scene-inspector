import { nodeIsMask, readMaskInfo } from './mask';
import { readHookCapture, readPixiDevtools } from './pixi-hooks';
import { childrenOf, findRoot } from './root';
import { customLabelOf, isPixi8, typeNameOf } from './types';
import { isHideBlocked } from './visibility';

import type { SnapshotResult, TreeNodeData } from '../types';
import type { PageGlobals, PixiNode } from './pixi-node';

const MAX_DEPTH = 40;
const MAX_NODES = 2500;

const nodeUids = new WeakMap<object, number>();
let nextUid = 1;

function uidOf(node: PixiNode): number
{
    const key = node as object;
    let uid = nodeUids.get(key);

    if (uid === undefined)
    {
        uid = nextUid;
        nextUid += 1;
        nodeUids.set(key, uid);
    }

    return uid;
}

export function takeSnapshot(win: PageGlobals = globalThis as PageGlobals): SnapshotResult
{
    let count = 0;
    const maskObjects = new Set<object>();
    const nodesByUid = new Map<number, TreeNodeData>();

    function walk(node: PixiNode, path: Array<number>, depth: number, useLabel: boolean): TreeNodeData
    {
        count += 1;

        const uid = uidOf(node);

        if (count > MAX_NODES || depth > MAX_DEPTH)
        {
            const truncated: TreeNodeData = {
                id              : path.join('.'),
                uid,
                label           : '',
                typeName        : 'Object',
                visible         : true,
                cullable        : false,
                renderable      : true,
                cachedAsTexture : false,
                hasMask         : false,
                isMask          : nodeIsMask(node),
                hideBlocked     : false,
                children        : [],
            };

            nodesByUid.set(uid, truncated);

            return truncated;
        }

        const kids = childrenOf(node);
        const maskInfo = readMaskInfo(node, win);

        if (maskInfo.maskObject)
        {
            maskObjects.add(maskInfo.maskObject);
        }

        const data: TreeNodeData = {
            id              : path.join('.') || '0',
            uid,
            label           : customLabelOf(node, useLabel, win),
            typeName        : typeNameOf(node, win),
            visible         : node.visible !== false,
            cullable        : node.cullable === true,
            renderable      : node.renderable !== false,
            cachedAsTexture : node.isCachedAsTexture === true || node.cacheAsBitmap === true,
            hasMask         : maskInfo.present,
            isMask          : nodeIsMask(node),
            hideBlocked     : isHideBlocked(node),
            children        : kids.map((child, i) =>
                walk(child, [...path, i], depth + 1, useLabel),
            ),
        };

        nodesByUid.set(uid, data);

        return data;
    }

    const found = findRoot(win);

    if (!found)
    {
        const hints: Array<string> = [];

        if (win.PIXI)
        {
            hints.push('PIXI global present');
        }

        if (win.__PIXI_APP__)
        {
            hints.push('__PIXI_APP__');
        }

        if (win.__PIXI_STAGE__)
        {
            hints.push('__PIXI_STAGE__');
        }

        if (win.__PIXI_RENDERER__)
        {
            hints.push('__PIXI_RENDERER__');
        }

        const capture = readHookCapture(win);

        if (capture?.app !== undefined || capture?.stage !== undefined || capture?.renderer !== undefined)
        {
            hints.push('__PIXI_APP_INIT__');
        }

        const devtools = readPixiDevtools(win);

        if (devtools !== undefined)
        {
            hints.push('__PIXI_DEVTOOLS__');
        }

        return {
            ok     : false,
            reason : hints.length
                ? `Pixi detected but no stage/root found (${
                    hints.join(', ')
                }). Expose __PIXI_APP__ or __PIXI_STAGE__.`
                : 'No PixiJS app found. Set globalThis.__PIXI_APP__ = app;',
        };
    }

    const useLabel = isPixi8(found.root, win);
    const tree = walk(found.root, [0], 0, useLabel);

    for (const maskObject of maskObjects)
    {
        const uid = nodeUids.get(maskObject);

        if (uid === undefined)
        {
            continue;
        }

        const data = nodesByUid.get(uid);

        if (data)
        {
            data.isMask = true;
        }
    }

    return {
        ok     : true,
        source : found.source,
        tree,
    };
}
