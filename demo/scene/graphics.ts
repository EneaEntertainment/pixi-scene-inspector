import { Container, Graphics, SmoothGraphics } from 'pixi.js';
import { labeledSection } from './layout';

export function buildGraphicsSection(): Container
{
    const section = labeledSection('graphics');

    const rect = new Graphics().roundRect(0, 0, 51, 36, 5).fill(0xf07006);

    rect.label = 'GfxRect';
    rect.position.set(0, 0);

    const circle = new Graphics().circle(18, 18, 18).fill(0xfb923c);

    circle.label = 'GfxCircle';
    circle.position.set(67, 0);

    const poly = new Graphics()
        .poly([0, 36, 23, 0, 46, 36])
        .fill(0xea580c)
        .stroke({ width: 1, color: 0xffedd5 });

    poly.label = 'GfxPoly';
    poly.position.set(118, 0);

    const line = new Graphics()
        .moveTo(0, 31)
        .bezierCurveTo(15, 0, 31, 36, 51, 8)
        .stroke({ width: 4, color: 0xfdba74 });

    line.label = 'GfxLine';
    line.position.set(179, 3);

    const smooth = new SmoothGraphics()
        .circle(18, 18, 18)
        .fill(0xf07006)
        .stroke({ width: 1, color: 0xffedd5 });

    smooth.label = 'SmoothCircle';
    smooth.position.set(246, 0);

    const masked = new Container();

    masked.label = 'MaskedGroup';
    masked.position.set(0, 48);

    const maskedFill = new Graphics().rect(0, 0, 64, 36).fill(0x38bdf8);

    maskedFill.label = 'MaskedFill';

    const maskShape = new Graphics().circle(32, 18, 18).fill(0xffffff);

    maskShape.label = 'MaskShape';
    masked.mask = maskShape;
    masked.addChild(maskedFill, maskShape);

    section.addChild(rect, circle, poly, line, smooth, masked);

    return section;
}
