import { findPixiCanvas, finiteNumber } from './geometry';
import { renderScene } from './paused-render';
import { readPixiRenderer } from './pixi-hooks';

import type {
    PageGlobals,
    PixiRendererHandle,
    PixiRendererViewHandle,
} from './pixi-node';

export type RendererInfoEdit = 'color' | 'boolean' | 'number';

export type RendererInfoRow = {
    key: string;
    value: string;
    edit?: RendererInfoEdit;
};

function nonEmptyString(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
}

function boolText(value: unknown): string | undefined
{
    if (typeof value === 'boolean')
    {
        return value ? 'true' : 'false';
    }

    return undefined;
}

function numberText(value: unknown): string | undefined
{
    const number = finiteNumber(value);

    if (number === undefined)
    {
        return undefined;
    }

    return String(number);
}

function isHtmlCanvas(value: unknown): value is HTMLCanvasElement
{
    return value instanceof HTMLCanvasElement;
}

function rendererView(renderer: PixiRendererHandle): PixiRendererViewHandle | undefined
{
    const view = renderer.view;

    if (view === undefined || isHtmlCanvas(view))
    {
        return undefined;
    }

    return view;
}

function rendererType(renderer: PixiRendererHandle): string | undefined
{
    if (renderer.type === 4)
    {
        return 'canvas';
    }

    const webGLVersion = finiteNumber(renderer.gl?.webGLVersion)
        ?? finiteNumber(renderer.context?.webGLVersion);

    if (webGLVersion === 2)
    {
        return 'webgl2';
    }

    if (webGLVersion === 1 || renderer.gl !== undefined)
    {
        return 'webgl';
    }

    if (renderer.type === 1)
    {
        return 'webgl';
    }

    if (renderer.type === 2)
    {
        if (renderer.uid !== undefined)
        {
            return 'webgpu';
        }

        if (renderer.CONTEXT_UID !== undefined)
        {
            return 'canvas';
        }

        return 'webgpu';
    }

    return undefined;
}

function autoDensityValue(
    renderer: PixiRendererHandle,
    canvas: HTMLCanvasElement | null,
): string | undefined
{
    const view = rendererView(renderer);
    const fromSource = boolText(view?.texture?.source?.autoDensity);

    if (fromSource !== undefined)
    {
        return fromSource;
    }

    const fromView = boolText(view?.autoDensity);

    if (fromView !== undefined)
    {
        return fromView;
    }

    if (canvas === null)
    {
        return undefined;
    }

    const cssWidth = canvas.clientWidth;
    const backingWidth = canvas.width;
    const resolution = finiteNumber(renderer.resolution) ?? 1;

    if (cssWidth > 0 && backingWidth > 0)
    {
        return boolText(Math.abs(backingWidth - (cssWidth * resolution)) < 1.5);
    }

    return undefined;
}

function antialiasValue(renderer: PixiRendererHandle): string | undefined
{
    const fromView = boolText(rendererView(renderer)?.antialias);

    if (fromView !== undefined)
    {
        return fromView;
    }

    return boolText(renderer.options?.antialias);
}

function hexFromNumber(value: number): string
{
    const hex = (value >>> 0).toString(16).padStart(6, '0');

    return `#${hex.slice(-6)}`;
}

function backgroundValue(renderer: PixiRendererHandle): string | undefined
{
    const color = renderer.background?.color;

    if (typeof color === 'string')
    {
        return nonEmptyString(color);
    }

    if (typeof color === 'number' && Number.isFinite(color))
    {
        return hexFromNumber(color);
    }

    if (color !== undefined && typeof color === 'object' && typeof color.toHex === 'function')
    {
        return nonEmptyString(color.toHex());
    }

    return undefined;
}

function pushRow(
    rows: Array<RendererInfoRow>,
    key: string,
    value: string | undefined,
    edit?: RendererInfoEdit,
)
{
    if (value === undefined)
    {
        return;
    }

    const row: RendererInfoRow = { key, value };

    if (edit !== undefined)
    {
        row.edit = edit;
    }

    rows.push(row);
}

function writableAutoDensity(renderer: PixiRendererHandle): boolean
{
    const view = rendererView(renderer);

    if (view === undefined)
    {
        return false;
    }

    if (typeof view.autoDensity === 'boolean')
    {
        return true;
    }

    return typeof view.texture?.source?.autoDensity === 'boolean';
}

function pushGcRows(rows: Array<RendererInfoRow>, renderer: PixiRendererHandle)
{
    if (renderer.gc !== undefined)
    {
        pushRow(
            rows,
            'gc.enabled',
            boolText(renderer.gc.enabled),
            typeof renderer.gc.enabled === 'boolean' ? 'boolean' : undefined,
        );
        pushRow(
            rows,
            'gc.maxUnusedTime',
            numberText(renderer.gc.maxUnusedTime),
            finiteNumber(renderer.gc.maxUnusedTime) === undefined ? undefined : 'number',
        );
        pushRow(rows, 'gc.frequency', numberText(renderer.gc._frequency));

        return;
    }

    pushRow(
        rows,
        'textureGC.active',
        boolText(renderer.textureGC?.active),
        typeof renderer.textureGC?.active === 'boolean' ? 'boolean' : undefined,
    );
    pushRow(
        rows,
        'textureGC.maxIdle',
        numberText(renderer.textureGC?.maxIdle),
        finiteNumber(renderer.textureGC?.maxIdle) === undefined ? undefined : 'number',
    );
    pushRow(
        rows,
        'textureGC.checkCountMax',
        numberText(renderer.textureGC?.checkCountMax),
        finiteNumber(renderer.textureGC?.checkCountMax) === undefined ? undefined : 'number',
    );
    pushRow(
        rows,
        'renderableGC.enabled',
        boolText(renderer.renderableGC?.enabled),
        typeof renderer.renderableGC?.enabled === 'boolean' ? 'boolean' : undefined,
    );
    pushRow(
        rows,
        'renderableGC.maxUnusedTime',
        numberText(renderer.renderableGC?.maxUnusedTime),
        finiteNumber(renderer.renderableGC?.maxUnusedTime) === undefined ? undefined : 'number',
    );
    pushRow(rows, 'renderableGC.frequency', numberText(renderer.renderableGC?._frequency));
}

export function readRendererInfo(win: PageGlobals = globalThis as PageGlobals): Array<RendererInfoRow>
{
    const renderer = readPixiRenderer(win);
    const rows: Array<RendererInfoRow> = [];

    if (renderer === undefined)
    {
        return rows;
    }

    const canvas = findPixiCanvas(win);

    pushRow(rows, 'type', rendererType(renderer));

    if (canvas !== null)
    {
        pushRow(rows, 'width', numberText(canvas.width));
        pushRow(rows, 'height', numberText(canvas.height));
        pushRow(rows, 'clientWidth', numberText(canvas.clientWidth));
        pushRow(rows, 'clientHeight', numberText(canvas.clientHeight));
    }

    pushRow(rows, 'devicePixelRatio', numberText(win.devicePixelRatio));
    pushRow(
        rows,
        'resolution',
        numberText(renderer.resolution),
        finiteNumber(renderer.resolution) === undefined ? undefined : 'number',
    );
    pushRow(
        rows,
        'autoDensity',
        autoDensityValue(renderer, canvas),
        writableAutoDensity(renderer) ? 'boolean' : undefined,
    );
    pushRow(rows, 'antialias', antialiasValue(renderer));
    pushRow(
        rows,
        'background',
        backgroundValue(renderer),
        renderer.background === undefined ? undefined : 'color',
    );
    pushRow(
        rows,
        'backgroundAlpha',
        numberText(renderer.background?.alpha),
        finiteNumber(renderer.background?.alpha) === undefined ? undefined : 'number',
    );
    pushRow(rows, 'roundPixels', boolText(renderer.roundPixels));
    pushRow(
        rows,
        'clearBeforeRender',
        boolText(renderer.background?.clearBeforeRender),
        typeof renderer.background?.clearBeforeRender === 'boolean' ? 'boolean' : undefined,
    );

    const attributes = renderer.gl?.getContextAttributes?.();

    if (attributes !== undefined && attributes !== null)
    {
        pushRow(rows, 'powerPreference', nonEmptyString(attributes.powerPreference));
        pushRow(rows, 'premultipliedAlpha', boolText(attributes.premultipliedAlpha));
        pushRow(rows, 'preserveDrawingBuffer', boolText(attributes.preserveDrawingBuffer));
        pushRow(rows, 'failIfMajorPerformanceCaveat', boolText(attributes.failIfMajorPerformanceCaveat));
    }

    pushGcRows(rows, renderer);

    return rows;
}

function applyBoolean(renderer: PixiRendererHandle, key: string, value: boolean): boolean
{
    if (key === 'autoDensity')
    {
        const view = rendererView(renderer);

        if (view === undefined)
        {
            return false;
        }

        view.autoDensity = value;

        return true;
    }

    if (key === 'clearBeforeRender')
    {
        if (renderer.background === undefined)
        {
            return false;
        }

        renderer.background.clearBeforeRender = value;

        return true;
    }

    if (key === 'gc.enabled')
    {
        if (renderer.gc === undefined)
        {
            return false;
        }

        renderer.gc.enabled = value;

        return true;
    }

    if (key === 'textureGC.active')
    {
        if (renderer.textureGC === undefined)
        {
            return false;
        }

        renderer.textureGC.active = value;

        return true;
    }

    if (key === 'renderableGC.enabled')
    {
        if (renderer.renderableGC === undefined)
        {
            return false;
        }

        renderer.renderableGC.enabled = value;

        return true;
    }

    return false;
}

function applyNumber(renderer: PixiRendererHandle, key: string, value: number): boolean
{
    if (!Number.isFinite(value))
    {
        return false;
    }

    if (key === 'resolution')
    {
        if (value <= 0)
        {
            return false;
        }

        renderer.resolution = value;

        return true;
    }

    if (key === 'backgroundAlpha')
    {
        if (renderer.background === undefined)
        {
            return false;
        }

        renderer.background.alpha = Math.min(1, Math.max(0, value));

        return true;
    }

    if (key === 'gc.maxUnusedTime')
    {
        if (renderer.gc === undefined || value < 0)
        {
            return false;
        }

        renderer.gc.maxUnusedTime = value;

        return true;
    }

    if (key === 'textureGC.maxIdle')
    {
        if (renderer.textureGC === undefined || value < 0)
        {
            return false;
        }

        renderer.textureGC.maxIdle = value;

        return true;
    }

    if (key === 'textureGC.checkCountMax')
    {
        if (renderer.textureGC === undefined || value < 0)
        {
            return false;
        }

        renderer.textureGC.checkCountMax = value;

        return true;
    }

    if (key === 'renderableGC.maxUnusedTime')
    {
        if (renderer.renderableGC === undefined || value < 0)
        {
            return false;
        }

        renderer.renderableGC.maxUnusedTime = value;

        return true;
    }

    return false;
}

function applyColor(renderer: PixiRendererHandle, key: string, value: string): boolean
{
    if (key !== 'background' || renderer.background === undefined)
    {
        return false;
    }

    renderer.background.color = value;

    return true;
}

export function applyRendererInfo(
    key: string,
    value: string | boolean | number,
    win: PageGlobals = globalThis as PageGlobals,
): boolean
{
    const renderer = readPixiRenderer(win);

    if (renderer === undefined)
    {
        return false;
    }

    let applied = false;

    if (typeof value === 'boolean')
    {
        applied = applyBoolean(renderer, key, value);
    }
    else if (typeof value === 'number')
    {
        applied = applyNumber(renderer, key, value);
    }
    else
    {
        applied = applyColor(renderer, key, value);
    }

    if (!applied)
    {
        return false;
    }

    if (
        key === 'background'
        || key === 'backgroundAlpha'
        || key === 'clearBeforeRender'
        || key === 'resolution'
        || key === 'autoDensity'
    )
    {
        renderScene(win);
    }

    return true;
}
