import { describe, expect, it } from 'vitest';
import { paintTexturePreview } from '../../src/page-ops/texture/preview';
import { createCanvas } from '../helpers/canvas';
import { createV7Texture } from '../helpers/nodes-v7';
import { createV8Texture } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

function attachEmitter(target: { on?: (event: string, listener: () => void) => unknown })
{
    const listeners = new Map<string, Array<() => void>>();

    target.on = (event, listener) =>
    {
        const list = listeners.get(event) ?? [];

        list.push(listener);
        listeners.set(event, list);
    };

    return {
        emit: (event: string) =>
        {
            const list = listeners.get(event);

            if (list === undefined)
            {
                return;
            }

            for (const listener of list)
            {
                listener();
            }
        },
    };
}

describe('paintTexturePreview', () =>
{
    it('does not throw when extract is missing', () =>
    {
        const canvas = createCanvas({ attach: false });
        const texture = createV8Texture();
        const win = createWin();

        expect(() => paintTexturePreview(canvas, texture, 32, win)).not.toThrow();
        expect(paintTexturePreview(canvas, texture, 32, win)).toBe(false);
    });

    it('tries to draw when extract.canvas returns a canvas', () =>
    {
        const canvas = createCanvas({ attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV8Texture();
        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () => extracted,
                },
            },
        });

        expect(() => paintTexturePreview(canvas, texture, 32, win)).not.toThrow();
    });

    it('reuses a v8 extract until the source updates', () =>
    {
        const canvas = createCanvas({ attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV8Texture();
        const source = texture.source;
        let extracts = 0;

        if (source === undefined)
        {
            throw new Error('missing v8 source');
        }

        const emitter = attachEmitter(source);
        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extracts += 1;

                        return extracted;
                    },
                },
            },
        });

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);

        emitter.emit('update');

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(2);
    });

    it('reuses a v7 extract until baseTexture._updateID changes', () =>
    {
        const canvas = createCanvas({ attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV7Texture();
        const base = texture.baseTexture;
        let extracts = 0;

        if (base === undefined)
        {
            throw new Error('missing v7 baseTexture');
        }

        base._updateID = 1;

        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extracts += 1;

                        return extracted;
                    },
                },
            },
        });

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);

        base._updateID = 2;

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(2);
    });

    it('redraws a live v7 canvas resource without extract', () =>
    {
        const canvas = createCanvas({ attach: false });
        const resource = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV7Texture();
        const base = texture.baseTexture;
        let extracts = 0;

        if (base === undefined)
        {
            throw new Error('missing v7 baseTexture');
        }

        base.resource = { source: resource };

        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extracts += 1;

                        return resource;
                    },
                },
            },
        });

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(0);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(0);
    });

    it('extracts a v8 pooled text texture even when the canvas still has pixels', () =>
    {
        const canvas = createCanvas({ attach: false });
        const resource = createCanvas({ width: 8, height: 8, attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV8Texture({ label: 'texturePool_1' });
        const source = texture.source;
        let extracts = 0;

        if (source === undefined)
        {
            throw new Error('missing v8 source');
        }

        source.resource = resource;

        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extracts += 1;

                        return extracted;
                    },
                },
                canvasText: {
                    _activeTextures: {
                        hello: { texture },
                    },
                },
            },
        });

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extracts).toBe(1);
    });

    it('refreshes an active pooled texture preview when its canvas content changes in place', () =>
    {
        const canvas = createCanvas({ attach: false });
        const resource = createCanvas({ width: 8, height: 8, attach: false });
        const initialExtract = createCanvas({ width: 8, height: 8, attach: false });
        const updatedExtract = createCanvas({ width: 8, height: 8, attach: false });
        const texture = createV8Texture({ label: 'texturePool_reused' });
        const source = texture.source;
        const extractedContent: Array<string | undefined> = [];

        if (source === undefined)
        {
            throw new Error('missing v8 source');
        }

        source.resource = resource;
        resource.dataset.previewContent = 'before';

        const emitter = attachEmitter(source);
        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extractedContent.push(resource.dataset.previewContent);

                        return resource.dataset.previewContent === 'before' ? initialExtract : updatedExtract;
                    },
                },
                canvasText: {
                    _activeTextures: {
                        hello: { texture },
                    },
                },
            },
        });

        paintTexturePreview(canvas, texture, 16, win);
        expect(extractedContent).toEqual(['before']);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extractedContent).toEqual(['before']);

        resource.dataset.previewContent = 'after';
        emitter.emit('update');

        paintTexturePreview(canvas, texture, 16, win);
        expect(extractedContent).toEqual(['before', 'after']);
        expect(source.resource).toBe(resource);

        paintTexturePreview(canvas, texture, 16, win);
        expect(extractedContent).toEqual(['before', 'after']);
    });

    it('extracts a gpu wrapper of an active v8 text source', () =>
    {
        const canvas = createCanvas({ attach: false });
        const resource = createCanvas({ width: 8, height: 8, attach: false });
        const extracted = createCanvas({ width: 8, height: 8, attach: false });
        const managed = createV8Texture({ label: 'texturePool_3' });
        const source = managed.source;
        let extracts = 0;

        if (source === undefined)
        {
            throw new Error('missing v8 source');
        }

        source.resource = resource;

        const wrapper = {
            isTexture: true,
            source,
        };
        const win = createWin({
            __PIXI_RENDERER__: {
                extract: {
                    canvas: () =>
                    {
                        extracts += 1;

                        return extracted;
                    },
                },
                canvasText: {
                    _activeTextures: {
                        hello: { texture: managed },
                    },
                },
            },
        });

        paintTexturePreview(canvas, wrapper, 16, win);
        expect(extracts).toBe(1);
    });
});
