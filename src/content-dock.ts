import { installPixiSceneInspectorHotkey } from './index';
import { findRoot } from './page-ops/root';

const SHELL_ID = 'pixi-scene-inspector-shell';

function isTopFrame()
{
    try
    {
        return window === window.top;
    }
    catch
    {
        return false;
    }
}

function allowToggle()
{
    if (isTopFrame())
    {
        return true;
    }

    if (document.getElementById(SHELL_ID))
    {
        return true;
    }

    return findRoot() !== null;
}

installPixiSceneInspectorHotkey({ allowToggle });
