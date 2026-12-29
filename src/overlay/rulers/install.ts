import { rulerGuideGesture } from '../../gesture-active';
import { findPixiCanvas, type MatrixLike, readScreenSize } from '../../page-ops/geometry';
import { subscribeRulerGuides } from '../../ruler-guide-settings';
import { readRulersEnabled } from '../shell/settings';
import { GUIDE_REMOVE_OPACITY, GUIDE_VALUE_LABEL_OFFSET, RULER_SIZE } from './constants';
import { readRulerStageMatrix, screenToStage, stageToScreen } from './coords';
import { applyRulerGuidePaint, createGuideElement, createRulersDom, placeGuideElement } from './dom';
import { drawRuler } from './draw';
import { addGuide, listGuides, removeGuide, updateGuide } from './guides';

import type { PageGlobals } from '../../page-ops/pixi-node';
import type { GuideAxis, SnapGuide } from '../selection-highlight/guide-snap';

export type Rulers = {
    setEnabled: (enabled: boolean) => void;
    snapGuides: () => Array<SnapGuide>;
    destroy: () => void;
};

type CanvasMetrics = {
    shellRect: DOMRect;
    canvasRect: DOMRect;
    screenScaleX: number;
    screenScaleY: number;
    stage: MatrixLike;
};

type GuideDrag = {
    pointerId: number;
    axis: GuideAxis;
    guideId: number | null;
    element: HTMLDivElement;
    value: number;
    inside: boolean;
    clientX: number;
    clientY: number;
};

function findShellCanvas(shell: HTMLElement): HTMLCanvasElement | null
{
    let best: HTMLCanvasElement | null = null;
    let bestArea = 0;

    for (const canvas of Array.from(shell.querySelectorAll('canvas')))
    {
        const rect = canvas.getBoundingClientRect();

        if (!(rect.width > 0) || !(rect.height > 0))
        {
            continue;
        }

        const area = rect.width * rect.height;

        if (area > bestArea)
        {
            best = canvas;
            bestArea = area;
        }
    }

    return best;
}

function readCanvasMetrics(shell: HTMLElement, win: PageGlobals): CanvasMetrics | null
{
    const shellRect = shell.getBoundingClientRect();

    if (!(shellRect.width > 0) || !(shellRect.height > 0))
    {
        return null;
    }

    const canvas = findPixiCanvas(win) ?? findShellCanvas(shell);

    if (canvas !== null)
    {
        const canvasRect = canvas.getBoundingClientRect();

        if (canvasRect.width > 0 && canvasRect.height > 0)
        {
            const screen = readScreenSize(win, canvas);

            if (screen.width > 0 && screen.height > 0)
            {
                return {
                    shellRect,
                    canvasRect,
                    screenScaleX : canvasRect.width / screen.width,
                    screenScaleY : canvasRect.height / screen.height,
                    stage        : readRulerStageMatrix(win),
                };
            }
        }
    }

    return {
        shellRect,
        canvasRect   : shellRect,
        screenScaleX : 1,
        screenScaleY : 1,
        stage        : readRulerStageMatrix(win),
    };
}

function screenValueAt(axis: GuideAxis, clientX: number, clientY: number, metrics: CanvasMetrics): number
{
    return axis === 'vertical'
        ? (clientX - metrics.canvasRect.left) / metrics.screenScaleX
        : (clientY - metrics.canvasRect.top) / metrics.screenScaleY;
}

function guideValueAt(axis: GuideAxis, clientX: number, clientY: number, metrics: CanvasMetrics): number
{
    return Math.round(screenToStage(axis, screenValueAt(axis, clientX, clientY, metrics), metrics.stage));
}

function isInsideVisibleCanvas(clientX: number, clientY: number, metrics: CanvasMetrics): boolean
{
    const { shellRect, canvasRect } = metrics;
    const left = Math.max(shellRect.left, canvasRect.left);
    const top = Math.max(shellRect.top, canvasRect.top);
    const right = Math.min(shellRect.right, canvasRect.right);
    const bottom = Math.min(shellRect.bottom, canvasRect.bottom);

    return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
}

function guidePosition(axis: GuideAxis, value: number, metrics: CanvasMetrics): number
{
    const screen = stageToScreen(axis, value, metrics.stage);

    return axis === 'vertical'
        ? metrics.canvasRect.left - metrics.shellRect.left + (screen * metrics.screenScaleX)
        : metrics.canvasRect.top - metrics.shellRect.top + (screen * metrics.screenScaleY);
}

function rulerOrigin(axis: GuideAxis, metrics: CanvasMetrics): number
{
    return axis === 'vertical'
        ? metrics.canvasRect.left - metrics.shellRect.left + (metrics.stage.tx * metrics.screenScaleX)
        : metrics.canvasRect.top - metrics.shellRect.top + (metrics.stage.ty * metrics.screenScaleY);
}

function rulerScale(axis: GuideAxis, metrics: CanvasMetrics): number
{
    return axis === 'vertical'
        ? metrics.screenScaleX * metrics.stage.a
        : metrics.screenScaleY * metrics.stage.d;
}

function placeValueLabel(valueLabel: HTMLDivElement, drag: GuideDrag, metrics: CanvasMetrics)
{
    const pointerX = drag.clientX - metrics.shellRect.left + RULER_SIZE;
    const pointerY = drag.clientY - metrics.shellRect.top + RULER_SIZE;
    const labelWidth = valueLabel.offsetWidth;
    const labelHeight = valueLabel.offsetHeight;
    const maxX = metrics.shellRect.width + RULER_SIZE;
    const maxY = metrics.shellRect.height + RULER_SIZE;
    let labelX = pointerX + GUIDE_VALUE_LABEL_OFFSET;
    let labelY = pointerY + GUIDE_VALUE_LABEL_OFFSET;

    if (labelX + labelWidth > maxX)
    {
        labelX = pointerX - GUIDE_VALUE_LABEL_OFFSET - labelWidth;
    }

    if (labelY + labelHeight > maxY)
    {
        labelY = pointerY - GUIDE_VALUE_LABEL_OFFSET - labelHeight;
    }

    labelX = Math.min(Math.max(labelX, 0), Math.max(0, maxX - labelWidth));
    labelY = Math.min(Math.max(labelY, 0), Math.max(0, maxY - labelHeight));

    valueLabel.style.transform = `translate(${labelX}px, ${labelY}px)`;
}

export function installRulers(shell: HTMLElement, win: PageGlobals = globalThis as PageGlobals): Rulers
{
    const dom = createRulersDom();
    const { root, guidesLayer, topRuler, leftRuler, valueLabel } = dom;
    const guideElements = new Map<number, HTMLDivElement>();
    const unsubscribeRulerGuides = subscribeRulerGuides(() =>
    {
        applyRulerGuidePaint(dom);
    });

    let enabled = readRulersEnabled();
    let destroyed = false;
    let frame = 0;
    let metrics: CanvasMetrics | null = null;
    let rulerKey = '';
    let drag: GuideDrag | null = null;

    function syncGuideElements()
    {
        const guides = listGuides();
        const ids = new Set(guides.map((guide) => guide.id));

        for (const [id, element] of guideElements)
        {
            if (!ids.has(id))
            {
                element.remove();
                guideElements.delete(id);
            }
        }

        for (const guide of guides)
        {
            if (guideElements.has(guide.id))
            {
                continue;
            }

            const element = createGuideElement(guide.axis);

            element.addEventListener('pointerdown', (event) =>
            {
                beginDrag(guide.axis, guide.id, element, event);
            });

            guidesLayer.appendChild(element);
            guideElements.set(guide.id, element);
        }
    }

    function layoutRulers(next: CanvasMetrics)
    {
        const dpr = window.devicePixelRatio;
        const originX = rulerOrigin('vertical', next);
        const originY = rulerOrigin('horizontal', next);
        const scaleX = rulerScale('vertical', next);
        const scaleY = rulerScale('horizontal', next);
        const key = [
            next.shellRect.width,
            next.shellRect.height,
            originX,
            originY,
            scaleX,
            scaleY,
            dpr,
        ].join('|');

        if (key === rulerKey)
        {
            return;
        }

        rulerKey = key;

        drawRuler(topRuler, 'top', { length: next.shellRect.width, origin: originX, scale: scaleX });
        drawRuler(leftRuler, 'left', { length: next.shellRect.height, origin: originY, scale: scaleY });
    }

    function layoutGuides(next: CanvasMetrics)
    {
        for (const guide of listGuides())
        {
            const element = guideElements.get(guide.id);

            if (element === undefined || (drag !== null && drag.guideId === guide.id))
            {
                continue;
            }

            placeGuideElement(element, guide.axis, guidePosition(guide.axis, guide.value, next));
        }

        if (drag === null)
        {
            valueLabel.style.display = 'none';

            return;
        }

        placeGuideElement(drag.element, drag.axis, guidePosition(drag.axis, drag.value, next));
        drag.element.style.opacity = drag.inside ? '' : GUIDE_REMOVE_OPACITY;

        valueLabel.style.display = 'block';
        valueLabel.textContent = drag.inside
            ? `${drag.axis === 'vertical' ? 'x' : 'y'}: ${drag.value}`
            : 'remove';
        placeValueLabel(valueLabel, drag, next);
    }

    function hide()
    {
        root.style.display = 'none';
        metrics = null;
        rulerKey = '';
    }

    function tick()
    {
        frame = requestAnimationFrame(tick);

        const next = readCanvasMetrics(shell, win);

        metrics = next;

        if (next === null)
        {
            root.style.display = 'none';
            rulerKey = '';

            return;
        }

        root.style.display = 'block';
        root.style.left = `${next.shellRect.left - RULER_SIZE}px`;
        root.style.top = `${next.shellRect.top - RULER_SIZE}px`;
        root.style.width = `${next.shellRect.width + RULER_SIZE}px`;
        root.style.height = `${next.shellRect.height + RULER_SIZE}px`;

        syncGuideElements();
        layoutRulers(next);
        layoutGuides(next);
    }

    function start()
    {
        if (destroyed || !enabled || frame !== 0)
        {
            return;
        }

        frame = requestAnimationFrame(tick);
    }

    function stop()
    {
        if (frame !== 0)
        {
            cancelAnimationFrame(frame);
            frame = 0;
        }

        hide();
    }

    function updateDrag(clientX: number, clientY: number)
    {
        const current = drag;
        const next = metrics ?? readCanvasMetrics(shell, win);

        if (current === null || next === null)
        {
            return;
        }

        current.clientX = clientX;
        current.clientY = clientY;
        current.value = guideValueAt(current.axis, clientX, clientY, next);
        current.inside = isInsideVisibleCanvas(clientX, clientY, next);

        layoutGuides(next);
    }

    function endDrag(commit: boolean)
    {
        const current = drag;

        if (current === null)
        {
            return;
        }

        drag = null;

        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onWindowPointerUp);
        window.removeEventListener('pointercancel', onWindowPointerCancel);
        window.removeEventListener('keydown', onWindowKeyDown, true);
        rulerGuideGesture.end();

        current.element.style.opacity = '';
        valueLabel.style.display = 'none';

        if (current.guideId === null)
        {
            current.element.remove();

            if (commit && current.inside)
            {
                addGuide(current.axis, current.value);
            }
        }
        else if (commit && current.inside)
        {
            updateGuide(current.guideId, current.value);
        }
        else if (commit)
        {
            removeGuide(current.guideId);
        }

        syncGuideElements();

        if (metrics !== null)
        {
            layoutGuides(metrics);
        }
    }

    function onWindowPointerMove(event: PointerEvent)
    {
        if (drag === null || event.pointerId !== drag.pointerId)
        {
            return;
        }

        updateDrag(event.clientX, event.clientY);

        if ((event.buttons & 1) === 0)
        {
            endDrag(true);
        }
    }

    function onWindowPointerUp(event: PointerEvent)
    {
        if (drag === null || event.pointerId !== drag.pointerId)
        {
            return;
        }

        updateDrag(event.clientX, event.clientY);
        endDrag(true);
    }

    function onWindowPointerCancel(event: PointerEvent)
    {
        if (drag === null || event.pointerId !== drag.pointerId)
        {
            return;
        }

        endDrag(false);
    }

    function onWindowKeyDown(event: KeyboardEvent)
    {
        if (drag === null || event.key !== 'Escape')
        {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        endDrag(false);
    }

    function beginDrag(axis: GuideAxis, guideId: number | null, existing: HTMLDivElement | null, event: PointerEvent)
    {
        if (event.button !== 0 || drag !== null || metrics === null)
        {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        let element = existing;

        if (element === null)
        {
            element = createGuideElement(axis);
            guidesLayer.appendChild(element);
        }

        drag = {
            pointerId : event.pointerId,
            axis,
            guideId,
            element,
            value     : guideValueAt(axis, event.clientX, event.clientY, metrics),
            inside    : isInsideVisibleCanvas(event.clientX, event.clientY, metrics),
            clientX   : event.clientX,
            clientY   : event.clientY,
        };

        rulerGuideGesture.begin();

        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', onWindowPointerUp);
        window.addEventListener('pointercancel', onWindowPointerCancel);
        window.addEventListener('keydown', onWindowKeyDown, true);

        layoutGuides(metrics);
    }

    function blockPointer(event: PointerEvent)
    {
        event.preventDefault();
        event.stopPropagation();
    }

    topRuler.addEventListener('pointerdown', (event) =>
    {
        beginDrag('horizontal', null, null, event);
    });

    leftRuler.addEventListener('pointerdown', (event) =>
    {
        beginDrag('vertical', null, null, event);
    });

    dom.corner.addEventListener('pointerdown', blockPointer);

    start();

    return {
        setEnabled: (next) =>
        {
            enabled = next;

            if (next)
            {
                start();
            }
            else
            {
                endDrag(false);
                stop();
            }
        },

        snapGuides: () =>
        {
            if (!enabled)
            {
                return [];
            }

            const stage = readRulerStageMatrix(win);

            return listGuides().map((guide) => ({
                axis  : guide.axis,
                value : stageToScreen(guide.axis, guide.value, stage),
            }));
        },

        destroy: () =>
        {
            destroyed = true;

            unsubscribeRulerGuides();
            endDrag(false);
            stop();
            root.remove();
        },
    };
}
