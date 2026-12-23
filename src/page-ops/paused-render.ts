import { findRoot } from './root';
import { readAppTickerState } from './ticker';

import type { PageGlobals, PixiNode, PixiRendererHandle } from './pixi-node';

export type PausedSceneRender = {
    destroy: () => void;
};

function renderWithApp(win: PageGlobals): boolean
{
    const app = win.__PIXI_APP__;

    if (!app || typeof app.render !== 'function')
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

    const renderer = win.__PIXI_RENDERER__ || win.__PIXI_APP__?.renderer;
    const root = findRoot(win);

    if (!renderer || !root)
    {
        return false;
    }

    return renderWithRenderer(renderer, root.root);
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
