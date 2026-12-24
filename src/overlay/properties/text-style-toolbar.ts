import { copyIconSvg, pasteIconSvg } from '../shell/panel-icons';

type TextStyleToolbarState = {
    canCopy: boolean;
    canPaste: boolean;
    copiedTypeName: string | undefined;
};

type TextStyleToolbar = {
    root: HTMLElement;
    sync: (state: TextStyleToolbarState) => void;
    flashCopied: () => void;
};

function createToolbarButton(label: string, iconHtml: string, onClick: () => void): HTMLButtonElement
{
    const button = document.createElement('button');

    button.type = 'button';
    button.innerHTML = `${iconHtml}<span>${label}</span>`;

    button.setAttribute('aria-label', label);

    Object.assign(button.style, {
        flex           : '1 1 0',
        minWidth       : '0',
        display        : 'flex',
        alignItems     : 'center',
        justifyContent : 'center',
        gap            : '6px',
        height         : '22px',
        padding        : '0 8px',
        border         : '1px solid #545454',
        borderRadius   : '3px',
        appearance     : 'none',
        background     : '#3d3d3d',
        color          : '#ddd',
        font           : 'inherit',
        fontSize       : '11px',
        cursor         : 'pointer',
        boxSizing      : 'border-box',
    });

    button.addEventListener('pointerenter', () =>
    {
        if (!button.disabled)
        {
            button.style.background = '#545454';
        }
    });

    button.addEventListener('pointerleave', () =>
    {
        button.style.background = '#3d3d3d';
    });

    button.addEventListener('pointerdown', (event) =>
    {
        event.stopPropagation();
    });

    button.addEventListener('click', (event) =>
    {
        event.preventDefault();
        event.stopPropagation();

        if (!button.disabled)
        {
            onClick();
        }

        button.blur();
    });

    return button;
}

function setButtonEnabled(button: HTMLButtonElement, enabled: boolean, title: string)
{
    button.disabled = !enabled;
    button.title = title;
    button.style.opacity = enabled ? '1' : '0.4';
    button.style.cursor = enabled ? 'pointer' : 'default';

    if (!enabled)
    {
        button.style.background = '#3d3d3d';
    }
}

function pasteTitle(state: TextStyleToolbarState): string
{
    if (state.copiedTypeName === undefined)
    {
        return 'Copy a text style first';
    }

    if (state.canPaste)
    {
        return `Paste style copied from ${state.copiedTypeName}`;
    }

    return `Copied style is from ${state.copiedTypeName}; paste requires the same node type`;
}

export function createTextStyleToolbar(onCopy: () => void, onPaste: () => void): TextStyleToolbar
{
    const root = document.createElement('div');

    Object.assign(root.style, {
        display : 'flex',
        gap     : '6px',
    });

    const copyBtn = createToolbarButton('Copy style', copyIconSvg(12), onCopy);
    const pasteBtn = createToolbarButton('Paste style', pasteIconSvg(12), onPaste);

    root.appendChild(copyBtn);
    root.appendChild(pasteBtn);

    let flash: Animation | null = null;

    return {
        root,

        sync: (state) =>
        {
            setButtonEnabled(
                copyBtn,
                state.canCopy,
                state.canCopy ? 'Copy text style' : 'Style of this node cannot be copied',
            );

            setButtonEnabled(pasteBtn, state.canPaste, pasteTitle(state));
        },

        flashCopied: () =>
        {
            flash?.cancel();

            flash = copyBtn.animate(
                [
                    { background: '#4772b3' },
                    { background: '#3d3d3d' },
                ],
                { duration: 350, easing: 'ease-out' },
            );
        },
    };
}
