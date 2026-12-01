import {
    createDocumentSettingChannel,
    parseJsonDocumentSetting,
} from './document-setting-channel';
import { normalizeHighlightColor } from './highlight-colors';

export type MaskOutlineSettings = {
    enabled: boolean;
    stroke: string;
};

const DEFAULT_MASK_OUTLINE_STROKE = '#a855f7';

export const DEFAULT_MASK_OUTLINE: MaskOutlineSettings = {
    enabled : true,
    stroke  : DEFAULT_MASK_OUTLINE_STROKE,
};

export const MASK_OUTLINE_STORAGE_KEY = 'maskOutline';
export const MASK_OUTLINE_EVENT = 'pixi-scene-inspector-mask-outline';
export const MASK_OUTLINE_ATTR = 'data-psi-mask-outline';

let current: MaskOutlineSettings = { ...DEFAULT_MASK_OUTLINE };

function asBoolean(raw: unknown, fallback: boolean): boolean
{
    return typeof raw === 'boolean' ? raw : fallback;
}

export function normalizeMaskOutline(raw: unknown): MaskOutlineSettings
{
    if (!raw || typeof raw !== 'object')
    {
        return { ...DEFAULT_MASK_OUTLINE };
    }

    const record = raw as Record<string, unknown>;

    return {
        enabled : asBoolean(record.enabled, DEFAULT_MASK_OUTLINE.enabled),
        stroke  : normalizeHighlightColor(record.stroke, DEFAULT_MASK_OUTLINE_STROKE),
    };
}

export function maskOutlineStroke(): string
{
    return current.stroke;
}

function setMaskOutline(settings: MaskOutlineSettings)
{
    current = normalizeMaskOutline(settings);
}

const channel = createDocumentSettingChannel<MaskOutlineSettings>({
    attr      : MASK_OUTLINE_ATTR,
    event     : MASK_OUTLINE_EVENT,
    serialize : (value) => JSON.stringify(value),
    parse     : (raw) => parseJsonDocumentSetting(raw, normalizeMaskOutline),
    normalize : normalizeMaskOutline,
    apply     : setMaskOutline,
});

export const readMaskOutlineAttr = channel.readAttr;
export const publishMaskOutline = channel.publish;
export const subscribeMaskOutline = channel.subscribe;
