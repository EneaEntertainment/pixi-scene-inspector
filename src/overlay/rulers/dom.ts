import { rulerGuideColor } from '../../ruler-guide-settings';
import { appendInspectorUi, inspectorUiGetById } from '../ui-root';
import {
    GUIDE_HIT_SIZE,
    RULER_BACKGROUND,
    RULER_BORDER,
    RULER_SIZE,
    RULERS_ID,
    RULERS_Z_INDEX,
} from './constants';

import type { GuideAxis } from '../selection-highlight/guide-snap';

export type RulersDom = {
    root: HTMLDivElement;
    guidesLayer: HTMLDivElement;
    topRuler: HTMLCanvasElement;
    leftRuler: HTMLCanvasElement;
    corner: HTMLDivElement;
    valueLabel: HTMLDivElement;
};

function createRulerCanvas(cursor: string): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    Object.assign(canvas.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        display       : 'block',
        pointerEvents : 'auto',
        touchAction   : 'none',
        cursor,
    });

    return canvas;
}

export function createRulersDom(): RulersDom
{
    inspectorUiGetById(RULERS_ID)?.remove();

    const root = document.createElement('div');

    root.id = RULERS_ID;

    Object.assign(root.style, {
        position      : 'fixed',
        left          : '0',
        top           : '0',
        width         : '0',
        height        : '0',
        overflow      : 'hidden',
        pointerEvents : 'none',
        zIndex        : RULERS_Z_INDEX,
        display       : 'none',
    });

    const guidesLayer = document.createElement('div');

    Object.assign(guidesLayer.style, {
        position      : 'absolute',
        left          : `${RULER_SIZE}px`,
        top           : `${RULER_SIZE}px`,
        right         : '0',
        bottom        : '0',
        overflow      : 'hidden',
        pointerEvents : 'none',
    });

    const topRuler = createRulerCanvas('row-resize');
    const leftRuler = createRulerCanvas('col-resize');

    topRuler.style.left = `${RULER_SIZE}px`;
    leftRuler.style.top = `${RULER_SIZE}px`;
    const corner = document.createElement('div');

    Object.assign(corner.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        width         : `${RULER_SIZE}px`,
        height        : `${RULER_SIZE}px`,
        boxSizing     : 'border-box',
        background    : RULER_BACKGROUND,
        borderRight   : `1px solid ${RULER_BORDER}`,
        borderBottom  : `1px solid ${RULER_BORDER}`,
        pointerEvents : 'auto',
    });

    const valueLabel = document.createElement('div');

    Object.assign(valueLabel.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        display       : 'none',
        padding       : '1px 4px',
        font          : '10px ui-monospace, SFMono-Regular, Menlo, monospace',
        color         : rulerGuideColor(),
        background    : 'rgba(0, 0, 0, 0.8)',
        whiteSpace    : 'nowrap',
        pointerEvents : 'none',
    });

    root.appendChild(guidesLayer);
    root.appendChild(topRuler);
    root.appendChild(leftRuler);
    root.appendChild(corner);
    root.appendChild(valueLabel);
    appendInspectorUi(root);

    return { root, guidesLayer, topRuler, leftRuler, corner, valueLabel };
}

export function createGuideElement(axis: GuideAxis): HTMLDivElement
{
    const vertical = axis === 'vertical';
    const lineOffset = `${(GUIDE_HIT_SIZE - 1) / 2}px`;
    const hit = document.createElement('div');

    Object.assign(hit.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        width         : vertical ? `${GUIDE_HIT_SIZE}px` : '100%',
        height        : vertical ? '100%' : `${GUIDE_HIT_SIZE}px`,
        pointerEvents : 'auto',
        touchAction   : 'none',
        cursor        : vertical ? 'col-resize' : 'row-resize',
    });

    const line = document.createElement('div');

    Object.assign(line.style, {
        position      : 'absolute',
        left          : vertical ? lineOffset : '0',
        top           : vertical ? '0' : lineOffset,
        width         : vertical ? '1px' : '100%',
        height        : vertical ? '100%' : '1px',
        background    : rulerGuideColor(),
        pointerEvents : 'none',
    });

    hit.appendChild(line);

    return hit;
}

function paintGuideElement(el: HTMLDivElement)
{
    const line = el.firstElementChild;

    if (line instanceof HTMLElement)
    {
        line.style.background = rulerGuideColor();
    }
}

export function applyRulerGuidePaint(dom: RulersDom)
{
    const color = rulerGuideColor();

    dom.valueLabel.style.color = color;

    for (const child of Array.from(dom.guidesLayer.children))
    {
        if (child instanceof HTMLDivElement)
        {
            paintGuideElement(child);
        }
    }
}

export function placeGuideElement(el: HTMLDivElement, axis: GuideAxis, position: number)
{
    const offset = Math.round(position) - ((GUIDE_HIT_SIZE - 1) / 2);

    el.style.transform = axis === 'vertical'
        ? `translateX(${offset}px)`
        : `translateY(${offset}px)`;
}
