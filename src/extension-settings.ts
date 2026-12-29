import { getExtensionStorageSync } from './extension-api';
import {
    DEFAULT_HIGHLIGHT_COLORS,
    HIGHLIGHT_COLORS_STORAGE_KEY,
    HIGHLIGHT_FILL_STORAGE_KEY,
    HIGHLIGHT_STROKE_STORAGE_KEY,
    normalizeHighlightColors,
} from './highlight-colors';
import { HIGHLIGHT_GUIDES_STORAGE_KEY, normalizeHighlightGuides } from './highlight-guides';
import {
    DEFAULT_HIT_AREA,
    HIT_AREA_LEGACY_COLORS_STORAGE_KEY,
    HIT_AREA_STORAGE_KEY,
    normalizeHitArea,
} from './hit-area-settings';
import {
    HOVER_HIGHLIGHT_STORAGE_KEY,
    normalizeHoverHighlight,
} from './hover-highlight-settings';
import {
    applyInspectorSettings,
    defaultInspectorSettings,
    parseInspectorSettingsRecord,
    resolveLiveRefreshInterval,
    resolvePickIncludeHidden,
    resolveToggleHotkey,
    TOGGLE_HOTKEY_STORAGE_KEY,
} from './inspector-settings';
import { LIVE_REFRESH_INTERVAL_STORAGE_KEY, normalizeLiveRefreshInterval } from './live-refresh';
import {
    DEFAULT_MASK_OUTLINE,
    MASK_OUTLINE_STORAGE_KEY,
    normalizeMaskOutline,
} from './mask-outline-settings';
import { normalizePickIncludeHidden, PICK_INCLUDE_HIDDEN_STORAGE_KEY } from './pick-settings';
import {
    DEFAULT_RULER_GUIDES,
    normalizeRulerGuides,
    RULER_GUIDES_STORAGE_KEY,
} from './ruler-guide-settings';

import type { HighlightColorSettings } from './highlight-colors';
import type { HighlightGuidesSettings } from './highlight-guides';
import type { HitAreaSettings } from './hit-area-settings';
import type { HotkeyChord } from './hotkey';
import type { InspectorSettings } from './inspector-settings';
import type { MaskOutlineSettings } from './mask-outline-settings';
import type { RulerGuidesSettings } from './ruler-guide-settings';

export {
    resolveLiveRefreshInterval,
    resolvePickIncludeHidden,
    resolveToggleHotkey,
    TOGGLE_HOTKEY_STORAGE_KEY,
};

export type ExtensionSettings = InspectorSettings;

export const EXTENSION_SETTINGS_STORAGE_KEYS = [
    TOGGLE_HOTKEY_STORAGE_KEY,
    HIGHLIGHT_COLORS_STORAGE_KEY,
    HIGHLIGHT_FILL_STORAGE_KEY,
    HIGHLIGHT_STROKE_STORAGE_KEY,
    HIGHLIGHT_GUIDES_STORAGE_KEY,
    HIT_AREA_STORAGE_KEY,
    HIT_AREA_LEGACY_COLORS_STORAGE_KEY,
    MASK_OUTLINE_STORAGE_KEY,
    RULER_GUIDES_STORAGE_KEY,
    LIVE_REFRESH_INTERVAL_STORAGE_KEY,
    PICK_INCLUDE_HIDDEN_STORAGE_KEY,
    HOVER_HIGHLIGHT_STORAGE_KEY,
] as const;

async function writeSync(payload: Record<string, unknown>): Promise<void>
{
    await getExtensionStorageSync().set(payload);
}

export async function readExtensionSettings(): Promise<ExtensionSettings>
{
    const result = await getExtensionStorageSync().get([...EXTENSION_SETTINGS_STORAGE_KEYS]);

    return parseInspectorSettingsRecord(result);
}

export async function writeToggleHotkey(chord: HotkeyChord): Promise<void>
{
    await writeSync({ [TOGGLE_HOTKEY_STORAGE_KEY]: resolveToggleHotkey(chord) });
}

export async function writeHighlightColors(colors: HighlightColorSettings): Promise<void>
{
    await writeSync({
        [HIGHLIGHT_COLORS_STORAGE_KEY]: normalizeHighlightColors(colors),
    });
}

export async function resetHighlightColors(): Promise<HighlightColorSettings>
{
    const next = { ...DEFAULT_HIGHLIGHT_COLORS };

    await writeHighlightColors(next);

    return next;
}

export async function writeLiveRefreshInterval(seconds: number): Promise<number>
{
    const next = normalizeLiveRefreshInterval(seconds);

    await writeSync({
        [LIVE_REFRESH_INTERVAL_STORAGE_KEY]: next,
    });

    return next;
}

export async function writeHighlightGuides(settings: HighlightGuidesSettings): Promise<HighlightGuidesSettings>
{
    const next = normalizeHighlightGuides(settings);

    await writeSync({
        [HIGHLIGHT_GUIDES_STORAGE_KEY]: next,
    });

    return next;
}

export async function writeHitArea(settings: HitAreaSettings): Promise<HitAreaSettings>
{
    const next = normalizeHitArea(settings);

    await writeSync({
        [HIT_AREA_STORAGE_KEY]: next,
    });

    return next;
}

export async function resetHitArea(): Promise<HitAreaSettings>
{
    const next = { ...DEFAULT_HIT_AREA };

    await writeHitArea(next);

    return next;
}

export async function writeMaskOutline(settings: MaskOutlineSettings): Promise<MaskOutlineSettings>
{
    const next = normalizeMaskOutline(settings);

    await writeSync({
        [MASK_OUTLINE_STORAGE_KEY]: next,
    });

    return next;
}

export async function resetMaskOutline(): Promise<MaskOutlineSettings>
{
    const next = { ...DEFAULT_MASK_OUTLINE };

    await writeMaskOutline(next);

    return next;
}

export async function writeRulerGuides(settings: RulerGuidesSettings): Promise<RulerGuidesSettings>
{
    const next = normalizeRulerGuides(settings);

    await writeSync({
        [RULER_GUIDES_STORAGE_KEY]: next,
    });

    return next;
}

export async function resetRulerGuides(): Promise<RulerGuidesSettings>
{
    const next = { ...DEFAULT_RULER_GUIDES };

    await writeRulerGuides(next);

    return next;
}

export async function writePickIncludeHidden(value: boolean): Promise<boolean>
{
    const next = normalizePickIncludeHidden(value);

    await writeSync({
        [PICK_INCLUDE_HIDDEN_STORAGE_KEY]: next,
    });

    return next;
}

export async function writeHoverHighlight(value: boolean): Promise<boolean>
{
    const next = normalizeHoverHighlight(value);

    await writeSync({
        [HOVER_HIGHLIGHT_STORAGE_KEY]: next,
    });

    return next;
}

export async function syncExtensionSettingsToPage(): Promise<ExtensionSettings>
{
    try
    {
        return applyInspectorSettings(await readExtensionSettings());
    }
    catch
    {
        return applyInspectorSettings(defaultInspectorSettings());
    }
}
