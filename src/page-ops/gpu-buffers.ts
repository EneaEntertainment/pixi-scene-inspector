import { finiteNumber } from './geometry';
import { readPixiRenderer } from './pixi-hooks';
import { formatSize } from './texture/info';

import type { PageGlobals, PixiRendererHandle } from './pixi-node';

export type GpuBufferRow = {
    uid: number | undefined;
    name: string;
    usage: string;
    mem: string;
    memBytes: number;
};

export type GpuBufferSnapshot = {
    rows: Array<GpuBufferRow>;
    count: number;
    bytes: number;
};

const BUFFER_USAGE_VERTEX = 32;
const BUFFER_USAGE_INDEX = 16;
const BUFFER_USAGE_UNIFORM = 64;
const BUFFER_USAGE_STORAGE = 128;
const BUFFER_USAGE_INDIRECT = 256;
const BUFFER_USAGE_QUERY_RESOLVE = 512;
const BUFFER_USAGE_STATIC = 1024;

const USAGE_FLAGS: Array<[number, string]> = [
    [BUFFER_USAGE_VERTEX, 'vertex'],
    [BUFFER_USAGE_INDEX, 'index'],
    [BUFFER_USAGE_UNIFORM, 'uniform'],
    [BUFFER_USAGE_STORAGE, 'storage'],
    [BUFFER_USAGE_INDIRECT, 'indirect'],
    [BUFFER_USAGE_QUERY_RESOLVE, 'query resolve'],
];

function isObject(value: unknown): value is Record<string, unknown>
{
    return typeof value === 'object' && value !== null;
}

function nonEmptyString(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
}

function listedFromUnknown(value: unknown): Array<unknown> | null
{
    if (Array.isArray(value))
    {
        return value;
    }

    if (!isObject(value))
    {
        return null;
    }

    if (Array.isArray(value.items) || isObject(value.items))
    {
        if (Array.isArray(value.items))
        {
            return value.items;
        }

        return Object.values(value.items);
    }

    return Object.values(value);
}

function listedManagedBuffers(renderer: PixiRendererHandle): Array<unknown> | null
{
    const bufferSystem = renderer.buffer;

    if (bufferSystem === undefined)
    {
        return listedV7GeometryBuffers(renderer);
    }

    const listed = listedFromUnknown(bufferSystem._managedBuffers)
        ?? listedFromUnknown(bufferSystem.managedBuffers);

    if (listed !== null)
    {
        return listed;
    }

    return listedV7GeometryBuffers(renderer);
}

function listedV7GeometryBuffers(renderer: PixiRendererHandle): Array<unknown> | null
{
    const managed = renderer.geometry?.managedGeometries;

    if (managed === undefined)
    {
        return null;
    }

    const geometries = listedFromUnknown(managed);

    if (geometries === null)
    {
        return null;
    }

    const seen = new Set<object>();
    const buffers: Array<unknown> = [];

    for (const entry of geometries)
    {
        collectGeometryBuffers(entry, seen, buffers);
    }

    return buffers;
}

function collectGeometryBuffers(
    entry: unknown,
    seen: Set<object>,
    buffers: Array<unknown>,
)
{
    if (Array.isArray(entry))
    {
        for (const item of entry)
        {
            collectGeometryBuffers(item, seen, buffers);
        }

        return;
    }

    if (!isObject(entry))
    {
        return;
    }

    pushUniqueBuffer(entry.indexBuffer, seen, buffers);

    if (Array.isArray(entry.buffers))
    {
        for (const buffer of entry.buffers)
        {
            pushUniqueBuffer(buffer, seen, buffers);
        }
    }
}

function pushUniqueBuffer(value: unknown, seen: Set<object>, buffers: Array<unknown>)
{
    if (!isObject(value) || seen.has(value))
    {
        return;
    }

    seen.add(value);
    buffers.push(value);
}

function isLiveBuffer(value: unknown): value is Record<string, unknown>
{
    if (!isObject(value))
    {
        return false;
    }

    return value.destroyed !== true;
}

function bufferByteLength(data: unknown): number | undefined
{
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data))
    {
        return data.byteLength;
    }

    if (!isObject(data))
    {
        return undefined;
    }

    return finiteNumber(data.byteLength);
}

function bufferSizeBytes(buffer: Record<string, unknown>): number
{
    const dataSize = bufferByteLength(buffer.data);

    if (dataSize !== undefined)
    {
        return dataSize;
    }

    const descriptor = isObject(buffer.descriptor) ? buffer.descriptor : undefined;
    const descriptorSize = finiteNumber(descriptor?.size);

    if (descriptorSize !== undefined)
    {
        return descriptorSize;
    }

    return 0;
}

function usageFromFlags(usage: number): string
{
    const parts: Array<string> = [];

    for (const [flag, label] of USAGE_FLAGS)
    {
        if ((usage & flag) === flag)
        {
            parts.push(label);
        }
    }

    if ((usage & BUFFER_USAGE_STATIC) === BUFFER_USAGE_STATIC)
    {
        parts.push('static');
    }

    if (parts.length === 0)
    {
        return String(usage);
    }

    return parts.join(' ');
}

function usageText(buffer: Record<string, unknown>): string
{
    const descriptor = isObject(buffer.descriptor) ? buffer.descriptor : undefined;
    const usage = finiteNumber(descriptor?.usage) ?? finiteNumber(buffer.usage);

    if (usage !== undefined)
    {
        return usageFromFlags(usage);
    }

    const parts: Array<string> = [];

    if (buffer.index === true)
    {
        parts.push('index');
    }
    else if (buffer.data !== undefined)
    {
        parts.push('vertex');
    }

    if (buffer.static === true)
    {
        parts.push('static');
    }

    return parts.join(' ');
}

function bufferUid(buffer: Record<string, unknown>): number | undefined
{
    return finiteNumber(buffer.uid) ?? finiteNumber(buffer.id);
}

function rowName(buffer: Record<string, unknown>): string
{
    const descriptor = isObject(buffer.descriptor) ? buffer.descriptor : undefined;
    const label = nonEmptyString(descriptor?.label)
        ?? nonEmptyString(buffer.label);

    if (label !== undefined)
    {
        return label;
    }

    const uid = bufferUid(buffer);

    if (uid !== undefined)
    {
        return String(uid);
    }

    return '(unnamed)';
}

function rowFromBuffer(buffer: Record<string, unknown>): GpuBufferRow
{
    const memBytes = bufferSizeBytes(buffer);

    return {
        uid   : bufferUid(buffer),
        name  : rowName(buffer),
        usage : usageText(buffer),
        mem   : formatSize(memBytes),
        memBytes,
    };
}

export function listManagedGpuBuffers(
    win: PageGlobals = globalThis as PageGlobals,
): GpuBufferSnapshot | null
{
    const renderer = readPixiRenderer(win);

    if (renderer === undefined)
    {
        return null;
    }

    const listed = listedManagedBuffers(renderer);

    if (listed === null)
    {
        return null;
    }

    const rows: Array<GpuBufferRow> = [];
    let bytes = 0;

    for (const entry of listed)
    {
        if (!isLiveBuffer(entry))
        {
            continue;
        }

        const row = rowFromBuffer(entry);

        rows.push(row);
        bytes += row.memBytes;
    }

    rows.sort((left, right) => right.memBytes - left.memBytes);

    return {
        rows,
        count: rows.length,
        bytes,
    };
}
