const PAGE_TICKER_HANDLERS_KEY = '__PIXI_SCENE_INSPECTOR_TICKER__';

export type PixiSceneInspectorTickerHandlers = {
    stop?: () => void;
    start?: () => void;
    isStarted?: () => boolean;
};

type TickerHandlerGlobals = typeof globalThis & {
    [PAGE_TICKER_HANDLERS_KEY]?: unknown;
};

export function readPixiSceneInspectorTickerHandlers(
    win: TickerHandlerGlobals = globalThis as TickerHandlerGlobals,
): PixiSceneInspectorTickerHandlers | null
{
    const raw = win[PAGE_TICKER_HANDLERS_KEY];

    if (raw === undefined || raw === null || typeof raw !== 'object')
    {
        return null;
    }

    const stop = (raw as { stop?: unknown }).stop;
    const start = (raw as { start?: unknown }).start;
    const isStarted = (raw as { isStarted?: unknown }).isStarted;
    const handlers: PixiSceneInspectorTickerHandlers = {};

    if (typeof stop === 'function')
    {
        handlers.stop = stop as () => void;
    }

    if (typeof start === 'function')
    {
        handlers.start = start as () => void;
    }

    if (typeof isStarted === 'function')
    {
        handlers.isStarted = isStarted as () => boolean;
    }

    if (handlers.stop === undefined && handlers.start === undefined)
    {
        return null;
    }

    return handlers;
}

export function configurePixiSceneInspectorTicker(
    handlers?: PixiSceneInspectorTickerHandlers | null,
)
{
    const root = globalThis as TickerHandlerGlobals;

    if (handlers === undefined || handlers === null)
    {
        delete root[PAGE_TICKER_HANDLERS_KEY];

        return;
    }

    root[PAGE_TICKER_HANDLERS_KEY] = handlers;
}
