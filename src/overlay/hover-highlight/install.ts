import { highlightStroke, subscribeHighlightColors } from '../../highlight-colors';
import {
    readHoverHighlightEnabled,
    subscribeHoverHighlight,
} from '../../hover-highlight-settings';
import { isNode3D } from '../../page-ops/node-3d';
import { isNodeAlive } from '../../page-ops/pixi-node';
import { resolveByPath } from '../../page-ops/root';
import { getSelectionIds } from '../../page-ops/selection-ids';
import { clipOverlayToVisible, readVisibleCanvasRect } from '../selection-highlight/canvas-clip';
import { EMPTY_SIZE } from '../selection-highlight/constants';
import {
    findPixiCanvas,
    readLocalBoundsForHighlight,
    readScreenSize,
    readWorldTransform,
} from '../selection-highlight/geometry';
import { localBoundsScreenEdges } from '../selection-highlight/project-edge-3d';
import { readHighlightEnabled } from '../shell/settings';
import { appendInspectorUi, inspectorUiGetById } from '../ui-root';

import type { HoverChannel } from '../../hover-channel';
import type { PageGlobals, PixiNode } from '../../page-ops/pixi-node';

const HOVER_OVERLAY_ID = 'pixi-scene-inspector-hover-highlight';
const HOVER_OVERLAY_Z_INDEX = '2147483639';
const BOUNDS_LINE_COUNT = 12;

type HoverOverlay = {
    root: HTMLDivElement;
    svg: SVGSVGElement;
    rect: SVGRectElement;
    lines: Array<SVGLineElement>;
};

function svgEl<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K]
{
    return document.createElementNS('http://www.w3.org/2000/svg', name);
}

function applyHoverStroke(overlay: HoverOverlay)
{
    const stroke = highlightStroke();

    overlay.rect.setAttribute('stroke', stroke);

    for (const line of overlay.lines)
    {
        line.setAttribute('stroke', stroke);
    }
}

function createHoverOverlay(): HoverOverlay
{
    inspectorUiGetById(HOVER_OVERLAY_ID)?.remove();

    const root = document.createElement('div');

    root.id = HOVER_OVERLAY_ID;

    Object.assign(root.style, {
        position      : 'fixed',
        left          : '0',
        top           : '0',
        width         : '0',
        height        : '0',
        overflow      : 'hidden',
        pointerEvents : 'none',
        zIndex        : HOVER_OVERLAY_Z_INDEX,
        display       : 'none',
    });

    const svg = svgEl('svg');

    Object.assign(svg.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        overflow      : 'visible',
        pointerEvents : 'none',
    });

    const rect = svgEl('rect');

    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', highlightStroke());
    rect.setAttribute('stroke-width', '1');
    rect.setAttribute('vector-effect', 'non-scaling-stroke');
    rect.style.display = 'none';
    rect.style.pointerEvents = 'none';
    svg.appendChild(rect);

    const lines: Array<SVGLineElement> = [];

    for (let i = 0; i < BOUNDS_LINE_COUNT; i++)
    {
        const line = svgEl('line');

        line.setAttribute('stroke', highlightStroke());
        line.setAttribute('stroke-width', '1');
        line.setAttribute('vector-effect', 'non-scaling-stroke');
        line.style.display = 'none';
        line.style.pointerEvents = 'none';
        svg.appendChild(line);
        lines.push(line);
    }

    root.appendChild(svg);
    appendInspectorUi(root);

    return { root, svg, rect, lines };
}

function hideLines(overlay: HoverOverlay)
{
    for (const line of overlay.lines)
    {
        line.style.display = 'none';
    }
}

function hideRect(overlay: HoverOverlay)
{
    overlay.rect.style.display = 'none';
    overlay.rect.removeAttribute('transform');
}

export function installHoverHighlight(
    hover: HoverChannel,
    win: PageGlobals = globalThis as PageGlobals,
): { destroy: () => void }
{
    const overlay = createHoverOverlay();
    let frame = 0;
    let running = false;
    let destroyed = false;
    let enabled = readHoverHighlightEnabled();
    let hoverId: string | null = hover.current();

    const unsubscribeHover = hover.subscribe((pathId) =>
    {
        hoverId = pathId;

        if (pathId === null)
        {
            stop();

            return;
        }

        start();
    });

    const unsubscribeHoverHighlight = subscribeHoverHighlight((next) =>
    {
        enabled = next;

        if (!enabled)
        {
            stop();

            return;
        }

        start();
    });

    const unsubscribeColors = subscribeHighlightColors(() =>
    {
        applyHoverStroke(overlay);
    });

    function hide()
    {
        overlay.root.style.display = 'none';
        hideRect(overlay);
        hideLines(overlay);
    }

    function stop()
    {
        if (!running)
        {
            hide();

            return;
        }

        running = false;
        cancelAnimationFrame(frame);
        frame = 0;
        hide();
    }

    function layoutRoot(rect: DOMRect)
    {
        const visible = readVisibleCanvasRect(rect);

        overlay.root.style.display = 'block';
        overlay.root.style.left = `${rect.left}px`;
        overlay.root.style.top = `${rect.top}px`;
        overlay.root.style.width = `${rect.width}px`;
        overlay.root.style.height = `${rect.height}px`;
        overlay.svg.setAttribute('width', String(rect.width));
        overlay.svg.setAttribute('height', String(rect.height));
        clipOverlayToVisible(overlay.root, rect, visible);
    }

    function paint2D(node: PixiNode, scaleX: number, scaleY: number, canvasRect: DOMRect)
    {
        const matrix = readWorldTransform(node);
        const bounds = readLocalBoundsForHighlight(node);

        if (!matrix || !bounds)
        {
            hide();

            return;
        }

        let minX = bounds.minX;
        let minY = bounds.minY;
        let width = bounds.maxX - bounds.minX;
        let height = bounds.maxY - bounds.minY;

        if (!(width > 0) || !(height > 0))
        {
            const cx = (bounds.minX + bounds.maxX) / 2;
            const cy = (bounds.minY + bounds.maxY) / 2;

            minX = cx - (EMPTY_SIZE / 2);
            minY = cy - (EMPTY_SIZE / 2);
            width = EMPTY_SIZE;
            height = EMPTY_SIZE;
        }

        const a = matrix.a * scaleX;
        const b = matrix.b * scaleY;
        const c = matrix.c * scaleX;
        const d = matrix.d * scaleY;
        const tx = ((matrix.a * minX) + (matrix.c * minY) + matrix.tx) * scaleX;
        const ty = ((matrix.b * minX) + (matrix.d * minY) + matrix.ty) * scaleY;
        const transform = `matrix(${a}, ${b}, ${c}, ${d}, ${tx}, ${ty})`;

        hideLines(overlay);
        layoutRoot(canvasRect);
        overlay.rect.setAttribute('width', String(width));
        overlay.rect.setAttribute('height', String(height));
        overlay.rect.setAttribute('transform', transform);
        overlay.rect.style.display = 'block';
    }

    function paint3D(node: PixiNode, scaleX: number, scaleY: number, canvasRect: DOMRect)
    {
        const view = node._view3d;

        if (!view)
        {
            hide();

            return;
        }

        const edges = localBoundsScreenEdges(node, view, scaleX, scaleY);

        hideRect(overlay);
        layoutRoot(canvasRect);

        for (let i = 0; i < overlay.lines.length; i++)
        {
            const line = overlay.lines[i];
            const edge = edges[i];

            if (!line)
            {
                continue;
            }

            if (!edge)
            {
                line.style.display = 'none';

                continue;
            }

            line.setAttribute('x1', String(edge.x1));
            line.setAttribute('y1', String(edge.y1));
            line.setAttribute('x2', String(edge.x2));
            line.setAttribute('y2', String(edge.y2));
            line.style.display = 'block';
        }
    }

    function tick()
    {
        const id = hoverId;

        if (destroyed || !enabled || id === null)
        {
            running = false;
            frame = 0;
            hide();

            return;
        }

        frame = requestAnimationFrame(tick);

        const node = resolveByPath(id, win);

        if (!isNodeAlive(node))
        {
            hide();

            return;
        }

        if (readHighlightEnabled() && getSelectionIds().includes(id))
        {
            hide();

            return;
        }

        const canvas = findPixiCanvas(win);

        if (!canvas)
        {
            hide();

            return;
        }

        const canvasRect = canvas.getBoundingClientRect();

        if (!(canvasRect.width > 0) || !(canvasRect.height > 0))
        {
            hide();

            return;
        }

        const visible = readVisibleCanvasRect(canvasRect);

        if (!(visible.right > visible.left) || !(visible.bottom > visible.top))
        {
            hide();

            return;
        }

        const screen = readScreenSize(win, canvas);
        const scaleX = canvasRect.width / screen.width;
        const scaleY = canvasRect.height / screen.height;

        if (isNode3D(node))
        {
            paint3D(node, scaleX, scaleY, canvasRect);

            return;
        }

        paint2D(node, scaleX, scaleY, canvasRect);
    }

    function start()
    {
        if (destroyed || !enabled || running || hoverId === null)
        {
            return;
        }

        running = true;
        frame = requestAnimationFrame(tick);
    }

    if (hoverId !== null)
    {
        start();
    }

    return {
        destroy: () =>
        {
            destroyed = true;
            unsubscribeHover();
            unsubscribeHoverHighlight();
            unsubscribeColors();
            stop();
            overlay.root.remove();
        },
    };
}
