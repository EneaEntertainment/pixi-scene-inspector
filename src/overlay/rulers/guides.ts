import type { GuideAxis, SnapGuide } from '../selection-highlight/guide-snap';

export type RulerGuide = SnapGuide & {
    id: number;
};

const guides: Array<RulerGuide> = [];
let nextGuideId = 1;

export function listGuides(): Array<RulerGuide>
{
    return guides;
}

export function addGuide(axis: GuideAxis, value: number): RulerGuide
{
    const guide: RulerGuide = { id: nextGuideId, axis, value };

    nextGuideId += 1;
    guides.push(guide);

    return guide;
}

export function updateGuide(id: number, value: number)
{
    const guide = guides.find((entry) => entry.id === id);

    if (guide !== undefined)
    {
        guide.value = value;
    }
}

export function removeGuide(id: number)
{
    const index = guides.findIndex((entry) => entry.id === id);

    if (index >= 0)
    {
        guides.splice(index, 1);
    }
}
