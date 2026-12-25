import { isSpineLike } from '../spine';
import { forEachResolvedCacheEntry, resolveTextureCaches } from './cache';
import { textureBaseTexture } from './is-texture';
import { basename } from './names';
import { usableTexture } from './node-preview';

import type { PageGlobals, PixiNode, PixiTexture } from '../pixi-node';

export type SpinePreviewPage = {
    texture: PixiTexture;
    pageName?: string;
};

type SpineSkinLike = {
    getAttachments?: () => unknown;
    attachments?: unknown;
};

type SpineAttachmentLike = {
    sequence?: {
        regions?: unknown;
    };
    region?: unknown;
    sourceMesh?: unknown;
    getSourceMesh?: () => unknown;
};

type SpineSlotLike = {
    getAttachment?: () => unknown;
    appliedPose?: {
        attachment?: unknown;
    };
    pose?: {
        attachment?: unknown;
    };
    attachment?: unknown;
};

type SpineSkeletonLike = {
    data?: unknown;
    slots?: unknown;
};

type SpineNodeLike = PixiNode & {
    skeleton?: SpineSkeletonLike;
    spineData?: unknown;
};

type TextureAtlasPageLike = {
    name?: unknown;
    texture?: unknown;
    baseTexture?: unknown;
};

type TextureAtlasLike = {
    pages: Array<unknown>;
    regions: Array<unknown>;
};

function isSpineNode(node: PixiNode): boolean
{
    return isSpineLike(node) || node.renderPipeId === 'spine';
}

function asRecord(value: unknown): Record<string, unknown> | undefined
{
    if (!value || typeof value !== 'object')
    {
        return undefined;
    }

    return value as Record<string, unknown>;
}

function skeletonDataOf(node: SpineNodeLike): unknown
{
    if (node.skeleton?.data !== undefined)
    {
        return node.skeleton.data;
    }

    return node.spineData;
}

function skinsOf(data: unknown): Array<unknown>
{
    const record = asRecord(data);

    if (!record || !Array.isArray(record.skins))
    {
        return [];
    }

    return record.skins;
}

function attachmentFromEntry(entry: unknown): unknown
{
    const record = asRecord(entry);

    if (!record)
    {
        return undefined;
    }

    return record.attachment;
}

function attachmentsFromSkin(skin: unknown): Array<unknown>
{
    const record = asRecord(skin) as SpineSkinLike | undefined;

    if (!record)
    {
        return [];
    }

    if (typeof record.getAttachments === 'function')
    {
        try
        {
            const entries = record.getAttachments();

            if (Array.isArray(entries))
            {
                const attachments: Array<unknown> = [];

                for (const entry of entries)
                {
                    const attachment = attachmentFromEntry(entry);

                    if (attachment !== undefined && attachment !== null)
                    {
                        attachments.push(attachment);
                    }
                }

                return attachments;
            }
        }
        catch
        {
            void 0;
        }
    }

    if (!Array.isArray(record.attachments))
    {
        return [];
    }

    const attachments: Array<unknown> = [];

    for (const slotMap of record.attachments)
    {
        const map = asRecord(slotMap);

        if (!map)
        {
            continue;
        }

        for (const attachment of Object.values(map))
        {
            if (attachment !== undefined && attachment !== null)
            {
                attachments.push(attachment);
            }
        }
    }

    return attachments;
}

function sourceMeshOf(attachment: SpineAttachmentLike): unknown
{
    if (attachment.sourceMesh !== undefined && attachment.sourceMesh !== null)
    {
        return attachment.sourceMesh;
    }

    if (typeof attachment.getSourceMesh !== 'function')
    {
        return undefined;
    }

    try
    {
        return attachment.getSourceMesh() ?? undefined;
    }
    catch
    {
        return undefined;
    }
}

function pushRegionsFrom(attachment: unknown, out: Array<unknown>)
{
    const record = asRecord(attachment) as SpineAttachmentLike | undefined;

    if (!record)
    {
        return;
    }

    const sequenceRegions = record.sequence?.regions;

    if (Array.isArray(sequenceRegions))
    {
        for (const region of sequenceRegions)
        {
            if (region !== undefined && region !== null)
            {
                out.push(region);
            }
        }

        return;
    }

    if (record.region !== undefined && record.region !== null)
    {
        out.push(record.region);
    }
}

function regionsOf(attachment: unknown): Array<unknown>
{
    const regions: Array<unknown> = [];

    pushRegionsFrom(attachment, regions);

    const record = asRecord(attachment) as SpineAttachmentLike | undefined;
    const sourceMesh = record ? sourceMeshOf(record) : undefined;

    if (sourceMesh !== undefined && sourceMesh !== attachment)
    {
        pushRegionsFrom(sourceMesh, regions);
    }

    return regions;
}

function slotAttachment(slot: unknown): unknown
{
    const record = asRecord(slot) as SpineSlotLike | undefined;

    if (!record)
    {
        return undefined;
    }

    if (typeof record.getAttachment === 'function')
    {
        try
        {
            const attachment = record.getAttachment();

            if (attachment !== undefined && attachment !== null)
            {
                return attachment;
            }
        }
        catch
        {
            void 0;
        }
    }

    if (record.appliedPose?.attachment !== undefined && record.appliedPose.attachment !== null)
    {
        return record.appliedPose.attachment;
    }

    if (record.attachment !== undefined && record.attachment !== null)
    {
        return record.attachment;
    }

    if (record.pose?.attachment !== undefined && record.pose.attachment !== null)
    {
        return record.pose.attachment;
    }

    return undefined;
}

function slotsOf(node: SpineNodeLike): Array<unknown>
{
    if (Array.isArray(node.skeleton?.slots))
    {
        return node.skeleton.slots;
    }

    return [];
}

function unwrapPixiTexture(value: unknown): PixiTexture | undefined
{
    const direct = usableTexture(value);

    if (direct)
    {
        return direct;
    }

    const record = asRecord(value);

    if (!record)
    {
        return undefined;
    }

    return usableTexture(record.texture)
        ?? usableTexture(record._texture)
        ?? usableTexture(record.pixiTexture);
}

function textureFromRegion(region: unknown): PixiTexture | undefined
{
    const record = asRecord(region);

    if (!record)
    {
        return undefined;
    }

    const page = asRecord(record.page);

    return unwrapPixiTexture(page?.texture)
        ?? unwrapPixiTexture(record.texture)
        ?? unwrapPixiTexture(page?.baseTexture);
}

function nonEmptyName(value: unknown): string | undefined
{
    if (typeof value !== 'string')
    {
        return undefined;
    }

    const trimmed = value.trim();

    if (trimmed === '')
    {
        return undefined;
    }

    return trimmed;
}

function fallbackPageName(texture: PixiTexture): string | undefined
{
    const raw = nonEmptyName(texture.source?.label)
        ?? nonEmptyName(texture.source?._sourceOrigin)
        ?? nonEmptyName(textureBaseTexture(texture)?.label)
        ?? nonEmptyName(texture.label);

    if (raw === undefined)
    {
        return undefined;
    }

    const withoutQuery = raw.split('?')[0] ?? raw;
    const name = basename(withoutQuery.replace(/\\/g, '/'));

    return name === '' ? undefined : name;
}

function pageNameOf(region: unknown, texture: PixiTexture): string | undefined
{
    const page = asRecord(asRecord(region)?.page);
    const fromPage = nonEmptyName(page?.name);

    if (fromPage !== undefined)
    {
        return fromPage;
    }

    return fallbackPageName(texture);
}

function textureSourceKey(texture: PixiTexture): object
{
    if (texture.source && typeof texture.source === 'object')
    {
        return texture.source;
    }

    const base = textureBaseTexture(texture);

    if (base && typeof base === 'object')
    {
        return base;
    }

    return texture;
}

function addPage(
    pages: Array<SpinePreviewPage>,
    seen: Set<object>,
    texture: PixiTexture,
    pageName: string | undefined,
)
{
    const key = textureSourceKey(texture);

    if (seen.has(key))
    {
        if (pageName === undefined)
        {
            return;
        }

        for (const page of pages)
        {
            if (textureSourceKey(page.texture) === key && page.pageName === undefined)
            {
                page.pageName = pageName;
            }
        }

        return;
    }

    seen.add(key);

    const page: SpinePreviewPage = { texture };

    if (pageName !== undefined)
    {
        page.pageName = pageName;
    }

    pages.push(page);
}

function collectFromAttachments(
    attachments: Array<unknown>,
    pages: Array<SpinePreviewPage>,
    seen: Set<object>,
)
{
    for (const attachment of attachments)
    {
        for (const region of regionsOf(attachment))
        {
            const texture = textureFromRegion(region);

            if (!texture)
            {
                continue;
            }

            addPage(pages, seen, texture, pageNameOf(region, texture));
        }
    }
}

function collectFromSkins(node: SpineNodeLike, pages: Array<SpinePreviewPage>, seen: Set<object>)
{
    const attachments: Array<unknown> = [];

    for (const skin of skinsOf(skeletonDataOf(node)))
    {
        attachments.push(...attachmentsFromSkin(skin));
    }

    collectFromAttachments(attachments, pages, seen);
}

function collectFromSlots(node: SpineNodeLike, pages: Array<SpinePreviewPage>, seen: Set<object>)
{
    const attachments: Array<unknown> = [];

    for (const slot of slotsOf(node))
    {
        const attachment = slotAttachment(slot);

        if (attachment !== undefined)
        {
            attachments.push(attachment);
        }
    }

    collectFromAttachments(attachments, pages, seen);
}

function isTextureAtlasLike(value: unknown): value is TextureAtlasLike
{
    const record = asRecord(value);

    if (!record)
    {
        return false;
    }

    return Array.isArray(record.pages) && Array.isArray(record.regions);
}

function textureFromAtlasPage(page: unknown): PixiTexture | undefined
{
    const record = asRecord(page) as TextureAtlasPageLike | undefined;

    if (!record)
    {
        return undefined;
    }

    return unwrapPixiTexture(record.texture) ?? unwrapPixiTexture(record.baseTexture);
}

function atlasPageName(page: unknown, texture: PixiTexture): string | undefined
{
    const fromPage = nonEmptyName(asRecord(page)?.name);

    if (fromPage !== undefined)
    {
        return fromPage;
    }

    return fallbackPageName(texture);
}

function supplementFromCache(pages: Array<SpinePreviewPage>, seen: Set<object>, win: PageGlobals)
{
    if (pages.length === 0)
    {
        return;
    }

    const caches = resolveTextureCaches(win);

    forEachResolvedCacheEntry(caches, (_key, value) =>
    {
        if (!isTextureAtlasLike(value))
        {
            return;
        }

        let matched = false;
        const atlasPages: Array<{ texture: PixiTexture; pageName?: string }> = [];

        for (const atlasPage of value.pages)
        {
            const texture = textureFromAtlasPage(atlasPage);

            if (!texture)
            {
                continue;
            }

            if (seen.has(textureSourceKey(texture)))
            {
                matched = true;
            }

            atlasPages.push({
                texture,
                pageName: atlasPageName(atlasPage, texture),
            });
        }

        if (!matched)
        {
            return;
        }

        for (const atlasPage of atlasPages)
        {
            addPage(pages, seen, atlasPage.texture, atlasPage.pageName);
        }
    });
}

export function spinePreviewPages(
    node: PixiNode | null | undefined,
    win: PageGlobals = globalThis as PageGlobals,
): Array<SpinePreviewPage>
{
    if (!node || !isSpineNode(node))
    {
        return [];
    }

    const pages: Array<SpinePreviewPage> = [];
    const seen = new Set<object>();
    const spine = node as SpineNodeLike;

    try
    {
        collectFromSkins(spine, pages, seen);

        if (pages.length === 0)
        {
            collectFromSlots(spine, pages, seen);
        }

        supplementFromCache(pages, seen, win);
    }
    catch
    {
        return pages;
    }

    return pages;
}
