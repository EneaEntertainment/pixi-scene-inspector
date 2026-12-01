import {
    createDocumentSettingChannel,
    parseJsonDocumentSetting,
} from './document-setting-channel';
import { normalizeHighlightColor } from './highlight-colors';

export type HitAreaSettings = {
    enabled: boolean;
    stroke: string;
};

const DEFAULT_HIT_AREA_STROKE = '#22d3ee';

export const DEFAULT_HIT_AREA: HitAreaSettings = {
    enabled : true,
    stroke  : DEFAULT_HIT_AREA_STROKE,
};

export const HIT_AREA_STORAGE_KEY = 'hitArea';
export const HIT_AREA_LEGACY_COLORS_STORAGE_KEY = 'hitAreaColors';
export const HIT_AREA_EVENT = 'pixi-scene-inspector-hit-area';
export const HIT_AREA_ATTR = 'data-psi-hit-area';

let current: HitAreaSettings = { ...DEFAULT_HIT_AREA };

function asBoolean(raw: unknown, fallback: boolean): boolean
{
    return typeof raw === 'boolean' ? raw : fallback;
}

export function normalizeHitArea(raw: unknown): HitAreaSettings
{
    if (!raw || typeof raw !== 'object')
    {
        return { ...DEFAULT_HIT_AREA };
    }

    const record = raw as Record<string, unknown>;

    return {
        enabled : asBoolean(record.enabled, DEFAULT_HIT_AREA.enabled),
        stroke  : normalizeHighlightColor(record.stroke, DEFAULT_HIT_AREA_STROKE),
    };
}

export function hitAreaStroke(): string
{
    return current.stroke;
}

function setHitArea(settings: HitAreaSettings)
{
    current = normalizeHitArea(settings);
}

const channel = createDocumentSettingChannel<HitAreaSettings>({
    attr      : HIT_AREA_ATTR,
    event     : HIT_AREA_EVENT,
    serialize : (value) => JSON.stringify(value),
    parse     : (raw) => parseJsonDocumentSetting(raw, normalizeHitArea),
    normalize : normalizeHitArea,
    apply     : setHitArea,
});

export const readHitAreaAttr = channel.readAttr;
export const publishHitArea = channel.publish;
export const subscribeHitArea = channel.subscribe;
