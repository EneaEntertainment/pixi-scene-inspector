import { mount, unmount } from 'svelte';
import { installEditHistoryKeys, markInspectorRoot } from '../edit-history';
import { createInPageHost } from '../host-in-page';
import { applyPixiSceneInspectorMountSettings } from '../page-inspector-settings';
import App from '../panel/app.svelte';
import { createSelectionChannel } from '../selection-channel';

import type { PixiTreeHost } from '../host';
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
    setHighlightEnabled?: (enabled: boolean) => void;
    setRulersEnabled?: (enabled: boolean) => void;
    settings?: InspectorSettingsInput;
};

export function mountPixiSceneInspector(
    target: HTMLElement,
    options?: MountPixiSceneInspectorOptions,
): MountedPixiSceneInspector
{
    applyPixiSceneInspectorMountSettings(options?.settings);

    const host = options?.host ?? createInPageHost();
    const selection = options?.selection ?? createSelectionChannel();

    const app = mount(App, {
        target,
        props: {
            host,
            onBarReady          : options?.onBarReady,
            selection,
            setHighlightEnabled : options?.setHighlightEnabled,
            setRulersEnabled    : options?.setRulersEnabled,
        },
    });

    markInspectorRoot(target);

    const removeEditHistoryKeys = installEditHistoryKeys(() =>
    {
        void app.refresh();
    });

    return {
        unmount: () =>
        {
            removeEditHistoryKeys();
            void unmount(app);
        },

        refresh: () => app.refresh(),
    };
}
