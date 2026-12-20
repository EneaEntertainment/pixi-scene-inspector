import { getAnimationSelection, setAnimationSelection } from './animation-selection';

import type { PixiNode } from './pixi-node';

type SpineNamedRef = {
    name?: string;
};

type SpineEventData = {
    name?: string;
};

type SpineEventPayload = {
    time?: number;
    data?: SpineEventData;
};

export type SpineFiredEvent = {
    name: string;
    time: number;
};

type SpineTimeline = {
    events?: Array<SpineEventPayload>;
    frames?: Array<number>;
};

type SpineAnimationData = SpineNamedRef & {
    timelines?: Array<SpineTimeline>;
};

type SpineTrackEntry = {
    loop: boolean;
    trackTime?: number;
    trackLast?: number;
    nextTrackLast?: number;
    animationStart?: number;
    animationEnd?: number;
    animation: SpineNamedRef | null;
    isComplete?: () => boolean;
};

type SpineAnimationListener = {
    complete?: (entry: SpineTrackEntry) => void;
    event?: (entry: SpineTrackEntry, event: SpineEventPayload) => void;
};

type SpineSkeletonData = {
    animations?: Array<SpineAnimationData>;
    skins?: Array<SpineNamedRef>;
    findSkin?: (skinName: string) => SpineNamedRef | null;
    findAnimation?: (animationName: string) => SpineAnimationData | null;
};

type SpineSkeleton = {
    data?: SpineSkeletonData;
    skin?: SpineNamedRef | null;
    setSkin?: (skin: SpineNamedRef | null) => void;
    setSkinByName?: (skinName: string) => void;
    setupPoseSlots?: () => void;
};

type SpineAnimationState = {
    timeScale?: number;
    tracks?: Array<SpineTrackEntry | null>;
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => SpineTrackEntry;
    getCurrent?: (trackIndex: number) => SpineTrackEntry | null;
    getTrack?: (trackIndex: number) => SpineTrackEntry | null;
    addListener?: (listener: SpineAnimationListener) => void;
    removeListener?: (listener: SpineAnimationListener) => void;
    listeners?: Array<SpineAnimationListener>;
    apply?: (skeleton: SpineSkeleton) => void;
};

type SpineNode = PixiNode & {
    state?: SpineAnimationState;
    skeleton?: SpineSkeleton;
    spineData?: SpineSkeletonData;
    update?: (delta: number) => void;
};

type Playback = {
    state: SpineAnimationState;
    listener: SpineAnimationListener;
    entry: SpineTrackEntry | null;
    onComplete: (() => void) | null;
    heldTimeScale: number | null;
};

type EventWatch = {
    state: SpineAnimationState;
    listener: SpineAnimationListener;
    animationName: string;
    onEvent: (event: SpineFiredEvent) => void;
};

export type SpinePlaybackInfo = {
    animationName: string | undefined;
    playing: boolean;
    paused: boolean;
    loop: boolean;
    timeScale: number;
};

export type SpineAnimationSelection = {
    name: string;
    loop: boolean;
};

export type SpineEventKey = {
    name: string;
    time: number;
};

const TRACK = 0;
const playbackByNode = new WeakMap<PixiNode, Playback>();
const selectionByNode = new WeakMap<PixiNode, SpineAnimationSelection>();
const eventWatchByNode = new WeakMap<PixiNode, EventWatch>();

function asSpine(node: PixiNode): SpineNode
{
    return node as SpineNode;
}

export function isSpineLike(node: PixiNode): boolean
{
    return typeof asSpine(node).state?.setAnimation === 'function';
}

function namesFrom(items: Array<SpineNamedRef> | undefined): Array<string>
{
    if (!items)
    {
        return [];
    }

    const names: Array<string> = [];

    for (let i = 0; i < items.length; i++)
    {
        const name = items[i]?.name;

        if (typeof name === 'string' && name !== '')
        {
            names.push(name);
        }
    }

    return names;
}

function namedList(
    spine: SpineNode,
    pick: (data: SpineSkeletonData | undefined) => Array<SpineNamedRef> | undefined,
): Array<string>
{
    const fromSkeleton = namesFrom(pick(spine.skeleton?.data));

    if (fromSkeleton.length > 0)
    {
        return fromSkeleton;
    }

    return namesFrom(pick(spine.spineData));
}

function skeletonDataOf(spine: SpineNode): SpineSkeletonData | undefined
{
    if (spine.skeleton?.data !== undefined)
    {
        return spine.skeleton.data;
    }

    return spine.spineData;
}

function findAnimationData(data: SpineSkeletonData | undefined, animationName: string): SpineAnimationData | null
{
    if (data === undefined || animationName === '')
    {
        return null;
    }

    if (typeof data.findAnimation === 'function')
    {
        try
        {
            return data.findAnimation(animationName) ?? null;
        }
        catch
        {
            void 0;
        }
    }

    const animations = data.animations;

    if (animations === undefined)
    {
        return null;
    }

    for (let i = 0; i < animations.length; i++)
    {
        const animation = animations[i];

        if (animation?.name === animationName)
        {
            return animation;
        }
    }

    return null;
}

function eventNameOf(event: SpineEventPayload | undefined): string | undefined
{
    const name = event?.data?.name;

    if (typeof name !== 'string' || name === '')
    {
        return undefined;
    }

    return name;
}

function eventTimeOf(event: SpineEventPayload | undefined, fallback: number | undefined): number | undefined
{
    if (typeof event?.time === 'number')
    {
        return event.time;
    }

    if (typeof fallback === 'number')
    {
        return fallback;
    }

    return undefined;
}

function currentEntry(node: SpineNode): SpineTrackEntry | null
{
    const state = node.state;

    if (!state)
    {
        return null;
    }

    if (typeof state.getCurrent === 'function')
    {
        return state.getCurrent(TRACK) ?? null;
    }

    if (typeof state.getTrack === 'function')
    {
        return state.getTrack(TRACK) ?? null;
    }

    return state.tracks?.[TRACK] ?? null;
}

function timeScaleOf(state: SpineAnimationState | undefined): number
{
    return typeof state?.timeScale === 'number' ? state.timeScale : 1;
}

function spineTimeScaleOf(node: PixiNode): number
{
    const playback = playbackByNode.get(node);

    if (playback !== undefined && playback.heldTimeScale !== null)
    {
        return playback.heldTimeScale;
    }

    return timeScaleOf(asSpine(node).state);
}

function restoreTimeScale(playback: Playback)
{
    if (playback.heldTimeScale === null)
    {
        return;
    }

    const held = playback.heldTimeScale;

    playback.heldTimeScale = null;
    playback.state.timeScale = held === 0 ? 1 : held;
}

function ensurePlayback(node: SpineNode): Playback | null
{
    const state = node.state;

    if (
        !state
        || typeof state.addListener !== 'function'
        || typeof state.setAnimation !== 'function'
    )
    {
        return null;
    }

    const existing = playbackByNode.get(node);

    if (existing?.state === state)
    {
        return existing;
    }

    if (existing)
    {
        restoreTimeScale(existing);

        try
        {
            existing.state.removeListener?.(existing.listener);
        }
        catch
        {
            void 0;
        }

        playbackByNode.delete(node);
    }

    const playback: Playback = {
        state,
        entry         : null,
        onComplete    : null,
        heldTimeScale : null,
        listener      : {},
    };

    playback.listener.complete = (entry) =>
    {
        if (entry !== playback.entry || entry.loop)
        {
            return;
        }

        playback.entry = null;

        const done = playback.onComplete;

        playback.onComplete = null;

        done?.();
    };

    state.addListener(playback.listener);
    playbackByNode.set(node, playback);

    return playback;
}

export function spineAnimationNames(node: PixiNode): Array<string>
{
    return namedList(asSpine(node), (data) => data?.animations);
}

export function spineAnimationEventKeys(node: PixiNode, animationName: string): Array<SpineEventKey>
{
    const animation = findAnimationData(skeletonDataOf(asSpine(node)), animationName);
    const timelines = animation?.timelines;

    if (timelines === undefined)
    {
        return [];
    }

    const keys: Array<SpineEventKey> = [];

    for (let i = 0; i < timelines.length; i++)
    {
        const timeline = timelines[i];
        const events = timeline?.events;

        if (!Array.isArray(events))
        {
            continue;
        }

        for (let j = 0; j < events.length; j++)
        {
            const event = events[j];
            const name = eventNameOf(event);
            const time = eventTimeOf(event, timeline.frames?.[j]);

            if (name === undefined || time === undefined)
            {
                continue;
            }

            keys.push({ name, time });
        }
    }

    keys.sort((left, right) =>
    {
        if (left.time !== right.time)
        {
            return left.time - right.time;
        }

        if (left.name < right.name)
        {
            return -1;
        }

        if (left.name > right.name)
        {
            return 1;
        }

        return 0;
    });

    return keys;
}

function listenerAttached(state: SpineAnimationState, listener: SpineAnimationListener): boolean
{
    if (!Array.isArray(state.listeners))
    {
        return true;
    }

    return state.listeners.includes(listener);
}

function firedEventOf(event: SpineEventPayload | undefined): SpineFiredEvent | undefined
{
    const name = eventNameOf(event);
    const time = eventTimeOf(event, undefined);

    if (name === undefined || time === undefined)
    {
        return undefined;
    }

    return { name, time };
}

export function spineUnwatchEvents(node: PixiNode)
{
    const watch = eventWatchByNode.get(node);

    if (watch === undefined)
    {
        return;
    }

    try
    {
        watch.state.removeListener?.(watch.listener);
    }
    catch
    {
        void 0;
    }

    eventWatchByNode.delete(node);
}

export function spineWatchEvents(
    node: PixiNode,
    animationName: string,
    onEvent: (event: SpineFiredEvent) => void,
): boolean
{
    const state = asSpine(node).state;

    if (state === undefined || typeof state.addListener !== 'function')
    {
        spineUnwatchEvents(node);

        return false;
    }

    const existing = eventWatchByNode.get(node);

    if (
        existing !== undefined
        && existing.state === state
        && listenerAttached(state, existing.listener)
    )
    {
        existing.animationName = animationName;
        existing.onEvent = onEvent;

        return true;
    }

    if (existing !== undefined)
    {
        spineUnwatchEvents(node);
    }

    const watch: EventWatch = {
        state,
        animationName,
        onEvent,
        listener: {},
    };

    watch.listener.event = (entry, event) =>
    {
        if (watch.animationName !== '' && entry.animation?.name !== watch.animationName)
        {
            return;
        }

        const fired = firedEventOf(event);

        if (fired === undefined)
        {
            return;
        }

        watch.onEvent(fired);
    };

    try
    {
        state.addListener(watch.listener);
    }
    catch
    {
        return false;
    }

    eventWatchByNode.set(node, watch);

    return true;
}

export function spineSetAnimationSelection(node: PixiNode, name: string, loop: boolean)
{
    setAnimationSelection(selectionByNode, node, name, loop);
}

export function spineAnimationSelection(node: PixiNode): SpineAnimationSelection | undefined
{
    return getAnimationSelection(selectionByNode, node, spineAnimationNames(node));
}

export function spineSkinNames(node: PixiNode): Array<string>
{
    return namedList(asSpine(node), (data) => data?.skins);
}

export function spineCurrentSkinName(node: PixiNode): string | undefined
{
    const name = asSpine(node).skeleton?.skin?.name;

    if (typeof name !== 'string' || name === '')
    {
        return undefined;
    }

    return name;
}

export function spineSetSkin(node: PixiNode, skinName: string): boolean
{
    if (skinName === '')
    {
        return false;
    }

    const spine = asSpine(node);
    const skeleton = spine.skeleton;

    if (!skeleton)
    {
        return false;
    }

    try
    {
        if (typeof skeleton.setSkinByName === 'function')
        {
            skeleton.setSkinByName(skinName);
        }
        else if (typeof skeleton.setSkin === 'function')
        {
            const skin = skeleton.data?.findSkin?.(skinName)
                ?? skeleton.data?.skins?.find((item) => item.name === skinName)
                ?? null;

            if (!skin)
            {
                return false;
            }

            skeleton.setSkin(skin);
        }
        else
        {
            return false;
        }

        skeleton.setupPoseSlots?.();
        spine.state?.apply?.(skeleton);
        spine.update?.(0);
    }
    catch
    {
        return false;
    }

    return true;
}

function entryAnimationName(entry: SpineTrackEntry | null): string | undefined
{
    const name = entry?.animation?.name;

    if (typeof name !== 'string' || name === '')
    {
        return undefined;
    }

    return name;
}

function entryIsComplete(entry: SpineTrackEntry): boolean
{
    if (typeof entry.isComplete === 'function')
    {
        try
        {
            return entry.isComplete();
        }
        catch
        {
            void 0;
        }
    }

    const trackTime = entry.trackTime;
    const animationEnd = entry.animationEnd;

    if (typeof trackTime !== 'number' || typeof animationEnd !== 'number')
    {
        return false;
    }

    return trackTime >= animationEnd;
}

export function spinePlaybackInfo(node: PixiNode): SpinePlaybackInfo
{
    const spine = asSpine(node);
    const entry = currentEntry(spine);
    const animationName = entryAnimationName(entry);

    if (!entry || !animationName)
    {
        return {
            animationName : undefined,
            playing       : false,
            paused        : false,
            loop          : false,
            timeScale     : spineTimeScaleOf(node),
        };
    }

    const playback = playbackByNode.get(node);
    const timeScale = timeScaleOf(spine.state);
    const pausedByUs = !!playback && playback.heldTimeScale !== null && playback.entry === entry;
    const paused = pausedByUs || timeScale === 0;
    const loop = !!entry.loop;
    const finished = !loop && !paused && entryIsComplete(entry);

    return {
        animationName,
        playing   : !paused && !finished,
        paused    : paused && !finished,
        loop,
        timeScale : spineTimeScaleOf(node),
    };
}

export function spineCanResume(node: PixiNode, animationName: string): boolean
{
    const spine = asSpine(node);
    const entry = currentEntry(spine);

    if (!entry || entryAnimationName(entry) !== animationName || entryIsComplete(entry))
    {
        return false;
    }

    const playback = playbackByNode.get(node);

    if (playback && playback.heldTimeScale !== null && playback.entry === entry)
    {
        return true;
    }

    return spine.state?.timeScale === 0;
}

export function spinePlay(node: PixiNode, animationName: string, loop: boolean, onComplete: () => void): boolean
{
    if (animationName === '')
    {
        return false;
    }

    const playback = ensurePlayback(asSpine(node));

    if (!playback?.state.setAnimation)
    {
        return false;
    }

    playback.entry = null;
    playback.onComplete = onComplete;

    restoreTimeScale(playback);

    if (playback.state.timeScale === 0)
    {
        playback.state.timeScale = 1;
    }

    try
    {
        playback.entry = playback.state.setAnimation(TRACK, animationName, loop);
    }
    catch
    {
        playback.entry = null;
        playback.onComplete = null;

        return false;
    }

    return playback.entry !== null;
}

export function spinePause(node: PixiNode): boolean
{
    const spine = asSpine(node);
    const playback = ensurePlayback(spine);

    if (!playback)
    {
        return false;
    }

    const entry = currentEntry(spine);

    if (!entryAnimationName(entry))
    {
        return false;
    }

    playback.entry = entry;

    if (playback.heldTimeScale === null)
    {
        playback.heldTimeScale = timeScaleOf(playback.state);
    }

    try
    {
        playback.state.timeScale = 0;
    }
    catch
    {
        return false;
    }

    return true;
}

export function spineResume(node: PixiNode, loop: boolean): boolean
{
    const spine = asSpine(node);
    const playback = ensurePlayback(spine);

    if (!playback)
    {
        return false;
    }

    const entry = currentEntry(spine);

    if (!entry || !entryAnimationName(entry))
    {
        return false;
    }

    playback.entry = entry;

    const held = playback.heldTimeScale;

    try
    {
        applyEntryLoop(entry, loop);

        playback.state.timeScale = held === null || held === 0 ? 1 : held;
    }
    catch
    {
        return false;
    }

    playback.heldTimeScale = null;

    return true;
}

function entryDuration(entry: SpineTrackEntry): number
{
    const start = typeof entry.animationStart === 'number' ? entry.animationStart : 0;
    const end = typeof entry.animationEnd === 'number' ? entry.animationEnd : 0;

    return end - start;
}

function foldTrackTime(entry: SpineTrackEntry)
{
    const duration = entryDuration(entry);
    const trackTime = entry.trackTime;

    if (!(duration > 0) || typeof trackTime !== 'number' || trackTime <= duration)
    {
        return;
    }

    entry.trackTime = trackTime % duration;

    if (typeof entry.trackLast === 'number' && entry.trackLast > duration)
    {
        entry.trackLast %= duration;
    }

    if (typeof entry.nextTrackLast === 'number' && entry.nextTrackLast > duration)
    {
        entry.nextTrackLast %= duration;
    }
}

function applyEntryLoop(entry: SpineTrackEntry, loop: boolean)
{
    if (!loop)
    {
        if (entry.loop)
        {
            foldTrackTime(entry);
        }

        entry.loop = false;

        return;
    }

    const duration = entryDuration(entry);
    const trackTime = entry.trackTime;

    if (
        !entry.loop
        && duration > 0
        && typeof trackTime === 'number'
        && trackTime >= duration
    )
    {
        return;
    }

    entry.loop = true;
}

export function spineSetTimeScale(node: PixiNode, timeScale: number): boolean
{
    if (!Number.isFinite(timeScale))
    {
        return false;
    }

    const next = Math.max(0, timeScale);
    const playback = playbackByNode.get(node);

    if (playback !== undefined && playback.heldTimeScale !== null)
    {
        playback.heldTimeScale = next;

        return true;
    }

    const state = asSpine(node).state;

    if (state === undefined)
    {
        return false;
    }

    try
    {
        state.timeScale = next;
    }
    catch
    {
        return false;
    }

    return true;
}

export function spineSetLoop(node: PixiNode, loop: boolean)
{
    const entry = currentEntry(asSpine(node));

    if (!entry)
    {
        return;
    }

    try
    {
        applyEntryLoop(entry, loop);
    }
    catch
    {
        void 0;
    }

    const playback = playbackByNode.get(node);

    if (playback)
    {
        playback.entry = entry;
    }
}

export function spineStop(node: PixiNode): boolean
{
    const spine = asSpine(node);
    const playback = ensurePlayback(spine);

    if (!playback)
    {
        return false;
    }

    const entry = currentEntry(spine);

    if (!entry || !entryAnimationName(entry))
    {
        playback.onComplete = null;

        restoreTimeScale(playback);

        playback.entry = null;

        return false;
    }

    playback.entry = entry;
    playback.onComplete = null;

    if (playback.heldTimeScale === null)
    {
        playback.heldTimeScale = timeScaleOf(playback.state);
    }

    const start = typeof entry.animationStart === 'number' ? entry.animationStart : 0;

    try
    {
        playback.state.timeScale = 0;
        entry.trackTime = start;

        if (typeof entry.trackLast === 'number')
        {
            entry.trackLast = -1;
        }

        if (typeof entry.nextTrackLast === 'number')
        {
            entry.nextTrackLast = -1;
        }
    }
    catch
    {
        return false;
    }

    try
    {
        spine.update?.(0);
    }
    catch
    {
        void 0;
    }

    return true;
}

export function spineRelease(node: PixiNode)
{
    spineUnwatchEvents(node);

    const playback = playbackByNode.get(node);

    if (!playback)
    {
        return;
    }

    playback.entry = null;
    playback.onComplete = null;

    restoreTimeScale(playback);

    try
    {
        playback.state.removeListener?.(playback.listener);
    }
    catch
    {
        void 0;
    }

    playbackByNode.delete(node);
}
