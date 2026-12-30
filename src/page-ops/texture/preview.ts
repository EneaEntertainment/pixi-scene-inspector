import { readHookCapture, readPixiApp, readPixiDevtools, readPixiRenderer } from '../pixi-hooks';
import { textureBaseTexture } from './is-texture';

import type { PageGlobals, PixiNode, PixiTexture } from '../pixi-node';

type TexturePreviewSource = {
    image: CanvasImageSource;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    oriented?: boolean;
};

type SpriteLike = {
    destroy?: () => void;
};

type SpriteCtor = new (options?: unknown) => SpriteLike;

type ExtractedPreview = {
    canvas: HTMLCanvasElement;
    oriented: boolean;
};

type PreviewEventTarget = {
    on?: (event: string, listener: () => void) => unknown;
    _updateID?: unknown;
    _resourceId?: unknown;
    resource?: unknown;
    pixelWidth?: unknown;
    pixelHeight?: unknown;
    width?: unknown;
    height?: unknown;
};

type PreviewSourceWatch = {
    revision: number;
};

type ExtractedPreviewStamp = {
    revision: number;
    updateId: number | undefined;
    resourceId: number | undefined;
    resource: unknown;
    width: number | undefined;
    height: number | undefined;
    frameX: number | undefined;
    frameY: number | undefined;
    frameWidth: number | undefined;
    frameHeight: number | undefined;
};

type ExtractedPreviewCacheEntry = {
    stamp: ExtractedPreviewStamp;
    preview: ExtractedPreview | null;
};

const extractedPreviewCache = new WeakMap<object, ExtractedPreviewCacheEntry>();
const previewSourceWatches = new WeakMap<object, PreviewSourceWatch>();
const PREVIEW_SOURCE_EVENTS = ['update', 'change', 'resize', 'unload', 'dispose'] as const;

function previewNumber(value: unknown): number | undefined
{
    if (typeof value === 'number' && Number.isFinite(value))
    {
        return value;
    }

    return undefined;
}

function previewWatchTarget(texture: PixiTexture): PreviewEventTarget | undefined
{
    if (texture.source !== undefined && typeof texture.source === 'object')
    {
        return texture.source;
    }

    const base = textureBaseTexture(texture);

    if (base !== undefined && typeof base === 'object')
    {
        return base;
    }

    return undefined;
}

function bumpPreviewRevision(target: object)
{
    const watch = previewSourceWatches.get(target);

    if (watch === undefined)
    {
        return;
    }

    watch.revision += 1;
}

function watchPreviewSource(target: PreviewEventTarget)
{
    if (previewSourceWatches.has(target))
    {
        return;
    }

    previewSourceWatches.set(target, { revision: 0 });

    if (typeof target.on !== 'function')
    {
        return;
    }

    const bump = () =>
    {
        bumpPreviewRevision(target);
    };

    for (const event of PREVIEW_SOURCE_EVENTS)
    {
        target.on(event, bump);
    }
}

function previewSourceRevision(texture: PixiTexture): number
{
    const target = previewWatchTarget(texture);

    if (target === undefined)
    {
        return 0;
    }

    watchPreviewSource(target);

    return previewSourceWatches.get(target)?.revision ?? 0;
}

function extractedPreviewStamp(texture: PixiTexture): ExtractedPreviewStamp
{
    const target = previewWatchTarget(texture);
    const frame = texture.frame;

    return {
        revision    : previewSourceRevision(texture),
        updateId    : previewNumber(target?._updateID),
        resourceId  : previewNumber(target?._resourceId),
        resource    : textureResourceCandidate(texture),
        width       : previewNumber(target?.pixelWidth) ?? previewNumber(target?.width) ?? previewNumber(texture.width),
        height      : previewNumber(target?.pixelHeight) ?? previewNumber(target?.height) ?? previewNumber(texture.height),
        frameX      : previewNumber(frame?.x),
        frameY      : previewNumber(frame?.y),
        frameWidth  : previewNumber(frame?.width),
        frameHeight : previewNumber(frame?.height),
    };
}

function extractedPreviewStampEquals(left: ExtractedPreviewStamp, right: ExtractedPreviewStamp): boolean
{
    return left.revision === right.revision
        && left.updateId === right.updateId
        && left.resourceId === right.resourceId
        && left.resource === right.resource
        && left.width === right.width
        && left.height === right.height
        && left.frameX === right.frameX
        && left.frameY === right.frameY
        && left.frameWidth === right.frameWidth
        && left.frameHeight === right.frameHeight;
}

function pooledTextureLabel(value: unknown): boolean
{
    return typeof value === 'string' && value.startsWith('texturePool_');
}

function textureSourceIdentity(texture: PixiTexture): object | undefined
{
    if (texture.source !== undefined && typeof texture.source === 'object')
    {
        return texture.source;
    }

    const base = textureBaseTexture(texture);

    if (base !== undefined && typeof base === 'object')
    {
        return base;
    }

    return undefined;
}

function managedTextureMatches(candidate: unknown, texture: PixiTexture): boolean
{
    if (candidate === undefined || candidate === null || typeof candidate !== 'object')
    {
        return false;
    }

    if (candidate === texture)
    {
        return true;
    }

    const source = textureSourceIdentity(texture);

    if (source === undefined)
    {
        return false;
    }

    const managed = candidate as PixiTexture;

    return managed.source === source || managed.baseTexture === source;
}

function sourceUsedByActiveText(
    texture: PixiTexture,
    win: PageGlobals,
): boolean
{
    const renderer = resolvePixiRenderer(win);
    const systems = [renderer?.canvasText, renderer?.htmlText];

    for (const system of systems)
    {
        const active = system?._activeTextures;

        if (active === undefined)
        {
            continue;
        }

        for (const entry of Object.values(active))
        {
            if (entry !== undefined && entry !== null && managedTextureMatches(entry.texture, texture))
            {
                return true;
            }
        }
    }

    return false;
}

function isCanvasImageSource(value: unknown): value is CanvasImageSource
{
    if (!value || typeof value !== 'object')
    {
        return false;
    }

    if (value instanceof HTMLImageElement)
    {
        return value.complete && value.naturalWidth > 0;
    }

    if (value instanceof HTMLCanvasElement)
    {
        return value.width > 0 && value.height > 0;
    }

    if (typeof ImageBitmap !== 'undefined' && value instanceof ImageBitmap)
    {
        return value.width > 0 && value.height > 0;
    }

    if (value instanceof HTMLVideoElement)
    {
        return value.videoWidth > 0 && value.videoHeight > 0;
    }

    if (typeof OffscreenCanvas !== 'undefined' && value instanceof OffscreenCanvas)
    {
        return value.width > 0 && value.height > 0;
    }

    return false;
}

function textureResourceCandidate(texture: PixiTexture): unknown
{
    if (texture.source && 'resource' in texture.source)
    {
        return texture.source.resource;
    }

    const resource = textureBaseTexture(texture)?.resource;

    if (!resource)
    {
        return undefined;
    }

    if (isCanvasImageSource(resource))
    {
        return resource;
    }

    if (resource.source !== undefined)
    {
        return resource.source;
    }

    return undefined;
}

function textureResolution(texture: PixiTexture): number
{
    const candidates: Array<number | undefined> = [
        texture.source?.resolution,
        texture.source?._resolution,
    ];

    if (!texture.source)
    {
        candidates.push(textureBaseTexture(texture)?.resolution);
    }

    for (const value of candidates)
    {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0)
        {
            return value;
        }
    }

    return 1;
}

function imagePixelSize(image: CanvasImageSource): { width: number; height: number }
{
    if (image instanceof HTMLImageElement)
    {
        return { width: image.naturalWidth, height: image.naturalHeight };
    }

    if (image instanceof HTMLVideoElement)
    {
        return { width: image.videoWidth, height: image.videoHeight };
    }

    if ('width' in image && 'height' in image)
    {
        return {
            width  : Number(image.width) || 0,
            height : Number(image.height) || 0,
        };
    }

    return { width: 0, height: 0 };
}

function resolvePixiRenderer(win: PageGlobals = globalThis as PageGlobals)
{
    return readPixiRenderer(win);
}

function cloneToHtmlCanvas(source: CanvasImageSource): HTMLCanvasElement | null
{
    const { width, height } = imagePixelSize(source);

    if (width <= 0 || height <= 0)
    {
        return null;
    }

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');

    if (!ctx)
    {
        return null;
    }

    try
    {
        ctx.drawImage(source, 0, 0);

        return canvas;
    }
    catch
    {
        return null;
    }
}

function isCanvasLikeResource(image: CanvasImageSource): boolean
{
    if (image instanceof HTMLCanvasElement)
    {
        return true;
    }

    return typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas;
}

function isPooledCanvasTexture(
    texture: PixiTexture,
    image: CanvasImageSource,
    win: PageGlobals,
): boolean
{
    if (!isCanvasLikeResource(image))
    {
        return false;
    }

    if (
        pooledTextureLabel(texture.label)
        || pooledTextureLabel(texture.source?.label)
        || pooledTextureLabel(texture.baseTexture?.label)
    )
    {
        return true;
    }

    return sourceUsedByActiveText(texture, win);
}

function canvasRegionHasVisiblePixels(
    image: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
): boolean
{
    if (!isCanvasLikeResource(image))
    {
        return true;
    }

    const canvas = image as HTMLCanvasElement | OffscreenCanvas;

    try
    {
        const ctx = canvas.getContext('2d');

        if (!ctx)
        {
            return true;
        }

        const x = Math.max(0, Math.floor(sx));
        const y = Math.max(0, Math.floor(sy));
        const width = Math.max(0, Math.min(canvas.width - x, Math.ceil(sw)));
        const height = Math.max(0, Math.min(canvas.height - y, Math.ceil(sh)));

        if (width <= 0 || height <= 0)
        {
            return false;
        }

        const data = ctx.getImageData(x, y, width, height).data;

        for (let i = 3; i < data.length; i += 4)
        {
            if (data[i] !== 0)
            {
                return true;
            }
        }

        return false;
    }
    catch
    {
        return true;
    }
}

function extractedPreviewSource(
    texture: PixiTexture,
    win: PageGlobals,
): TexturePreviewSource | null
{
    const extracted = extractTextureCanvas(texture, win);

    if (extracted === null)
    {
        return null;
    }

    return {
        image    : extracted.canvas,
        sx       : 0,
        sy       : 0,
        sw       : extracted.canvas.width,
        sh       : extracted.canvas.height,
        oriented : extracted.oriented,
    };
}

function canvasFromExtracted(extracted: unknown): HTMLCanvasElement | null
{
    if (extracted instanceof HTMLCanvasElement && extracted.width > 0 && extracted.height > 0)
    {
        return extracted;
    }

    if (isCanvasImageSource(extracted))
    {
        return cloneToHtmlCanvas(extracted);
    }

    return null;
}

function canvasHasVisiblePixels(canvas: HTMLCanvasElement): boolean
{
    return canvasRegionHasVisiblePixels(canvas, 0, 0, canvas.width, canvas.height);
}

function nodeChildren(node: PixiNode): Array<PixiNode>
{
    if (Array.isArray(node.children))
    {
        return node.children;
    }

    if (node.children && Array.isArray(node.children.list))
    {
        return node.children.list;
    }

    if (Array.isArray(node.list))
    {
        return node.list;
    }

    return [];
}

function isSpriteHost(node: PixiNode): boolean
{
    if (node.renderPipeId === 'sprite')
    {
        return true;
    }

    if (Array.isArray((node as PixiNode & { textures?: unknown }).textures))
    {
        return false;
    }

    return node.texture !== undefined && node.anchor !== undefined;
}

function findSpriteCtor(node: PixiNode | null | undefined, seen: Set<PixiNode>): SpriteCtor | undefined
{
    if (node === undefined || node === null || seen.has(node))
    {
        return undefined;
    }

    seen.add(node);

    const ctor = (node as PixiNode & { constructor?: unknown }).constructor;

    if (isSpriteHost(node) && typeof ctor === 'function')
    {
        return ctor as SpriteCtor;
    }

    const root = node._view3d?.root;

    if (root !== undefined && root !== node)
    {
        const fromRoot = findSpriteCtor(root, seen);

        if (fromRoot !== undefined)
        {
            return fromRoot;
        }
    }

    for (const child of nodeChildren(node))
    {
        const found = findSpriteCtor(child, seen);

        if (found !== undefined)
        {
            return found;
        }
    }

    return undefined;
}

function resolveSpriteCtor(win: PageGlobals): SpriteCtor | undefined
{
    const pixiSprite = win.PIXI?.Sprite;

    if (typeof pixiSprite === 'function')
    {
        return pixiSprite as SpriteCtor;
    }

    const seen = new Set<PixiNode>();
    const capture = readHookCapture(win);
    const devtools = readPixiDevtools(win);
    const roots: Array<PixiNode | null | undefined> = [
        win.__PIXI_STAGE__,
        win.__PIXI_APP__?.stage,
        resolvePixiRenderer(win)?.lastObjectRendered,
        resolvePixiRenderer(win)?._lastObjectRendered,
        win.$pixi,
        capture?.stage,
        readPixiApp(win)?.stage,
        capture?.app?.stage,
        devtools?.stage,
        devtools?.app?.stage,
    ];

    for (const root of roots)
    {
        const found = findSpriteCtor(root, seen);

        if (found !== undefined)
        {
            return found;
        }
    }

    return undefined;
}

function createPreviewSprite(texture: PixiTexture, win: PageGlobals): SpriteLike | undefined
{
    const Ctor = resolveSpriteCtor(win);

    if (Ctor === undefined)
    {
        return undefined;
    }

    try
    {
        return new Ctor(texture);
    }
    catch
    {
        try
        {
            return new Ctor({ texture });
        }
        catch
        {
            return undefined;
        }
    }
}

function destroyPreviewSprite(sprite: SpriteLike)
{
    if (typeof sprite.destroy === 'function')
    {
        try
        {
            sprite.destroy();
        }
        catch
        {
            return;
        }
    }
}

function isCompressedTexture(texture: PixiTexture): boolean
{
    if (texture.source?.uploadMethodId === 'compressed')
    {
        return true;
    }

    if (Array.isArray(texture.source?.resource))
    {
        return true;
    }

    return Array.isArray(textureBaseTexture(texture)?.resource?.levelBuffers);
}

function extractTargetCanvas(
    target: unknown,
    extract: { canvas?: (target: unknown) => unknown },
): HTMLCanvasElement | null
{
    const extractCanvas = extract.canvas;

    if (typeof extractCanvas !== 'function')
    {
        return null;
    }

    try
    {
        return canvasFromExtracted(extractCanvas.call(extract, target));
    }
    catch
    {
        return null;
    }
}

function extractSpriteCanvas(
    texture: PixiTexture,
    extract: { canvas?: (target: unknown) => unknown },
    win: PageGlobals,
): HTMLCanvasElement | null
{
    const sprite = createPreviewSprite(texture, win);

    if (sprite === undefined)
    {
        return null;
    }

    try
    {
        const canvas = extractTargetCanvas(sprite, extract);

        if (canvas === null || !canvasHasVisiblePixels(canvas))
        {
            return null;
        }

        return canvas;
    }
    finally
    {
        destroyPreviewSprite(sprite);
    }
}

function extractTextureCanvas(
    texture: PixiTexture,
    win: PageGlobals = globalThis as PageGlobals,
): ExtractedPreview | null
{
    if (typeof texture !== 'object' || texture === null)
    {
        return null;
    }

    const stamp = extractedPreviewStamp(texture);
    const cached = extractedPreviewCache.get(texture);

    if (cached !== undefined && extractedPreviewStampEquals(cached.stamp, stamp))
    {
        return cached.preview;
    }

    const extract = resolvePixiRenderer(win)?.extract;

    if (extract === undefined)
    {
        return null;
    }

    const compressed = isCompressedTexture(texture);
    const spriteCanvas = compressed ? extractSpriteCanvas(texture, extract, win) : null;

    if (spriteCanvas !== null)
    {
        const extracted = { canvas: spriteCanvas, oriented: true };

        extractedPreviewCache.set(texture, { stamp, preview: extracted });

        return extracted;
    }

    const textureCanvas = extractTargetCanvas(texture, extract);

    if (
        textureCanvas !== null
        && (!compressed || canvasHasVisiblePixels(textureCanvas))
    )
    {
        const extracted = { canvas: textureCanvas, oriented: false };

        extractedPreviewCache.set(texture, { stamp, preview: extracted });

        return extracted;
    }

    if (!compressed)
    {
        const fallback = extractSpriteCanvas(texture, extract, win);

        if (fallback !== null)
        {
            const extracted = { canvas: fallback, oriented: true };

            extractedPreviewCache.set(texture, { stamp, preview: extracted });

            return extracted;
        }
    }

    extractedPreviewCache.set(texture, { stamp, preview: null });

    return null;
}

function texturePreviewSource(
    texture: PixiTexture,
    win: PageGlobals = globalThis as PageGlobals,
): TexturePreviewSource | null
{
    const image = textureResourceCandidate(texture);

    if (isCanvasImageSource(image))
    {
        const frame = texture.frame;
        let source: TexturePreviewSource | null = null;

        if (
            frame
            && Number.isFinite(frame.x)
            && Number.isFinite(frame.y)
            && Number.isFinite(frame.width)
            && Number.isFinite(frame.height)
            && frame.width > 0
            && frame.height > 0
        )
        {
            const resolution = textureResolution(texture);

            source = {
                image,
                sx : frame.x * resolution,
                sy : frame.y * resolution,
                sw : frame.width * resolution,
                sh : frame.height * resolution,
            };
        }
        else
        {
            const { width, height } = imagePixelSize(image);

            if (width > 0 && height > 0)
            {
                source = {
                    image,
                    sx : 0,
                    sy : 0,
                    sw : width,
                    sh : height,
                };
            }
        }

        if (source)
        {
            const staleCanvas = isPooledCanvasTexture(texture, image, win)
                || !canvasRegionHasVisiblePixels(image, source.sx, source.sy, source.sw, source.sh);

            if (staleCanvas)
            {
                const extracted = extractedPreviewSource(texture, win);

                if (extracted)
                {
                    return extracted;
                }
            }

            return source;
        }
    }

    return extractedPreviewSource(texture, win);
}

const GROUP_D8_UX = [1, 1, 0, -1, -1, -1, 0, 1, 1, 1, 0, -1, -1, -1, 0, 1];
const GROUP_D8_UY = [0, 1, 1, 1, 0, -1, -1, -1, 0, 1, 1, 1, 0, -1, -1, -1];
const GROUP_D8_VX = [0, -1, -1, -1, 0, 1, 1, 1, 0, 1, 1, 1, 0, -1, -1, -1];
const GROUP_D8_VY = [1, 1, 0, -1, -1, -1, 0, 1, -1, -1, 0, 1, 1, 1, 0, -1];

function textureRotate(texture: PixiTexture): number
{
    const value = texture.rotate;

    if (typeof value !== 'number' || !Number.isFinite(value) || value === 0)
    {
        return 0;
    }

    return value & 15;
}

function isVerticalTextureRotate(rotate: number): boolean
{
    return (rotate & 3) === 2;
}

function inverseTextureRotate(rotate: number): number
{
    if (rotate & 8)
    {
        return rotate & 15;
    }

    return -rotate & 7;
}

function applyInverseTextureRotation(ctx: CanvasRenderingContext2D, rotate: number, srcWidth: number, srcHeight: number)
{
    const inv = inverseTextureRotate(rotate);
    const a = GROUP_D8_UX[inv] ?? 1;
    const b = GROUP_D8_UY[inv] ?? 0;
    const c = GROUP_D8_VX[inv] ?? 0;
    const d = GROUP_D8_VY[inv] ?? 1;
    const tx = -Math.min(0, a * srcWidth, c * srcHeight, (a * srcWidth) + (c * srcHeight));
    const ty = -Math.min(0, b * srcWidth, d * srcHeight, (b * srcWidth) + (d * srcHeight));

    ctx.transform(a, b, c, d, tx, ty);
}

export function paintTexturePreview(
    canvas: HTMLCanvasElement,
    texture: PixiTexture,
    size: number,
    win: PageGlobals = globalThis as PageGlobals,
): boolean
{
    const preview = texturePreviewSource(texture, win);
    const ctx = canvas.getContext('2d');

    canvas.width = size;
    canvas.height = size;

    if (!ctx)
    {
        return false;
    }

    ctx.fillStyle = '#1a1a1a';

    ctx.clearRect(0, 0, size, size);
    ctx.fillRect(0, 0, size, size);

    const cell = Math.max(4, Math.floor(size / 8));

    for (let y = 0; y < size; y += cell)
    {
        for (let x = 0; x < size; x += cell)
        {
            if (((x / cell) + (y / cell)) % 2 === 0)
            {
                ctx.fillStyle = '#2a2a2a';

                ctx.fillRect(x, y, cell, cell);
            }
        }
    }

    if (!preview)
    {
        return false;
    }

    const rotate = preview.oriented === true ? 0 : textureRotate(texture);
    const contentW = isVerticalTextureRotate(rotate) ? preview.sh : preview.sw;
    const contentH = isVerticalTextureRotate(rotate) ? preview.sw : preview.sh;
    const scale = Math.min(size / contentW, size / contentH);
    const drawW = Math.max(1, contentW * scale);
    const drawH = Math.max(1, contentH * scale);
    const dx = (size - drawW) / 2;
    const dy = (size - drawH) / 2;

    try
    {
        drawTexturePreview(ctx, preview, rotate, dx, dy, drawW, drawH, contentW, contentH, scale);

        return true;
    }
    catch
    {
        return false;
    }
}

export type TexturePreviewFit = {
    width: number;
    height: number;
};

function drawTexturePreview(
    ctx: CanvasRenderingContext2D,
    preview: TexturePreviewSource,
    rotate: number,
    dx: number,
    dy: number,
    drawW: number,
    drawH: number,
    contentW: number,
    contentH: number,
    scale: number,
)
{
    ctx.imageSmoothingEnabled = scale < 1;

    if (rotate === 0)
    {
        ctx.drawImage(
            preview.image,
            preview.sx,
            preview.sy,
            preview.sw,
            preview.sh,
            dx,
            dy,
            drawW,
            drawH,
        );

        return;
    }

    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(drawW / contentW, drawH / contentH);
    applyInverseTextureRotation(ctx, rotate, preview.sw, preview.sh);
    ctx.drawImage(
        preview.image,
        preview.sx,
        preview.sy,
        preview.sw,
        preview.sh,
        0,
        0,
        preview.sw,
        preview.sh,
    );
    ctx.restore();
}

export function paintTexturePreviewFull(
    canvas: HTMLCanvasElement,
    texture: PixiTexture,
    win: PageGlobals = globalThis as PageGlobals,
): TexturePreviewFit | null
{
    const preview = texturePreviewSource(texture, win);

    if (preview === null)
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }

    const rotate = preview.oriented === true ? 0 : textureRotate(texture);
    const contentW = isVerticalTextureRotate(rotate) ? preview.sh : preview.sw;
    const contentH = isVerticalTextureRotate(rotate) ? preview.sw : preview.sh;

    if (contentW <= 0 || contentH <= 0)
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }

    const ctx = canvas.getContext('2d');

    canvas.width = contentW;
    canvas.height = contentH;

    if (ctx === null)
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }

    try
    {
        ctx.clearRect(0, 0, contentW, contentH);
        drawTexturePreview(ctx, preview, rotate, 0, 0, contentW, contentH, contentW, contentH, 1);

        return { width: contentW, height: contentH };
    }
    catch
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }
}

export function paintTexturePreviewFit(
    canvas: HTMLCanvasElement,
    texture: PixiTexture,
    maxWidth: number,
    maxHeight: number,
    win: PageGlobals = globalThis as PageGlobals,
): TexturePreviewFit | null
{
    const preview = texturePreviewSource(texture, win);

    if (!preview)
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }

    const rotate = preview.oriented === true ? 0 : textureRotate(texture);
    const contentW = isVerticalTextureRotate(rotate) ? preview.sh : preview.sw;
    const contentH = isVerticalTextureRotate(rotate) ? preview.sw : preview.sh;

    if (contentW <= 0 || contentH <= 0 || maxWidth <= 0 || maxHeight <= 0)
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }

    const scale = Math.min(1, maxWidth / contentW, maxHeight / contentH);
    const drawW = Math.max(1, Math.round(contentW * scale));
    const drawH = Math.max(1, Math.round(contentH * scale));
    const ctx = canvas.getContext('2d');

    canvas.width = drawW;
    canvas.height = drawH;

    if (!ctx)
    {
        return null;
    }

    try
    {
        ctx.clearRect(0, 0, drawW, drawH);
        drawTexturePreview(ctx, preview, rotate, 0, 0, drawW, drawH, contentW, contentH, scale);

        return { width: drawW, height: drawH };
    }
    catch
    {
        canvas.width = 0;
        canvas.height = 0;

        return null;
    }
}
