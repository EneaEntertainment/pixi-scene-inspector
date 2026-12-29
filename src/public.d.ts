export type TreeNodeData = {
    id: string;
    uid: number;
    label: string;
    typeName: string;
    visible: boolean;
    cullable: boolean;
    renderable: boolean;
    cachedAsTexture: boolean;
    hasMask: boolean;
    isMask: boolean;
    hideBlocked: boolean;
    children: Array<TreeNodeData>;
};

export type SnapshotResult =
  | { ok: true; tree: TreeNodeData; source: string }
  | { ok: false; reason: string };

export type PixiTreeHost = {
    fetchSnapshot(): Promise<SnapshotResult>;
    selectNode(pathId: string): Promise<boolean>;
    selectNodes(pathIds: Array<string>): Promise<boolean>;
    toggleNodeVisible(pathId: string): Promise<boolean>;
    moveNode(
        sourceId: string,
        parentId: string,
        index: number | null,
    ): Promise<string | null>;
    moveNodes(
        sourceIds: Array<string>,
        parentId: string,
        index: number | null,
    ): Promise<Array<string> | null>;
};

export type SelectionInfo = {
    id: string | null;
    name: string | null;
    ids: Array<string>;
};

export type SelectionChannel = {
    publish: (info: SelectionInfo) => void;
    subscribe: (listener: (info: SelectionInfo) => void) => () => void;
};

export type HotkeyChord = {
    code: string;
    shift: boolean;
    ctrl: boolean;
    alt: boolean;
    meta: boolean;
};

export type HighlightColorSettings = {
    fill: string;
    stroke: string;
    fillAlpha: number;
    fillDragAlpha: number;
};

export type HighlightGuidesSettings = {
    idle: boolean;
    drag: boolean;
};

export type HitAreaSettings = {
    enabled: boolean;
    stroke: string;
};

export type MaskOutlineSettings = {
    enabled: boolean;
    stroke: string;
};

export type RulerGuidesSettings = {
    color: string;
};

export type InspectorSettings = {
    toggleHotkey: HotkeyChord;
    highlightColors: HighlightColorSettings;
    highlightGuides: HighlightGuidesSettings;
    hitArea: HitAreaSettings;
    maskOutline: MaskOutlineSettings;
    rulerGuides: RulerGuidesSettings;
    liveRefreshInterval: number;
    pickIncludeHidden: boolean;
    hoverHighlight: boolean;
};

export type InspectorSettingsInput = Partial<InspectorSettings>;

export type ConfigurePixiSceneInspectorSettingsOptions = {
    persist?: boolean;
};

export type MountedPixiSceneInspector = {
    unmount: () => void;
    refresh: () => Promise<void>;
};

export type MountPixiSceneInspectorOptions = {
    host?: PixiTreeHost;
    selection?: SelectionChannel;
    settings?: InspectorSettingsInput;
};

export type DockPixiSceneInspectorOptions = MountPixiSceneInspectorOptions & {
    height?: number | string;
    resizable?: boolean;
    allowToggle?: () => boolean;
};

export function mountPixiSceneInspector(
    target: HTMLElement,
    options?: MountPixiSceneInspectorOptions,
): MountedPixiSceneInspector;

export function dockPixiSceneInspector(options?: DockPixiSceneInspectorOptions): MountedPixiSceneInspector;

export function togglePixiSceneInspector(options?: DockPixiSceneInspectorOptions): MountedPixiSceneInspector | null;

export function installPixiSceneInspectorHotkey(options?: DockPixiSceneInspectorOptions): boolean;

export function configurePixiSceneInspectorSettings(
    partial?: InspectorSettingsInput,
    options?: ConfigurePixiSceneInspectorSettingsOptions,
): InspectorSettings;

export function getPixiSceneInspectorSettings(): InspectorSettings;

export type PixiSceneInspectorTickerHandlers = {
    stop?: () => void;
    start?: () => void;
    isStarted?: () => boolean;
};

export function configurePixiSceneInspectorTicker(
    handlers?: PixiSceneInspectorTickerHandlers | null,
);
