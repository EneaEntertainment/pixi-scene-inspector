import { describe, expect, it } from 'vitest';
import { listManagedGpuBuffers } from '../../src/page-ops/gpu-buffers';
import { createWin } from '../helpers/win';

describe('listManagedGpuBuffers', () =>
{
    it('lists live v8 managed buffers and totals their size', () =>
    {
        const win = createWin({
            __PIXI_RENDERER__: {
                buffer: {
                    _managedBuffers: {
                        items: {
                            1: {
                                uid        : 1,
                                destroyed  : false,
                                data       : new Float32Array(8),
                                descriptor : { size: 32, usage: 40, label: 'verts' },
                            },
                            2: {
                                uid        : 2,
                                destroyed  : true,
                                data       : new Uint16Array(4),
                                descriptor : { size: 8, usage: 24 },
                            },
                            3 : null,
                            4 : {
                                uid        : 4,
                                destroyed  : false,
                                data       : null,
                                descriptor : { size: 64, usage: 76, label: 'ubo' },
                            },
                        },
                    },
                },
            },
        });
        const snapshot = listManagedGpuBuffers(win);

        expect(snapshot?.count).toBe(2);
        expect(snapshot?.bytes).toBe(96);
        expect(snapshot?.rows[0]?.name).toBe('ubo');
        expect(snapshot?.rows[0]?.usage).toBe('uniform');
        expect(snapshot?.rows[0]?.memBytes).toBe(64);
        expect(snapshot?.rows[1]?.name).toBe('verts');
        expect(snapshot?.rows[1]?.usage).toBe('vertex');
        expect(snapshot?.rows[1]?.memBytes).toBe(32);
    });

    it('falls back to descriptor size when data has no byteLength', () =>
    {
        const win = createWin({
            __PIXI_RENDERER__: {
                buffer: {
                    _managedBuffers: {
                        items: {
                            1: {
                                uid        : 9,
                                descriptor : { size: 128, usage: 1040 },
                            },
                        },
                    },
                },
            },
        });
        const snapshot = listManagedGpuBuffers(win);

        expect(snapshot?.count).toBe(1);
        expect(snapshot?.rows[0]?.name).toBe('9');
        expect(snapshot?.rows[0]?.usage).toBe('index static');
        expect(snapshot?.rows[0]?.memBytes).toBe(128);
    });

    it('lists unique v7 geometry buffers', () =>
    {
        const vertex = {
            id     : 11,
            data   : new Float32Array(4),
            static : true,
            index  : false,
        };
        const indices = {
            id    : 12,
            data  : new Uint16Array(6),
            index : true,
        };
        const win = createWin({
            __PIXI_RENDERER__: {
                geometry: {
                    managedGeometries: {
                        1: [
                            { buffers: [vertex], indexBuffer: indices },
                            { buffers: [vertex], indexBuffer: indices },
                        ],
                    },
                },
            },
        });
        const snapshot = listManagedGpuBuffers(win);

        expect(snapshot?.count).toBe(2);
        expect(snapshot?.bytes).toBe(28);
        expect(snapshot?.rows.map((row) => row.usage).sort()).toEqual(['index', 'vertex static']);
        expect(snapshot?.rows.map((row) => row.name).sort()).toEqual(['11', '12']);
        expect(snapshot?.rows.map((row) => row.uid).sort()).toEqual([11, 12]);
    });

    it('returns null without a renderer', () =>
    {
        expect(listManagedGpuBuffers(createWin())).toBeNull();
    });

    it('returns null when the renderer has no buffer list', () =>
    {
        const win = createWin({
            __PIXI_RENDERER__: {},
        });

        expect(listManagedGpuBuffers(win)).toBeNull();
    });
});
