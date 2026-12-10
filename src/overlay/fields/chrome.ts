export const FIELD_ROW_STYLE: Record<string, string> = {
    display    : 'flex',
    alignItems : 'center',
    gap        : '8px',
    minHeight  : '22px',
};

export const FIELD_LABEL_STYLE: Record<string, string> = {
    flex         : '1',
    minWidth     : '0',
    overflow     : 'hidden',
    textOverflow : 'ellipsis',
    whiteSpace   : 'nowrap',
    textAlign    : 'right',
    fontSize     : '11px',
    color        : '#cfcfcf',
    userSelect   : 'none',
};

export const FIELD_CONTROL_FLEX = '2';

export const SELECT_CONTROL_STYLE: Record<string, string> = {
    flex         : FIELD_CONTROL_FLEX,
    minWidth     : '0',
    height       : '22px',
    margin       : '0',
    padding      : '0 4px',
    border       : '0',
    borderRadius : '3px',
    outline      : 'none',
    background   : '#2a2a2a',
    color        : '#e5e5e5',
    font         : 'inherit',
    fontSize     : '12px',
    boxSizing    : 'border-box',
    cursor       : 'pointer',
};

export function blurSelectOnEscape(select: HTMLSelectElement)
{
    select.addEventListener('keydown', (event) =>
    {
        if (event.key !== 'Escape')
        {
            return;
        }

        event.preventDefault();
        select.blur();
    });
}

export function createFieldLabel(text: string): HTMLElement
{
    const label = document.createElement('div');

    label.textContent = text;

    Object.assign(label.style, FIELD_LABEL_STYLE);

    return label;
}

export function createFieldRoot(): HTMLElement
{
    const root = document.createElement('div');

    Object.assign(root.style, FIELD_ROW_STYLE);

    return root;
}
