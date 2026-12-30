import { describe, expect, it } from 'vitest';
import { readAppTickerState, toggleAppTicker } from '../../src/page-ops/ticker';
import { createWin } from '../helpers/win';

function makeTicker(started: boolean)
{
    return {
        started,
        start()
        {
            this.started = true;
        },
        stop()
        {
            this.started = false;
        },
    };
}

describe('app ticker', () =>
{
    it('reads started true and false', () =>
    {
        expect(readAppTickerState(createWin({
            __PIXI_APP__: { ticker: makeTicker(true) },
        }))).toEqual({ started: true });
        expect(readAppTickerState(createWin({
            __PIXI_APP__: { ticker: makeTicker(false) },
        }))).toEqual({ started: false });
    });

    it('toggles start and stop', () =>
    {
        const ticker = makeTicker(true);
        const win = createWin({
            __PIXI_APP__: { ticker },
        });

        expect(toggleAppTicker(win)).toBe(true);
        expect(ticker.started).toBe(false);
        expect(toggleAppTicker(win)).toBe(true);
        expect(ticker.started).toBe(true);
    });

    it('also stops and starts a distinct shared ticker', () =>
    {
        const ticker = makeTicker(true);
        const shared = makeTicker(true);
        const win = createWin({
            __PIXI_APP__ : { ticker },
            PIXI         : { Ticker: { shared } },
        });

        toggleAppTicker(win);

        expect(ticker.started).toBe(false);
        expect(shared.started).toBe(false);

        toggleAppTicker(win);

        expect(ticker.started).toBe(true);
        expect(shared.started).toBe(true);
    });
});
