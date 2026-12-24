import {
    createDocumentSettingChannel,
    parseJsonDocumentSetting,
} from './document-setting-channel';
import { normalizeHighlightColor } from './highlight-colors';

export type RulerGuidesSettings = {
    color: string;
};

const DEFAULT_RULER_GUIDE_COLOR = '#00e5ff';

export const DEFAULT_RULER_GUIDES: RulerGuidesSettings = {
    color: DEFAULT_RULER_GUIDE_COLOR,
};

export const RULER_GUIDES_STORAGE_KEY = 'rulerGuides';
export const RULER_GUIDES_EVENT = 'pixi-scene-inspector-ruler-guides';
export const RULER_GUIDES_ATTR = 'data-psi-ruler-guides';

let current: RulerGuidesSettings = { ...DEFAULT_RULER_GUIDES };

export function normalizeRulerGuides(raw: unknown): RulerGuidesSettings
{
    if (!raw || typeof raw !== 'object')
    {
        return { ...DEFAULT_RULER_GUIDES };
    }

    const record = raw as Record<string, unknown>;

    return {
        color: normalizeHighlightColor(record.color, DEFAULT_RULER_GUIDE_COLOR),
    };
}

export function rulerGuideColor(): string
{
    return current.color;
}

function setRulerGuides(settings: RulerGuidesSettings)
{
    current = normalizeRulerGuides(settings);
}

const channel = createDocumentSettingChannel<RulerGuidesSettings>({
    attr      : RULER_GUIDES_ATTR,
    event     : RULER_GUIDES_EVENT,
    serialize : (value) => JSON.stringify(value),
    parse     : (raw) => parseJsonDocumentSetting(raw, normalizeRulerGuides),
    normalize : normalizeRulerGuides,
    apply     : setRulerGuides,
});

export const readRulerGuidesAttr = channel.readAttr;
export const publishRulerGuides = channel.publish;
export const subscribeRulerGuides = channel.subscribe;
