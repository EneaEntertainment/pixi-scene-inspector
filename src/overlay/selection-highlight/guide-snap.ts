export type GuideAxis = 'vertical' | 'horizontal';

export type SnapGuide = {
    axis: GuideAxis;
    value: number;
};

export type GlobalBounds = {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
};

export type ScaleSpan = {
    origin: number;
    min: number;
    max: number;
};

export type ScaleSnapAxis = {
    spans: Array<ScaleSpan>;
    values: Array<number>;
    threshold: number;
};

const EDGE_EPSILON = 1e-6;

export function guideValues(guides: Array<SnapGuide>, axis: GuideAxis): Array<number>
{
    return guides
        .filter((guide) => guide.axis === axis)
        .map((guide) => guide.value);
}

export function nearestGuideOffset(edges: Array<number>, values: Array<number>, threshold: number): number | undefined
{
    let best: number | undefined;

    for (const value of values)
    {
        for (const edge of edges)
        {
            const offset = value - edge;

            if (Math.abs(offset) > threshold)
            {
                continue;
            }

            if (best === undefined || Math.abs(offset) < Math.abs(best))
            {
                best = offset;
            }
        }
    }

    return best;
}

function spanUnionAt(spans: Array<ScaleSpan>, ratio: number): { min: number; max: number }
{
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    for (const span of spans)
    {
        const a = span.origin + ((span.min - span.origin) * ratio);
        const b = span.origin + ((span.max - span.origin) * ratio);

        min = Math.min(min, a, b);
        max = Math.max(max, a, b);
    }

    return { min, max };
}

function scaleCandidates(axis: ScaleSnapAxis, ratio: number): Array<{ ratio: number; score: number }>
{
    if (axis.spans.length === 0 || !(axis.threshold > 0))
    {
        return [];
    }

    const current = spanUnionAt(axis.spans, ratio);
    const candidates: Array<{ ratio: number; score: number }> = [];

    for (const value of axis.values)
    {
        const distance = Math.min(Math.abs(value - current.min), Math.abs(value - current.max));

        if (distance > axis.threshold)
        {
            continue;
        }

        for (const span of axis.spans)
        {
            for (const edge of [span.min, span.max])
            {
                const lever = edge - span.origin;

                if (!(Math.abs(lever) > EDGE_EPSILON))
                {
                    continue;
                }

                const candidate = (value - span.origin) / lever;

                if (!(candidate * ratio > 0))
                {
                    continue;
                }

                const union = spanUnionAt(axis.spans, candidate);

                if (Math.abs(union.min - value) > EDGE_EPSILON && Math.abs(union.max - value) > EDGE_EPSILON)
                {
                    continue;
                }

                candidates.push({ ratio: candidate, score: distance / axis.threshold });
            }
        }
    }

    return candidates;
}

export function snapScaleRatio(axes: Array<ScaleSnapAxis>, ratio: number): number | undefined
{
    let best: { ratio: number; score: number } | undefined;

    for (const axis of axes)
    {
        for (const candidate of scaleCandidates(axis, ratio))
        {
            if (
                best === undefined
                || candidate.score < best.score
                || (candidate.score === best.score && Math.abs(candidate.ratio - ratio) < Math.abs(best.ratio - ratio))
            )
            {
                best = candidate;
            }
        }
    }

    return best?.ratio;
}
