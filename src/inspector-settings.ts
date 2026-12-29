import {
    DEFAULT_HIGHLIGHT_COLORS,
    HIGHLIGHT_COLORS_STORAGE_KEY,
    HIGHLIGHT_FILL_STORAGE_KEY,
    HIGHLIGHT_STROKE_STORAGE_KEY,
    normalizeHighlightColors,
    publishHighlightColors,
    readHighlightColorsAttr,
} from './highlight-colors';
import {
    DEFAULT_HIGHLIGHT_GUIDES,
    HIGHLIGHT_GUIDES_STORAGE_KEY,
    normalizeHighlightGuides,
    publishHighlightGuides,
    readHighlightGuidesAttr,
} from './highlight-guides';
import {
    DEFAULT_HIT_AREA,
    HIT_AREA_LEGACY_COLORS_STORAGE_KEY,
    HIT_AREA_STORAGE_KEY,
    normalizeHitArea,
    publishHitArea,
    readHitAreaAttr,
} from './hit-area-settings';
import {
    DEFAULT_TOGGLE_HOTKEY,
    normalizeHotkeyChord,
    publishHotkeyConfig,
    readHotkeyAttr,
} from './hotkey';
import {
    DEFAULT_HOVER_HIGHLIGHT,
    HOVER_HIGHLIGHT_STORAGE_KEY,
    publishHoverHighlight,
    readHoverHighlightAttr,
    resolveHoverHighlight,
} from './hover-highlight-settings';
import {
    DEFAULT_LIVE_REFRESH_INTERVAL_SEC,
    LIVE_REFRESH_INTERVAL_STORAGE_KEY,
    normalizeLiveRefreshInterval,
    publishLiveRefreshInterval,
    readLiveRefreshIntervalAttr,
} from './live-refresh';
import {
    DEFAULT_MASK_OUTLINE,
    MASK_OUTLINE_STORAGE_KEY,
    normalizeMaskOutline,
    publishMaskOutline,
    readMaskOutlineAttr,
} from './mask-outline-settings';
import {
    DEFAULT_PICK_INCLUDE_HIDDEN,
    normalizePickIncludeHidden,
    PICK_INCLUDE_HIDDEN_STORAGE_KEY,
    publishPickIncludeHidden,
    readPickIncludeHiddenAttr,
} from './pick-settings';
import {
    DEFAULT_RULER_GUIDES,
    normalizeRulerGuides,
    publishRulerGuides,
    readRulerGuidesAttr,
    RULER_GUIDES_STORAGE_KEY,
} from './ruler-guide-settings';

import type { HighlightColorSettings } from './highlight-colors';
import type { HighlightGuidesSettings } from './highlight-guides';
import type { HitAreaSettings } from './hit-area-settings';
import type { HotkeyChord } from './hotkey';
import type { MaskOutlineSettings } from './mask-outline-settings';
import type { RulerGuidesSettings } from './ruler-guide-settings';

export const TOGGLE_HOTKEY_STORAGE_KEY = 'toggleHotkey';

export type InspectorSettings = {
    toggleHotkey: HotkeyChord;
    highlightColors: HighlightColorSettings;
    highlightGuides: HighlightGuidesSettings;
    hitArea: HitAreaSettings;
    maskOutline: MaskOutlineSettings;
    rulerGuides: RulerGuidesSettings;
    liveRefreshInterval: number;
    pickIncludeHidden: boolean;
    hoverHighlight: boolean;
};

export type InspectorSettingsInput = Partial<InspectorSettings>;

export function defaultInspectorSettings(): InspectorSettings
{
    return {
        toggleHotkey        : { ...DEFAULT_TOGGLE_HOTKEY },
        highlightColors     : { ...DEFAULT_HIGHLIGHT_COLORS },
        highlightGuides     : { ...DEFAULT_HIGHLIGHT_GUIDES },
        hitArea             : { ...DEFAULT_HIT_AREA },
        maskOutline         : { ...DEFAULT_MASK_OUTLINE },
        rulerGuides         : { ...DEFAULT_RULER_GUIDES },
        liveRefreshInterval : DEFAULT_LIVE_REFRESH_INTERVAL_SEC,
        pickIncludeHidden   : DEFAULT_PICK_INCLUDE_HIDDEN,
        hoverHighlight      : DEFAULT_HOVER_HIGHLIGHT,
    };
}

export function resolveToggleHotkey(raw: unknown): HotkeyChord
{
    return normalizeHotkeyChord(raw) ?? DEFAULT_TOGGLE_HOTKEY;
}

export function resolveLiveRefreshInterval(raw: unknown): number
{
    if (raw === undefined || raw === null)
    {
        return DEFAULT_LIVE_REFRESH_INTERVAL_SEC;
    }

    return normalizeLiveRefreshInterval(raw);
}

export function resolvePickIncludeHidden(raw: unknown): boolean
{
    if (raw === undefined || raw === null)
    {
        return DEFAULT_PICK_INCLUDE_HIDDEN;
    }

    return normalizePickIncludeHidden(raw);
}

function resolveStoredHighlightColors(result: Record<string, unknown>): HighlightColorSettings
{
    const stored = result[HIGHLIGHT_COLORS_STORAGE_KEY];

    if (stored && typeof stored === 'object')
    {
        return normalizeHighlightColors(stored);
    }

    return normalizeHighlightColors({
        fill   : result[HIGHLIGHT_FILL_STORAGE_KEY],
        stroke : result[HIGHLIGHT_STROKE_STORAGE_KEY],
    });
}

export function parseInspectorSettingsRecord(result: Record<string, unknown>): InspectorSettings
{
    return {
        toggleHotkey    : resolveToggleHotkey(result[TOGGLE_HOTKEY_STORAGE_KEY]),
        highlightColors : resolveStoredHighlightColors(result),
        highlightGuides : normalizeHighlightGuides(result[HIGHLIGHT_GUIDES_STORAGE_KEY]),
        hitArea         : normalizeHitArea(
            result[HIT_AREA_STORAGE_KEY] ?? result[HIT_AREA_LEGACY_COLORS_STORAGE_KEY],
        ),
        maskOutline         : normalizeMaskOutline(result[MASK_OUTLINE_STORAGE_KEY]),
        rulerGuides         : normalizeRulerGuides(result[RULER_GUIDES_STORAGE_KEY]),
        liveRefreshInterval : resolveLiveRefreshInterval(result[LIVE_REFRESH_INTERVAL_STORAGE_KEY]),
        pickIncludeHidden   : resolvePickIncludeHidden(result[PICK_INCLUDE_HIDDEN_STORAGE_KEY]),
        hoverHighlight      : resolveHoverHighlight(result[HOVER_HIGHLIGHT_STORAGE_KEY]),
    };
}

export function normalizeInspectorSettings(raw: unknown): InspectorSettings
{
    if (!raw || typeof raw !== 'object')
    {
        return defaultInspectorSettings();
    }

    return parseInspectorSettingsRecord(raw as Record<string, unknown>);
}

export function mergeInspectorSettings(base: InspectorSettings, partial?: InspectorSettingsInput): InspectorSettings
{
    if (!partial)
    {
        return {
            toggleHotkey        : { ...base.toggleHotkey },
            highlightColors     : { ...base.highlightColors },
            highlightGuides     : { ...base.highlightGuides },
            hitArea             : { ...base.hitArea },
            maskOutline         : { ...base.maskOutline },
            rulerGuides         : { ...base.rulerGuides },
            liveRefreshInterval : base.liveRefreshInterval,
            pickIncludeHidden   : base.pickIncludeHidden,
            hoverHighlight      : base.hoverHighlight,
        };
    }

    return {
        toggleHotkey: partial.toggleHotkey === undefined
            ? { ...base.toggleHotkey }
            : resolveToggleHotkey(partial.toggleHotkey),
        highlightColors: partial.highlightColors === undefined
            ? { ...base.highlightColors }
            : normalizeHighlightColors(partial.highlightColors),
        highlightGuides: partial.highlightGuides === undefined
            ? { ...base.highlightGuides }
            : normalizeHighlightGuides(partial.highlightGuides),
        hitArea: partial.hitArea === undefined
            ? { ...base.hitArea }
            : normalizeHitArea(partial.hitArea),
        maskOutline: partial.maskOutline === undefined
            ? { ...base.maskOutline }
            : normalizeMaskOutline(partial.maskOutline),
        rulerGuides: partial.rulerGuides === undefined
            ? { ...base.rulerGuides }
            : normalizeRulerGuides(partial.rulerGuides),
        liveRefreshInterval: partial.liveRefreshInterval === undefined
            ? base.liveRefreshInterval
            : resolveLiveRefreshInterval(partial.liveRefreshInterval),
        pickIncludeHidden: partial.pickIncludeHidden === undefined
            ? base.pickIncludeHidden
            : resolvePickIncludeHidden(partial.pickIncludeHidden),
        hoverHighlight: partial.hoverHighlight === undefined
            ? base.hoverHighlight
            : resolveHoverHighlight(partial.hoverHighlight),
    };
}

export function applyInspectorSettings(settings: InspectorSettings): InspectorSettings
{
    const next = mergeInspectorSettings(settings);

    publishHotkeyConfig(next.toggleHotkey);
    publishHighlightColors(next.highlightColors);
    publishHighlightGuides(next.highlightGuides);
    publishHitArea(next.hitArea);
    publishMaskOutline(next.maskOutline);
    publishRulerGuides(next.rulerGuides);
    publishLiveRefreshInterval(next.liveRefreshInterval);
    publishPickIncludeHidden(next.pickIncludeHidden);
    publishHoverHighlight(next.hoverHighlight);

    return next;
}

export function readLiveInspectorSettings(): InspectorSettings
{
    const defaults = defaultInspectorSettings();

    return {
        toggleHotkey        : readHotkeyAttr() ?? defaults.toggleHotkey,
        highlightColors     : readHighlightColorsAttr() ?? defaults.highlightColors,
        highlightGuides     : readHighlightGuidesAttr() ?? defaults.highlightGuides,
        hitArea             : readHitAreaAttr() ?? defaults.hitArea,
        maskOutline         : readMaskOutlineAttr() ?? defaults.maskOutline,
        rulerGuides         : readRulerGuidesAttr() ?? defaults.rulerGuides,
        liveRefreshInterval : readLiveRefreshIntervalAttr() ?? defaults.liveRefreshInterval,
        pickIncludeHidden   : readPickIncludeHiddenAttr() ?? defaults.pickIncludeHidden,
        hoverHighlight      : readHoverHighlightAttr() ?? defaults.hoverHighlight,
    };
}
