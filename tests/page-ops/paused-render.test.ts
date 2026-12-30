import { describe, expect, it } from 'vitest';
import { renderScene } from '../../src/page-ops/paused-render';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('renderScene', () =>
{
    it('prefers app.render', () =>
    {
        let appCalled = 0;
        let rendererCalled = 0;
        const win = createWin({
            __PIXI_APP__: {
                render: () =>
                {
                    appCalled += 1;
                },
                renderer: {
                    render: () =>
                    {
                        rendererCalled += 1;
                    },
                },
            },
        });

        expect(renderScene(win)).toBe(true);
        expect(appCalled).toBe(1);
        expect(rendererCalled).toBe(0);
    });

    it('falls back to renderer.render(stage)', () =>
    {
        const stage = createV8Node();
        let rendered: unknown;
        const win = createWin({
            __PIXI_STAGE__    : stage,
            __PIXI_RENDERER__ : {
                lastObjectRendered : stage,
                render             : (target: unknown) =>
                {
                    rendered = target;
                },
            },
        });

        expect(renderScene(win)).toBe(true);
        expect(rendered).toBe(stage);
    });

    it('walks to the topmost parent when lastObjectRendered is missing', () =>
    {
        const child = createV8Node();
        const stage = createV8Node({ children: [child] });
        let rendered: unknown;
        const win = createWin({
            __PIXI_STAGE__    : child,
            __PIXI_RENDERER__ : {
                render: (target: unknown) =>
                {
                    rendered = target;
                },
            },
        });

        expect(renderScene(win)).toBe(true);
        expect(rendered).toBe(stage);
    });

    it('returns false without an app or renderer', () =>
    {
        expect(renderScene(createWin())).toBe(false);
    });
});
