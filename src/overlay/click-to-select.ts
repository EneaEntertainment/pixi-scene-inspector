import { findPixiCanvas } from '../page-ops/geometry';
import { pickPathIdAt } from '../page-ops/pick';
import { DEFAULT_PICK_INCLUDE_HIDDEN, readPickIncludeHiddenAttr, subscribePickIncludeHidden } from '../pick-settings';
import { isApplePlatform } from '../platform';
import { eventTargetElement, isInspectorUiNode } from './ui-root';

import type { PageGlobals } from '../page-ops/pixi-node';

export type ClickToSelectOptions = {
    onPick: (pathId: string) => void;
    getCurrentPathId?: () => string | null | undefined;
    getRootPathId?: () => string | null | undefined;
};

const TREE_ID = 'pixi-scene-inspector-tree';
const PROPS_ID = 'pixi-scene-inspector-properties';

type CanvasPickModifierEvent = {
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
};

export function isCanvasPickModifier(event: CanvasPickModifierEvent): boolean
{
    if (!event.altKey || event.shiftKey)
    {
        return false;
    }

    if (isApplePlatform())
    {
        return event.metaKey && !event.ctrlKey;
    }

    return event.ctrlKey && !event.metaKey;
}

function isInspectorChrome(event: Event): boolean
{
    for (const entry of event.composedPath())
    {
        if (entry instanceof Node && isInspectorUiNode(entry))
        {
            return true;
        }
    }

    const target = eventTargetElement(event);

    if (target === null)
    {
        return false;
    }

    return target.closest(`#${TREE_ID}`) !== null
        || target.closest(`#${PROPS_ID}`) !== null;
}

function isOverCanvas(clientX: number, clientY: number, canvas: HTMLCanvasElement): boolean
{
    const rect = canvas.getBoundingClientRect();

    return (
        clientX >= rect.left
        && clientX <= rect.right
        && clientY >= rect.top
        && clientY <= rect.bottom
    );
}

export function installClickToSelect(options: ClickToSelectOptions): { destroy: () => void }
{
    const win = globalThis as PageGlobals;
    let includeHidden = readPickIncludeHiddenAttr() ?? DEFAULT_PICK_INCLUDE_HIDDEN;
    let moved = true;

    const onPointerMove = () =>
    {
        moved = true;
    };

    const blockGameInput = (event: Event) =>
    {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
    };

    const onPointerDown = (event: PointerEvent) =>
    {
        if (!isCanvasPickModifier(event))
        {
            return;
        }

        if (event.button !== 0)
        {
            return;
        }

        if (isInspectorChrome(event))
        {
            return;
        }

        const canvas = findPixiCanvas(win);

        if (!canvas || !isOverCanvas(event.clientX, event.clientY, canvas))
        {
            return;
        }

        blockGameInput(event);

        const currentPathId = options.getCurrentPathId?.() ?? null;
        const rootPathId = options.getRootPathId?.() ?? null;

        const pathId = pickPathIdAt(
            event.clientX,
            event.clientY,
            currentPathId,
            moved,
            win,
            { includeHidden, rootPathId },
        );

        moved = false;

        if (!pathId)
        {
            return;
        }

        options.onPick(pathId);
    };

    const onContextMenu = (event: MouseEvent) =>
    {
        if (isInspectorChrome(event))
        {
            return;
        }

        if (!event.altKey || !(event.ctrlKey || event.metaKey))
        {
            return;
        }

        const canvas = findPixiCanvas(win);

        if (!canvas || !isOverCanvas(event.clientX, event.clientY, canvas))
        {
            return;
        }

        blockGameInput(event);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('contextmenu', onContextMenu, true);

    const unsubscribeIncludeHidden = subscribePickIncludeHidden((value) =>
    {
        includeHidden = value;
    });

    return {
        destroy: () =>
        {
            unsubscribeIncludeHidden();
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('pointermove', onPointerMove, true);
            window.removeEventListener('contextmenu', onContextMenu, true);
        },
    };
}
