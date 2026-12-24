import { recordEdit } from '../../edit-history';
import { highlightTransformGesture } from '../../gesture-active';
import { highlightFill, highlightFillDrag, highlightStroke, highlightStrokeDrag } from '../../highlight-colors';
import { isNode3D } from '../../page-ops/node-3d';
import { guideSnapModifierKey, isGuideSnapModifier } from '../../platform';
import { nodeSnapshotsTarget } from '../edit-targets';
import { snapToStep } from '../fields/number-drag';
import { writeTransformNumber } from '../properties/transform-apply';
import { ANGLE_STEP, GUIDE_SNAP_PX, POSITION_STEP, SCALE_STEP } from './constants';
import { hasAnchor, readLocalBoundsForHighlight, readPivot, readWorldTransform, worldCorners } from './geometry';
import {
    type GlobalBounds,
    guideValues,
    nearestGuideOffset,
    type ScaleSnapAxis,
    type SnapGuide,
    snapScaleRatio,
} from './guide-snap';
import { localToScreen, normalize2, project, worldDeltaToParentLocal } from './math';
import { scaleDistForRatio, scaleRatioAlongAxis } from './scale-ratio';
import { restoreNodeSnapshots, snapshotNodesKeys } from './transform-snapshot';

import type { PixiNode } from '../../page-ops/pixi-node';
import type { NumberPropertyKey } from '../properties/node';
import type { BoxPaint, DragMode, NodeSnapshot, OverlayRoot } from './types';

export type HighlightDragHost = {
    overlay: OverlayRoot;
    getPaint: () => BoxPaint | null;
    resolveNodes: () => Array<PixiNode>;
    setGuidesDragging: (dragging: boolean) => void;
    getGuides: () => Array<SnapGuide>;
};

type NodeSnapRect = {
    originX: number;
    originY: number;
    bounds: GlobalBounds;
    anchorX: number | undefined;
    anchorY: number | undefined;
};

function readNodeSnapRect(node: PixiNode): NodeSnapRect | null
{
    const matrix = readWorldTransform(node);
    const local = readLocalBoundsForHighlight(node);

    if (!matrix || !local)
    {
        return null;
    }

    const corners = worldCorners(local, matrix);
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    const pivot = readPivot(node) ?? { x: 0, y: 0 };
    const anchored = hasAnchor(node);

    return {
        originX : (matrix.a * pivot.x) + (matrix.c * pivot.y) + matrix.tx,
        originY : (matrix.b * pivot.x) + (matrix.d * pivot.y) + matrix.ty,
        bounds  : {
            minX : Math.min(...xs),
            minY : Math.min(...ys),
            maxX : Math.max(...xs),
            maxY : Math.max(...ys),
        },
        anchorX : anchored ? matrix.tx : undefined,
        anchorY : anchored ? matrix.ty : undefined,
    };
}

function unionSnapBounds(rects: Array<NodeSnapRect>): GlobalBounds | null
{
    if (rects.length === 0)
    {
        return null;
    }

    return {
        minX : Math.min(...rects.map((rect) => rect.bounds.minX)),
        minY : Math.min(...rects.map((rect) => rect.bounds.minY)),
        maxX : Math.max(...rects.map((rect) => rect.bounds.maxX)),
        maxY : Math.max(...rects.map((rect) => rect.bounds.maxY)),
    };
}

export type HighlightDragController = {
    cancel: () => void;
};

function keysForDragMode(mode: DragMode): Array<NumberPropertyKey>
{
    if (mode === 'move')
    {
        return ['position.x', 'position.y'];
    }

    if (mode === 'rotate')
    {
        return ['angle'];
    }

    if (mode === 'scaleX')
    {
        return ['scale.x'];
    }

    if (mode === 'scaleY')
    {
        return ['scale.y'];
    }

    return ['scale.x', 'scale.y'];
}

function scaleTipLocal(mode: 'scaleX' | 'scaleY' | 'scaleUniform', width: number, height: number): { x: number; y: number }
{
    if (mode === 'scaleX')
    {
        return { x: width, y: height / 2 };
    }

    if (mode === 'scaleY')
    {
        return { x: width / 2, y: height };
    }

    return { x: width, y: height };
}

export function attachHighlightTransformDrag(host: HighlightDragHost): HighlightDragController
{
    const { overlay, getPaint, resolveNodes, setGuidesDragging, getGuides } = host;
    const {
        root,
        box,
        outline,
        rotateHandle,
        scaleXHandle,
        scaleYHandle,
        uniformHandle,
    } = overlay;

    let dragMode: DragMode | null = null;
    let dragPointerId = -1;
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragLastClientX = 0;
    let dragLastClientY = 0;
    let dragStartAngle = 0;
    let dragStartDist = 0;
    let dragSnapshots: Array<NodeSnapshot> = [];
    let dragPaint: BoxPaint | null = null;
    let dragScaleGuide: {
        origin: { x: number; y: number };
        axis: { x: number; y: number };
    } | null = null;
    let dragShift = false;
    let dragAlt = false;
    let dragGuideSnap = false;
    let dragSnapRects: Array<NodeSnapRect> = [];

    function endDrag()
    {
        if (dragPointerId < 0 && !dragMode)
        {
            return;
        }

        const wasActive = dragMode !== null || dragPointerId >= 0;

        dragMode = null;
        dragPointerId = -1;
        dragSnapshots = [];
        dragPaint = null;
        dragScaleGuide = null;
        dragShift = false;
        dragAlt = false;
        dragGuideSnap = false;
        dragSnapRects = [];

        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onWindowPointerUp);
        window.removeEventListener('pointercancel', onWindowPointerUp);
        window.removeEventListener('keydown', onWindowKeyDown, true);
        window.removeEventListener('keyup', onWindowKeyUp, true);

        if (wasActive)
        {
            box.style.background = highlightFill();

            outline.setAttribute('stroke', highlightStroke());
            setGuidesDragging(false);

            highlightTransformGesture.end();
        }
    }

    function cancelDrag()
    {
        if (!dragMode)
        {
            return;
        }

        restoreNodeSnapshots(dragSnapshots);
        endDrag();
    }

    function finishDrag()
    {
        if (dragMode !== null && dragSnapshots.length > 0)
        {
            recordEdit(
                nodeSnapshotsTarget(dragSnapshots.map((entry) => entry.node), keysForDragMode(dragMode)),
                dragSnapshots,
            );
        }

        endDrag();
    }

    function guideSnapMove(base: BoxPaint, dx: number, dy: number, lockedX: boolean, lockedY: boolean)
    {
        const bounds = unionSnapBounds(dragSnapRects);
        const result = { dx, dy, snappedX: false, snappedY: false };

        if (!bounds)
        {
            return result;
        }

        const guides = getGuides();
        const xEdges = [bounds.minX + dx, bounds.maxX + dx];
        const yEdges = [bounds.minY + dy, bounds.maxY + dy];

        for (const rect of dragSnapRects)
        {
            if (rect.anchorX !== undefined)
            {
                xEdges.push(rect.anchorX + dx);
            }

            if (rect.anchorY !== undefined)
            {
                yEdges.push(rect.anchorY + dy);
            }
        }

        if (!lockedX)
        {
            const offset = nearestGuideOffset(
                xEdges,
                guideValues(guides, 'vertical'),
                GUIDE_SNAP_PX / base.canvasScaleX,
            );

            if (offset !== undefined)
            {
                result.dx += offset;
                result.snappedX = true;
            }
        }

        if (!lockedY)
        {
            const offset = nearestGuideOffset(
                yEdges,
                guideValues(guides, 'horizontal'),
                GUIDE_SNAP_PX / base.canvasScaleY,
            );

            if (offset !== undefined)
            {
                result.dy += offset;
                result.snappedY = true;
            }
        }

        return result;
    }

    function applyMove(clientX: number, clientY: number, snap: boolean, lockAxis: boolean, guideSnap: boolean)
    {
        const base = dragPaint;

        if (!base)
        {
            return;
        }

        let dx = (clientX - dragStartClientX) / base.canvasScaleX;
        let dy = (clientY - dragStartClientY) / base.canvasScaleY;
        let lockedX = false;
        let lockedY = false;

        if (lockAxis)
        {
            if (Math.abs(dx) >= Math.abs(dy))
            {
                dy = 0;
                lockedY = true;
            }
            else
            {
                dx = 0;
                lockedX = true;
            }
        }

        let snappedX = false;
        let snappedY = false;

        if (guideSnap)
        {
            const snapped = guideSnapMove(base, dx, dy, lockedX, lockedY);

            dx = snapped.dx;
            dy = snapped.dy;
            snappedX = snapped.snappedX;
            snappedY = snapped.snappedY;
        }

        for (const entry of dragSnapshots)
        {
            const local = worldDeltaToParentLocal(entry.node, dx, dy);
            const sx = entry.values.get('position.x');
            const sy = entry.values.get('position.y');

            if (typeof sx === 'number')
            {
                const next = sx + local.x;

                writeTransformNumber(
                    entry.node,
                    'position.x',
                    snap && !snappedX ? snapToStep(next, POSITION_STEP) : next,
                );
            }

            if (typeof sy === 'number')
            {
                const next = sy + local.y;

                writeTransformNumber(
                    entry.node,
                    'position.y',
                    snap && !snappedY ? snapToStep(next, POSITION_STEP) : next,
                );
            }
        }
    }

    function applyRotate(clientX: number, clientY: number, snap: boolean)
    {
        const base = dragPaint;

        if (!base)
        {
            return;
        }

        const center = localToScreen(base, base.width / 2, base.height / 2);
        const pointerAngle = Math.atan2(clientY - center.y, clientX - center.x);
        const deltaDeg = (pointerAngle - dragStartAngle) * (180 / Math.PI);

        for (const entry of dragSnapshots)
        {
            const start = entry.values.get('angle');

            if (typeof start === 'number')
            {
                const next = start + deltaDeg;

                writeTransformNumber(
                    entry.node,
                    'angle',
                    snap ? snapToStep(next, ANGLE_STEP) : next,
                );
            }
        }
    }

    function pivotScreenCentroid(nodes: Array<PixiNode>, paint: BoxPaint): { x: number; y: number } | null
    {
        let sumX = 0;
        let sumY = 0;
        let count = 0;

        for (const node of nodes)
        {
            const world = readWorldTransform(node);

            if (!world)
            {
                continue;
            }

            sumX += paint.rootLeft + (world.tx * paint.canvasScaleX);
            sumY += paint.rootTop + (world.ty * paint.canvasScaleY);
            count += 1;
        }

        if (count === 0)
        {
            return null;
        }

        return {
            x : sumX / count,
            y : sumY / count,
        };
    }

    function scaleAxisUnit(
        base: BoxPaint,
        mode: 'scaleX' | 'scaleY' | 'scaleUniform',
        nodes: Array<PixiNode>,
    ): {
        origin: { x: number; y: number };
        axis: { x: number; y: number };
    } | null
    {
        const origin = pivotScreenCentroid(nodes, base)
            ?? localToScreen(base, base.width / 2, base.height / 2);
        const local = scaleTipLocal(mode, base.width, base.height);
        const tip = localToScreen(base, local.x, local.y);
        const axis = normalize2(tip.x - origin.x, tip.y - origin.y);

        return axis ? { origin, axis } : null;
    }

    function guideSnapScaleDist(
        base: BoxPaint,
        axis: { x: number; y: number },
        mode: 'scaleX' | 'scaleY' | 'scaleUniform',
        dist: number,
    ): number | undefined
    {
        if (dragSnapRects.length === 0)
        {
            return undefined;
        }

        const guides = getGuides();
        const alongX = Math.abs(axis.x) >= Math.abs(axis.y);
        const axes: Array<ScaleSnapAxis> = [];

        if (mode === 'scaleUniform' || alongX)
        {
            axes.push({
                spans: dragSnapRects.map((rect) => ({
                    origin : rect.originX,
                    min    : rect.bounds.minX,
                    max    : rect.bounds.maxX,
                })),
                values    : guideValues(guides, 'vertical'),
                threshold : GUIDE_SNAP_PX / base.canvasScaleX,
            });
        }

        if (mode === 'scaleUniform' || !alongX)
        {
            axes.push({
                spans: dragSnapRects.map((rect) => ({
                    origin : rect.originY,
                    min    : rect.bounds.minY,
                    max    : rect.bounds.maxY,
                })),
                values    : guideValues(guides, 'horizontal'),
                threshold : GUIDE_SNAP_PX / base.canvasScaleY,
            });
        }

        const ratio = scaleRatioAlongAxis(dist, dragStartDist, axis.x, axis.y);
        const snapped = snapScaleRatio(axes, ratio);

        if (snapped === undefined)
        {
            return undefined;
        }

        return scaleDistForRatio(snapped, dragStartDist, axis.x, axis.y);
    }

    function applyScale(
        clientX: number,
        clientY: number,
        mode: 'scaleX' | 'scaleY' | 'scaleUniform',
        snap: boolean,
        guideSnap: boolean,
    )
    {
        const base = dragPaint;
        const guide = dragScaleGuide;

        if (!base || !guide || !(Math.abs(dragStartDist) > 1e-6))
        {
            return;
        }

        const pointerDist = project(clientX, clientY, guide.origin.x, guide.origin.y, guide.axis);
        const guideDist = guideSnap ? guideSnapScaleDist(base, guide.axis, mode, pointerDist) : undefined;
        const dist = guideDist ?? pointerDist;
        const stepSnap = snap && guideDist === undefined;

        for (const entry of dragSnapshots)
        {
            const senseStart = mode === 'scaleY'
                ? entry.values.get('scale.y')
                : entry.values.get('scale.x');
            const ratio = scaleRatioAlongAxis(
                dist,
                dragStartDist,
                guide.axis.x,
                guide.axis.y,
                typeof senseStart === 'number' ? senseStart : 1,
            );

            if (!Number.isFinite(ratio))
            {
                continue;
            }

            if (mode === 'scaleX' || mode === 'scaleUniform')
            {
                const start = entry.values.get('scale.x');

                if (typeof start === 'number')
                {
                    const next = start * ratio;

                    writeTransformNumber(
                        entry.node,
                        'scale.x',
                        stepSnap ? snapToStep(next, SCALE_STEP) : next,
                    );
                }
            }

            if (mode === 'scaleY' || mode === 'scaleUniform')
            {
                const start = entry.values.get('scale.y');

                if (typeof start === 'number')
                {
                    const next = start * ratio;

                    writeTransformNumber(
                        entry.node,
                        'scale.y',
                        stepSnap ? snapToStep(next, SCALE_STEP) : next,
                    );
                }
            }
        }
    }

    function applyDragAt(clientX: number, clientY: number)
    {
        if (!dragMode)
        {
            return;
        }

        dragLastClientX = clientX;
        dragLastClientY = clientY;

        if (dragMode === 'move')
        {
            applyMove(clientX, clientY, dragAlt, dragShift, dragGuideSnap);
        }
        else if (dragMode === 'rotate')
        {
            applyRotate(clientX, clientY, dragAlt);
        }
        else
        {
            applyScale(clientX, clientY, dragMode, dragAlt, dragGuideSnap);
        }
    }

    function applyDrag(event: PointerEvent)
    {
        dragShift = event.shiftKey;
        dragAlt = event.altKey;
        dragGuideSnap = isGuideSnapModifier(event);

        applyDragAt(event.clientX, event.clientY);
    }

    function reapplyDragModifiers()
    {
        if (!dragMode)
        {
            return;
        }

        applyDragAt(dragLastClientX, dragLastClientY);
    }

    function onWindowPointerMove(event: PointerEvent)
    {
        if (event.pointerId !== dragPointerId || !dragMode)
        {
            return;
        }

        if ((event.buttons & 1) === 0)
        {
            applyDrag(event);
            finishDrag();

            return;
        }

        applyDrag(event);
    }

    function onWindowPointerUp(event: PointerEvent)
    {
        if (event.pointerId !== dragPointerId)
        {
            return;
        }

        applyDrag(event);
        finishDrag();
    }

    function onWindowKeyDown(event: KeyboardEvent)
    {
        if (!dragMode)
        {
            return;
        }

        if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            cancelDrag();

            return;
        }

        if (event.key === 'Shift')
        {
            dragShift = true;

            reapplyDragModifiers();
        }
        else if (event.key === 'Alt')
        {
            dragAlt = true;

            reapplyDragModifiers();
        }
        else if (event.key === guideSnapModifierKey())
        {
            dragGuideSnap = true;

            reapplyDragModifiers();
        }
    }

    function onWindowKeyUp(event: KeyboardEvent)
    {
        if (!dragMode)
        {
            return;
        }

        if (event.key === 'Shift')
        {
            dragShift = false;

            reapplyDragModifiers();
        }
        else if (event.key === 'Alt')
        {
            dragAlt = false;

            reapplyDragModifiers();
        }
        else if (event.key === guideSnapModifierKey())
        {
            dragGuideSnap = false;

            reapplyDragModifiers();
        }
    }

    function beginDrag(mode: DragMode, event: PointerEvent)
    {
        const paint = getPaint();

        if (dragMode || !paint || root.style.display === 'none')
        {
            return;
        }

        const nodes = resolveNodes();

        if (nodes.length === 0 || nodes.some((node) => isNode3D(node)))
        {
            return;
        }

        const snapshots = snapshotNodesKeys(nodes, keysForDragMode(mode));

        if (snapshots.length === 0)
        {
            return;
        }

        dragMode = mode;
        dragPointerId = event.pointerId;
        dragStartClientX = event.clientX;
        dragStartClientY = event.clientY;
        dragLastClientX = event.clientX;
        dragLastClientY = event.clientY;
        dragShift = event.shiftKey;
        dragAlt = event.altKey;
        dragGuideSnap = isGuideSnapModifier(event);
        dragSnapRects = mode === 'rotate'
            ? []
            : nodes
                .map((node) => readNodeSnapRect(node))
                .filter((rect): rect is NodeSnapRect => rect !== null);
        dragSnapshots = snapshots;
        dragPaint = { ...paint, matrix: { ...paint.matrix } };
        box.style.background = highlightFillDrag();

        outline.setAttribute('stroke', highlightStrokeDrag());
        setGuidesDragging(true);
        highlightTransformGesture.begin();

        if (mode === 'rotate')
        {
            const center = localToScreen(dragPaint, dragPaint.width / 2, dragPaint.height / 2);

            dragStartAngle = Math.atan2(event.clientY - center.y, event.clientX - center.x);
        }
        else if (mode === 'scaleX' || mode === 'scaleY' || mode === 'scaleUniform')
        {
            const guide = scaleAxisUnit(dragPaint, mode, nodes);

            dragScaleGuide = guide;
            dragStartDist = guide
                ? project(event.clientX, event.clientY, guide.origin.x, guide.origin.y, guide.axis)
                : 0;

            if (!(Math.abs(dragStartDist) > 1e-6) && guide)
            {
                const local = scaleTipLocal(mode, dragPaint.width, dragPaint.height);
                const tip = localToScreen(dragPaint, local.x, local.y);

                dragStartDist = project(tip.x, tip.y, guide.origin.x, guide.origin.y, guide.axis);
            }
        }

        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', onWindowPointerUp);
        window.addEventListener('pointercancel', onWindowPointerUp);
        window.addEventListener('keydown', onWindowKeyDown, true);
        window.addEventListener('keyup', onWindowKeyUp, true);

        event.preventDefault();
        event.stopPropagation();
    }

    function onBoxPointerDown(event: PointerEvent)
    {
        if (event.button !== 0 || event.target !== box)
        {
            return;
        }

        beginDrag('move', event);
    }

    function bindHandle(handle: HTMLDivElement, mode: DragMode)
    {
        handle.addEventListener('pointerdown', (event) =>
        {
            if (event.button !== 0)
            {
                return;
            }

            beginDrag(mode, event);
        });
    }

    box.addEventListener('pointerdown', onBoxPointerDown);
    bindHandle(rotateHandle, 'rotate');
    bindHandle(scaleXHandle, 'scaleX');
    bindHandle(scaleYHandle, 'scaleY');
    bindHandle(uniformHandle, 'scaleUniform');

    return {
        cancel: cancelDrag,
    };
}
