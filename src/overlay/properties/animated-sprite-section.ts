import {
    animatedSpritePause,
    animatedSpritePlay,
    animatedSpritePlaybackInfo,
    animatedSpriteRelease,
    animatedSpriteSetFrame,
    animatedSpriteSetLoop,
    animatedSpriteSetSpeed,
    animatedSpriteStop,
    isAnimatedSpriteLike,
} from '../../page-ops/animated-sprite';
import { createNumberField } from '../fields';
import { createSection, guardSectionSync } from '../fields/section';
import { createAnimationControls } from './animation-chrome';

import type { PixiNode } from '../../page-ops/pixi-node';
import type { NumberField, NumberFieldSpec } from '../fields/types';

export type AnimatedSpriteSection = {
    root: HTMLElement;
    sync: (node: PixiNode | null) => void;
    destroy: () => void;
};

export function createAnimatedSpriteSection(onExportClick: () => void): AnimatedSpriteSection
{
    const ui = createSection('Animation', true, onExportClick);
    const transport = createAnimationControls();

    const speedSpec: NumberFieldSpec = {
        key       : 'animation.speed',
        label     : 'speed',
        step      : 0.01,
        dragAccel : 0.1,
    };

    const frameSpec: NumberFieldSpec = {
        key       : 'animation.frame',
        label     : 'frame',
        step      : 1,
        dragAccel : 2,
        min       : 0,
        max       : 0,
        integer   : true,
    };

    let boundNode: PixiNode | null = null;
    let playing = false;
    let loop = true;

    const speedField: NumberField = createNumberField(speedSpec, (_key, value) =>
    {
        if (!boundNode)
        {
            return;
        }

        animatedSpriteSetSpeed(boundNode, value);
    });

    const frameField: NumberField = createNumberField(frameSpec, (_key, value) =>
    {
        if (!boundNode)
        {
            return;
        }

        animatedSpriteSetFrame(boundNode, value);
    });

    ui.body.append(speedField.root, frameField.root, transport.controls);
    ui.root.style.display = 'none';

    function renderControls()
    {
        transport.renderControls({ playing, loop });
    }

    function hide()
    {
        if (boundNode)
        {
            animatedSpriteRelease(boundNode);

            boundNode = null;
        }

        playing = false;
        loop = true;
        ui.root.style.display = 'none';

        renderControls();
    }

    function syncNode(node: PixiNode | null)
    {
        if (!isAnimatedSpriteLike(node))
        {
            hide();

            return;
        }

        if (node !== boundNode)
        {
            if (boundNode)
            {
                animatedSpriteRelease(boundNode);
            }

            boundNode = node;
            playing = false;
            loop = true;
        }

        const info = animatedSpritePlaybackInfo(node);

        playing = info.playing;
        loop = info.loop;
        frameSpec.max = Math.max(0, info.totalFrames - 1);

        if (!speedField.isBusy())
        {
            speedField.setDisplay(info.speed);
        }

        if (!frameField.isBusy())
        {
            frameField.setDisplay(info.frame);
        }

        ui.root.style.display = 'block';

        renderControls();
    }

    transport.playBtn.addEventListener('click', () =>
    {
        if (!boundNode)
        {
            return;
        }

        if (playing)
        {
            playing = !animatedSpritePause(boundNode);

            renderControls();

            return;
        }

        const wasPaused = animatedSpritePlaybackInfo(boundNode).paused;

        playing = animatedSpritePlay(boundNode);

        if (playing && !wasPaused && !frameField.isBusy())
        {
            frameField.setDisplay(0);
        }

        renderControls();
    });

    transport.stopBtn.addEventListener('click', () =>
    {
        if (!boundNode)
        {
            return;
        }

        const stopped = animatedSpriteStop(boundNode);

        playing = false;

        if (stopped && !frameField.isBusy())
        {
            frameField.setDisplay(0);
        }

        renderControls();
    });

    transport.loopBtn.addEventListener('click', () =>
    {
        loop = !loop;

        if (boundNode)
        {
            animatedSpriteSetLoop(boundNode, loop);
        }

        renderControls();
    });

    renderControls();

    return {
        root: ui.root,

        sync: (node) =>
        {
            guardSectionSync(hide, () =>
            {
                syncNode(node);
            });
        },

        destroy: () =>
        {
            hide();
            speedField.destroy();
            frameField.destroy();
            ui.root.remove();
        },
    };
}
