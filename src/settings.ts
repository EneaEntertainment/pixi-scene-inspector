import {
    readExtensionSettings,
    resetHighlightColors,
    resetHitArea,
    resetMaskOutline,
    resetRulerGuides,
    writeHighlightColors,
    writeHighlightGuides,
    writeHitArea,
    writeHoverHighlight,
    writeLiveRefreshInterval,
    writeMaskOutline,
    writePickIncludeHidden,
    writeRulerGuides,
    writeToggleHotkey,
} from './extension-settings';
import { DEFAULT_HIGHLIGHT_COLORS, normalizeHighlightAlpha, normalizeHighlightColor } from './highlight-colors';
import { DEFAULT_HIGHLIGHT_GUIDES } from './highlight-guides';
import { DEFAULT_HIT_AREA } from './hit-area-settings';
import { DEFAULT_TOGGLE_HOTKEY, formatHotkey, hotkeyFromKeyboardEvent } from './hotkey';
import { DEFAULT_HOVER_HIGHLIGHT } from './hover-highlight-settings';
import {
    DEFAULT_LIVE_REFRESH_INTERVAL_SEC,
    LIVE_REFRESH_INTERVAL_STEP,
    MAX_LIVE_REFRESH_INTERVAL_SEC,
    MIN_LIVE_REFRESH_INTERVAL_SEC,
    normalizeLiveRefreshInterval,
} from './live-refresh';
import { DEFAULT_MASK_OUTLINE } from './mask-outline-settings';
import { DEFAULT_PICK_INCLUDE_HIDDEN } from './pick-settings';
import { DEFAULT_RULER_GUIDES } from './ruler-guide-settings';

import type { HighlightColorSettings } from './highlight-colors';
import type { HighlightGuidesSettings } from './highlight-guides';
import type { HitAreaSettings } from './hit-area-settings';
import type { HotkeyChord } from './hotkey';
import type { MaskOutlineSettings } from './mask-outline-settings';
import type { RulerGuidesSettings } from './ruler-guide-settings';

function requireInput(id: string): HTMLInputElement
{
    const el = document.getElementById(id);

    if (!(el instanceof HTMLInputElement))
    {
        throw new Error(`settings markup missing: #${id}`);
    }

    return el;
}

function requireButton(id: string): HTMLButtonElement
{
    const el = document.getElementById(id);

    if (!(el instanceof HTMLButtonElement))
    {
        throw new Error(`settings markup missing: #${id}`);
    }

    return el;
}

function requireHtmlElement(id: string): HTMLElement
{
    const el = document.getElementById(id);

    if (!(el instanceof HTMLElement))
    {
        throw new Error(`settings markup missing: #${id}`);
    }

    return el;
}

const shortcutInput = requireInput('shortcut');
const resetButton = requireButton('reset');
const liveRefreshInput = requireInput('live-refresh-interval');
const liveRefreshValue = requireHtmlElement('live-refresh-value');
const highlightFillInput = requireInput('highlight-fill');
const highlightStrokeInput = requireInput('highlight-stroke');
const highlightFillAlphaInput = requireInput('highlight-fill-alpha');
const highlightFillDragAlphaInput = requireInput('highlight-fill-drag-alpha');
const highlightGuidesIdleInput = requireInput('highlight-guides-idle');
const highlightGuidesDragInput = requireInput('highlight-guides-drag');
const hitAreaEnabledInput = requireInput('hit-area-enabled');
const hitAreaStrokeInput = requireInput('hit-area-stroke');
const maskOutlineEnabledInput = requireInput('mask-outline-enabled');
const maskOutlineStrokeInput = requireInput('mask-outline-stroke');
const rulerGuidesColorInput = requireInput('ruler-guides-color');
const pickIncludeHiddenInput = requireInput('pick-include-hidden');
const hoverHighlightEnabledInput = requireInput('hover-highlight-enabled');
const resetColorsButton = requireButton('reset-colors');
const resetHitAreaButton = requireButton('reset-hit-area');
const resetMaskOutlineButton = requireButton('reset-mask-outline');
const resetRulerGuidesButton = requireButton('reset-ruler-guides');

let current: HotkeyChord = DEFAULT_TOGGLE_HOTKEY;
let currentColors: HighlightColorSettings = { ...DEFAULT_HIGHLIGHT_COLORS };
let currentHitArea: HitAreaSettings = { ...DEFAULT_HIT_AREA };
let currentMaskOutline: MaskOutlineSettings = { ...DEFAULT_MASK_OUTLINE };
let currentRulerGuides: RulerGuidesSettings = { ...DEFAULT_RULER_GUIDES };
let currentLiveRefresh = DEFAULT_LIVE_REFRESH_INTERVAL_SEC;
let currentHighlightGuides: HighlightGuidesSettings = { ...DEFAULT_HIGHLIGHT_GUIDES };
let currentPickIncludeHidden = DEFAULT_PICK_INCLUDE_HIDDEN;
let currentHoverHighlight = DEFAULT_HOVER_HIGHLIGHT;
let recording = false;

liveRefreshInput.min = String(MIN_LIVE_REFRESH_INTERVAL_SEC);
liveRefreshInput.max = String(MAX_LIVE_REFRESH_INTERVAL_SEC);
liveRefreshInput.step = String(LIVE_REFRESH_INTERVAL_STEP);

function formatLiveRefreshLabel(seconds: number): string
{
    if (seconds <= 0)
    {
        return 'Off';
    }

    const rounded = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);

    return `${rounded} s`;
}

function renderChord(chord: HotkeyChord)
{
    current = chord;
    shortcutInput.value = formatHotkey(chord);
}

function renderColors(colors: HighlightColorSettings)
{
    currentColors = colors;
    highlightFillInput.value = colors.fill;
    highlightStrokeInput.value = colors.stroke;
    highlightFillAlphaInput.value = String(colors.fillAlpha);
    highlightFillDragAlphaInput.value = String(colors.fillDragAlpha);
}

function renderLiveRefresh(seconds: number)
{
    currentLiveRefresh = normalizeLiveRefreshInterval(seconds);
    liveRefreshInput.value = String(currentLiveRefresh);
    liveRefreshValue.textContent = formatLiveRefreshLabel(currentLiveRefresh);
}

function renderHighlightGuides(settings: HighlightGuidesSettings)
{
    currentHighlightGuides = settings;
    highlightGuidesIdleInput.checked = settings.idle;
    highlightGuidesDragInput.checked = settings.drag;
}

function renderHitArea(settings: HitAreaSettings)
{
    currentHitArea = settings;
    hitAreaEnabledInput.checked = settings.enabled;
    hitAreaStrokeInput.value = settings.stroke;
}

function renderMaskOutline(settings: MaskOutlineSettings)
{
    currentMaskOutline = settings;
    maskOutlineEnabledInput.checked = settings.enabled;
    maskOutlineStrokeInput.value = settings.stroke;
}

function renderRulerGuides(settings: RulerGuidesSettings)
{
    currentRulerGuides = settings;
    rulerGuidesColorInput.value = settings.color;
}

function renderPickIncludeHidden(value: boolean)
{
    currentPickIncludeHidden = value;
    pickIncludeHiddenInput.checked = value;
}

function renderHoverHighlight(value: boolean)
{
    currentHoverHighlight = value;
    hoverHighlightEnabledInput.checked = value;
}

function setRecording(next: boolean)
{
    recording = next;
    shortcutInput.dataset.recording = next ? 'true' : 'false';
    shortcutInput.placeholder = next ? 'Press shortcut…' : '';
}

async function saveChord(chord: HotkeyChord)
{
    await writeToggleHotkey(chord);

    renderChord(chord);
    setRecording(false);
}

async function saveColors(colors: HighlightColorSettings)
{
    await writeHighlightColors(colors);

    currentColors = colors;
}

async function saveLiveRefresh(seconds: number)
{
    const next = await writeLiveRefreshInterval(seconds);

    renderLiveRefresh(next);
}

async function saveHighlightGuides(settings: HighlightGuidesSettings)
{
    const next = await writeHighlightGuides(settings);

    renderHighlightGuides(next);
}

async function saveHitArea(settings: HitAreaSettings)
{
    const next = await writeHitArea(settings);

    renderHitArea(next);
}

async function saveMaskOutline(settings: MaskOutlineSettings)
{
    const next = await writeMaskOutline(settings);

    renderMaskOutline(next);
}

async function saveRulerGuides(settings: RulerGuidesSettings)
{
    const next = await writeRulerGuides(settings);

    renderRulerGuides(next);
}

async function savePickIncludeHidden(value: boolean)
{
    const next = await writePickIncludeHidden(value);

    renderPickIncludeHidden(next);
}

async function saveHoverHighlight(value: boolean)
{
    const next = await writeHoverHighlight(value);

    renderHoverHighlight(next);
}

function guidesFromInputs(): HighlightGuidesSettings
{
    return {
        idle : highlightGuidesIdleInput.checked,
        drag : highlightGuidesDragInput.checked,
    };
}

shortcutInput.addEventListener('focus', () =>
{
    setRecording(true);
});

shortcutInput.addEventListener('blur', () =>
{
    if (recording)
    {
        setRecording(false);
        renderChord(current);
    }
});

shortcutInput.addEventListener('keydown', (event) =>
{
    if (!recording)
    {
        return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape')
    {
        setRecording(false);
        shortcutInput.blur();
        renderChord(current);

        return;
    }

    const chord = hotkeyFromKeyboardEvent(event);

    if (!chord)
    {
        return;
    }

    void saveChord(chord).catch(() => undefined);
});

resetButton.addEventListener('click', () =>
{
    void saveChord(DEFAULT_TOGGLE_HOTKEY).catch(() => undefined);
});

function colorsFromInputs(): HighlightColorSettings
{
    return {
        fill          : normalizeHighlightColor(highlightFillInput.value, currentColors.fill),
        stroke        : normalizeHighlightColor(highlightStrokeInput.value, currentColors.stroke),
        fillAlpha     : normalizeHighlightAlpha(highlightFillAlphaInput.value, currentColors.fillAlpha),
        fillDragAlpha : normalizeHighlightAlpha(highlightFillDragAlphaInput.value, currentColors.fillDragAlpha),
    };
}

function debouncedCommit(commit: () => void)
{
    let timer = 0;

    function queue()
    {
        if (timer !== 0)
        {
            window.clearTimeout(timer);
        }

        timer = window.setTimeout(() =>
        {
            timer = 0;

            commit();
        }, 150);
    }

    function flush()
    {
        if (timer !== 0)
        {
            window.clearTimeout(timer);

            timer = 0;
        }

        commit();
    }

    return { queue, flush };
}

function commitColors()
{
    void saveColors(colorsFromInputs()).catch(() =>
    {
        renderColors(currentColors);
    });
}

const colorSave = debouncedCommit(commitColors);

highlightFillInput.addEventListener('input', colorSave.queue);
highlightStrokeInput.addEventListener('input', colorSave.queue);
highlightFillInput.addEventListener('change', colorSave.flush);
highlightStrokeInput.addEventListener('change', colorSave.flush);
highlightFillAlphaInput.addEventListener('change', colorSave.flush);
highlightFillDragAlphaInput.addEventListener('change', colorSave.flush);

liveRefreshInput.addEventListener('input', () =>
{
    const preview = normalizeLiveRefreshInterval(Number(liveRefreshInput.value));

    liveRefreshInput.value = String(preview);
    liveRefreshValue.textContent = formatLiveRefreshLabel(preview);
});

liveRefreshInput.addEventListener('change', () =>
{
    void saveLiveRefresh(Number(liveRefreshInput.value)).catch(() =>
    {
        renderLiveRefresh(currentLiveRefresh);
    });
});

function onGuidesChange()
{
    void saveHighlightGuides(guidesFromInputs()).catch(() =>
    {
        renderHighlightGuides(currentHighlightGuides);
    });
}

highlightGuidesIdleInput.addEventListener('change', onGuidesChange);
highlightGuidesDragInput.addEventListener('change', onGuidesChange);

function hitAreaFromInputs(): HitAreaSettings
{
    return {
        enabled : hitAreaEnabledInput.checked,
        stroke  : normalizeHighlightColor(hitAreaStrokeInput.value, currentHitArea.stroke),
    };
}

function commitHitArea()
{
    void saveHitArea(hitAreaFromInputs()).catch(() =>
    {
        renderHitArea(currentHitArea);
    });
}

const hitAreaSave = debouncedCommit(commitHitArea);

hitAreaEnabledInput.addEventListener('change', commitHitArea);
hitAreaStrokeInput.addEventListener('input', hitAreaSave.queue);
hitAreaStrokeInput.addEventListener('change', hitAreaSave.flush);

resetHitAreaButton.addEventListener('click', () =>
{
    void resetHitArea()
        .then((settings) =>
        {
            renderHitArea(settings);
        })
        .catch(() => undefined);
});

function maskOutlineFromInputs(): MaskOutlineSettings
{
    return {
        enabled : maskOutlineEnabledInput.checked,
        stroke  : normalizeHighlightColor(maskOutlineStrokeInput.value, currentMaskOutline.stroke),
    };
}

function commitMaskOutline()
{
    void saveMaskOutline(maskOutlineFromInputs()).catch(() =>
    {
        renderMaskOutline(currentMaskOutline);
    });
}

const maskOutlineSave = debouncedCommit(commitMaskOutline);

maskOutlineEnabledInput.addEventListener('change', commitMaskOutline);
maskOutlineStrokeInput.addEventListener('input', maskOutlineSave.queue);
maskOutlineStrokeInput.addEventListener('change', maskOutlineSave.flush);

resetMaskOutlineButton.addEventListener('click', () =>
{
    void resetMaskOutline()
        .then((settings) =>
        {
            renderMaskOutline(settings);
        })
        .catch(() => undefined);
});

function rulerGuidesFromInputs(): RulerGuidesSettings
{
    return {
        color: normalizeHighlightColor(rulerGuidesColorInput.value, currentRulerGuides.color),
    };
}

function commitRulerGuides()
{
    void saveRulerGuides(rulerGuidesFromInputs()).catch(() =>
    {
        renderRulerGuides(currentRulerGuides);
    });
}

const rulerGuidesSave = debouncedCommit(commitRulerGuides);

rulerGuidesColorInput.addEventListener('input', rulerGuidesSave.queue);
rulerGuidesColorInput.addEventListener('change', rulerGuidesSave.flush);

resetRulerGuidesButton.addEventListener('click', () =>
{
    void resetRulerGuides()
        .then((settings) =>
        {
            renderRulerGuides(settings);
        })
        .catch(() => undefined);
});

pickIncludeHiddenInput.addEventListener('change', () =>
{
    void savePickIncludeHidden(pickIncludeHiddenInput.checked).catch(() =>
    {
        renderPickIncludeHidden(currentPickIncludeHidden);
    });
});

hoverHighlightEnabledInput.addEventListener('change', () =>
{
    void saveHoverHighlight(hoverHighlightEnabledInput.checked).catch(() =>
    {
        renderHoverHighlight(currentHoverHighlight);
    });
});

resetColorsButton.addEventListener('click', () =>
{
    void resetHighlightColors()
        .then((colors) =>
        {
            renderColors(colors);
        })
        .catch(() => undefined);
});

void readExtensionSettings()
    .then((settings) =>
    {
        renderChord(settings.toggleHotkey);
        renderColors(settings.highlightColors);
        renderHighlightGuides(settings.highlightGuides);
        renderHitArea(settings.hitArea);
        renderMaskOutline(settings.maskOutline);
        renderRulerGuides(settings.rulerGuides);
        renderLiveRefresh(settings.liveRefreshInterval);
        renderPickIncludeHidden(settings.pickIncludeHidden);
        renderHoverHighlight(settings.hoverHighlight);
    })
    .catch(() =>
    {
        renderChord(DEFAULT_TOGGLE_HOTKEY);
        renderColors(DEFAULT_HIGHLIGHT_COLORS);
        renderHighlightGuides(DEFAULT_HIGHLIGHT_GUIDES);
        renderHitArea(DEFAULT_HIT_AREA);
        renderMaskOutline(DEFAULT_MASK_OUTLINE);
        renderRulerGuides(DEFAULT_RULER_GUIDES);
        renderLiveRefresh(DEFAULT_LIVE_REFRESH_INTERVAL_SEC);
        renderPickIncludeHidden(DEFAULT_PICK_INCLUDE_HIDDEN);
        renderHoverHighlight(DEFAULT_HOVER_HIGHLIGHT);
    });
