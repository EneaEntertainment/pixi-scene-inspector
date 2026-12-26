import { readPixiSceneInspectorTickerHandlers } from '../page-ticker';
import { readPixiApp } from './pixi-hooks';

import type { PageGlobals } from './pixi-node';

export type AppTickerState = {
    started: boolean;
};

type AppTicker = {
    started?: unknown;
    start: () => void;
    stop: () => void;
};

function asTicker(value: unknown): AppTicker | null
{
    if (value === undefined || value === null || typeof value !== 'object')
    {
        return null;
    }

    const ticker = value as {
        started?: unknown;
        start?: unknown;
        stop?: unknown;
    };

    if (
        typeof ticker.start !== 'function'
        || typeof ticker.stop !== 'function'
    )
    {
        return null;
    }

    return ticker as AppTicker;
}

function readSharedTicker(value: unknown): unknown
{
    if (value === undefined || value === null)
    {
        return undefined;
    }

    if (typeof value !== 'object' && typeof value !== 'function')
    {
        return undefined;
    }

    return (value as { shared?: unknown }).shared;
}

function readApplicationTicker(win: PageGlobals): AppTicker | null
{
    const app = readPixiApp(win);

    if (app === undefined || app === null)
    {
        return null;
    }

    return asTicker(app.ticker);
}

function sharedTickerFrom(ticker: AppTicker, win: PageGlobals): AppTicker | null
{
    const fromPixi = readSharedTicker(win.PIXI?.Ticker);
    const shared = fromPixi !== undefined
        ? fromPixi
        : readSharedTicker((ticker as { constructor?: unknown }).constructor);

    if (shared === undefined || shared === ticker)
    {
        return null;
    }

    return asTicker(shared);
}

function setTickerRunning(ticker: AppTicker, running: boolean)
{
    if (running)
    {
        ticker.start();

        return;
    }

    ticker.stop();
}

function applyTickerRunning(ticker: AppTicker, running: boolean, win: PageGlobals)
{
    const handlers = readPixiSceneInspectorTickerHandlers(win);
    const custom = running ? handlers?.start : handlers?.stop;

    if (custom !== undefined)
    {
        custom();

        return;
    }

    setTickerRunning(ticker, running);

    const shared = sharedTickerFrom(ticker, win);

    if (shared !== null)
    {
        setTickerRunning(shared, running);
    }
}

let handlerOnlyStarted = true;

type HandlerOnlyTicker = {
    start: () => void;
    stop: () => void;
    isStarted?: () => boolean;
};

function readHandlerOnlyTicker(win: PageGlobals): HandlerOnlyTicker | null
{
    const handlers = readPixiSceneInspectorTickerHandlers(win);

    if (handlers === null || handlers.start === undefined || handlers.stop === undefined)
    {
        return null;
    }

    return {
        start     : handlers.start,
        stop      : handlers.stop,
        isStarted : handlers.isStarted,
    };
}

function isHandlerOnlyTickerStarted(ticker: HandlerOnlyTicker): boolean
{
    if (ticker.isStarted === undefined)
    {
        return handlerOnlyStarted;
    }

    return ticker.isStarted() === true;
}

export function readAppTickerState(win: PageGlobals = globalThis as PageGlobals): AppTickerState | null
{
    const ticker = readApplicationTicker(win);

    if (ticker !== null)
    {
        return {
            started: ticker.started === true,
        };
    }

    const handlerOnly = readHandlerOnlyTicker(win);

    if (handlerOnly === null)
    {
        return null;
    }

    return {
        started: isHandlerOnlyTickerStarted(handlerOnly),
    };
}

export function toggleAppTicker(win: PageGlobals = globalThis as PageGlobals): boolean
{
    const ticker = readApplicationTicker(win);

    if (ticker !== null)
    {
        applyTickerRunning(ticker, ticker.started !== true, win);

        return true;
    }

    const handlerOnly = readHandlerOnlyTicker(win);

    if (handlerOnly === null)
    {
        return false;
    }

    const running = !isHandlerOnlyTickerStarted(handlerOnly);

    handlerOnlyStarted = running;

    if (running)
    {
        handlerOnly.start();
    }
    else
    {
        handlerOnly.stop();
    }

    return true;
}
