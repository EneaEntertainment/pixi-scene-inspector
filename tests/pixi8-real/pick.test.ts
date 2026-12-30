import { Matrix } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { readWorldTransform } from '../../src/page-ops/geometry';
import { pickPathIdAt } from '../../src/page-ops/pick';
import {
    clientCenterOf,
    Container,
    Graphics,
    mountRealPickScene,
    refreshWorld,
    Sprite,
    Texture,
} from '../helpers/pixi8-real';

import type { PixiNode } from '../../src/page-ops/pixi-node';

describe('pixi 8 real pick', () =>
{
    it('picks the logo instead of a shifted graphics board', () =>
    {
        const stage = new Container();
        const logo = new Sprite(Texture.WHITE);
        const board = new Graphics().rect(0, 0, 605, 400).fill(0x336699);

        logo.x = 40;
        logo.y = 40;
        logo.width = 80;
        logo.height = 80;
        board.x = 250;
        board.y = 0;
        stage.addChild(logo);
        stage.addChild(board);
        refreshWorld(stage);

        const scene = mountRealPickScene(stage);
        const click = clientCenterOf(logo, scene.canvas, scene.screen);
        const path = pickPathIdAt(click.x, click.y, null, true, scene.win);

        expect(path).toBe('0.0');
    });

    it('exposes a current worldTransform from getGlobalTransform without a renderer', () =>
    {
        const stage = new Container();
        const logo = new Sprite(Texture.WHITE);

        logo.x = 40;
        logo.y = 40;
        stage.addChild(logo);
        refreshWorld(stage);

        const global = logo.getGlobalTransform(new Matrix());
        const world = readWorldTransform(logo as PixiNode);

        expect(world?.tx).toBe(40);
        expect(world?.ty).toBe(40);
        expect(world?.tx).toBe(global.tx);
        expect(world?.ty).toBe(global.ty);
    });

    it('picks the logo through real containsPoint when bounds fallbacks are disabled', () =>
    {
        const stage = new Container();
        const logo = new Sprite(Texture.WHITE);
        const board = new Graphics().rect(0, 0, 605, 400).fill(0x336699);

        logo.x = 40;
        logo.y = 40;
        logo.width = 80;
        logo.height = 80;
        board.x = 250;
        board.y = 0;
        stage.addChild(logo);
        stage.addChild(board);
        refreshWorld(stage);

        const emptyBounds = {
            x             : 0,
            y             : 0,
            width         : 0,
            height        : 0,
            minX          : 0,
            minY          : 0,
            maxX          : 0,
            maxY          : 0,
            contains      : () => false,
            containsPoint : () => false,
        };
        const hideFallbacks = (node: Container) =>
        {
            const loose = node as {
                getBounds: () => unknown;
                getLocalBounds: () => unknown;
            };

            loose.getBounds = () => emptyBounds;
            loose.getLocalBounds = () => ({});
        };

        hideFallbacks(stage);
        hideFallbacks(logo);
        hideFallbacks(board);

        const scene = mountRealPickScene(stage);
        const path = pickPathIdAt(80, 80, null, true, scene.win);

        expect(path).toBe('0.0');
    });
});
