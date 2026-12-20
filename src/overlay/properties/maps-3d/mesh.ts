import {
    readBillboard3D,
    readMeshHasUvs1,
    readMeshLayers,
    readMeshRenderOrder,
    readMeshRibbonWidthUnits,
    readMeshShadow3D,
    writeMeshLayers,
    writeMeshRenderOrder,
} from '../../../page-ops/props-3d';
import { type AppendMapsContext, directBoolean, directNumber, directString, takeMaps } from './helpers';

import type { PixiNode } from '../../../page-ops/pixi-node';

function readOnlyStringMap(
    ctx: AppendMapsContext,
    key: 'mesh.hasUvs1' | 'mesh.ribbonWidthUnits',
    get: () => string | undefined,
)
{
    if (!ctx.allow(key) || typeof get() !== 'string')
    {
        return;
    }

    ctx.strings.push({
        key,

        get,

        set: () =>
        {
            void 0;
        },
    });
}

export function appendMeshMaps(node: PixiNode, ctx: AppendMapsContext)
{
    const { allow, booleans, strings, numbers } = ctx;
    const mesh = readMeshShadow3D(node);

    if (mesh)
    {
        booleans.push(
            ...takeMaps(
                allow,
                directBoolean(
                    'mesh.castShadow',
                    () => mesh.castShadow,
                    (value) =>
                    {
                        mesh.castShadow = value;
                    },
                ),
            ),
        );

        booleans.push(
            ...takeMaps(
                allow,
                directBoolean(
                    'mesh.receiveShadow',
                    () => mesh.receiveShadow,
                    (value) =>
                    {
                        mesh.receiveShadow = value;

                        if (typeof mesh.invalidate === 'function')
                        {
                            mesh.invalidate();
                        }
                    },
                ),
            ),
        );
    }

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'mesh.renderOrder',
                () => readMeshRenderOrder(node) ?? undefined,
                (value) =>
                {
                    writeMeshRenderOrder(node, value);
                },
            ),
        ),
    );

    numbers.push(
        ...takeMaps(
            allow,
            directNumber(
                'mesh.layers',
                () => readMeshLayers(node) ?? undefined,
                (value) =>
                {
                    writeMeshLayers(node, value);
                },
            ),
        ),
    );

    readOnlyStringMap(
        ctx,
        'mesh.hasUvs1',
        () =>
        {
            const value = readMeshHasUvs1(node);

            if (value === null)
            {
                return undefined;
            }

            return value ? 'true' : 'false';
        },
    );

    readOnlyStringMap(
        ctx,
        'mesh.ribbonWidthUnits',
        () => readMeshRibbonWidthUnits(node) ?? undefined,
    );

    const billboard = readBillboard3D(node);

    if (!billboard)
    {
        return;
    }

    strings.push(
        ...takeMaps(
            allow,
            directString(
                'billboardMode',
                () => billboard.billboardMode,
                (value) =>
                {
                    billboard.billboardMode = value;
                },
            ),
        ),
    );
}
