import { Container, Graphics, Matrix, Sprite, Texture } from 'pixi.js';
import { createCanvas } from './canvas';
import { createWin } from './win';

import type { PageGlobals } from '../../src/page-ops/pixi-node';

export { Container, Graphics, Sprite, Texture };

function syncWorldTransform(node: Container)
{
    Object.defineProperty(node, 'worldTransform', {
        configurable : true,
        enumerable   : true,
        get          : () => node.getGlobalTransform(new Matrix()),
    });

    node.getBounds();

    for (const child of node.children)
    {
        syncWorldTransform(child);
    }
}

export function refreshWorld(node: Container)
{
    syncWorldTransform(node);
}

export function clientCenterOf(
    node: Container,
    canvas: HTMLCanvasElement,
    screen: { width: number; height: number },
): { x: number; y: number }
{
    const bounds = node.getBounds();
    const worldX = bounds.x + (bounds.width / 2);
    const worldY = bounds.y + (bounds.height / 2);
    const rect = canvas.getBoundingClientRect();

    return {
        x : rect.left + ((worldX / screen.width) * rect.width),
        y : rect.top + ((worldY / screen.height) * rect.height),
    };
}

export function mountRealPickScene(stage: Container): {
    win: PageGlobals;
    canvas: HTMLCanvasElement;
    screen: { width: number; height: number };
}
{
    const canvas = createCanvas();
    const screen = { width: 800, height: 600 };
    const win = createWin({
        __PIXI_APP__: {
            stage,
            canvas,
            screen,
        },
        PIXI: {
            VERSION: '8.24.0',
        },
    });

    (globalThis as PageGlobals).PIXI = { VERSION: '8.24.0' };
    refreshWorld(stage);

    return { win, canvas, screen };
}
