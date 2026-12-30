import { pickPathIdAt } from '../../src/page-ops/pick';
import { type CanvasRect, createCanvas, stubCanvasRect } from './canvas';
import { createV7Node } from './nodes-v7';
import { createV8Node } from './nodes-v8';
import { createWin, withPixiVersion } from './win';

import type { PageGlobals, PixiNode } from '../../src/page-ops/pixi-node';
import type { DuckNode } from './tree';

export type PickVersion = 'v7' | 'v8';

export type MountPickSceneOptions = {
    version: PickVersion;
    stage: PixiNode;
    canvasRect?: CanvasRect;
    screen?: { width: number; height: number };
    canvasWidth?: number;
    canvasHeight?: number;
};

export function createPickNode(version: PickVersion, options: Record<string, unknown> = {}): DuckNode
{
    if (version === 'v7')
    {
        return createV7Node(options);
    }

    return createV8Node(options);
}

export function mountPickScene(options: MountPickSceneOptions): {
    win: PageGlobals;
    canvas: HTMLCanvasElement;
    version: '7.4.2' | '8.24.0';
}
{
    const screen = options.screen ?? { width: 800, height: 600 };
    const rect = options.canvasRect ?? {
        left   : 0,
        top    : 0,
        width  : screen.width,
        height : screen.height,
    };
    const canvas = createCanvas({
        width     : options.canvasWidth ?? rect.width,
        height    : options.canvasHeight ?? rect.height,
        cssWidth  : rect.width,
        cssHeight : rect.height,
        left      : rect.left,
        top       : rect.top,
    });
    const version = options.version === 'v8' ? '8.24.0' : '7.4.2';
    const app = options.version === 'v8'
        ? { stage: options.stage, canvas, screen }
        : { stage: options.stage, view: canvas, screen };
    const win = createWin({
        __PIXI_APP__ : app,
        PIXI         : { VERSION: version },
    });

    stubCanvasRect(canvas, rect);
    (globalThis as PageGlobals).PIXI = { VERSION: version };

    return { win, canvas, version };
}

export function pickAt(
    scene: ReturnType<typeof mountPickScene>,
    clientX: number,
    clientY: number,
    currentPathId: string | null = null,
    moved = true,
    options: { includeHidden?: boolean; rootPathId?: string | null; reverse?: boolean } = {},
): string | null
{
    return withPixiVersion(scene.win, scene.version, () => pickPathIdAt(
        clientX,
        clientY,
        currentPathId,
        moved,
        scene.win,
        options,
    ));
}
