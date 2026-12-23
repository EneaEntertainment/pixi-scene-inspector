import { markInspectorRoot } from '../../../edit-history';
import { GIZMO_PLANE_IDS, GIZMO_PLANES } from './planes';

import type { GizmoMode, GizmoPlane, GizmoSpace } from './types';

const GIZMO_OVERLAY_ID = 'pixi-scene-inspector-gizmo-3d';

const AXIS_COLORS = {
    x : '#ef4444',
    y : '#22c55e',
    z : '#3b82f6',
} as const;

export type GizmoDom = {
    root: HTMLDivElement;
    svg: SVGSVGElement;
    modeBar: HTMLDivElement;
    modeButtons: Record<GizmoMode, HTMLButtonElement>;
    spaceButton: HTMLButtonElement;
    boundsLines: Array<SVGLineElement>;
    helperLines: Array<SVGLineElement>;
    helperGroup: SVGGElement;
    axisLines: Record<'x' | 'y' | 'z', SVGLineElement>;
    axisHits: Record<'x' | 'y' | 'z', SVGLineElement>;
    axisArrows: Record<'x' | 'y' | 'z', SVGPolygonElement>;
    axisTips: Record<'x' | 'y' | 'z', SVGCircleElement>;
    planeHandles: Record<GizmoPlane, SVGPolygonElement>;
    rotateRings: Record<'x' | 'y' | 'z', SVGPolylineElement>;
    rotateHits: Record<'x' | 'y' | 'z', SVGPolylineElement>;
    uniformHit: SVGCircleElement;
    center: SVGCircleElement;
};

const HELPER_LINE_STYLE: Record<string, string> = {
    stroke        : '#38bdf8',
    strokeWidth   : '1.25',
    fill          : 'none',
    pointerEvents : 'none',
    display       : 'none',
};

function createHelperLine(): SVGLineElement
{
    const line = svgEl('line');

    Object.assign(line.style, HELPER_LINE_STYLE);
    line.setAttribute('stroke-dasharray', '5 4');

    return line;
}

export function ensureHelperLines(dom: GizmoDom, count: number): Array<SVGLineElement>
{
    while (dom.helperLines.length < count)
    {
        const line = createHelperLine();

        dom.helperLines.push(line);
        dom.helperGroup.appendChild(line);
    }

    return dom.helperLines;
}

function svgEl<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K]
{
    return document.createElementNS('http://www.w3.org/2000/svg', name);
}

function styleModeButton(button: HTMLButtonElement, active: boolean)
{
    Object.assign(button.style, {
        border        : active ? '1px solid #e2e8f0' : '1px solid #475569',
        background    : active ? '#334155' : '#1e293b',
        color         : active ? '#f8fafc' : '#94a3b8',
        font          : '11px ui-monospace, SFMono-Regular, Menlo, monospace',
        padding       : '2px 6px',
        borderRadius  : '4px',
        cursor        : 'pointer',
        pointerEvents : 'auto',
    });
}

export function createGizmoDom(): GizmoDom
{
    document.getElementById(GIZMO_OVERLAY_ID)?.remove();

    const root = document.createElement('div');

    root.id = GIZMO_OVERLAY_ID;
    markInspectorRoot(root);

    Object.assign(root.style, {
        position      : 'fixed',
        left          : '0',
        top           : '0',
        width         : '0',
        height        : '0',
        overflow      : 'visible',
        pointerEvents : 'none',
        zIndex        : '2147483641',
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

    const boundsLines: Array<SVGLineElement> = [];

    for (let i = 0; i < 12; i++)
    {
        const line = svgEl('line');

        Object.assign(line.style, {
            stroke        : '#38bdf8',
            strokeWidth   : '1.5',
            fill          : 'none',
            pointerEvents : 'none',
            display       : 'none',
        });
        line.setAttribute('stroke-dasharray', '4 3');
        boundsLines.push(line);
        svg.appendChild(line);
    }

    const helperGroup = svgEl('g');
    const helperLines: Array<SVGLineElement> = [];

    svg.appendChild(helperGroup);

    const axisLines = {
        x : svgEl('line'),
        y : svgEl('line'),
        z : svgEl('line'),
    };
    const axisHits = {
        x : svgEl('line'),
        y : svgEl('line'),
        z : svgEl('line'),
    };
    const axisArrows = {
        x : svgEl('polygon'),
        y : svgEl('polygon'),
        z : svgEl('polygon'),
    };
    const axisTips = {
        x : svgEl('circle'),
        y : svgEl('circle'),
        z : svgEl('circle'),
    };
    const rotateRings = {
        x : svgEl('polyline'),
        y : svgEl('polyline'),
        z : svgEl('polyline'),
    };
    const rotateHits = {
        x : svgEl('polyline'),
        y : svgEl('polyline'),
        z : svgEl('polyline'),
    };
    const planeHandles = {
        xy : svgEl('polygon'),
        xz : svgEl('polygon'),
        yz : svgEl('polygon'),
    };

    (['x', 'y', 'z'] as const).forEach((axis) =>
    {
        const color = AXIS_COLORS[axis];

        Object.assign(axisLines[axis].style, { stroke: color, strokeWidth: '2', fill: 'none' });
        Object.assign(axisHits[axis].style, {
            stroke        : 'transparent',
            strokeWidth   : '12',
            fill          : 'none',
            pointerEvents : 'stroke',
            cursor        : 'grab',
        });
        axisArrows[axis].setAttribute('fill', color);
        Object.assign(axisArrows[axis].style, { pointerEvents: 'auto', cursor: 'grab' });
        axisTips[axis].setAttribute('r', '5');
        axisTips[axis].setAttribute('fill', color);
        Object.assign(axisTips[axis].style, { pointerEvents: 'auto', cursor: 'grab' });

        Object.assign(rotateRings[axis].style, {
            stroke      : color,
            strokeWidth : '2',
            fill        : 'none',
        });
        rotateRings[axis].setAttribute('fill', 'none');
        Object.assign(rotateHits[axis].style, {
            stroke        : 'transparent',
            strokeWidth   : '12',
            fill          : 'none',
            pointerEvents : 'stroke',
            cursor        : 'grab',
        });

        svg.appendChild(axisHits[axis]);
        svg.appendChild(rotateHits[axis]);
        svg.appendChild(axisLines[axis]);
        svg.appendChild(rotateRings[axis]);
        svg.appendChild(axisArrows[axis]);
        svg.appendChild(axisTips[axis]);
    });

    GIZMO_PLANE_IDS.forEach((plane) =>
    {
        const color = AXIS_COLORS[GIZMO_PLANES[plane].normal];
        const handle = planeHandles[plane];

        handle.setAttribute('fill', color);
        handle.setAttribute('fill-opacity', '0.35');
        handle.setAttribute('stroke', color);
        handle.setAttribute('stroke-width', '1');
        handle.setAttribute('stroke-opacity', '0.85');

        Object.assign(handle.style, {
            pointerEvents : 'auto',
            cursor        : 'move',
            display       : 'none',
        });

        svg.appendChild(handle);
    });

    const uniformHit = svgEl('circle');

    uniformHit.setAttribute('r', '7');
    uniformHit.setAttribute('fill', '#f8fafc');
    Object.assign(uniformHit.style, { pointerEvents: 'auto', cursor: 'nwse-resize' });

    const center = svgEl('circle');

    center.setAttribute('r', '3');
    center.setAttribute('fill', '#f8fafc');
    Object.assign(center.style, { pointerEvents: 'none' });

    svg.appendChild(uniformHit);
    svg.appendChild(center);

    const modeBar = document.createElement('div');

    markInspectorRoot(modeBar);

    Object.assign(modeBar.style, {
        position      : 'absolute',
        display       : 'none',
        gap           : '4px',
        pointerEvents : 'none',
        right         : '8px',
        top           : '8px',
        left          : 'auto',
        zIndex        : '10',
    });

    const modeButtons = {
        move   : document.createElement('button'),
        rotate : document.createElement('button'),
        scale  : document.createElement('button'),
    };

    modeButtons.move.textContent = 'W move';
    modeButtons.rotate.textContent = 'E rotate';
    modeButtons.scale.textContent = 'R scale';

    (Object.keys(modeButtons) as Array<GizmoMode>).forEach((mode) =>
    {
        const button = modeButtons[mode];

        button.type = 'button';
        styleModeButton(button, mode === 'move');
        modeBar.appendChild(button);
    });

    const spaceButton = document.createElement('button');

    spaceButton.type = 'button';

    setSpaceButtonLabel(spaceButton, 'local');
    styleModeButton(spaceButton, false);
    modeBar.appendChild(spaceButton);

    root.appendChild(svg);
    document.body.appendChild(root);

    return {
        root,
        svg,
        modeBar,
        modeButtons,
        spaceButton,
        boundsLines,
        helperLines,
        helperGroup,
        axisLines,
        axisHits,
        axisArrows,
        axisTips,
        planeHandles,
        rotateRings,
        rotateHits,
        uniformHit,
        center,
    };
}

export function setModeButtonsActive(dom: GizmoDom, mode: GizmoMode)
{
    (Object.keys(dom.modeButtons) as Array<GizmoMode>).forEach((key) =>
    {
        styleModeButton(dom.modeButtons[key], key === mode);
    });
}

function setSpaceButtonLabel(button: HTMLButtonElement, space: GizmoSpace)
{
    button.textContent = space === 'world' ? 'X world' : 'X local';
}

export function setSpaceButtonActive(dom: GizmoDom, space: GizmoSpace)
{
    setSpaceButtonLabel(dom.spaceButton, space);
    styleModeButton(dom.spaceButton, space === 'world');
}

export function setGizmoVisible(dom: GizmoDom, visible: boolean)
{
    dom.root.style.display = visible ? 'block' : 'none';
    dom.modeBar.style.display = visible ? 'flex' : 'none';
}
