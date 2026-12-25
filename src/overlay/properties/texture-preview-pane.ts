import { isNodeAlive } from '../../page-ops/pixi-node';
import { nodePreviewTextures, paintTexturePreviewFit, textureInfo } from '../../page-ops/texture';
import { guardSectionSync } from '../fields/section';
import { createTextureInfoList, createTextureInfoSeparator } from './texture-info-list';

import type { PixiNode, PixiTexture } from '../../page-ops/pixi-node';
import type { NodePreviewPage } from '../../page-ops/texture';
import type { TextureInfoList } from './texture-info-list';

export type TexturePreviewPane = {
    root: HTMLElement;
    sync: (node: PixiNode | null) => void;
    destroy: () => void;
};

type PreviewBlock = {
    root: HTMLElement;
    wrap: HTMLElement;
    canvas: HTMLCanvasElement;
    separator: HTMLElement;
    infoList: TextureInfoList;
    texture: PixiTexture;
    atlas?: string;
};

const PREVIEW_MARGIN = 8;
const MULTI_PREVIEW_MAX_HEIGHT = 240;
const MULTI_PREVIEW_HEIGHT_RATIO = 0.45;

function createPreviewCanvas(): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    Object.assign(canvas.style, {
        display        : 'none',
        maxWidth       : '100%',
        imageRendering : 'pixelated',
        border         : '1px solid #6c6c6c',
        boxSizing      : 'border-box',
        pointerEvents  : 'none',
    });

    canvas.setAttribute('aria-hidden', 'true');

    return canvas;
}

function createPreviewWrap(canvas: HTMLCanvasElement): HTMLElement
{
    const wrap = document.createElement('div');

    Object.assign(wrap.style, {
        display        : 'flex',
        flex           : '0 0 auto',
        alignItems     : 'center',
        justifyContent : 'center',
        width          : '100%',
        minWidth       : '0',
        boxSizing      : 'border-box',
    });

    wrap.appendChild(canvas);

    return wrap;
}

function createPreviewBlock(page: NodePreviewPage): PreviewBlock
{
    const blockRoot = document.createElement('div');
    const canvas = createPreviewCanvas();
    const wrap = createPreviewWrap(canvas);
    const separator = createTextureInfoSeparator();
    const infoList = createTextureInfoList();

    Object.assign(blockRoot.style, {
        display       : 'flex',
        flexDirection : 'column',
        alignItems    : 'stretch',
        width         : '100%',
        minWidth      : '0',
        boxSizing     : 'border-box',
    });

    separator.style.display = 'none';
    blockRoot.append(wrap, separator, infoList.root);

    const block: PreviewBlock = {
        root    : blockRoot,
        wrap,
        canvas,
        separator,
        infoList,
        texture : page.texture,
    };

    if (page.atlas !== undefined)
    {
        block.atlas = page.atlas;
    }

    return block;
}

function hideBlockCanvas(block: PreviewBlock, clearInfo = true)
{
    block.canvas.width = 0;
    block.canvas.height = 0;
    block.canvas.style.display = 'none';
    block.canvas.style.width = '';
    block.canvas.style.height = '';

    if (clearInfo)
    {
        block.infoList.clear();
        block.separator.style.display = 'none';
    }
}

function samePreviewPages(blocks: Array<PreviewBlock>, pages: Array<NodePreviewPage>): boolean
{
    if (blocks.length !== pages.length)
    {
        return false;
    }

    for (let i = 0; i < pages.length; i++)
    {
        if (blocks[i].texture !== pages[i].texture || blocks[i].atlas !== pages[i].atlas)
        {
            return false;
        }
    }

    return true;
}

function createPageDivider(): HTMLElement
{
    const root = document.createElement('div');
    const before = document.createElement('div');
    const line = document.createElement('div');
    const after = document.createElement('div');

    Object.assign(root.style, {
        display       : 'flex',
        flexDirection : 'column',
        width         : '100%',
        boxSizing     : 'border-box',
        flexShrink    : '0',
    });

    Object.assign(before.style, {
        minHeight: '16px',
    });

    Object.assign(after.style, {
        minHeight: '16px',
    });

    Object.assign(line.style, {
        width      : '100%',
        height     : '3px',
        background : '#6c6c6c',
        flexShrink : '0',
    });

    root.setAttribute('aria-hidden', 'true');
    root.append(before, line, after);

    return root;
}

function previewMaxHeight(pageCount: number, viewHeight: number): number
{
    if (pageCount <= 1)
    {
        return Math.max(48, viewHeight - (PREVIEW_MARGIN * 2));
    }

    return Math.max(48, Math.min(MULTI_PREVIEW_MAX_HEIGHT, Math.floor(viewHeight * MULTI_PREVIEW_HEIGHT_RATIO)));
}

export function createTexturePreviewPane(): TexturePreviewPane
{
    const root = document.createElement('div');

    Object.assign(root.style, {
        position      : 'relative',
        flex          : '0 0 auto',
        minWidth      : '0',
        width         : '100%',
        overflow      : 'visible',
        boxSizing     : 'border-box',
        background    : '#303030',
        display       : 'none',
        flexDirection : 'column',
        alignItems    : 'stretch',
        padding       : `${PREVIEW_MARGIN}px`,
        gap           : '0',
    });

    root.setAttribute('role', 'tabpanel');
    root.setAttribute('aria-label', 'Textures Properties');

    let boundNode: PixiNode | null = null;
    let blocks: Array<PreviewBlock> = [];
    let observedParent: HTMLElement | null = null;

    function observeViewport()
    {
        const parent = root.parentElement;

        if (parent === null || parent === observedParent)
        {
            return;
        }

        if (observedParent)
        {
            resizeObserver.unobserve(observedParent);
        }

        observedParent = parent;
        resizeObserver.observe(parent);
    }

    function clearBlocks()
    {
        for (const block of blocks)
        {
            hideBlockCanvas(block);
        }

        root.replaceChildren();
        blocks = [];
    }

    function rebuildBlocks(pages: Array<NodePreviewPage>)
    {
        clearBlocks();

        for (let i = 0; i < pages.length; i++)
        {
            if (i > 0)
            {
                root.appendChild(createPageDivider());
            }

            const block = createPreviewBlock(pages[i]);

            blocks.push(block);
            root.appendChild(block.root);
        }
    }

    function paintBlock(block: PreviewBlock, maxWidth: number, maxHeight: number)
    {
        const info = textureInfo(block.texture);

        if (info !== null && info.atlas === undefined && block.atlas !== undefined)
        {
            info.atlas = block.atlas;
        }

        block.infoList.setInfo(info);
        block.separator.style.display = block.infoList.root.style.display === 'none' ? 'none' : 'flex';

        const fit = paintTexturePreviewFit(block.canvas, block.texture, maxWidth, maxHeight);

        if (fit === null)
        {
            hideBlockCanvas(block, false);

            return;
        }

        block.canvas.style.display = 'block';
        block.canvas.style.width = `${fit.width}px`;
        block.canvas.style.height = `${fit.height}px`;
    }

    function paint()
    {
        observeViewport();

        if (!isNodeAlive(boundNode))
        {
            clearBlocks();

            return;
        }

        const pages = nodePreviewTextures(boundNode);

        if (pages.length === 0)
        {
            clearBlocks();

            return;
        }

        if (!samePreviewPages(blocks, pages))
        {
            rebuildBlocks(pages);
        }

        const viewport = root.parentElement;
        const viewHeight = viewport ? viewport.clientHeight : root.clientHeight;
        const maxHeight = previewMaxHeight(pages.length, viewHeight);

        for (const block of blocks)
        {
            const maxWidth = Math.max(0, block.wrap.clientWidth);

            paintBlock(block, maxWidth, maxHeight);
        }
    }

    const resizeObserver = new ResizeObserver(() =>
    {
        paint();
    });

    resizeObserver.observe(root);

    return {
        root,

        sync: (node) =>
        {
            guardSectionSync(() =>
            {
                boundNode = null;
                clearBlocks();
            }, () =>
            {
                if (!isNodeAlive(node) || nodePreviewTextures(node).length === 0)
                {
                    boundNode = null;
                    clearBlocks();

                    return;
                }

                boundNode = node;
                paint();
            });
        },

        destroy: () =>
        {
            resizeObserver.disconnect();
            observedParent = null;
            boundNode = null;
            clearBlocks();
            root.remove();
        },
    };
}
