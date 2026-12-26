import type {
    PageGlobals,
    PixiAppHandle,
    PixiDevtoolsHandle,
    PixiHookCapture,
    PixiInitHook,
    PixiNode,
    PixiRendererHandle,
} from './pixi-node';

const HOOK_WRAP_MS = 60_000;

type MarkedHook = PixiInitHook & {
    pixiSceneInspectorHook?: boolean;
};

function pageWin(win?: PageGlobals): PageGlobals
{
    return win ?? (globalThis as PageGlobals);
}

function isObject(value: unknown): value is Record<string, unknown>
{
    return typeof value === 'object' && value !== null;
}

function looksLikeApp(value: unknown): value is PixiAppHandle
{
    return isObject(value) && 'stage' in value;
}

function looksLikeRenderer(value: unknown): value is PixiRendererHandle
{
    return isObject(value)
        && 'stage' in value === false
        && (
            'lastObjectRendered' in value
            || '_lastObjectRendered' in value
            || 'render' in value
        );
}

function isOurHook(hook: unknown): hook is MarkedHook
{
    return typeof hook === 'function'
        && (hook as MarkedHook).pixiSceneInspectorHook === true;
}

function captureOf(win: PageGlobals): PixiHookCapture
{
    let capture = win.__PIXI_SCENE_INSPECTOR_CAPTURE__;

    if (capture === undefined)
    {
        capture = {};
        win.__PIXI_SCENE_INSPECTOR_CAPTURE__ = capture;
    }

    return capture;
}

function rememberVersion(capture: PixiHookCapture, version: string | undefined)
{
    if (version !== undefined)
    {
        capture.version = version;
    }
}

function captureApp(win: PageGlobals, arg: unknown, version: string | undefined)
{
    if (looksLikeApp(arg) === false)
    {
        return;
    }

    const capture = captureOf(win);

    capture.app = arg;
    rememberVersion(capture, version);

    if (arg.stage !== undefined)
    {
        capture.stage = arg.stage;
    }

    if (arg.renderer !== undefined)
    {
        capture.renderer = arg.renderer;
    }
}

function captureRenderer(win: PageGlobals, arg: unknown, version: string | undefined)
{
    if (looksLikeRenderer(arg) === false)
    {
        if (looksLikeApp(arg))
        {
            captureApp(win, arg, version);
        }

        return;
    }

    const capture = captureOf(win);

    capture.renderer = arg;
    rememberVersion(capture, version);

    const lastRendered = arg.lastObjectRendered ?? arg._lastObjectRendered;

    if (lastRendered !== undefined)
    {
        capture.stage = lastRendered;
    }
}

function wrapHook(
    current: PixiInitHook | undefined,
    capture: (arg: unknown, version: string | undefined) => void,
): MarkedHook
{
    const wrapped: MarkedHook = (arg, version) =>
    {
        capture(arg, version);

        if (typeof current === 'function' && current !== wrapped)
        {
            return current(arg, version);
        }

        return undefined;
    };

    wrapped.pixiSceneInspectorHook = true;

    return wrapped;
}

function ensureHook(
    win: PageGlobals,
    key: '__PIXI_APP_INIT__' | '__PIXI_RENDERER_INIT__',
    capture: (arg: unknown, version: string | undefined) => void,
)
{
    const current = win[key];

    if (isOurHook(current))
    {
        return;
    }

    win[key] = wrapHook(current, capture);
}

function wrapCurrentHooks(win: PageGlobals)
{
    ensureHook(win, '__PIXI_APP_INIT__', (arg, version) =>
    {
        captureApp(win, arg, version);
    });
    ensureHook(win, '__PIXI_RENDERER_INIT__', (arg, version) =>
    {
        captureRenderer(win, arg, version);
    });
}

function captureReady(win: PageGlobals): boolean
{
    const capture = win.__PIXI_SCENE_INSPECTOR_CAPTURE__;

    if (capture === undefined)
    {
        return false;
    }

    return capture.app !== undefined
        || capture.stage !== undefined
        || capture.renderer !== undefined;
}

function existingRootExposed(win: PageGlobals): boolean
{
    return win.__PIXI_STAGE__ !== undefined
        || win.__PIXI_APP__ !== undefined
        || win.__PIXI_RENDERER__ !== undefined
        || win.__PIXI_DEVTOOLS__ !== undefined;
}

function hookState(win: PageGlobals)
{
    let state = win.__PIXI_SCENE_INSPECTOR_HOOK_STATE__;

    if (state === undefined)
    {
        state = {
            until   : Date.now() + HOOK_WRAP_MS,
            looping : false,
        };
        win.__PIXI_SCENE_INSPECTOR_HOOK_STATE__ = state;
    }

    return state;
}

function refreshHookWindow(win: PageGlobals)
{
    const state = hookState(win);
    const nextUntil = Date.now() + HOOK_WRAP_MS;

    if (nextUntil > state.until)
    {
        state.until = nextUntil;
    }
}

function keepWrapping(win: PageGlobals)
{
    const state = hookState(win);

    if (state.looping)
    {
        return;
    }

    state.looping = true;

    const tick = () =>
    {
        wrapCurrentHooks(win);

        if (
            captureReady(win)
            || existingRootExposed(win)
            || Date.now() >= state.until
        )
        {
            state.looping = false;

            return;
        }

        requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
}

export function installPixiInitHooks(win: PageGlobals = pageWin())
{
    refreshHookWindow(win);
    wrapCurrentHooks(win);
    keepWrapping(win);
}

export function readHookCapture(win: PageGlobals = pageWin()): PixiHookCapture | undefined
{
    return win.__PIXI_SCENE_INSPECTOR_CAPTURE__;
}

export function readPixiDevtools(win: PageGlobals = pageWin()): PixiDevtoolsHandle | undefined
{
    return win.__PIXI_DEVTOOLS__;
}

export function readPixiApp(win: PageGlobals = pageWin()): PixiAppHandle | undefined
{
    if (win.__PIXI_APP__ !== undefined)
    {
        return win.__PIXI_APP__;
    }

    const capture = readHookCapture(win);

    if (capture?.app !== undefined)
    {
        return capture.app;
    }

    return readPixiDevtools(win)?.app;
}

export function readHookedRenderer(win: PageGlobals = pageWin()): PixiRendererHandle | undefined
{
    const capture = readHookCapture(win);

    if (capture?.renderer !== undefined)
    {
        return capture.renderer;
    }

    if (capture?.app?.renderer !== undefined)
    {
        return capture.app.renderer;
    }

    const devtools = readPixiDevtools(win);

    if (devtools?.renderer !== undefined)
    {
        return devtools.renderer;
    }

    return devtools?.app?.renderer;
}

export function readPixiRenderer(win: PageGlobals = pageWin()): PixiRendererHandle | undefined
{
    if (win.__PIXI_RENDERER__ !== undefined)
    {
        return win.__PIXI_RENDERER__;
    }

    const appRenderer = win.__PIXI_APP__?.renderer;

    if (appRenderer !== undefined)
    {
        return appRenderer;
    }

    return readHookedRenderer(win);
}

export function readHookedStage(win: PageGlobals = pageWin()): { root: PixiNode; source: string } | null
{
    const capture = readHookCapture(win);

    if (capture?.stage !== undefined)
    {
        return { root: capture.stage, source: '__PIXI_APP_INIT__' };
    }

    if (capture?.app?.stage !== undefined)
    {
        return { root: capture.app.stage, source: '__PIXI_APP_INIT__' };
    }

    const devtools = readPixiDevtools(win);

    if (devtools?.stage !== undefined)
    {
        return { root: devtools.stage, source: '__PIXI_DEVTOOLS__' };
    }

    if (devtools?.app?.stage !== undefined)
    {
        return { root: devtools.app.stage, source: '__PIXI_DEVTOOLS__' };
    }

    return null;
}
