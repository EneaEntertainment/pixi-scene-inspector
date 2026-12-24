import {
    RULER_BACKGROUND,
    RULER_BORDER,
    RULER_FONT,
    RULER_LABEL_MIN_PX,
    RULER_MID_TICK,
    RULER_MINOR_MIN_PX,
    RULER_MINOR_TICK,
    RULER_SIZE,
    RULER_TEXT,
    RULER_TICK,
} from './constants';

export type RulerSide = 'top' | 'left';

export type RulerLayout = {
    length: number;
    origin: number;
    scale: number;
};

const NICE_STEPS = [1, 2, 5];
const MINOR_DIVISORS = [10, 5, 2];
const MAX_MAGNITUDE = 1e9;

export function majorStepFor(scale: number): number
{
    const target = RULER_LABEL_MIN_PX / scale;

    for (let magnitude = 1; magnitude < MAX_MAGNITUDE; magnitude *= 10)
    {
        for (const nice of NICE_STEPS)
        {
            const step = nice * magnitude;

            if (step >= target)
            {
                return step;
            }
        }
    }

    return MAX_MAGNITUDE;
}

export function minorStepFor(major: number, scale: number): number | undefined
{
    for (const divisor of MINOR_DIVISORS)
    {
        const step = major / divisor;

        if (Number.isInteger(step) && step * scale >= RULER_MINOR_MIN_PX)
        {
            return step;
        }
    }

    return undefined;
}

function tickLength(value: number, major: number, minor: number | undefined): number
{
    if (value % major === 0)
    {
        return RULER_SIZE;
    }

    const half = major / 2;

    if (minor !== undefined && Number.isInteger(half) && half !== minor && value % half === 0)
    {
        return RULER_MID_TICK;
    }

    return RULER_MINOR_TICK;
}

export function drawRuler(canvas: HTMLCanvasElement, side: RulerSide, layout: RulerLayout)
{
    const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
    const cssWidth = side === 'top' ? layout.length : RULER_SIZE;
    const cssHeight = side === 'top' ? RULER_SIZE : layout.length;

    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));

    const ctx = canvas.getContext('2d');

    if (ctx === null)
    {
        return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = RULER_BACKGROUND;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    if (side === 'left')
    {
        ctx.setTransform(0, dpr, dpr, 0, 0, 0);
    }

    ctx.strokeStyle = RULER_BORDER;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_SIZE - 0.5);
    ctx.lineTo(layout.length, RULER_SIZE - 0.5);
    ctx.stroke();

    if (!(layout.scale > 0))
    {
        return;
    }

    const major = majorStepFor(layout.scale);
    const minor = minorStepFor(major, layout.scale);
    const step = minor ?? major;
    const firstIndex = Math.ceil((-layout.origin / layout.scale) / step);
    const lastValue = (layout.length - layout.origin) / layout.scale;
    const labels: Array<{ at: number; text: string }> = [];

    ctx.strokeStyle = RULER_TICK;
    ctx.beginPath();

    for (let index = firstIndex; index * step <= lastValue; index += 1)
    {
        const value = index * step;
        const at = Math.round(layout.origin + (value * layout.scale)) + 0.5;
        const length = tickLength(value, major, minor);

        ctx.moveTo(at, RULER_SIZE);
        ctx.lineTo(at, RULER_SIZE - length);

        if (length === RULER_SIZE)
        {
            labels.push({ at, text: String(value) });
        }
    }

    ctx.stroke();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = RULER_TEXT;
    ctx.font = RULER_FONT;
    ctx.textBaseline = 'top';

    for (const label of labels)
    {
        if (side === 'top')
        {
            ctx.textAlign = 'left';
            ctx.fillText(label.text, label.at + 3, 2);
        }
        else
        {
            ctx.save();
            ctx.translate(2, label.at + 3);
            ctx.rotate(-Math.PI / 2);
            ctx.textAlign = 'right';
            ctx.fillText(label.text, 0, 0);
            ctx.restore();
        }
    }
}
