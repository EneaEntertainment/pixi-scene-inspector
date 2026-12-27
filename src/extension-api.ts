function extensionApi(): ChromeExtensionApi
{
    if (typeof browser !== 'undefined' && browser !== undefined && browser.storage !== undefined)
    {
        return browser;
    }

    if (typeof chrome !== 'undefined' && chrome !== undefined && chrome.storage !== undefined)
    {
        return chrome;
    }

    throw new Error('extension storage unavailable');
}

export function getExtensionStorageSync(): ChromeStorageArea
{
    return extensionApi().storage.sync;
}

export function addExtensionStorageChangedListener(
    callback: (
        changes: Record<string, ChromeStorageChange>,
        areaName: string,
    ) => void,
)
{
    extensionApi().storage.onChanged.addListener(callback);
}
