import { readPixiApp, readPixiRenderer } from './pixi-hooks';
import { isNodeAlive } from './pixi-node';
import { findRoot } from './root';
import { readAppTickerState } from './ticker';

import type { PageGlobals, PixiNode, PixiRendererHandle } from './pixi-node';

export type PausedSceneRender = {
    destroy: () => void;
};

function renderWithApp(win: PageGlobals): boolean
{
    const app = readPixiApp(win);

    if (app === undefined || typeof app.render !== 'function')
    {
        return false;
    }

    try
    {
        app.render();

        return true;
    }
    catch
    {
        return false;
    }
}

function renderWithRenderer(renderer: PixiRendererHandle, stage: PixiNode): boolean
{
    if (typeof renderer.render !== 'function')
    {
        return false;
    }

    try
    {
        renderer.render(stage);

        return true;
    }
    catch
    {
        return false;
    }
}

export function renderScene(win: PageGlobals = globalThis as PageGlobals): boolean
{
    if (renderWithApp(win))
    {
        return true;
    }

    const renderer = readPixiRenderer(win);

    if (renderer === undefined)
    {
        return false;
    }

    const container = renderContainer(renderer, win);

    if (container === null)
    {
        return false;
    }

    return renderWithRenderer(renderer, container);
}

function renderContainer(renderer: PixiRendererHandle, win: PageGlobals): PixiNode | null
{
    const lastRendered = renderer.lastObjectRendered ?? renderer._lastObjectRendered;

    if (isNodeAlive(lastRendered))
    {
        return lastRendered;
    }

    const root = findRoot(win);

    if (root === null)
    {
        return null;
    }

    return topmostAncestor(root.root);
}

function topmostAncestor(node: PixiNode): PixiNode
{
    let current = node;

    while (current.parent !== undefined && current.parent !== null)
    {
        current = current.parent;
    }

    return current;
}

export function installPausedSceneRender(win: PageGlobals = globalThis as PageGlobals): PausedSceneRender
{
    let frame = 0;
    let destroyed = false;

    function tick()
    {
        if (destroyed)
        {
            return;
        }

        frame = requestAnimationFrame(tick);

        const ticker = readAppTickerState(win);

        if (ticker === null || ticker.started)
        {
            return;
        }

        renderScene(win);
    }

    frame = requestAnimationFrame(tick);

    return {
        destroy: () =>
        {
            destroyed = true;

            cancelAnimationFrame(frame);

            frame = 0;
        },
    };
}
