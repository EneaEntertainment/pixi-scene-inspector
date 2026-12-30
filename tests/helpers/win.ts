import type { PageGlobals } from '../../src/page-ops/pixi-node';

const createdWins: Array<PageGlobals> = [];

export function createdTestWins(): Array<PageGlobals>
{
    return createdWins;
}

export function clearCreatedTestWins()
{
    createdWins.length = 0;
}

export function createWin(partial: Record<string, unknown> = {}): PageGlobals
{
    const win = { ...partial } as PageGlobals;

    createdWins.push(win);

    return win;
}

export function withPixiVersion<T>(
    win: PageGlobals,
    version: '7.4.2' | '8.24.0',
    fn: () => T,
): T
{
    const page = globalThis as PageGlobals;
    const hadWinPixi = Object.prototype.hasOwnProperty.call(win, 'PIXI');
    const hadPagePixi = Object.prototype.hasOwnProperty.call(page, 'PIXI');
    const previousWinPixi = win.PIXI;
    const previousPagePixi = page.PIXI;

    win.PIXI = {
        ...previousWinPixi,
        VERSION: version,
    };
    page.PIXI = {
        ...previousPagePixi,
        VERSION: version,
    };

    try
    {
        return fn();
    }
    finally
    {
        if (hadWinPixi === true)
        {
            win.PIXI = previousWinPixi;
        }
        else
        {
            delete win.PIXI;
        }

        if (hadPagePixi === true)
        {
            page.PIXI = previousPagePixi;
        }
        else
        {
            delete page.PIXI;
        }
    }
}
