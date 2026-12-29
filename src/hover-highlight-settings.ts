import { createDocumentSettingChannel } from './document-setting-channel';

export const DEFAULT_HOVER_HIGHLIGHT = true;
export const HOVER_HIGHLIGHT_STORAGE_KEY = 'hoverHighlight';

const HOVER_HIGHLIGHT_EVENT = 'pixi-scene-inspector-hover-highlight';
const HOVER_HIGHLIGHT_ATTR = 'data-psi-hover-highlight';

export function normalizeHoverHighlight(raw: unknown): boolean
{
    if (typeof raw === 'boolean')
    {
        return raw;
    }

    return DEFAULT_HOVER_HIGHLIGHT;
}

export function resolveHoverHighlight(raw: unknown): boolean
{
    if (raw === undefined || raw === null)
    {
        return DEFAULT_HOVER_HIGHLIGHT;
    }

    return normalizeHoverHighlight(raw);
}

const channel = createDocumentSettingChannel<boolean>({
    attr      : HOVER_HIGHLIGHT_ATTR,
    event     : HOVER_HIGHLIGHT_EVENT,
    serialize : (value) => (value ? '1' : '0'),
    parse     : (raw) => raw === '1' || raw === 'true',
    normalize : normalizeHoverHighlight,
});

export const readHoverHighlightAttr = channel.readAttr;
export const publishHoverHighlight = channel.publish;
export const subscribeHoverHighlight = channel.subscribe;

export function readHoverHighlightEnabled(): boolean
{
    return readHoverHighlightAttr() ?? DEFAULT_HOVER_HIGHLIGHT;
}
