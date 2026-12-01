import type { MatrixLike } from '../../page-ops/geometry';

export type OverlayShapeElements = {
    svg: SVGSVGElement;
    group: SVGGElement;
    circle: SVGCircleElement;
    ellipse: SVGEllipseElement;
    rect: SVGRectElement;
    path: SVGPathElement;
};

export type OverlayLayoutShape =
    | { kind: 'circle'; x: number; y: number; radius: number }
    | { kind: 'ellipse'; x: number; y: number; halfWidth: number; halfHeight: number }
    | { kind: 'rectangle'; x: number; y: number; width: number; height: number }
    | { kind: 'roundedRectangle'; x: number; y: number; width: number; height: number; radius: number }
    | { kind: 'polygon'; points: Array<number> }
    | { kind: 'path'; d: string };

export function createShapeLayer(
    styleShape: (el: SVGElement) => void,
    options: { zIndex: string; display?: string },
): OverlayShapeElements
{
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    Object.assign(svg.style, {
        position      : 'absolute',
        left          : '0',
        top           : '0',
        width         : '1px',
        height        : '1px',
        overflow      : 'visible',
        pointerEvents : 'none',
        display       : options.display ?? 'none',
        zIndex        : options.zIndex,
    });

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const elements = [circle, ellipse, rect, path];

    for (const el of elements)
    {
        styleShape(el);
        group.appendChild(el);
    }

    svg.appendChild(group);

    return { svg, group, circle, ellipse, rect, path };
}

export function shapePaintTargets(shapes: OverlayShapeElements): Array<SVGElement>
{
    return [shapes.circle, shapes.ellipse, shapes.rect, shapes.path];
}

function hideAllOverlayShapes(shapes: OverlayShapeElements)
{
    for (const el of shapePaintTargets(shapes))
    {
        el.setAttribute('visibility', 'hidden');
    }
}

export function hideShapeLayer(shapes: OverlayShapeElements)
{
    shapes.svg.style.display = 'none';
    shapes.group.removeAttribute('transform');
    hideAllOverlayShapes(shapes);
}

function roundedRectPath(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): string
{
    const r = Math.max(0, Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2));
    const right = x + width;
    const bottom = y + height;

    return [
        `M ${x + r} ${y}`,
        `L ${right - r} ${y}`,
        `Q ${right} ${y} ${right} ${y + r}`,
        `L ${right} ${bottom - r}`,
        `Q ${right} ${bottom} ${right - r} ${bottom}`,
        `L ${x + r} ${bottom}`,
        `Q ${x} ${bottom} ${x} ${bottom - r}`,
        `L ${x} ${y + r}`,
        `Q ${x} ${y} ${x + r} ${y}`,
        'Z',
    ].join(' ');
}

function polygonPath(points: Array<number>): string | undefined
{
    if (points.length < 4 || points.length % 2 !== 0)
    {
        return undefined;
    }

    const parts: Array<string> = [];

    for (let i = 0; i < points.length; i += 2)
    {
        const px = points[i];
        const py = points[i + 1];

        if (px === undefined || py === undefined)
        {
            return undefined;
        }

        parts.push(`${i === 0 ? 'M' : 'L'} ${px} ${py}`);
    }

    parts.push('Z');

    return parts.join(' ');
}

export function layoutShapeLayer(
    shapes: OverlayShapeElements,
    shape: OverlayLayoutShape,
    matrix: MatrixLike,
    scaleX: number,
    scaleY: number,
): boolean
{
    const a = matrix.a * scaleX;
    const b = matrix.b * scaleY;
    const c = matrix.c * scaleX;
    const d = matrix.d * scaleY;
    const tx = matrix.tx * scaleX;
    const ty = matrix.ty * scaleY;

    hideAllOverlayShapes(shapes);
    shapes.svg.style.display = 'block';
    shapes.group.setAttribute('transform', `matrix(${a}, ${b}, ${c}, ${d}, ${tx}, ${ty})`);

    if (shape.kind === 'circle')
    {
        shapes.circle.setAttribute('cx', String(shape.x));
        shapes.circle.setAttribute('cy', String(shape.y));
        shapes.circle.setAttribute('r', String(Math.max(0, shape.radius)));
        shapes.circle.setAttribute('visibility', 'visible');

        return true;
    }

    if (shape.kind === 'ellipse')
    {
        shapes.ellipse.setAttribute('cx', String(shape.x));
        shapes.ellipse.setAttribute('cy', String(shape.y));
        shapes.ellipse.setAttribute('rx', String(Math.max(0, shape.halfWidth)));
        shapes.ellipse.setAttribute('ry', String(Math.max(0, shape.halfHeight)));
        shapes.ellipse.setAttribute('visibility', 'visible');

        return true;
    }

    if (shape.kind === 'rectangle')
    {
        shapes.rect.setAttribute('x', String(shape.x));
        shapes.rect.setAttribute('y', String(shape.y));
        shapes.rect.setAttribute('width', String(Math.max(0, shape.width)));
        shapes.rect.setAttribute('height', String(Math.max(0, shape.height)));
        shapes.rect.setAttribute('rx', '0');
        shapes.rect.setAttribute('ry', '0');
        shapes.rect.setAttribute('visibility', 'visible');

        return true;
    }

    if (shape.kind === 'roundedRectangle')
    {
        shapes.path.setAttribute(
            'd',
            roundedRectPath(shape.x, shape.y, shape.width, shape.height, shape.radius),
        );
        shapes.path.setAttribute('visibility', 'visible');

        return true;
    }

    if (shape.kind === 'path')
    {
        if (!shape.d)
        {
            return false;
        }

        shapes.path.setAttribute('d', shape.d);
        shapes.path.setAttribute('visibility', 'visible');

        return true;
    }

    const dAttr = polygonPath(shape.points);

    if (!dAttr)
    {
        return false;
    }

    shapes.path.setAttribute('d', dAttr);
    shapes.path.setAttribute('visibility', 'visible');

    return true;
}
