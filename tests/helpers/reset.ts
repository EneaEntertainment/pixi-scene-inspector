import { afterEach } from 'vitest';
import { clearSelectionIds } from '../../src/page-ops/selection-ids';
import { removeCanvases } from './canvas';
import { clearCreatedTestWins, createdTestWins } from './win';

import type { PageGlobals } from '../../src/page-ops/pixi-node';

const PIXI_KEYS: Array<string> = [
    '__PIXI_STAGE__',
    '__PIXI_APP__',
    '__PIXI_RENDERER__',
    '__PIXI_CACHE__',
    '__PIXI_DEVTOOLS__',
    '__PIXI_SCENE_INSPECTOR_CAPTURE__',
    '__PIXI_SCENE_INSPECTOR_HOOK_STATE__',
    '__PIXI_APP_INIT__',
    '__PIXI_RENDERER_INIT__',
    '$pixi',
    'PIXI',
    'Cache',
    'Assets',
];

function clearPixiState(target: PageGlobals)
{
    for (const key of PIXI_KEYS)
    {
        delete (target as Record<string, unknown>)[key];
    }
}

export function resetInspectorState()
{
    clearSelectionIds();
    clearPixiState(globalThis as PageGlobals);

    for (const win of createdTestWins())
    {
        clearPixiState(win);
    }

    clearCreatedTestWins();
    removeCanvases();
}

afterEach(() =>
{
    resetInspectorState();
});
