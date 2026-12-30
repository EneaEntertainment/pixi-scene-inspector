import { describe, expect, it } from 'vitest';
import { canEditVisibleState, isHideBlocked, toggleNodeVisible } from '../../src/page-ops/visibility';
import { createV8Node } from '../helpers/nodes-v8';
import { createWin } from '../helpers/win';

describe('visibility', () =>
{
    it('toggles visible true to false', () =>
    {
        const node = createV8Node({ visible: true });
        const stage = createV8Node({ children: [node] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(toggleNodeVisible('0.0', win)).toBe(true);
        expect(node.visible).toBe(false);
    });

    it('does not hide a hide-blocked node that is visible', () =>
    {
        const camera = createV8Node({ visible: true, label: 'cam' });

        camera.fov = 1;
        camera.near = 0.1;
        camera.far = 100;

        const stage = createV8Node({ children: [camera] });
        const win = createWin({ __PIXI_STAGE__: stage });

        expect(isHideBlocked(camera)).toBe(true);
        expect(canEditVisibleState(true, true)).toBe(false);
        expect(toggleNodeVisible('0.0', win)).toBe(false);
        expect(camera.visible).toBe(true);
    });

    it('blocks Scene3D and camera ancestors', () =>
    {
        const scene = createV8Node({ visible: true });
        const camera = createV8Node({ visible: true });
        const child = createV8Node({ visible: true });

        scene._view3d = { root: scene, camera };
        camera.parent = scene;
        child.parent = camera;
        camera._view3d = { root: scene, camera };
        child._view3d = { root: scene, camera };

        expect(isHideBlocked(scene)).toBe(true);
        expect(isHideBlocked(camera)).toBe(true);
        expect(isHideBlocked(child)).toBe(false);
    });
});
