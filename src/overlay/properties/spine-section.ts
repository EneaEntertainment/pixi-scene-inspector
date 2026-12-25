import {
    spineAnimationEventKeys,
    spineAnimationNames,
    spineCanResume,
    spineCurrentSkinName,
    spinePause,
    spinePlay,
    spinePlaybackInfo,
    spineRelease,
    spineResume,
    spineSetAnimationSelection,
    spineSetLoop,
    spineSetSkin,
    spineSetTimeScale,
    spineSkinNames,
    spineStop,
    spineUnwatchEvents,
    spineWatchEvents,
} from '../../page-ops/spine';
import { typeNameOf } from '../../page-ops/types';
import { createNumberField } from '../fields';
import { blurSelectOnEscape, createFieldLabel, createFieldRoot, SELECT_CONTROL_STYLE } from '../fields/chrome';
import { createSection, guardSectionSync } from '../fields/section';
import { inspectorActiveElement } from '../ui-root';
import {
    createAnimationTransport,
    fillSelectOptions,
} from './animation-chrome';

import type { PixiNode } from '../../page-ops/pixi-node';
import type { SpineEventKey, SpineFiredEvent } from '../../page-ops/spine';
import type { NumberField, NumberFieldSpec } from '../fields/types';

export type SpineSection = {
    root: HTMLElement;
    sync: (node: PixiNode | null) => void;
    destroy: () => void;
};

const DOT_IDLE = '#6e6e6e';
const DOT_LIT = '#ffffff';
const DOT_LIT_MS = 220;

function formatTime(value: number): string
{
    return value.toFixed(2);
}

function sameEventTime(left: number, right: number): boolean
{
    return Math.abs(left - right) < 0.001;
}

function sameEventKeys(left: Array<SpineEventKey>, right: Array<SpineEventKey>): boolean
{
    if (left.length !== right.length)
    {
        return false;
    }

    for (let i = 0; i < left.length; i++)
    {
        if (left[i].name !== right[i].name || left[i].time !== right[i].time)
        {
            return false;
        }
    }

    return true;
}

function createEventsTable(): HTMLTableElement
{
    const table = document.createElement('table');

    Object.assign(table.style, {
        width          : '100%',
        borderCollapse : 'separate',
        borderSpacing  : '0',
        border         : '1px solid #555',
        borderRadius   : '3px',
        padding        : '4px 6px',
        boxSizing      : 'border-box',
        fontSize       : '12px',
        color          : '#e5e5e5',
    });

    table.setAttribute('aria-label', 'Spine events');

    return table;
}

function fillEventsTable(table: HTMLTableElement, keys: Array<SpineEventKey>)
{
    table.replaceChildren();

    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    const eventHead = document.createElement('th');
    const timeHead = document.createElement('th');

    eventHead.textContent = 'event';
    timeHead.textContent = 'time';

    for (const cell of [eventHead, timeHead])
    {
        Object.assign(cell.style, {
            padding      : '0 4px 2px',
            fontWeight   : '600',
            fontSize     : '11px',
            color        : '#cfcfcf',
            textAlign    : 'left',
            borderBottom : '1px solid #555',
        });
    }

    eventHead.style.paddingLeft = '17px';
    timeHead.style.textAlign = 'right';
    headRow.append(eventHead, timeHead);
    head.appendChild(headRow);

    const body = document.createElement('tbody');

    for (let i = 0; i < keys.length; i++)
    {
        const row = document.createElement('tr');
        const nameCell = document.createElement('td');
        const timeCell = document.createElement('td');
        const nameLine = document.createElement('span');
        const dot = document.createElement('span');
        const nameText = document.createElement('span');

        row.setAttribute('data-event-name', keys[i].name);
        row.setAttribute('data-event-time', String(keys[i].time));

        nameText.textContent = keys[i].name;
        timeCell.textContent = formatTime(keys[i].time);

        Object.assign(nameLine.style, {
            display    : 'inline-flex',
            alignItems : 'center',
            gap        : '6px',
        });

        Object.assign(dot.style, {
            width        : '7px',
            height       : '7px',
            borderRadius : '50%',
            background   : DOT_IDLE,
            flexShrink   : '0',
            transition   : 'background-color 80ms linear',
        });

        dot.setAttribute('aria-hidden', 'true');
        nameLine.append(dot, nameText);

        Object.assign(nameCell.style, {
            padding   : '2px 4px 0',
            textAlign : 'left',
        });

        nameCell.appendChild(nameLine);

        Object.assign(timeCell.style, {
            padding            : '2px 4px 0',
            textAlign          : 'right',
            fontVariantNumeric : 'tabular-nums',
        });

        row.append(nameCell, timeCell);
        body.appendChild(row);
    }

    table.append(head, body);
}

export function createSpineSection(onExportClick: () => void): SpineSection
{
    const ui = createSection('Animation', true, onExportClick);
    const transport = createAnimationTransport();

    const skinRow = createFieldRoot();
    const skinLabel = createFieldLabel('skin');
    const skinSelect = document.createElement('select');

    Object.assign(skinSelect.style, SELECT_CONTROL_STYLE);
    blurSelectOnEscape(skinSelect);

    skinRow.style.display = 'none';

    skinSelect.setAttribute('aria-label', 'skin');

    skinRow.append(skinLabel, skinSelect);

    const keysRow = document.createElement('div');
    const keysTable = createEventsTable();

    Object.assign(keysRow.style, {
        display   : 'none',
        marginTop : '16px',
    });

    keysRow.append(keysTable);

    ui.root.style.display = 'none';

    let boundNode: PixiNode | null = null;
    let optionNames: Array<string> = [];
    let skinOptionNames: Array<string> = [];
    let selected = '';
    let selectedSkin = '';
    let playing = false;
    let paused = false;
    let loop = false;
    let loopSynced = false;
    let lastKeys: Array<SpineEventKey> = [];
    const pulseTimers = new Map<HTMLElement, number>();

    const timeScaleSpec: NumberFieldSpec = {
        key       : 'animation.timeScale',
        label     : 'timeScale',
        step      : 0.1,
        dragAccel : 0.1,
        min       : 0,
    };

    const timeScaleField: NumberField = createNumberField(timeScaleSpec, (_key, value) =>
    {
        if (boundNode === null)
        {
            return;
        }

        spineSetTimeScale(boundNode, value);
    });

    timeScaleField.root.style.marginBottom = '16px';

    ui.body.append(skinRow, transport.row, timeScaleField.root, transport.controls, keysRow);

    function clearPulses()
    {
        for (const timer of pulseTimers.values())
        {
            window.clearTimeout(timer);
        }

        pulseTimers.clear();
    }

    function pulseEvent(fired: SpineFiredEvent)
    {
        const body = keysTable.tBodies[0];

        if (body === undefined)
        {
            return;
        }

        for (let i = 0; i < body.rows.length; i++)
        {
            const row = body.rows[i];
            const name = row.getAttribute('data-event-name');
            const timeText = row.getAttribute('data-event-time');
            const time = timeText === null ? Number.NaN : Number(timeText);

            if (name !== fired.name || !sameEventTime(time, fired.time))
            {
                continue;
            }

            const dot = row.querySelector('span[aria-hidden="true"]');

            if (!(dot instanceof HTMLElement))
            {
                continue;
            }

            const pending = pulseTimers.get(dot);

            if (pending !== undefined)
            {
                window.clearTimeout(pending);
            }

            dot.style.background = DOT_LIT;

            const timer = window.setTimeout(() =>
            {
                dot.style.background = DOT_IDLE;
                pulseTimers.delete(dot);
            }, DOT_LIT_MS);

            pulseTimers.set(dot, timer);
        }
    }

    function rememberSelection()
    {
        if (boundNode === null || selected === '')
        {
            return;
        }

        spineSetAnimationSelection(boundNode, selected, loop);
    }

    function renderControls()
    {
        transport.renderControls({ playing, loop });
    }

    function renderEventKeys()
    {
        if (boundNode === null || selected === '')
        {
            keysRow.style.display = 'none';
            lastKeys = [];
            clearPulses();
            keysTable.replaceChildren();

            if (boundNode !== null)
            {
                spineUnwatchEvents(boundNode);
            }

            return;
        }

        const keys = spineAnimationEventKeys(boundNode, selected);

        if (keys.length === 0)
        {
            keysRow.style.display = 'none';
            lastKeys = [];
            clearPulses();
            keysTable.replaceChildren();
            spineUnwatchEvents(boundNode);

            return;
        }

        keysRow.style.display = 'block';
        spineWatchEvents(boundNode, selected, pulseEvent);

        if (!sameEventKeys(keys, lastKeys))
        {
            lastKeys = keys;
            clearPulses();
            fillEventsTable(keysTable, keys);
        }
    }

    function onPlaybackComplete()
    {
        playing = false;
        paused = false;

        renderControls();
    }

    function playSelected()
    {
        if (boundNode === null)
        {
            return;
        }

        rememberSelection();

        const started = spinePlay(boundNode, selected, loop, onPlaybackComplete);

        playing = started;
        paused = false;

        renderControls();
        renderEventKeys();
    }

    function setOptions(names: Array<string>)
    {
        if (!names.includes(selected))
        {
            selected = names[0] ?? '';
        }

        fillSelectOptions(transport.select, names, selected, optionNames, (next) =>
        {
            optionNames = next;
        });
    }

    function setSkinOptions(names: Array<string>)
    {
        const onlyDefault = names.length === 1 && names[0] === 'default';

        if (names.length === 0 || onlyDefault)
        {
            selectedSkin = '';
            skinOptionNames = [];

            skinSelect.replaceChildren();

            skinRow.style.display = 'none';

            return;
        }

        skinRow.style.display = 'flex';

        if (!names.includes(selectedSkin))
        {
            selectedSkin = names[0] ?? '';
        }

        fillSelectOptions(skinSelect, names, selectedSkin, skinOptionNames, (next) =>
        {
            skinOptionNames = next;
        });
    }

    function hide()
    {
        if (boundNode !== null)
        {
            spineRelease(boundNode);

            boundNode = null;
        }

        playing = false;
        paused = false;
        loop = false;
        loopSynced = false;
        selected = '';
        selectedSkin = '';
        optionNames = [];
        skinOptionNames = [];
        lastKeys = [];
        clearPulses();
        skinRow.style.display = 'none';
        keysRow.style.display = 'none';
        keysTable.replaceChildren();
        ui.root.style.display = 'none';

        renderControls();
    }

    function syncNode(node: PixiNode | null)
    {
        if (node === null || typeNameOf(node) !== 'Spine')
        {
            hide();

            return;
        }

        const names = spineAnimationNames(node);

        if (names.length === 0)
        {
            hide();

            return;
        }

        if (node !== boundNode)
        {
            if (boundNode !== null)
            {
                spineRelease(boundNode);
            }

            boundNode = node;
            playing = false;
            paused = false;
            loop = false;
            loopSynced = false;
            selected = '';
            selectedSkin = '';
            lastKeys = [];
        }

        const info = spinePlaybackInfo(node);
        const skinNames = spineSkinNames(node);
        const editingAnimation = inspectorActiveElement() === transport.select;
        const editingSkin = inspectorActiveElement() === skinSelect;

        if (!editingAnimation)
        {
            if (info.animationName && names.includes(info.animationName))
            {
                selected = info.animationName;
            }
            else if (!names.includes(selected))
            {
                selected = names[0] ?? '';
            }
        }

        if (!editingSkin)
        {
            const currentSkin = spineCurrentSkinName(node);

            if (currentSkin && skinNames.includes(currentSkin))
            {
                selectedSkin = currentSkin;
            }
            else if (!skinNames.includes(selectedSkin))
            {
                selectedSkin = skinNames[0] ?? '';
            }
        }

        playing = info.playing;
        paused = info.paused;

        if (!loopSynced)
        {
            loop = info.animationName ? info.loop : false;
            loopSynced = true;
        }

        rememberSelection();

        ui.root.style.display = 'block';

        setSkinOptions(skinNames);
        setOptions(names);

        if (!timeScaleField.isBusy())
        {
            timeScaleField.setDisplay(info.timeScale);
        }

        renderControls();
        renderEventKeys();
    }

    skinSelect.addEventListener('change', () =>
    {
        selectedSkin = skinSelect.value;

        if (boundNode !== null)
        {
            spineSetSkin(boundNode, selectedSkin);
        }

        skinSelect.blur();
    });

    transport.select.addEventListener('change', () =>
    {
        selected = transport.select.value;

        playSelected();
        transport.select.blur();
    });

    transport.playBtn.addEventListener('click', () =>
    {
        if (boundNode === null)
        {
            return;
        }

        if (playing)
        {
            paused = spinePause(boundNode);
            playing = !paused;

            renderControls();

            return;
        }

        if (paused && spineCanResume(boundNode, selected) && spineResume(boundNode, loop))
        {
            playing = true;
            paused = false;

            renderControls();

            return;
        }

        playSelected();
    });

    transport.stopBtn.addEventListener('click', () =>
    {
        if (boundNode === null)
        {
            return;
        }

        const stopped = spineStop(boundNode);

        playing = false;
        paused = stopped;

        renderControls();
    });

    transport.loopBtn.addEventListener('click', () =>
    {
        loop = !loop;

        rememberSelection();

        if (boundNode !== null)
        {
            spineSetLoop(boundNode, loop);
        }

        renderControls();
    });

    renderControls();

    return {
        root: ui.root,

        sync: (node) =>
        {
            guardSectionSync(hide, () =>
            {
                syncNode(node);
            });
        },

        destroy: () =>
        {
            hide();
            timeScaleField.destroy();
            ui.root.remove();
        },
    };
}
