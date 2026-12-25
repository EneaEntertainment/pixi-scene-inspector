import type { TextureInfo } from '../../page-ops/texture';

export type TextureInfoList = {
    root: HTMLElement;
    setInfo: (info: TextureInfo | null) => void;
    clear: () => void;
};

type InfoRow = {
    key: string;
    value: string;
};

type InfoItem = InfoRow | { separator: true };

function displayValue(value: string | number | undefined): string | undefined
{
    if (value === undefined)
    {
        return undefined;
    }

    if (typeof value === 'number')
    {
        if (!Number.isFinite(value))
        {
            return undefined;
        }

        return String(value);
    }

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
}

function isInfoRow(item: InfoItem): item is InfoRow
{
    return 'key' in item;
}

function infoRows(info: TextureInfo): Array<InfoItem>
{
    const rows: Array<InfoItem> = [];

    function push(key: string, value: string | number | undefined)
    {
        const text = displayValue(value);

        if (text === undefined)
        {
            return;
        }

        rows.push({ key, value: text });
    }

    push('width', info.width);
    push('height', info.height);
    push('format', info.format);
    push('mem', info.mem);
    push('mipmapLevels', info.mipmapLevels);
    push('minFilter', info.minFilter);
    push('magFilter', info.magFilter);

    if (info.wrap !== undefined)
    {
        push('wrap', info.wrap);
    }
    else
    {
        push('wrapS', info.wrapS);
        push('wrapT', info.wrapT);
        push('wrapR', info.wrapR);
    }

    push('anisotropy', info.anisotropy);
    push('internalFormat', info.internalFormat);

    const atlasStart = rows.length;

    push('atlas', info.atlas);
    push('frame.x', info.frameX);
    push('frame.y', info.frameY);
    push('frame.width', info.frameWidth);
    push('frame.height', info.frameHeight);

    if (rows.length > atlasStart)
    {
        rows.splice(atlasStart, 0, { separator: true });
    }

    return rows;
}

function createInfoRow(row: InfoRow): HTMLElement
{
    const root = document.createElement('div');
    const label = document.createElement('div');
    const value = document.createElement('div');

    Object.assign(root.style, {
        display        : 'flex',
        alignItems     : 'baseline',
        justifyContent : 'space-between',
        gap            : '8px',
        minHeight      : '18px',
        fontSize       : '11px',
        lineHeight     : '16px',
    });

    Object.assign(label.style, {
        flex         : '0 1 auto',
        minWidth     : '0',
        color        : '#cfcfcf',
        userSelect   : 'none',
        overflow     : 'hidden',
        textOverflow : 'ellipsis',
        whiteSpace   : 'nowrap',
    });

    Object.assign(value.style, {
        flex         : '1 1 auto',
        minWidth     : '0',
        color        : '#e5e5e5',
        textAlign    : 'right',
        overflow     : 'hidden',
        textOverflow : 'ellipsis',
        whiteSpace   : 'nowrap',
        userSelect   : 'text',
    });

    label.textContent = row.key;
    value.textContent = row.value;
    value.title = row.value;
    root.append(label, value);

    return root;
}

export function createTextureInfoSeparator(): HTMLElement
{
    const root = document.createElement('div');
    const before = document.createElement('div');
    const line = document.createElement('div');
    const after = document.createElement('div');

    Object.assign(root.style, {
        display       : 'flex',
        flexDirection : 'column',
        width         : '100%',
        boxSizing     : 'border-box',
    });

    Object.assign(before.style, {
        minHeight: '18px',
    });

    Object.assign(after.style, {
        minHeight: '18px',
    });

    Object.assign(line.style, {
        width      : '100%',
        height     : '1px',
        background : '#555',
        flexShrink : '0',
    });

    root.append(before, line, after);

    return root;
}

export function createTextureInfoList(): TextureInfoList
{
    const root = document.createElement('div');

    Object.assign(root.style, {
        display       : 'none',
        flexDirection : 'column',
        gap           : '2px',
        width         : '100%',
        boxSizing     : 'border-box',
        paddingTop    : '0',
    });

    root.setAttribute('aria-label', 'Texture info');

    function clear()
    {
        root.replaceChildren();
        root.style.display = 'none';
    }

    return {
        root,
        clear,

        setInfo: (info) =>
        {
            if (info === null)
            {
                clear();

                return;
            }

            const rows = infoRows(info);

            root.replaceChildren();

            if (rows.length === 0)
            {
                root.style.display = 'none';

                return;
            }

            for (const item of rows)
            {
                root.appendChild(isInfoRow(item) ? createInfoRow(item) : createTextureInfoSeparator());
            }

            root.style.display = 'flex';
        },
    };
}
