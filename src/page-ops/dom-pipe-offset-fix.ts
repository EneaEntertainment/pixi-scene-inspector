/*
 * Workaround for a Pixi v8 DOMContainer positioning bug (pixi.js 8.24.0, CanvasObserver.updateTranslation).
 *
 * Pixi appends its DOM layer (`position:absolute; top:0; left:0`) to the canvas parent and translates it by
 * `canvas.getBoundingClientRect().left/top`, i.e. by viewport coordinates. That is only correct when the layer's
 * containing block starts at the viewport origin. The inspector shell is `position:fixed` + `transform` and is inset
 * by RULER_SIZE when rulers are on, so the offset is applied twice and DOMContainer elements drift right/down.
 * Pixi also re-translates only when the canvas scale changes, so a pure canvas move is never picked up.
 *
 * The fix measures the layer's real containing-block origin and subtracts it, and re-applies the translation
 * whenever the canvas rect changes.
 *
 * Once Pixi computes the translation relative to the layer's containing block, delete this file and the
 * `installDomPipeOffsetFix` call in src/overlay/shell/dock.ts (plus `renderPipes` in PixiRendererHandle if unused).
 */

import { readPixiRenderer } from './pixi-hooks';

import type { PageGlobals } from './pixi-node';

type PixiCanvasObserver = {
    updateTranslation: () => void;
    _canvas?: HTMLCanvasElement | null;
    _domElement?: HTMLElement | null;
    _renderer?: { resolution?: number } | null;
    _lastTransform?: string;
};

export type DomPipeOffsetFix = {
    destroy: () => void;
};

function isCanvasObserver(value: unknown): value is PixiCanvasObserver
{
    return typeof value === 'object'
        && value !== null
        && 'updateTranslation' in value
        && typeof value.updateTranslation === 'function';
}

function readCanvasObserver(win: PageGlobals): PixiCanvasObserver | null
{
    const renderer = readPixiRenderer(win);
    const domPipe = renderer?.renderPipes?.dom;

    if (typeof domPipe !== 'object' || domPipe === null || !('_canvasObserver' in domPipe))
    {
        return null;
    }

    return isCanvasObserver(domPipe._canvasObserver) ? domPipe._canvasObserver : null;
}

function applyCorrectedTranslation(observer: PixiCanvasObserver)
{
    const canvas = observer._canvas;
    const layer = observer._domElement;
    const resolution = observer._renderer?.resolution;

    if (
        canvas === undefined
        || canvas === null
        || layer === undefined
        || layer === null
        || resolution === undefined
        || canvas.width === 0
        || canvas.height === 0
    )
    {
        return;
    }

    const rect = canvas.getBoundingClientRect();

    layer.style.transform = 'none';

    const origin = layer.getBoundingClientRect();
    const sx = (rect.width / canvas.width) * resolution;
    const sy = (rect.height / canvas.height) * resolution;
    const transform = `translate(${rect.left - origin.left}px, ${rect.top - origin.top}px) scale(${sx}, ${sy})`;

    layer.style.transform = transform;
    observer._lastTransform = transform;
}

export function installDomPipeOffsetFix(win: PageGlobals = globalThis as PageGlobals): DomPipeOffsetFix
{
    let frame = 0;
    let patched: PixiCanvasObserver | null = null;
    let original: (() => void) | null = null;
    let corrected: (() => void) | null = null;
    let canvasKey = '';

    function restore()
    {
        if (patched === null || original === null)
        {
            return;
        }

        if (patched.updateTranslation === corrected)
        {
            patched.updateTranslation = original;
            patched._lastTransform = '';
            original();
        }

        patched = null;
        original = null;
        corrected = null;
    }

    function patch(observer: PixiCanvasObserver)
    {
        restore();

        const replacement = () => applyCorrectedTranslation(observer);

        patched = observer;
        original = observer.updateTranslation;
        corrected = replacement;
        observer.updateTranslation = replacement;
        canvasKey = '';
    }

    function tick()
    {
        frame = requestAnimationFrame(tick);

        const observer = readCanvasObserver(win);

        if (observer === null)
        {
            return;
        }

        if (observer !== patched)
        {
            patch(observer);
        }

        const canvas = observer._canvas;

        if (canvas === undefined || canvas === null)
        {
            return;
        }

        const rect = canvas.getBoundingClientRect();
        const key = [rect.left, rect.top, rect.width, rect.height, canvas.width, canvas.height].join('|');

        if (key === canvasKey)
        {
            return;
        }

        canvasKey = key;
        applyCorrectedTranslation(observer);
    }

    frame = requestAnimationFrame(tick);

    return {
        destroy: () =>
        {
            cancelAnimationFrame(frame);
            frame = 0;
            restore();
        },
    };
}
