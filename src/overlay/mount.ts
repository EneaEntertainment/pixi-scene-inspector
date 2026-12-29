import { mount, unmount } from 'svelte';
import { installEditHistoryKeys } from '../edit-history';
import { createInPageHost } from '../host-in-page';
import { applyPixiSceneInspectorMountSettings } from '../page-inspector-settings';
import { installPixiInitHooks } from '../page-ops/pixi-hooks';
import App from '../panel/app.svelte';
import { createSelectionChannel } from '../selection-channel';
import { ensureShadowMount, INSPECTOR_UI_HOST_ID } from './ui-root';

import type { PixiTreeHost } from '../host';
import type { HoverChannel } from '../hover-channel';
import type { InspectorSettingsInput } from '../inspector-settings';
import type { SelectionChannel } from '../selection-channel';

export type MountedPixiSceneInspector = {
    unmount: () => void;
    refresh: () => Promise<void>;
};

export type MountPixiSceneInspectorOptions = {
    host?: PixiTreeHost;
    onBarReady?: (bar: HTMLElement) => void;
    selection?: SelectionChannel;
    hover?: HoverChannel;
    setHighlightEnabled?: (enabled: boolean) => void;
    setRulersEnabled?: (enabled: boolean) => void;
    settings?: InspectorSettingsInput;
};

export function mountPixiSceneInspector(
    target: HTMLElement,
    options?: MountPixiSceneInspectorOptions,
): MountedPixiSceneInspector
{
    installPixiInitHooks();
    applyPixiSceneInspectorMountSettings(options?.settings);

    const host = options?.host ?? createInPageHost();
    const selection = options?.selection ?? createSelectionChannel();
    const rootNode = target.getRootNode();
    const inspectorHost = document.getElementById(INSPECTOR_UI_HOST_ID);
    const alreadyInInspectorShadow = rootNode instanceof ShadowRoot
        && inspectorHost instanceof HTMLElement
        && inspectorHost.shadowRoot === rootNode;
    const mountTarget = ensureShadowMount(target);

    const app = mount(App, {
        target : mountTarget,
        props  : {
            host,
            onBarReady          : options?.onBarReady,
            selection,
            hover               : options?.hover,
            setHighlightEnabled : options?.setHighlightEnabled,
            setRulersEnabled    : options?.setRulersEnabled,
        },
    });

    const removeEditHistoryKeys = installEditHistoryKeys(() =>
    {
        void app.refresh();
    });

    return {
        unmount: () =>
        {
            removeEditHistoryKeys();
            void unmount(app);

            if (!alreadyInInspectorShadow)
            {
                target.shadowRoot?.replaceChildren();
            }
        },

        refresh: () => app.refresh(),
    };
}
