import { describe, expect, it } from 'vitest';
import { resolveAliveNodesByIds, resolveLiveSelectionNodes } from '../../src/page-ops/resolve-selection';
import { selectNode, selectNodes } from '../../src/page-ops/select';
import { getSelectionIds } from '../../src/page-ops/selection-ids';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

function scene()
{
    const first = createV8Node({ label: 'a' });
    const second = createV8Node({ label: 'b' });
    const stage = createV8Node({ children: [first, second] });
    const win = createWin({ __PIXI_STAGE__: stage });

    return { first, second, stage, win };
}

describe('selection', () =>
{
    it('sets $pixi and selection ids for a valid path', () =>
    {
        const { first, win } = scene();

        expect(selectNode('0.0', win)).toBe(true);
        expect(win.$pixi).toBe(first);
        expect(getSelectionIds()).toEqual(['0.0']);
    });

    it('clears selection for an empty list', () =>
    {
        const { win } = scene();

        selectNode('0.0', win);
        expect(selectNodes([], win)).toBe(true);
        expect(win.$pixi).toBeUndefined();
        expect(getSelectionIds()).toEqual([]);
    });

    it('clears and returns false for an invalid path', () =>
    {
        const { win } = scene();

        expect(selectNode('0.9', win)).toBe(false);
        expect(win.$pixi).toBeUndefined();
        expect(getSelectionIds()).toEqual([]);
    });

    it('resolves multiple live nodes from selection ids', () =>
    {
        const { first, second, win } = scene();

        selectNodes(['0.0', '0.1'], win);

        expect(resolveLiveSelectionNodes(win)).toEqual([first, second]);
    });

    it('resolves a single selection from $pixi', () =>
    {
        const { first, win } = scene();

        selectNode('0.0', win);

        expect(resolveLiveSelectionNodes(win)).toEqual([first]);
    });

    it('skips destroyed nodes', () =>
    {
        const { first, second, win } = scene();

        first.destroyed = true;

        expect(resolveAliveNodesByIds(['0.0', '0.1'], win)).toEqual([second]);
    });
});
