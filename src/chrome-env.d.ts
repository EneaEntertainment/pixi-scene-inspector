type ChromeStorageChange = {
    oldValue?: unknown;
    newValue?: unknown;
};

type ChromeStorageArea = {
    get(keys?: string | Array<string> | Record<string, unknown> | null): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
};

type ChromeStorageApi = {
    sync: ChromeStorageArea;
    onChanged: {
        addListener: (
            callback: (
                changes: Record<string, ChromeStorageChange>,
                areaName: string,
            ) => void,
        ) => void;
    };
};

type ChromeExtensionApi = {
    storage: ChromeStorageApi;
};

declare const chrome: ChromeExtensionApi | undefined;

declare const browser: ChromeExtensionApi | undefined;
