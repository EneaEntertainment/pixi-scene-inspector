import { trackEdit } from '../../edit-history';
import { isNodeAlive } from '../../page-ops/pixi-node';
import {
    hasExposedTextureCache,
    nodeHasTexture,
    nodeTextureName,
    setNodeTextureByName,
} from '../../page-ops/texture';
import { textureTarget } from '../edit-targets';
import { createNumberField } from '../fields';
import { createFieldLabel, createFieldRoot, FIELD_CONTROL_FLEX } from '../fields/chrome';
import { createSection, guardSectionSync } from '../fields/section';
import { BUTTON_BG } from './constants';
import { openTexturePickerDialog } from './texture-picker';

import type { PixiNode } from '../../page-ops/pixi-node';
import type { NumberCommitInfo } from '../fields/number';
import type { NumberField, NumberFieldSpec } from '../fields/types';
import type { NumberPropertyKey } from './property-keys';
import type { TexturePickerDialog } from './texture-picker';

export type TextureSection = {
    root: HTMLElement;
    sync: (node: PixiNode | null, multi?: boolean) => void;
    destroy: () => void;
};

const NINE_SLICE_FIELDS: Array<NumberFieldSpec> = [
    { key: 'leftWidth', label: 'left', step: 1, dragAccel: 2, min: 0 },
    { key: 'rightWidth', label: 'right', step: 1, dragAccel: 2, min: 0 },
    { key: 'topHeight', label: 'top', step: 1, dragAccel: 2, min: 0 },
    { key: 'bottomHeight', label: 'bottom', step: 1, dragAccel: 2, min: 0 },
];

function readNineSliceValue(node: PixiNode, key: NumberPropertyKey): number | undefined
{
    if (key === 'leftWidth')
    {
        return typeof node.leftWidth === 'number' ? node.leftWidth : undefined;
    }

    if (key === 'rightWidth')
    {
        return typeof node.rightWidth === 'number' ? node.rightWidth : undefined;
    }

    if (key === 'topHeight')
    {
        return typeof node.topHeight === 'number' ? node.topHeight : undefined;
    }

    if (key === 'bottomHeight')
    {
        return typeof node.bottomHeight === 'number' ? node.bottomHeight : undefined;
    }

    return undefined;
}

function writeNineSliceValue(node: PixiNode, key: NumberPropertyKey, value: number)
{
    if (key === 'leftWidth')
    {
        node.leftWidth = value;

        return;
    }

    if (key === 'rightWidth')
    {
        node.rightWidth = value;

        return;
    }

    if (key === 'topHeight')
    {
        node.topHeight = value;

        return;
    }

    if (key === 'bottomHeight')
    {
        node.bottomHeight = value;
    }
}

function setTrackedTexture(node: PixiNode, name: string): boolean
{
    let applied = false;

    trackEdit(textureTarget(node), () =>
    {
        applied = setNodeTextureByName(node, name);
    });

    return applied;
}

export function createTextureSection(
    onExportClick: () => void,
    onCommitNumber?: (key: NumberPropertyKey, value: number, info: NumberCommitInfo) => void,
): TextureSection
{
    const ui = createSection('Texture', true, onExportClick);

    const textureRow = createFieldRoot();
    const textureLabel = createFieldLabel('texture');
    const controlWrap = document.createElement('div');
    const textureInput = document.createElement('input');
    const browseBtn = document.createElement('button');

    textureInput.type = 'text';
    textureInput.spellcheck = false;
    textureInput.setAttribute('aria-label', 'texture');

    Object.assign(controlWrap.style, {
        flex       : FIELD_CONTROL_FLEX,
        minWidth   : '0',
        display    : 'flex',
        alignItems : 'center',
        gap        : '4px',
    });

    Object.assign(textureInput.style, {
        flex         : '1',
        minWidth     : '0',
        height       : '22px',
        margin       : '0',
        padding      : '2px 6px',
        border       : '0',
        borderRadius : '3px',
        outline      : 'none',
        background   : '#545454',
        color        : '#e5e5e5',
        font         : 'inherit',
        fontSize     : '12px',
        boxSizing    : 'border-box',
    });

    browseBtn.type = 'button';
    browseBtn.textContent = '…';
    browseBtn.title = 'Browse texture cache';

    browseBtn.setAttribute('aria-label', 'Browse texture cache');

    Object.assign(browseBtn.style, {
        flexShrink     : '0',
        display        : 'none',
        alignItems     : 'center',
        justifyContent : 'center',
        width          : '22px',
        height         : '22px',
        margin         : '0',
        padding        : '0',
        border         : '0',
        borderRadius   : '3px',
        appearance     : 'none',
        background     : BUTTON_BG,
        color          : '#ffffff',
        font           : 'inherit',
        fontSize       : '12px',
        fontWeight     : '700',
        lineHeight     : '1',
        cursor         : 'pointer',
        boxSizing      : 'border-box',
    });

    controlWrap.append(textureInput, browseBtn);
    textureRow.append(textureLabel, controlWrap);
    ui.body.appendChild(textureRow);

    ui.root.style.display = 'none';

    let boundNode: PixiNode | null = null;
    let current = '';
    let focused = false;
    let activePicker: TexturePickerDialog | null = null;

    const nineSliceFields: Array<NumberField> = NINE_SLICE_FIELDS.map((spec) =>
    {
        const field = createNumberField(spec, (key, value, info) =>
        {
            if (!isNodeAlive(boundNode))
            {
                return;
            }

            const propKey = key as NumberPropertyKey;

            if (onCommitNumber)
            {
                onCommitNumber(propKey, value, info);

                return;
            }

            writeNineSliceValue(boundNode, propKey, value);
        });

        field.root.style.display = 'none';
        ui.body.appendChild(field.root);

        return field;
    });

    function syncChrome()
    {
        textureInput.style.background = focused ? '#222' : '#545454';
    }

    function syncBrowseVisibility()
    {
        const showBrowse = hasExposedTextureCache();

        browseBtn.style.display = showBrowse ? 'flex' : 'none';

        if (!showBrowse)
        {
            activePicker?.close();

            activePicker = null;
        }
    }

    function syncNineSliceFields(node: PixiNode | null)
    {
        for (let i = 0; i < nineSliceFields.length; i++)
        {
            const field = nineSliceFields[i];
            const key = NINE_SLICE_FIELDS[i].key as NumberPropertyKey;
            const value = node ? readNineSliceValue(node, key) : undefined;

            if (typeof value !== 'number')
            {
                field.root.style.display = 'none';

                continue;
            }

            field.root.style.display = 'flex';

            if (!field.isBusy())
            {
                field.setDisplay(value);
            }
        }
    }

    function hide()
    {
        boundNode = null;
        current = '';
        textureInput.value = '';
        focused = false;

        syncChrome();

        browseBtn.style.display = 'none';
        syncNineSliceFields(null);
        ui.root.style.display = 'none';
    }

    function commit(next: string)
    {
        const trimmed = next.trim();

        if (!isNodeAlive(boundNode))
        {
            hide();

            return;
        }

        if (trimmed === current)
        {
            textureInput.value = current;

            return;
        }

        const ok = setTrackedTexture(boundNode, trimmed);

        if (!ok)
        {
            textureInput.value = current;

            return;
        }

        current = nodeTextureName(boundNode);
        textureInput.value = current;
    }

    function syncNode(node: PixiNode | null, multi = false)
    {
        if (multi || !nodeHasTexture(node))
        {
            hide();

            return;
        }

        boundNode = node;

        syncBrowseVisibility();
        syncNineSliceFields(node);

        if (focused)
        {
            ui.root.style.display = 'block';

            ui.setExportEnabled(true);

            return;
        }

        current = nodeTextureName(node);
        textureInput.value = current;
        ui.root.style.display = 'block';

        ui.setExportEnabled(true);
    }

    function openPicker()
    {
        if (!isNodeAlive(boundNode) || !hasExposedTextureCache())
        {
            return;
        }

        activePicker?.close();

        activePicker = openTexturePickerDialog({
            currentName: current,

            onSelect: (name) =>
            {
                if (!isNodeAlive(boundNode))
                {
                    hide();

                    return;
                }

                const ok = setTrackedTexture(boundNode, name);

                if (!ok)
                {
                    return;
                }

                current = nodeTextureName(boundNode);
                textureInput.value = current;
            },

            onClose: () =>
            {
                activePicker = null;
            },
        });
    }

    textureInput.addEventListener('focus', () =>
    {
        focused = true;

        syncChrome();
        textureInput.select();
    });

    textureInput.addEventListener('blur', () =>
    {
        focused = false;

        syncChrome();
        commit(textureInput.value);
    });

    textureInput.addEventListener('keydown', (event) =>
    {
        if (event.key === 'Enter')
        {
            event.preventDefault();
            textureInput.blur();
        }
        else if (event.key === 'Escape')
        {
            event.preventDefault();

            textureInput.value = current;
            textureInput.blur();
        }
    });

    browseBtn.addEventListener('click', (event) =>
    {
        event.preventDefault();
        event.stopPropagation();
        browseBtn.blur();
        openPicker();
    });

    syncChrome();

    return {
        root: ui.root,

        sync: (node, multi) =>
        {
            guardSectionSync(hide, () =>
            {
                syncNode(node, multi);
            });
        },

        destroy: () =>
        {
            activePicker?.close();
            activePicker = null;

            for (const field of nineSliceFields)
            {
                field.destroy();
            }

            hide();
            ui.root.remove();
        },
    };
}
