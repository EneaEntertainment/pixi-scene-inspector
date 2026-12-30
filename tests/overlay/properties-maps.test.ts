import { describe, expect, it } from 'vitest';
import { findBooleanMap, findNumberMap, findStringMap, mapsForNode } from '../../src/overlay/properties/node';
import { createV7Node } from '../helpers/nodes-v7';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin, withPixiVersion } from '../helpers/win';

describe('mapsForNode', () =>
{
    it('maps label for a v8 node instead of name', () =>
    {
        const win = createWin();
        const node = createV8Node({ label: 'hero' });

        node.name = 'ignored';

        withPixiVersion(win, '8.24.0', () =>
        {
            const maps = mapsForNode(node);

            expect(findStringMap(maps, 'label')?.get()).toBe('hero');
            expect(findStringMap(maps, 'name')).toBeUndefined();
        });
    });

    it('maps name for a v7 node without label', () =>
    {
        const win = createWin();
        const node = createV7Node({ name: 'board' });

        withPixiVersion(win, '7.4.2', () =>
        {
            const maps = mapsForNode(node);

            expect(findStringMap(maps, 'name')?.get()).toBe('board');
            expect(findStringMap(maps, 'label')).toBeUndefined();
        });
    });

    it('maps numeric blendMode to a name and writes a number', () =>
    {
        const node = createV7Node({ blendMode: 0 });
        const maps = mapsForNode(node);
        const blend = findStringMap(maps, 'blendMode');

        expect(blend?.get()).toBe('normal');
        blend?.set('add');
        expect(node.blendMode).toBe(1);
    });

    it('maps string blendMode', () =>
    {
        const node = createV8Node({ blendMode: 'multiply' });
        const maps = mapsForNode(node);
        const blend = findStringMap(maps, 'blendMode');

        expect(blend?.get()).toBe('multiply');
        blend?.set('screen');
        expect(node.blendMode).toBe('screen');
    });

    it('maps numeric and Color-like tint', () =>
    {
        const numeric = createV7Node({ tint: 0xff0000 });
        const colored = createV8Node({
            tint: {
                toHex    : () => '#00ff00',
                toNumber : () => 0x00ff00,
            },
        });

        expect(findStringMap(mapsForNode(numeric), 'tint')?.get()).toBe('#ff0000');
        expect(findStringMap(mapsForNode(colored), 'tint')?.get()).toBe('#00ff00');
    });

    it('maps eventMode when it is a string', () =>
    {
        const node = createV8Node({ eventMode: 'static' });

        expect(findStringMap(mapsForNode(node), 'eventMode')?.get()).toBe('static');
        expect(findBooleanMap(mapsForNode(node), 'interactive')).toBeUndefined();
    });

    it('maps interactive when eventMode is missing', () =>
    {
        const node = createV7Node({ interactive: true });

        expect(findBooleanMap(mapsForNode(node), 'interactive')?.get()).toBe(true);
        expect(findStringMap(mapsForNode(node), 'eventMode')).toBeUndefined();
    });

    it('maps origin from _origin', () =>
    {
        const node = createV8Node();

        node._origin = { x: 4, y: 5 };

        const maps = mapsForNode(node);

        expect(findNumberMap(maps, 'origin.x')?.get()).toBe(4);
        expect(findNumberMap(maps, 'origin.y')?.get()).toBe(5);
    });
});
