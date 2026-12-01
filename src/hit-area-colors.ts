import {
    createDocumentSettingChannel,
    parseJsonDocumentSetting,
} from './document-setting-channel';
import { normalizeHighlightAlpha, normalizeHighlightColor } from './highlight-colors';

export type HitAreaColorSettings = {
    fill: string;
    stroke: string;
    fillAlpha: number;
};

const DEFAULT_HIT_AREA_FILL = '#22d3ee';
const DEFAULT_HIT_AREA_STROKE = '#22d3ee';
const DEFAULT_HIT_AREA_FILL_ALPHA = 0.2;
const STROKE_ALPHA = 1;

export const DEFAULT_HIT_AREA_COLORS: HitAreaColorSettings = {
    fill      : DEFAULT_HIT_AREA_FILL,
    stroke    : DEFAULT_HIT_AREA_STROKE,
    fillAlpha : DEFAULT_HIT_AREA_FILL_ALPHA,
};

export const HIT_AREA_COLORS_STORAGE_KEY = 'hitAreaColors';
export const HIT_AREA_COLORS_EVENT = 'pixi-scene-inspector-hit-area-colors';
export const HIT_AREA_COLORS_ATTR = 'data-psi-hit-area-colors';

let current: HitAreaColorSettings = { ...DEFAULT_HIT_AREA_COLORS };

function hexToRgb(hex: string): { r: number; g: number; b: number }
{
    const normalized = normalizeHighlightColor(hex, DEFAULT_HIT_AREA_FILL);
    const value = Number.parseInt(normalized.slice(1), 16);

    return {
        r : (value >> 16) & 255,
        g : (value >> 8) & 255,
        b : value & 255,
    };
}

function rgbaFromHex(hex: string, alpha: number): string
{
    const { r, g, b } = hexToRgb(hex);

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function normalizeHitAreaColors(raw: unknown): HitAreaColorSettings
{
    if (!raw || typeof raw !== 'object')
    {
        return { ...DEFAULT_HIT_AREA_COLORS };
    }

    const record = raw as Record<string, unknown>;

    return {
        fill      : normalizeHighlightColor(record.fill, DEFAULT_HIT_AREA_FILL),
        stroke    : normalizeHighlightColor(record.stroke, DEFAULT_HIT_AREA_STROKE),
        fillAlpha : normalizeHighlightAlpha(record.fillAlpha, DEFAULT_HIT_AREA_FILL_ALPHA),
    };
}

export function hitAreaFill(): string
{
    return rgbaFromHex(current.fill, current.fillAlpha);
}

export function hitAreaStroke(): string
{
    return rgbaFromHex(current.stroke, STROKE_ALPHA);
}

function setHitAreaColors(colors: HitAreaColorSettings)
{
    current = normalizeHitAreaColors(colors);
}

const channel = createDocumentSettingChannel<HitAreaColorSettings>({
    attr      : HIT_AREA_COLORS_ATTR,
    event     : HIT_AREA_COLORS_EVENT,
    serialize : (value) => JSON.stringify(value),
    parse     : (raw) => parseJsonDocumentSetting(raw, normalizeHitAreaColors),
    normalize : normalizeHitAreaColors,
    apply     : setHitAreaColors,
});

export const readHitAreaColorsAttr = channel.readAttr;
export const publishHitAreaColors = channel.publish;
export const subscribeHitAreaColors = channel.subscribe;
