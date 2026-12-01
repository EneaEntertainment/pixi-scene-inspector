import { typeNameOf } from './types';

import type { PixiNode } from './pixi-node';

type AnimatedSpriteLike = PixiNode & {
    play: () => void;
    stop: () => void;
    playing: boolean;
    loop: boolean;
    animationSpeed: number;
    currentFrame: number;
    totalFrames: number;
    gotoAndPlay?: (frameNumber: number) => void;
    gotoAndStop?: (frameNumber: number) => void;
};

type Playback = {
    paused: boolean;
};

export type AnimatedSpritePlaybackInfo = {
    playing: boolean;
    paused: boolean;
    loop: boolean;
    speed: number;
    frame: number;
    totalFrames: number;
};

const ANIMATED_SPRITE_TYPES = new Set(['AnimatedSprite', 'GifSprite']);

const playbackByNode = new WeakMap<PixiNode, Playback>();

function asAnimated(node: PixiNode): AnimatedSpriteLike
{
    return node as AnimatedSpriteLike;
}

function ensurePlayback(node: PixiNode): Playback
{
    const existing = playbackByNode.get(node);

    if (existing)
    {
        return existing;
    }

    const playback: Playback = { paused: false };

    playbackByNode.set(node, playback);

    return playback;
}

export function isAnimatedSpriteLike(node: PixiNode | null | undefined): node is PixiNode
{
    if (!node || !ANIMATED_SPRITE_TYPES.has(typeNameOf(node)))
    {
        return false;
    }

    const sprite = asAnimated(node);

    return (
        typeof sprite.play === 'function'
        && typeof sprite.stop === 'function'
        && typeof sprite.playing === 'boolean'
        && typeof sprite.loop === 'boolean'
        && typeof sprite.animationSpeed === 'number'
        && typeof sprite.currentFrame === 'number'
        && typeof sprite.totalFrames === 'number'
        && sprite.totalFrames > 0
    );
}

export function animatedSpritePlaybackInfo(node: PixiNode): AnimatedSpritePlaybackInfo
{
    const sprite = asAnimated(node);
    const playback = playbackByNode.get(node);
    const playing = !!sprite.playing;

    return {
        playing,
        paused      : !playing && !!playback?.paused,
        loop        : !!sprite.loop,
        speed       : sprite.animationSpeed,
        frame       : sprite.currentFrame,
        totalFrames : sprite.totalFrames,
    };
}

export function animatedSpritePlay(node: PixiNode): boolean
{
    if (!isAnimatedSpriteLike(node))
    {
        return false;
    }

    const sprite = asAnimated(node);
    const playback = ensurePlayback(node);

    try
    {
        if (playback.paused)
        {
            playback.paused = false;
            sprite.play();
        }
        else if (typeof sprite.gotoAndPlay === 'function')
        {
            sprite.gotoAndPlay(0);
        }
        else
        {
            sprite.currentFrame = 0;
            sprite.play();
        }
    }
    catch
    {
        return false;
    }

    return sprite.playing;
}

export function animatedSpritePause(node: PixiNode): boolean
{
    if (!isAnimatedSpriteLike(node))
    {
        return false;
    }

    const sprite = asAnimated(node);

    if (!sprite.playing)
    {
        return false;
    }

    const playback = ensurePlayback(node);

    try
    {
        sprite.stop();
    }
    catch
    {
        return false;
    }

    playback.paused = !sprite.playing;

    return playback.paused;
}

export function animatedSpriteStop(node: PixiNode): boolean
{
    if (!isAnimatedSpriteLike(node))
    {
        return false;
    }

    const sprite = asAnimated(node);
    const playback = ensurePlayback(node);

    try
    {
        if (typeof sprite.gotoAndStop === 'function')
        {
            sprite.gotoAndStop(0);
        }
        else
        {
            sprite.stop();
            sprite.currentFrame = 0;
        }
    }
    catch
    {
        return false;
    }

    playback.paused = false;

    return !sprite.playing;
}

export function animatedSpriteSetLoop(node: PixiNode, loop: boolean)
{
    if (!isAnimatedSpriteLike(node))
    {
        return;
    }

    asAnimated(node).loop = loop;
}

export function animatedSpriteSetSpeed(node: PixiNode, speed: number)
{
    if (!isAnimatedSpriteLike(node) || !Number.isFinite(speed))
    {
        return;
    }

    asAnimated(node).animationSpeed = speed;
}

export function animatedSpriteSetFrame(node: PixiNode, frame: number)
{
    if (!isAnimatedSpriteLike(node) || !Number.isFinite(frame))
    {
        return;
    }

    const sprite = asAnimated(node);
    const max = Math.max(0, sprite.totalFrames - 1);
    const next = Math.max(0, Math.min(max, Math.round(frame)));

    try
    {
        sprite.currentFrame = next;
    }
    catch
    {
        void 0;
    }
}

export function animatedSpriteRelease(node: PixiNode)
{
    playbackByNode.delete(node);
}
