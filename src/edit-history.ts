import { isEditableKeyTarget } from './editable-keys';
import { isBlockingGestureActive, numberDragGesture } from './gesture-active';

const MERGE_WINDOW_MS = 1000;
const NUMBER_EPSILON = 1e-6;
const INSPECTOR_ROOT_ATTR = 'data-pixi-scene-inspector';

export type EditTarget<T> = {
    read: () => T | undefined;
    write: (value: T) => void;
    equals: (left: T, right: T) => boolean;
};

export type EditMergeKey = {
    owner: unknown;
    key: string;
};

type EditRecord = {
    canUndo: () => boolean;
    undo: () => void;
    canRedo: () => boolean;
    redo: () => void;
    refreshAfter: () => void;
    isNoop: () => boolean;
};

type EditSlot = {
    record: EditRecord;
    state: 'done' | 'undone';
    mergeKey: EditMergeKey | undefined;
    touchedAt: number;
    replaced: EditSlot | undefined;
};

let slot: EditSlot | undefined;
let groupDepth = 0;
let groupRecords: Array<EditRecord> = [];
let inspectorFocused = false;

export function numbersEqual(left: number, right: number): boolean
{
    if (Object.is(left, right))
    {
        return true;
    }

    const scale = Math.max(1, Math.abs(left), Math.abs(right));

    return Math.abs(left - right) <= NUMBER_EPSILON * scale;
}

function createValueRecord<T>(target: EditTarget<T>, before: T, initialAfter: T): EditRecord
{
    let after = initialAfter;

    const matches = (expected: T) =>
    {
        const current = target.read();

        return current !== undefined && target.equals(current, expected);
    };

    return {
        canUndo : () => matches(after),
        undo    : () => target.write(before),
        canRedo : () => matches(before),
        redo    : () => target.write(after),

        refreshAfter: () =>
        {
            const current = target.read();

            if (current !== undefined)
            {
                after = current;
            }
        },

        isNoop: () => target.equals(before, after),
    };
}

function createGroupRecord(records: Array<EditRecord>): EditRecord
{
    const reversed = [...records].reverse();

    return {
        canUndo : () => records.every((record) => record.canUndo()),
        undo    : () => reversed.forEach((record) => record.undo()),
        canRedo : () => records.every((record) => record.canRedo()),
        redo    : () => records.forEach((record) => record.redo()),

        refreshAfter: () => records.forEach((record) => record.refreshAfter()),

        isNoop: () => records.every((record) => record.isNoop()),
    };
}

function sameMergeKey(left: EditMergeKey | undefined, right: EditMergeKey): boolean
{
    return left !== undefined && left.owner === right.owner && left.key === right.key;
}

function canMerge(current: EditSlot, mergeKey: EditMergeKey): boolean
{
    if (groupDepth > 0 || current.state !== 'done' || !sameMergeKey(current.mergeKey, mergeKey))
    {
        return false;
    }

    return numberDragGesture.isActive() || performance.now() - current.touchedAt <= MERGE_WINDOW_MS;
}

function pushRecord(record: EditRecord, mergeKey: EditMergeKey | undefined)
{
    if (groupDepth > 0)
    {
        groupRecords.push(record);

        return;
    }

    slot = {
        record,
        state     : 'done',
        mergeKey,
        touchedAt : performance.now(),
        replaced  : slot === undefined ? undefined : { ...slot, replaced: undefined },
    };
}

export function recordEdit<T>(target: EditTarget<T>, before: T | undefined, mergeKey?: EditMergeKey)
{
    const current = slot;

    if (mergeKey !== undefined && current !== undefined && canMerge(current, mergeKey))
    {
        current.record.refreshAfter();
        current.touchedAt = performance.now();

        if (current.record.isNoop())
        {
            slot = current.replaced;
        }

        return;
    }

    const after = target.read();

    if (before === undefined || after === undefined || target.equals(before, after))
    {
        return;
    }

    pushRecord(createValueRecord(target, before, after), mergeKey);
}

export function trackEdit<T>(target: EditTarget<T>, mutate: () => void, mergeKey?: EditMergeKey)
{
    const before = target.read();

    mutate();
    recordEdit(target, before, mergeKey);
}

export function beginEditGroup()
{
    if (groupDepth === 0)
    {
        groupRecords = [];
    }

    groupDepth += 1;
}

export function endEditGroup()
{
    if (groupDepth === 0)
    {
        return;
    }

    groupDepth -= 1;

    if (groupDepth > 0)
    {
        return;
    }

    const records = groupRecords;

    groupRecords = [];

    if (records.length === 0)
    {
        return;
    }

    pushRecord(records.length === 1 ? records[0] : createGroupRecord(records), undefined);
}

export function undoEdit(): boolean
{
    const current = slot;

    if (current === undefined || current.state !== 'done')
    {
        return false;
    }

    if (!current.record.canUndo())
    {
        slot = undefined;

        return false;
    }

    current.record.undo();
    current.state = 'undone';

    return true;
}

export function redoEdit(): boolean
{
    const current = slot;

    if (current === undefined || current.state !== 'undone')
    {
        return false;
    }

    if (!current.record.canRedo())
    {
        slot = undefined;

        return false;
    }

    current.record.redo();
    current.state = 'done';
    current.mergeKey = undefined;

    return true;
}

export function clearEditHistory()
{
    slot = undefined;
    groupDepth = 0;
    groupRecords = [];
}

export function markInspectorRoot(element: HTMLElement)
{
    element.setAttribute(INSPECTOR_ROOT_ATTR, '');
}

function isInspectorTarget(target: EventTarget | null): boolean
{
    return target instanceof Element && target.closest(`[${INSPECTOR_ROOT_ATTR}]`) !== null;
}

function isEditHistoryToggle(event: KeyboardEvent): boolean
{
    return !event.altKey
        && !event.shiftKey
        && (event.metaKey || event.ctrlKey)
        && event.key.toLowerCase() === 'z';
}

export function installEditHistoryKeys(onApplied: () => void): () => void
{
    const onFocusChange = (event: Event) =>
    {
        inspectorFocused = isInspectorTarget(event.target);
    };

    const onKeyDown = (event: KeyboardEvent) =>
    {
        if (
            !isEditHistoryToggle(event)
            || !inspectorFocused
            || isEditableKeyTarget(event.target)
            || isBlockingGestureActive()
        )
        {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        const applied = slot?.state === 'undone' ? redoEdit() : undoEdit();

        if (applied)
        {
            onApplied();
        }
    };

    window.addEventListener('pointerdown', onFocusChange, true);
    window.addEventListener('focusin', onFocusChange, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () =>
    {
        window.removeEventListener('pointerdown', onFocusChange, true);
        window.removeEventListener('focusin', onFocusChange, true);
        window.removeEventListener('keydown', onKeyDown, true);
        inspectorFocused = false;
        clearEditHistory();
    };
}
