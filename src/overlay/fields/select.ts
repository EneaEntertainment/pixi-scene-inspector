import { blurSelectOnEscape, createFieldLabel, createFieldRoot, SELECT_CONTROL_STYLE } from './chrome';

import type { FieldStringKey } from '../properties/keys';
import type { SelectField, SelectFieldSpec, SelectOption } from './types';

function optionsSignature(options: Array<SelectOption>): string
{
    return options.map((option) => `${option.value}\0${option.label}`).join('\n');
}

export function createSelectField(spec: SelectFieldSpec, onCommit: (key: FieldStringKey, value: string) => void): SelectField
{
    const root = createFieldRoot();
    const label = createFieldLabel(spec.label);
    const select = document.createElement('select');

    Object.assign(select.style, SELECT_CONTROL_STYLE);

    blurSelectOnEscape(select);

    const emptyOption = document.createElement('option');

    emptyOption.value = '';
    emptyOption.textContent = '';

    let busy = false;
    let focused = false;
    let current = '';
    let lastSignature = '';

    function resolveOptions(): Array<SelectOption>
    {
        return typeof spec.options === 'function' ? spec.options() : spec.options;
    }

    function rebuildOptions(next: string)
    {
        const options = resolveOptions();
        const signature = optionsSignature(options);

        if (signature === lastSignature && select.value === next && current === next)
        {
            return;
        }

        lastSignature = signature;
        current = next;
        select.replaceChildren();

        const showEmpty = spec.allowEmpty === true
            || next === ''
            || !options.some((option) => option.value === next);

        if (showEmpty)
        {
            select.appendChild(emptyOption);
        }

        for (const optionSpec of options)
        {
            const option = document.createElement('option');

            option.value = optionSpec.value;
            option.textContent = optionSpec.label;

            select.appendChild(option);
        }

        if (
            next !== ''
            && !options.some((option) => option.value === next)
        )
        {
            const custom = document.createElement('option');

            custom.value = next;
            custom.textContent = next;

            select.appendChild(custom);
        }

        select.value = next;
    }

    rebuildOptions('');
    root.appendChild(label);
    root.appendChild(select);

    select.addEventListener('focus', () =>
    {
        focused = true;
    });

    select.addEventListener('blur', () =>
    {
        focused = false;
    });

    select.addEventListener('change', () =>
    {
        busy = true;
        current = select.value;

        onCommit(spec.key, current);
        select.blur();

        queueMicrotask(() =>
        {
            busy = false;
        });
    });

    return {
        key: spec.key,
        root,

        setDisplay: (value) =>
        {
            if (busy || focused)
            {
                return;
            }

            rebuildOptions(typeof value === 'string' ? value : '');
        },

        isBusy: () => busy || focused,

        destroy: () =>
        {
            root.remove();
        },
    };
}
