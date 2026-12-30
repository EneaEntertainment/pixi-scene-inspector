import { listManagedGpuBuffers } from '../../page-ops/gpu-buffers';
import { applyRendererInfo, readRendererInfo } from '../../page-ops/renderer-info';
import {
    formatSize,
    listManagedGpuTextures,
    paintTexturePreviewFit,
    paintTexturePreviewFull,
} from '../../page-ops/texture';
import { attachPointerDrag } from '../shell/pointer-drag';
import { cssColorToHex6 } from '../text/colors';
import { Z_INDEX } from './constants';
import { createTextureInfoSeparator } from './texture-info-list';

import type { GpuBufferRow, GpuBufferSnapshot } from '../../page-ops/gpu-buffers';
import type { RendererInfoRow } from '../../page-ops/renderer-info';
import type { GpuTextureRow, GpuTextureSnapshot } from '../../page-ops/texture';

export type GpuTexturesPane = {
    root: HTMLElement;
    start: () => void;
    stop: () => void;
    destroy: () => void;
};

const POLL_MS = 500;

const EDIT_INPUT_WIDTH = '70px';

const TABLE_COLUMNS = ['name', 'size', 'format', 'mem', 'mipmaps'] as const;

const BUFFER_TABLE_COLUMNS = ['name', 'usage', 'mem'] as const;

const COLUMN_MIN_WIDTH = 40;
const NAME_MIN_WIDTH = 96;
const CELL_PAD_X = 16;
const RESIZE_HANDLE_PX = 7;
const PREVIEW_MAX = 160;
const PREVIEW_GAP = 8;
const PREVIEW_TAB_REVOKE_MS = 60_000;

type TableColumn = typeof TABLE_COLUMNS[number];

type BufferTableColumn = typeof BUFFER_TABLE_COLUMNS[number];

function createTableElement(): HTMLTableElement
{
    const table = document.createElement('table');

    Object.assign(table.style, {
        tableLayout    : 'fixed',
        borderCollapse : 'collapse',
        fontSize       : '12px',
        color          : '#ddd',
    });

    return table;
}

function createColGroup(table: HTMLTableElement, columnCount: number): Array<HTMLTableColElement>
{
    const group = document.createElement('colgroup');
    const cols: Array<HTMLTableColElement> = [];

    for (let i = 0; i < columnCount; i++)
    {
        const col = document.createElement('col');

        group.appendChild(col);
        cols.push(col);
    }

    table.appendChild(group);

    return cols;
}

function applyColWidths(
    cols: Array<HTMLTableColElement>,
    table: HTMLTableElement,
    widths: Array<number>,
)
{
    let sum = 0;

    for (let i = 0; i < cols.length; i++)
    {
        const col = cols[i];
        const width = widths[i];

        if (col === undefined || width === undefined)
        {
            continue;
        }

        col.style.width = `${width}px`;
        sum += width;
    }

    table.style.width = `${sum}px`;
}

type InfoField = {
    key: string;
    edit: RendererInfoRow['edit'];
    root: HTMLElement;
    isBusy: () => boolean;
    setDisplay: (value: string) => void;
};

function createInfoRoot(): HTMLElement
{
    const root = document.createElement('div');

    Object.assign(root.style, {
        display        : 'flex',
        alignItems     : 'center',
        justifyContent : 'space-between',
        gap            : '8px',
        minHeight      : '22px',
        fontSize       : '11px',
        lineHeight     : '16px',
    });

    return root;
}

function createInfoLabel(key: string): HTMLElement
{
    const label = document.createElement('div');

    Object.assign(label.style, {
        flex         : '0 1 auto',
        minWidth     : '0',
        color        : '#cfcfcf',
        userSelect   : 'none',
        overflow     : 'hidden',
        textOverflow : 'ellipsis',
        whiteSpace   : 'nowrap',
    });

    label.textContent = key;

    return label;
}

function createReadRow(row: RendererInfoRow): InfoField
{
    const root = createInfoRoot();
    const label = createInfoLabel(row.key);
    const value = document.createElement('div');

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

    value.textContent = row.value;
    value.title = row.value;
    root.append(label, value);

    return {
        key        : row.key,
        edit       : undefined,
        root,
        isBusy     : () => false,
        setDisplay : (next) =>
        {
            value.textContent = next;
            value.title = next;
        },
    };
}

function createColorRow(row: RendererInfoRow): InfoField
{
    const root = createInfoRoot();
    const label = createInfoLabel(row.key);
    const valueWrap = document.createElement('div');
    const swatchWrap = document.createElement('label');
    const swatch = document.createElement('input');
    const input = document.createElement('input');

    Object.assign(valueWrap.style, {
        flex       : '0 0 auto',
        minWidth   : '0',
        marginLeft : 'auto',
        display    : 'flex',
        alignItems : 'center',
        gap        : '6px',
    });

    Object.assign(swatchWrap.style, {
        position     : 'relative',
        width        : '22px',
        height       : '22px',
        flex         : '0 0 auto',
        borderRadius : '3px',
        overflow     : 'hidden',
        border       : '1px solid #1f1f1f',
        boxSizing    : 'border-box',
        cursor       : 'pointer',
        background   : '#545454',
    });

    swatch.type = 'color';
    swatch.value = '#000000';

    Object.assign(swatch.style, {
        position   : 'absolute',
        inset      : '0',
        width      : '100%',
        height     : '100%',
        margin     : '0',
        padding    : '0',
        border     : '0',
        outline    : 'none',
        cursor     : 'pointer',
        background : 'transparent',
    });

    input.type = 'text';
    input.spellcheck = false;

    Object.assign(input.style, {
        flex         : '0 0 auto',
        width        : EDIT_INPUT_WIDTH,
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
        fontSize     : '11px',
        textAlign    : 'right',
        boxSizing    : 'border-box',
    });

    swatchWrap.appendChild(swatch);
    valueWrap.append(swatchWrap, input);
    root.append(label, valueWrap);

    let current = row.value;
    let focused = false;
    let picking = false;

    function syncSwatch(value: string)
    {
        const hex = cssColorToHex6(value);

        if (hex !== null)
        {
            swatch.value = hex;
        }
    }

    function commit(next: string)
    {
        const hex = cssColorToHex6(next);

        if (hex === null)
        {
            input.value = current;
            syncSwatch(current);

            return;
        }

        if (!applyRendererInfo(row.key, hex))
        {
            input.value = current;
            syncSwatch(current);

            return;
        }

        current = hex;
        input.value = hex;
        syncSwatch(hex);
    }

    input.addEventListener('focus', () =>
    {
        focused = true;
        input.style.background = '#222';
        input.select();
    });

    input.addEventListener('blur', () =>
    {
        focused = false;
        input.style.background = '#545454';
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

    swatch.addEventListener('input', () =>
    {
        picking = true;
        commit(swatch.value);

        queueMicrotask(() =>
        {
            picking = false;
        });
    });

    input.value = row.value;
    syncSwatch(row.value);

    return {
        key        : row.key,
        edit       : 'color',
        root,
        isBusy     : () => focused || picking,
        setDisplay : (next) =>
        {
            if (focused || picking)
            {
                return;
            }

            current = next;
            input.value = next;
            syncSwatch(next);
        },
    };
}

function createBooleanRow(row: RendererInfoRow): InfoField
{
    const root = createInfoRoot();
    const label = createInfoLabel(row.key);
    const checkbox = document.createElement('input');

    checkbox.type = 'checkbox';
    checkbox.checked = row.value === 'true';

    Object.assign(checkbox.style, {
        width       : '14px',
        height      : '14px',
        margin      : '0',
        accentColor : '#4772b3',
        cursor      : 'pointer',
        flex        : '0 0 auto',
    });

    root.append(label, checkbox);

    let busy = false;

    checkbox.addEventListener('change', () =>
    {
        busy = true;
        applyRendererInfo(row.key, checkbox.checked);
        checkbox.blur();

        queueMicrotask(() =>
        {
            busy = false;
        });
    });

    return {
        key        : row.key,
        edit       : 'boolean',
        root,
        isBusy     : () => busy,
        setDisplay : (next) =>
        {
            if (busy)
            {
                return;
            }

            checkbox.checked = next === 'true';
        },
    };
}

function createNumberRow(row: RendererInfoRow): InfoField
{
    const root = createInfoRoot();
    const label = createInfoLabel(row.key);
    const input = document.createElement('input');

    input.type = 'text';
    input.spellcheck = false;
    input.value = row.value;

    Object.assign(input.style, {
        flex         : '0 0 auto',
        width        : EDIT_INPUT_WIDTH,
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
        fontSize     : '11px',
        textAlign    : 'right',
        boxSizing    : 'border-box',
    });

    root.append(label, input);

    let current = row.value;
    let focused = false;

    function commit()
    {
        const next = Number(input.value);

        if (!Number.isFinite(next) || !applyRendererInfo(row.key, next))
        {
            input.value = current;

            return;
        }

        current = String(next);
        input.value = current;
    }

    input.addEventListener('focus', () =>
    {
        focused = true;
        input.style.background = '#222';
        input.select();
    });

    input.addEventListener('blur', () =>
    {
        focused = false;
        input.style.background = '#545454';
        commit();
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

    return {
        key        : row.key,
        edit       : 'number',
        root,
        isBusy     : () => focused,
        setDisplay : (next) =>
        {
            if (focused)
            {
                return;
            }

            current = next;
            input.value = next;
        },
    };
}

function createInfoField(row: RendererInfoRow): InfoField
{
    if (row.edit === 'color')
    {
        return createColorRow(row);
    }

    if (row.edit === 'boolean')
    {
        return createBooleanRow(row);
    }

    if (row.edit === 'number')
    {
        return createNumberRow(row);
    }

    return createReadRow(row);
}

function sizeText(row: GpuTextureRow): string
{
    if (row.width === undefined || row.height === undefined)
    {
        return '';
    }

    return `${row.width} x ${row.height}`;
}

function cellText(row: GpuTextureRow, column: typeof TABLE_COLUMNS[number]): string
{
    if (column === 'name')
    {
        return row.name;
    }

    if (column === 'size')
    {
        return sizeText(row);
    }

    if (column === 'format')
    {
        return row.format ?? '';
    }

    if (column === 'mem')
    {
        return row.mem ?? '';
    }

    return row.mipmapLevels === undefined ? '' : String(row.mipmapLevels);
}

function totalsText(snapshot: GpuTextureSnapshot): string
{
    const total = snapshot.baseBytes + snapshot.mipmapBytes;
    const noun = snapshot.count === 1 ? 'texture' : 'textures';

    return `${snapshot.count} ${noun} · ${formatSize(snapshot.baseBytes)}`
        + ` + ${formatSize(snapshot.mipmapBytes)} mipmaps = ${formatSize(total)}`;
}

function bufferCellText(row: GpuBufferRow, column: BufferTableColumn): string
{
    if (column === 'name')
    {
        return row.name;
    }

    if (column === 'usage')
    {
        return row.usage;
    }

    return row.mem;
}

function bufferTotalsText(snapshot: GpuBufferSnapshot): string
{
    const noun = snapshot.count === 1 ? 'buffer' : 'buffers';

    return `${snapshot.count} ${noun} · ${formatSize(snapshot.bytes)}`;
}

function bufferUidSignature(rows: Array<GpuBufferRow>): string
{
    return rows.map((row) => String(row.uid ?? row.name)).join('\n');
}

function uidSignature(rows: Array<GpuTextureRow>): string
{
    return rows.map((row) => String(row.uid ?? row.name)).join('\n');
}

export function createGpuTexturesPane(): GpuTexturesPane
{
    const root = document.createElement('div');
    const infoSection = document.createElement('div');
    const infoTitle = document.createElement('div');
    const infoList = document.createElement('div');
    const infoTitleSpacer = document.createElement('div');
    const totalsSeparator = createTextureInfoSeparator();
    const totals = document.createElement('div');
    const tableSeparator = createTextureInfoSeparator();
    const tableWrap = document.createElement('div');
    const headerBar = document.createElement('div');
    const headerTable = createTableElement();
    const bodyScroll = document.createElement('div');
    const table = createTableElement();
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const tbody = document.createElement('tbody');
    const previewPopup = document.createElement('div');
    const previewCanvas = document.createElement('canvas');
    const headerCols = createColGroup(headerTable, TABLE_COLUMNS.length);
    const bodyCols = createColGroup(table, TABLE_COLUMNS.length);
    const columnWidths: Array<number> = TABLE_COLUMNS.map(() => COLUMN_MIN_WIDTH);
    const dragCleanups: Array<() => void> = [];
    const resizeHandles: Array<{
        handle: HTMLElement;
        columnIndex: number;
        column: TableColumn;
    }> = [];
    const bufferTotalsSeparator = createTextureInfoSeparator();
    const bufferTotals = document.createElement('div');
    const bufferTableSeparator = createTextureInfoSeparator();
    const bufferTableWrap = document.createElement('div');
    const bufferHeaderBar = document.createElement('div');
    const bufferHeaderTable = createTableElement();
    const bufferBodyScroll = document.createElement('div');
    const bufferTable = createTableElement();
    const bufferThead = document.createElement('thead');
    const bufferHeaderRow = document.createElement('tr');
    const bufferTbody = document.createElement('tbody');
    const bufferHeaderCols = createColGroup(bufferHeaderTable, BUFFER_TABLE_COLUMNS.length);
    const bufferBodyCols = createColGroup(bufferTable, BUFFER_TABLE_COLUMNS.length);
    const bufferColumnWidths: Array<number> = BUFFER_TABLE_COLUMNS.map(() => COLUMN_MIN_WIDTH);
    const bufferResizeHandles: Array<{
        handle: HTMLElement;
        columnIndex: number;
        column: BufferTableColumn;
    }> = [];
    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');

    Object.assign(root.style, {
        display       : 'none',
        flexDirection : 'column',
        flex          : '0 0 auto',
        minHeight     : '100%',
        minWidth      : '0',
        overflow      : 'visible',
        boxSizing     : 'border-box',
        background    : '#303030',
        color         : '#ddd',
        fontSize      : '12px',
    });

    root.setAttribute('role', 'tabpanel');
    root.setAttribute('aria-label', 'GPU Textures');

    Object.assign(infoSection.style, {
        flexShrink    : '0',
        display       : 'flex',
        flexDirection : 'column',
        gap           : '4px',
        padding       : '8px 8px 0',
        boxSizing     : 'border-box',
    });

    Object.assign(infoTitle.style, {
        fontSize   : '12px',
        fontWeight : '600',
        color      : '#e5e5e5',
        userSelect : 'none',
    });

    infoTitle.textContent = 'Renderer Info';

    Object.assign(infoTitleSpacer.style, {
        minHeight  : '18px',
        flexShrink : '0',
    });

    infoTitleSpacer.setAttribute('aria-hidden', 'true');

    Object.assign(infoList.style, {
        display       : 'flex',
        flexDirection : 'column',
        gap           : '2px',
        width         : '100%',
        boxSizing     : 'border-box',
    });

    infoList.setAttribute('aria-label', 'Renderer info');

    totalsSeparator.style.flexShrink = '0';
    tableSeparator.style.flexShrink = '0';
    bufferTotalsSeparator.style.flexShrink = '0';
    bufferTableSeparator.style.flexShrink = '0';

    Object.assign(totals.style, {
        flexShrink : '0',
        padding    : '0 8px',
        boxSizing  : 'border-box',
        color      : '#e5e5e5',
        fontSize   : '11px',
        lineHeight : '16px',
        userSelect : 'text',
    });

    Object.assign(bufferTotals.style, {
        flexShrink : '0',
        padding    : '0 8px',
        boxSizing  : 'border-box',
        color      : '#e5e5e5',
        fontSize   : '11px',
        lineHeight : '16px',
        userSelect : 'text',
    });

    Object.assign(tableWrap.style, {
        flexShrink : '0',
        minWidth   : '0',
        overflow   : 'visible',
        boxSizing  : 'border-box',
    });

    Object.assign(bufferTableWrap.style, {
        flexShrink : '0',
        minWidth   : '0',
        overflow   : 'visible',
        boxSizing  : 'border-box',
    });

    Object.assign(headerBar.style, {
        position   : 'sticky',
        top        : '0',
        zIndex     : '2',
        overflow   : 'hidden',
        background : '#2a2a2a',
    });

    Object.assign(bufferHeaderBar.style, {
        position   : 'sticky',
        top        : '0',
        zIndex     : '2',
        overflow   : 'hidden',
        background : '#2a2a2a',
    });

    Object.assign(bodyScroll.style, {
        overflowX          : 'auto',
        overflowY          : 'hidden',
        overscrollBehavior : 'contain',
    });

    Object.assign(bufferBodyScroll.style, {
        overflowX          : 'auto',
        overflowY          : 'hidden',
        overscrollBehavior : 'contain',
    });

    for (let columnIndex = 0; columnIndex < TABLE_COLUMNS.length; columnIndex++)
    {
        const column = TABLE_COLUMNS[columnIndex];

        if (column === undefined)
        {
            continue;
        }

        const th = document.createElement('th');
        const handle = document.createElement('div');

        th.scope = 'col';

        Object.assign(th.style, {
            position     : 'relative',
            textAlign    : column === 'name' ? 'left' : 'right',
            padding      : '4px 8px',
            background   : '#2a2a2a',
            color        : '#cfcfcf',
            fontWeight   : '600',
            borderBottom : '1px solid #3a3a3a',
            whiteSpace   : 'nowrap',
            overflow     : 'hidden',
            textOverflow : 'ellipsis',
            userSelect   : 'none',
            boxSizing    : 'border-box',
        });

        const label = document.createElement('span');

        label.textContent = column;
        th.appendChild(label);

        Object.assign(handle.style, {
            position : 'absolute',
            top      : '0',
            right    : columnIndex === TABLE_COLUMNS.length - 1 ? '0' : `-${Math.floor(RESIZE_HANDLE_PX / 2)}px`,
            width    : `${RESIZE_HANDLE_PX}px`,
            height   : '100%',
            cursor   : 'col-resize',
            zIndex   : '3',
        });

        handle.setAttribute('aria-label', `Resize ${column}`);
        th.appendChild(handle);
        headerRow.appendChild(th);
        resizeHandles.push({ handle, columnIndex, column });
    }

    thead.appendChild(headerRow);
    headerTable.appendChild(thead);
    table.appendChild(tbody);
    headerBar.appendChild(headerTable);
    bodyScroll.appendChild(table);

    for (let columnIndex = 0; columnIndex < BUFFER_TABLE_COLUMNS.length; columnIndex++)
    {
        const column = BUFFER_TABLE_COLUMNS[columnIndex];

        if (column === undefined)
        {
            continue;
        }

        const th = document.createElement('th');
        const handle = document.createElement('div');

        th.scope = 'col';

        Object.assign(th.style, {
            position     : 'relative',
            textAlign    : column === 'name' ? 'left' : 'right',
            padding      : '4px 8px',
            background   : '#2a2a2a',
            color        : '#cfcfcf',
            fontWeight   : '600',
            borderBottom : '1px solid #3a3a3a',
            whiteSpace   : 'nowrap',
            overflow     : 'hidden',
            textOverflow : 'ellipsis',
            userSelect   : 'none',
            boxSizing    : 'border-box',
        });

        const label = document.createElement('span');

        label.textContent = column;
        th.appendChild(label);

        Object.assign(handle.style, {
            position : 'absolute',
            top      : '0',
            right    : columnIndex === BUFFER_TABLE_COLUMNS.length - 1 ? '0' : `-${Math.floor(RESIZE_HANDLE_PX / 2)}px`,
            width    : `${RESIZE_HANDLE_PX}px`,
            height   : '100%',
            cursor   : 'col-resize',
            zIndex   : '3',
        });

        handle.setAttribute('aria-label', `Resize ${column}`);
        th.appendChild(handle);
        bufferHeaderRow.appendChild(th);
        bufferResizeHandles.push({ handle, columnIndex, column });
    }

    bufferThead.appendChild(bufferHeaderRow);
    bufferHeaderTable.appendChild(bufferThead);
    bufferTable.appendChild(bufferTbody);
    bufferHeaderBar.appendChild(bufferHeaderTable);
    bufferBodyScroll.appendChild(bufferTable);
    bufferTableWrap.append(bufferHeaderBar, bufferBodyScroll);

    Object.assign(previewPopup.style, {
        display       : 'none',
        position      : 'fixed',
        zIndex        : Z_INDEX,
        padding       : '4px',
        background    : '#1e1e1e',
        border        : '1px solid #555',
        borderRadius  : '4px',
        boxShadow     : '0 4px 16px rgba(0, 0, 0, 0.45)',
        pointerEvents : 'none',
        boxSizing     : 'border-box',
    });

    previewPopup.setAttribute('aria-hidden', 'true');

    Object.assign(previewCanvas.style, {
        display         : 'block',
        backgroundColor : '#1a1a1a',
        backgroundImage : 'linear-gradient(45deg, #2a2a2a 25%, transparent 25%),'
            + ' linear-gradient(-45deg, #2a2a2a 25%, transparent 25%),'
            + ' linear-gradient(45deg, transparent 75%, #2a2a2a 75%),'
            + ' linear-gradient(-45deg, transparent 75%, #2a2a2a 75%)',
        backgroundSize     : '16px 16px',
        backgroundPosition : '0 0, 0 8px, 8px -8px, -8px 0',
    });

    previewPopup.appendChild(previewCanvas);

    infoSection.append(infoTitle, infoTitleSpacer, infoList);
    tableWrap.append(headerBar, bodyScroll);
    root.append(
        infoSection,
        totalsSeparator,
        totals,
        tableSeparator,
        tableWrap,
        bufferTotalsSeparator,
        bufferTotals,
        bufferTableSeparator,
        bufferTableWrap,
    );

    bodyScroll.addEventListener('scroll', () =>
    {
        headerBar.scrollLeft = bodyScroll.scrollLeft;
    });

    bufferBodyScroll.addEventListener('scroll', () =>
    {
        bufferHeaderBar.scrollLeft = bufferBodyScroll.scrollLeft;
    });

    let timer: number | null = null;
    let lastSignature = '';
    let lastBufferSignature = '';
    let lastInfoSignature = '';
    let infoFields: Array<InfoField> = [];
    let lastRows: Array<GpuTextureRow> = [];
    let lastBufferRows: Array<GpuBufferRow> = [];
    let columnsUserResized = false;
    let bufferColumnsUserResized = false;
    let lastFitSignature = '';
    let lastBufferFitSignature = '';
    let hoverRow: HTMLTableRowElement | null = null;

    function previewHost(): Node
    {
        const rootNode = root.getRootNode();

        if (rootNode instanceof ShadowRoot)
        {
            return rootNode;
        }

        return document.body;
    }

    function hidePreview()
    {
        hoverRow = null;
        previewPopup.style.display = 'none';
        previewPopup.remove();
    }

    function placePreview(row: HTMLTableRowElement)
    {
        const rect = row.getBoundingClientRect();
        const width = previewPopup.offsetWidth;
        const height = previewPopup.offsetHeight;
        let left = rect.left - width - PREVIEW_GAP;

        if (left < PREVIEW_GAP)
        {
            left = Math.min(
                rect.right + PREVIEW_GAP,
                window.innerWidth - width - PREVIEW_GAP,
            );
        }

        let top = rect.top + ((rect.height - height) / 2);

        top = Math.max(PREVIEW_GAP, Math.min(top, window.innerHeight - height - PREVIEW_GAP));
        previewPopup.style.left = `${Math.round(left)}px`;
        previewPopup.style.top = `${Math.round(top)}px`;
    }

    function showPreview(row: HTMLTableRowElement)
    {
        const entry = lastRows[row.sectionRowIndex];

        if (entry === undefined)
        {
            hidePreview();

            return;
        }

        const fit = paintTexturePreviewFit(
            previewCanvas,
            entry.texture,
            PREVIEW_MAX,
            PREVIEW_MAX,
        );

        if (fit === null)
        {
            hidePreview();

            return;
        }

        previewCanvas.style.width = `${fit.width}px`;
        previewCanvas.style.height = `${fit.height}px`;

        const host = previewHost();

        if (previewPopup.parentNode !== host)
        {
            host.appendChild(previewPopup);
        }

        hoverRow = row;
        previewPopup.style.display = 'block';
        placePreview(row);
    }

    function rowFromEvent(event: Event): HTMLTableRowElement | null
    {
        const target = event.target;

        if (!(target instanceof Element))
        {
            return null;
        }

        const row = target.closest('tr');

        if (!(row instanceof HTMLTableRowElement) || row.parentElement !== tbody)
        {
            return null;
        }

        return row;
    }

    tbody.addEventListener('pointerover', (event) =>
    {
        const row = rowFromEvent(event);

        if (row === null || row === hoverRow)
        {
            return;
        }

        showPreview(row);
    });

    tbody.addEventListener('pointerleave', () =>
    {
        hidePreview();
    });

    function openTextureTab(entry: GpuTextureRow)
    {
        const tab = window.open('about:blank', '_blank');

        if (tab === null)
        {
            return;
        }

        const canvas = document.createElement('canvas');
        const fit = paintTexturePreviewFull(canvas, entry.texture);

        if (fit === null)
        {
            tab.close();

            return;
        }

        canvas.toBlob((blob) =>
        {
            if (blob === null)
            {
                tab.close();

                return;
            }

            const imageUrl = URL.createObjectURL(blob);

            try
            {
                tab.location.replace(imageUrl);
            }
            catch
            {
                URL.revokeObjectURL(imageUrl);
                tab.close();

                return;
            }

            window.setTimeout(() =>
            {
                URL.revokeObjectURL(imageUrl);
            }, PREVIEW_TAB_REVOKE_MS);
        }, 'image/png');
    }

    tbody.addEventListener('dblclick', (event) =>
    {
        const row = rowFromEvent(event);

        if (row === null)
        {
            return;
        }

        const entry = lastRows[row.sectionRowIndex];

        if (entry === undefined)
        {
            return;
        }

        event.preventDefault();
        hidePreview();
        openTextureTab(entry);
    });

    window.addEventListener('scroll', hidePreview, true);

    function measureText(text: string, font: string): number
    {
        if (measureCtx === null)
        {
            return text.length * 7;
        }

        measureCtx.font = font;

        return measureCtx.measureText(text).width;
    }

    function contentWidth(
        column: TableColumn,
        rows: Array<GpuTextureRow>,
        headerFont: string,
        cellFont: string,
    ): number
    {
        let width = measureText(column, headerFont);

        for (const row of rows)
        {
            width = Math.max(width, measureText(cellText(row, column), cellFont));
        }

        return Math.ceil(width) + CELL_PAD_X;
    }

    function fitColumnWidths(rows: Array<GpuTextureRow>, containerWidth: number)
    {
        const style = getComputedStyle(table);
        const cellFont = style.font;
        const headerFont = `600 ${style.fontSize} ${style.fontFamily}`;
        let used = 0;

        for (let i = 1; i < TABLE_COLUMNS.length; i++)
        {
            const column = TABLE_COLUMNS[i];

            if (column === undefined)
            {
                continue;
            }

            const width = Math.max(
                COLUMN_MIN_WIDTH,
                contentWidth(column, rows, headerFont, cellFont),
            );

            columnWidths[i] = width;
            used += width;
        }

        columnWidths[0] = Math.max(NAME_MIN_WIDTH, containerWidth - used);
    }

    function displayedWidths(containerWidth: number): Array<number>
    {
        const widths = columnWidths.slice();
        let sum = 0;

        for (const width of widths)
        {
            sum += width;
        }

        if (sum < containerWidth)
        {
            widths[0] = (widths[0] ?? NAME_MIN_WIDTH) + (containerWidth - sum);
        }

        return widths;
    }

    function layoutColumns(rows?: Array<GpuTextureRow>)
    {
        if (rows !== undefined)
        {
            lastRows = rows;
        }

        const containerWidth = bodyScroll.clientWidth;

        if (containerWidth <= 0)
        {
            return;
        }

        if (!columnsUserResized && lastRows.length > 0)
        {
            const parts = lastRows.map((row) =>
            {
                const size = sizeText(row);
                const format = row.format ?? '';
                const mem = row.mem ?? '';
                const mipmaps = row.mipmapLevels ?? '';

                return `${row.name}\t${size}\t${format}\t${mem}\t${mipmaps}`;
            });
            const signature = `${uidSignature(lastRows)}\n${parts.join('\n')}`;

            if (signature !== lastFitSignature)
            {
                fitColumnWidths(lastRows, containerWidth);
                lastFitSignature = signature;
            }
        }

        const widths = displayedWidths(containerWidth);

        applyColWidths(headerCols, headerTable, widths);
        applyColWidths(bodyCols, table, widths);
        headerBar.scrollLeft = bodyScroll.scrollLeft;
    }

    function bufferContentWidth(
        column: BufferTableColumn,
        rows: Array<GpuBufferRow>,
        headerFont: string,
        cellFont: string,
    ): number
    {
        let width = measureText(column, headerFont);

        for (const row of rows)
        {
            width = Math.max(width, measureText(bufferCellText(row, column), cellFont));
        }

        return Math.ceil(width) + CELL_PAD_X;
    }

    function fitBufferColumnWidths(rows: Array<GpuBufferRow>, containerWidth: number)
    {
        const style = getComputedStyle(bufferTable);
        const cellFont = style.font;
        const headerFont = `600 ${style.fontSize} ${style.fontFamily}`;
        let used = 0;

        for (let i = 1; i < BUFFER_TABLE_COLUMNS.length; i++)
        {
            const column = BUFFER_TABLE_COLUMNS[i];

            if (column === undefined)
            {
                continue;
            }

            const width = Math.max(
                COLUMN_MIN_WIDTH,
                bufferContentWidth(column, rows, headerFont, cellFont),
            );

            bufferColumnWidths[i] = width;
            used += width;
        }

        bufferColumnWidths[0] = Math.max(NAME_MIN_WIDTH, containerWidth - used);
    }

    function displayedBufferWidths(containerWidth: number): Array<number>
    {
        const widths = bufferColumnWidths.slice();
        let sum = 0;

        for (const width of widths)
        {
            sum += width;
        }

        if (sum < containerWidth)
        {
            widths[0] = (widths[0] ?? NAME_MIN_WIDTH) + (containerWidth - sum);
        }

        return widths;
    }

    function layoutBufferColumns(rows?: Array<GpuBufferRow>)
    {
        if (rows !== undefined)
        {
            lastBufferRows = rows;
        }

        const containerWidth = bufferBodyScroll.clientWidth;

        if (containerWidth <= 0)
        {
            return;
        }

        if (!bufferColumnsUserResized && lastBufferRows.length > 0)
        {
            const parts = lastBufferRows.map((row) => `${row.name}\t${row.usage}\t${row.mem}`);
            const signature = `${bufferUidSignature(lastBufferRows)}\n${parts.join('\n')}`;

            if (signature !== lastBufferFitSignature)
            {
                fitBufferColumnWidths(lastBufferRows, containerWidth);
                lastBufferFitSignature = signature;
            }
        }

        const widths = displayedBufferWidths(containerWidth);

        applyColWidths(bufferHeaderCols, bufferHeaderTable, widths);
        applyColWidths(bufferBodyCols, bufferTable, widths);
        bufferHeaderBar.scrollLeft = bufferBodyScroll.scrollLeft;
    }

    const resizeObserver = new ResizeObserver(() =>
    {
        layoutColumns();
        layoutBufferColumns();
    });

    resizeObserver.observe(bodyScroll);
    resizeObserver.observe(bufferBodyScroll);

    function bindColumnResize(item: {
        handle: HTMLElement;
        columnIndex: number;
        column: TableColumn;
    })
    {
        let startX = 0;
        let startWidth = COLUMN_MIN_WIDTH;

        dragCleanups.push(attachPointerDrag(item.handle, {
            stopPropagation : true,
            onStart         : (event) =>
            {
                startX = event.clientX;
                startWidth = columnWidths[item.columnIndex] ?? COLUMN_MIN_WIDTH;
                columnsUserResized = true;
            },
            onMove: (event) =>
            {
                const minWidth = item.column === 'name' ? NAME_MIN_WIDTH : COLUMN_MIN_WIDTH;
                const next = Math.max(
                    minWidth,
                    Math.round(startWidth + event.clientX - startX),
                );

                columnWidths[item.columnIndex] = next;
                layoutColumns();
            },
        }));
    }

    for (const item of resizeHandles)
    {
        bindColumnResize(item);
    }

    function bindBufferColumnResize(item: {
        handle: HTMLElement;
        columnIndex: number;
        column: BufferTableColumn;
    })
    {
        let startX = 0;
        let startWidth = COLUMN_MIN_WIDTH;

        dragCleanups.push(attachPointerDrag(item.handle, {
            stopPropagation : true,
            onStart         : (event) =>
            {
                startX = event.clientX;
                startWidth = bufferColumnWidths[item.columnIndex] ?? COLUMN_MIN_WIDTH;
                bufferColumnsUserResized = true;
            },
            onMove: (event) =>
            {
                const minWidth = item.column === 'name' ? NAME_MIN_WIDTH : COLUMN_MIN_WIDTH;
                const next = Math.max(
                    minWidth,
                    Math.round(startWidth + event.clientX - startX),
                );

                bufferColumnWidths[item.columnIndex] = next;
                layoutBufferColumns();
            },
        }));
    }

    for (const item of bufferResizeHandles)
    {
        bindBufferColumnResize(item);
    }

    function infoSignature(rows: Array<RendererInfoRow>): string
    {
        return rows.map((row) => `${row.key}:${row.edit ?? ''}`).join('\n');
    }

    function paintInfo(rows: Array<RendererInfoRow>)
    {
        const signature = infoSignature(rows);

        if (signature === lastInfoSignature && infoFields.length === rows.length)
        {
            for (let i = 0; i < rows.length; i++)
            {
                const field = infoFields[i];
                const row = rows[i];

                if (field !== undefined && row !== undefined && !field.isBusy())
                {
                    field.setDisplay(row.value);
                }
            }

            return;
        }

        infoList.replaceChildren();
        infoFields = [];

        for (const row of rows)
        {
            const field = createInfoField(row);

            infoFields.push(field);
            infoList.appendChild(field.root);
        }

        lastInfoSignature = signature;
    }

    function hideTextureList()
    {
        totals.textContent = '';
        totals.style.display = 'none';
        totalsSeparator.style.display = 'none';
        tableSeparator.style.display = 'none';
        tableWrap.style.display = 'none';
        tbody.replaceChildren();
        lastSignature = '';
        hidePreview();
    }

    function hideBufferList()
    {
        bufferTotals.textContent = '';
        bufferTotals.style.display = 'none';
        bufferTotalsSeparator.style.display = 'none';
        bufferTableSeparator.style.display = 'none';
        bufferTableWrap.style.display = 'none';
        bufferTbody.replaceChildren();
        lastBufferSignature = '';
    }

    function applyRowCells(tr: HTMLTableRowElement, row: GpuTextureRow)
    {
        const cells = tr.children;

        for (let i = 0; i < TABLE_COLUMNS.length; i++)
        {
            const cell = cells[i];

            if (!(cell instanceof HTMLTableCellElement))
            {
                continue;
            }

            const text = cellText(row, TABLE_COLUMNS[i]);

            cell.textContent = text;
        }
    }

    function createBodyRow(row: GpuTextureRow, index: number): HTMLTableRowElement
    {
        const tr = document.createElement('tr');

        tr.style.background = index % 2 === 0 ? '#303030' : '#3a3a3a';
        tr.style.cursor = 'pointer';

        for (const column of TABLE_COLUMNS)
        {
            const td = document.createElement('td');
            const text = cellText(row, column);

            td.textContent = text;

            Object.assign(td.style, {
                textAlign    : column === 'name' ? 'left' : 'right',
                padding      : '3px 8px',
                whiteSpace   : 'nowrap',
                overflow     : 'hidden',
                textOverflow : 'ellipsis',
                boxSizing    : 'border-box',
                borderBottom : '1px solid #3a3a3a',
            });

            tr.appendChild(td);
        }

        return tr;
    }

    function paintRows(rows: Array<GpuTextureRow>)
    {
        const signature = uidSignature(rows);

        if (signature === lastSignature && tbody.rows.length === rows.length)
        {
            for (let i = 0; i < rows.length; i++)
            {
                const tr = tbody.rows[i];

                if (tr !== undefined)
                {
                    applyRowCells(tr, rows[i]);
                }
            }

            layoutColumns(rows);

            return;
        }

        hidePreview();
        tbody.replaceChildren();

        for (let i = 0; i < rows.length; i++)
        {
            tbody.appendChild(createBodyRow(rows[i], i));
        }

        lastSignature = signature;
        layoutColumns(rows);
    }

    function applyBufferRowCells(tr: HTMLTableRowElement, row: GpuBufferRow)
    {
        const cells = tr.children;

        for (let i = 0; i < BUFFER_TABLE_COLUMNS.length; i++)
        {
            const cell = cells[i];

            if (!(cell instanceof HTMLTableCellElement))
            {
                continue;
            }

            const text = bufferCellText(row, BUFFER_TABLE_COLUMNS[i]);

            cell.textContent = text;
        }
    }

    function createBufferBodyRow(row: GpuBufferRow, index: number): HTMLTableRowElement
    {
        const tr = document.createElement('tr');

        tr.style.background = index % 2 === 0 ? '#303030' : '#3a3a3a';

        for (const column of BUFFER_TABLE_COLUMNS)
        {
            const td = document.createElement('td');
            const text = bufferCellText(row, column);

            td.textContent = text;

            Object.assign(td.style, {
                textAlign    : column === 'name' ? 'left' : 'right',
                padding      : '3px 8px',
                whiteSpace   : 'nowrap',
                overflow     : 'hidden',
                textOverflow : 'ellipsis',
                boxSizing    : 'border-box',
                borderBottom : '1px solid #3a3a3a',
            });

            tr.appendChild(td);
        }

        return tr;
    }

    function paintBufferRows(rows: Array<GpuBufferRow>)
    {
        const signature = bufferUidSignature(rows);

        if (signature === lastBufferSignature && bufferTbody.rows.length === rows.length)
        {
            for (let i = 0; i < rows.length; i++)
            {
                const tr = bufferTbody.rows[i];

                if (tr !== undefined)
                {
                    applyBufferRowCells(tr, rows[i]);
                }
            }

            layoutBufferColumns(rows);

            return;
        }

        bufferTbody.replaceChildren();

        for (let i = 0; i < rows.length; i++)
        {
            bufferTbody.appendChild(createBufferBodyRow(rows[i], i));
        }

        lastBufferSignature = signature;
        layoutBufferColumns(rows);
    }

    function refresh()
    {
        paintInfo(readRendererInfo());

        const snapshot = listManagedGpuTextures();

        if (snapshot === null)
        {
            hideTextureList();
        }
        else
        {
            totalsSeparator.style.display = 'flex';
            totals.style.display = 'block';
            tableSeparator.style.display = 'flex';
            tableWrap.style.display = 'block';
            totals.textContent = totalsText(snapshot);
            paintRows(snapshot.rows);

            if (hoverRow !== null && hoverRow.isConnected)
            {
                showPreview(hoverRow);
            }
        }

        const bufferSnapshot = listManagedGpuBuffers();

        if (bufferSnapshot === null)
        {
            hideBufferList();

            return;
        }

        bufferTotalsSeparator.style.display = 'flex';
        bufferTotals.style.display = 'block';
        bufferTableSeparator.style.display = 'flex';
        bufferTableWrap.style.display = 'block';
        bufferTotals.textContent = bufferTotalsText(bufferSnapshot);
        paintBufferRows(bufferSnapshot.rows);
    }

    function start()
    {
        refresh();

        if (timer !== null)
        {
            return;
        }

        timer = window.setInterval(refresh, POLL_MS);
    }

    function stop()
    {
        hidePreview();

        if (timer === null)
        {
            return;
        }

        window.clearInterval(timer);
        timer = null;
    }

    return {
        root,
        start,
        stop,

        destroy: () =>
        {
            stop();
            resizeObserver.disconnect();
            window.removeEventListener('scroll', hidePreview, true);

            for (const cleanup of dragCleanups)
            {
                cleanup();
            }

            previewPopup.remove();
            root.remove();
        },
    };
}
