import type { PixiNode } from './pixi-node';

export type AnimationSelection = {
    name: string;
    loop: boolean;
};

export function setAnimationSelection(
    store: WeakMap<PixiNode, AnimationSelection>,
    node: PixiNode,
    name: string,
    loop: boolean,
)
{
    if (name === '')
    {
        store.delete(node);

        return;
    }

    store.set(node, { name, loop });
}

export function getAnimationSelection(
    store: WeakMap<PixiNode, AnimationSelection>,
    node: PixiNode,
    names: Array<string>,
): AnimationSelection | undefined
{
    const selection = store.get(node);

    if (selection === undefined)
    {
        return undefined;
    }

    if (!names.includes(selection.name))
    {
        return undefined;
    }

    return selection;
}
