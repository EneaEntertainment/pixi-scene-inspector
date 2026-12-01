import { decodeTextFieldValue, encodeTextFieldValue } from '../text/field-value';
import { createFieldLabel, createFieldRoot, FIELD_CONTROL_FLEX } from './chrome';

import type { FieldStringKey } from '../properties/keys';
import type { TextField, TextFieldSpec } from './types';

export function createTextField(spec: TextFieldSpec, onCommit: (key: FieldStringKey, value: string) => void): TextField
{
    const root = createFieldRoot();
    const label = createFieldLabel(spec.label);
    const input = document.createElement('input');
    const escapeBreaks = spec.key === 'text';

    input.type = 'text';
    input.spellcheck = false;
    input.readOnly = spec.readOnly === true;

    Object.assign(input.style, {
        flex         : FIELD_CONTROL_FLEX,
        minWidth     : '0',
        height       : '22px',
        margin       : '0',
        padding      : '2px 6px',
        border       : '0',
        borderRadius : '3px',
        outline      : 'none',
        background   : spec.readOnly === true ? '#3a3a3a' : '#545454',
        color        : '#e5e5e5',
        font         : 'inherit',
        fontSize     : '12px',
        boxSizing    : 'border-box',
        cursor       : spec.readOnly === true ? 'default' : 'text',
    });

    root.appendChild(label);
    root.appendChild(input);

    let current = '';
    let focused = false;
    const editable = spec.readOnly !== true;

    function toDisplay(value: string): string
    {
        return escapeBreaks ? encodeTextFieldValue(value) : value;
    }

    function fromDisplay(value: string): string
    {
        return escapeBreaks ? decodeTextFieldValue(value) : value;
    }

    function syncChrome()
    {
        if (!editable)
        {
            return;
        }

        input.style.background = focused ? '#222' : '#545454';
    }

    function commit(next: string)
    {
        if (!editable)
        {
            return;
        }

        current = next;
        input.value = next;

        onCommit(spec.key, fromDisplay(next));
    }

    if (editable)
    {
        input.addEventListener('focus', () =>
        {
            focused = true;

            syncChrome();
            input.select();
        });

        input.addEventListener('blur', () =>
        {
            focused = false;

            syncChrome();
            commit(input.value);
        });

        input.addEventListener('keydown', (event) =>
        {
            if (event.key === 'Enter')
            {
                event.preventDefault();
                input.blur();
            }
            else if (event.key === 'Escape')
            {
                event.preventDefault();

                input.value = current;

                input.blur();
            }
        });
    }

    syncChrome();

    return {
        key: spec.key,
        root,

        setDisplay: (value) =>
        {
            if (focused)
            {
                return;
            }

            const next = toDisplay(typeof value === 'string' ? value : '');

            current = next;
            input.value = next;
        },

        isBusy: () => focused,

        destroy: () =>
        {
            root.remove();
        },
    };
}
