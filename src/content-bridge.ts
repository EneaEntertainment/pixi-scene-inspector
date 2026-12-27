import { addExtensionStorageChangedListener } from './extension-api';
import { EXTENSION_SETTINGS_STORAGE_KEYS, syncExtensionSettingsToPage } from './extension-settings';

void syncExtensionSettingsToPage();

addExtensionStorageChangedListener((changes, areaName) =>
{
    if (areaName !== 'sync')
    {
        return;
    }

    const touched = EXTENSION_SETTINGS_STORAGE_KEYS.some((key) => key in changes);

    if (!touched)
    {
        return;
    }

    void syncExtensionSettingsToPage();
});
