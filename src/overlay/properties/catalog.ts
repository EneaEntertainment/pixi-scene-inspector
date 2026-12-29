import {
    CAMERA_CATALOG_SECTIONS,
    LIGHT_CATALOG_SECTIONS,
    MATERIAL_CATALOG_SECTIONS,
    MESH_CATALOG_SECTIONS,
    VIEW_CATALOG_SECTIONS,
} from './catalog-3d';
import {
    ALIGN_OPTIONS,
    bitmapFontSelectOptions,
    BLEND_MODE_OPTIONS,
    CURSOR_OPTIONS,
    EVENT_MODE_OPTIONS,
    FILL_GRADIENT_TYPE_OPTIONS,
    FONT_STYLE_OPTIONS,
    FONT_VARIANT_OPTIONS,
    FONT_WEIGHT_OPTIONS,
    HIT_VOLUME_OPTIONS,
    MASK_CHANNEL_OPTIONS,
    STROKE_JOIN_OPTIONS,
    TEXT_BASELINE_OPTIONS,
    WHITE_SPACE_OPTIONS,
} from './options';

import type { NumberFieldSpec } from '../fields';
import type {
    CatalogFieldSpec,
    CatalogSectionSpec,
    PointCatalogFieldSpec,
    PropertyExportSectionId,
    SectionFieldSpec,
    SectionSpec,
} from './catalog-section-types';
import type { FieldBooleanKey, FieldNumberKey, FieldStringKey } from './keys';
import type { NumberPropertyKey } from './property-keys';
import type { TextFillPropertyKey } from './text';

export type {
    PropertyExportSectionId,
    SectionFieldSpec,
    SectionSpec,
} from './catalog-section-types';

export const PROPERTY_SECTION_IDS: Array<PropertyExportSectionId> = [
    'identity',
    'animation',
    'texture',
    'transform',
    'mesh',
    'light',
    'lightShadow',
    'camera',
    'orbit',
    'viewViewport',
    'viewEnvironment',
    'viewShadows',
    'viewFog',
    'viewLook',
    'material',
    'materialEmissive',
    'materialSpecular',
    'materialClearcoat',
    'materialSheen',
    'materialTransmission',
    'materialIridescence',
    'materialAnisotropy',
    'materialUv',
    'materialToon',
    'materialTextures',
    'materialLightMap',
    'visibility',
    'rendering',
    'interactivity',
    'hitArea',
    'mask',
    'tiling',
    'textContent',
    'textFont',
    'textFill',
    'textLayout',
    'textStroke',
    'textDropShadow',
];

export const PROPERTY_SECTION_TITLES: Record<PropertyExportSectionId, string> = {
    identity             : 'Identity',
    animation            : 'Animation',
    texture              : 'Texture',
    transform            : 'Transform',
    tiling               : 'Tiling',
    mesh                 : 'Mesh',
    light                : 'Light',
    lightShadow          : 'Shadow',
    camera               : 'Camera',
    orbit                : 'Orbit',
    viewViewport         : 'Viewport',
    viewEnvironment      : 'Environment',
    viewShadows          : 'Shadows',
    viewFog              : 'Fog',
    viewLook             : 'Look',
    material             : 'Material',
    materialEmissive     : 'Emissive',
    materialSpecular     : 'Specular',
    materialClearcoat    : 'Clearcoat',
    materialSheen        : 'Sheen',
    materialTransmission : 'Transmission',
    materialIridescence  : 'Iridescence',
    materialAnisotropy   : 'Anisotropy',
    materialUv           : 'UV',
    materialToon         : 'Toon',
    materialTextures     : 'Textures',
    materialLightMap     : 'Light Map',
    visibility           : 'Visibility',
    rendering            : 'Rendering',
    interactivity        : 'Interactivity',
    hitArea              : 'Hit Area',
    mask                 : 'Mask',
    textContent          : 'Content',
    textFont             : 'Font',
    textFill             : 'Fill',
    textLayout           : 'Layout',
    textStroke           : 'Stroke',
    textDropShadow       : 'Drop Shadow',
};

type ExportPropId = string;

type PointExportSpec = {
    kind: 'point';
    id: ExportPropId;
    xKey: NumberPropertyKey;
    yKey: NumberPropertyKey;
    zKey?: NumberPropertyKey;
};

type NumberExportSpec = {
    kind: 'number';
    id: ExportPropId;
    key: FieldNumberKey;
};

type BooleanExportSpec = {
    kind: 'boolean';
    id: ExportPropId;
    key: FieldBooleanKey;
};

type StringExportSpec = {
    kind: 'string';
    id: ExportPropId;
    key: FieldStringKey;
};

type FillExportSpec = {
    kind: 'fill';
    id: ExportPropId;
    key: TextFillPropertyKey;
};

type AnimationExportSpec = {
    kind: 'animation';
    id: 'animation';
};

export type ExportPropSpec =
    | PointExportSpec
    | NumberExportSpec
    | BooleanExportSpec
    | StringExportSpec
    | FillExportSpec
    | AnimationExportSpec;

const OBJECT_CATALOG_SECTIONS: Array<CatalogSectionSpec> = [
    {
        id     : 'identity',
        title  : 'Identity',
        fields : [
            { kind: 'text', key: 'label', label: 'label' },
            { kind: 'text', key: 'name', label: 'name' },
        ],
    },
    {
        id     : 'transform',
        title  : 'Transform',
        fields : [
            {
                kind      : 'point',
                id        : 'position',
                xKey      : 'position.x',
                yKey      : 'position.y',
                zKey      : 'position.z',
                label     : 'position',
                step      : 1,
                dragAccel : 5,
            },
            { kind: 'number', key: 'width', label: 'width', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'height', label: 'height', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'depth', label: 'depth', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'rotation', label: 'rotation', step: 0.025, dragAccel: 0.25 },
            {
                kind      : 'point',
                id        : 'rotationEuler',
                xKey      : 'rotation.x',
                yKey      : 'rotation.y',
                zKey      : 'rotation.z',
                label     : 'rotation',
                step      : 0.025,
                dragAccel : 0.25,
            },
            { kind: 'number', key: 'angle', label: 'angle', step: 1, dragAccel: 1, integer: true },
            {
                kind      : 'point',
                id        : 'angleEuler',
                xKey      : 'angle.x',
                yKey      : 'angle.y',
                zKey      : 'angle.z',
                label     : 'angle',
                step      : 1,
                dragAccel : 1,
                integer   : true,
            },
            {
                kind      : 'point',
                id        : 'scale',
                xKey      : 'scale.x',
                yKey      : 'scale.y',
                zKey      : 'scale.z',
                label     : 'scale',
                step      : 0.01,
                dragAccel : 0.1,
            },
            {
                kind      : 'point',
                id        : 'anchor',
                xKey      : 'anchor.x',
                yKey      : 'anchor.y',
                label     : 'anchor',
                step      : 0.1,
                dragAccel : 1,
            },
            {
                kind      : 'point',
                id        : 'pivot',
                xKey      : 'pivot.x',
                yKey      : 'pivot.y',
                label     : 'pivot',
                step      : 1,
                dragAccel : 2,
            },
            {
                kind      : 'point',
                id        : 'origin',
                xKey      : 'origin.x',
                yKey      : 'origin.y',
                zKey      : 'origin.z',
                label     : 'origin',
                step      : 1,
                dragAccel : 2,
            },
            {
                kind      : 'point',
                id        : 'skew',
                xKey      : 'skew.x',
                yKey      : 'skew.y',
                label     : 'skew',
                step      : 0.005,
                dragAccel : 0.1,
            },
        ],
    },
    ...MESH_CATALOG_SECTIONS,
    {
        id     : 'visibility',
        title  : 'Visibility',
        fields : [
            { kind: 'number', key: 'alpha', label: 'alpha', step: 0.05, min: 0, max: 1 },
            { kind: 'boolean', key: 'visible', label: 'visible' },
        ],
    },
    {
        id     : 'rendering',
        title  : 'Rendering',
        fields : [
            { kind: 'color', key: 'tint', label: 'tint' },
            {
                kind    : 'select',
                key     : 'blendMode',
                label   : 'blendMode',
                options : BLEND_MODE_OPTIONS,
            },
            { kind: 'number', key: 'zIndex', label: 'zIndex', step: 1, dragAccel: 1 },
            { kind: 'boolean', key: 'sortableChildren', label: 'sortableChildren' },
            { kind: 'boolean', key: 'cullable', label: 'cullable' },
            { kind: 'boolean', key: 'renderable', label: 'renderable' },
            { kind: 'boolean', key: 'roundPixels', label: 'roundPixels' },
        ],
    },
    {
        id     : 'interactivity',
        title  : 'Interactivity',
        fields : [
            {
                kind    : 'select',
                key     : 'eventMode',
                label   : 'eventMode',
                options : EVENT_MODE_OPTIONS,
            },
            {
                kind    : 'select',
                key     : 'hitVolume',
                label   : 'hitVolume',
                options : HIT_VOLUME_OPTIONS,
            },
            {
                kind       : 'select',
                key        : 'cursor',
                label      : 'cursor',
                options    : CURSOR_OPTIONS,
                allowEmpty : true,
            },
            { kind: 'boolean', key: 'interactive', label: 'interactive' },
            { kind: 'boolean', key: 'buttonMode', label: 'buttonMode' },
            { kind: 'boolean', key: 'interactiveChildren', label: 'interactiveChildren' },
        ],
    },
    {
        id     : 'hitArea',
        title  : 'Hit Area',
        fields : [
            { kind: 'text', key: 'hitArea.type', label: 'type', readOnly: true },
            { kind: 'number', key: 'hitArea.x', label: 'x', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'hitArea.y', label: 'y', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'hitArea.radius', label: 'radius', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'hitArea.width', label: 'width', step: 1, dragAccel: 2 },
            { kind: 'number', key: 'hitArea.height', label: 'height', step: 1, dragAccel: 2 },
        ],
    },
    {
        id     : 'mask',
        title  : 'Mask',
        fields : [
            { kind: 'boolean', key: 'mask.enabled', label: 'enabled' },
            { kind: 'text', key: 'mask.type', label: 'type', readOnly: true },
            { kind: 'text', key: 'mask.target', label: 'target', readOnly: true },
            { kind: 'boolean', key: 'mask.inverse', label: 'inverse' },
            {
                kind    : 'select',
                key     : 'mask.channel',
                label   : 'channel',
                options : MASK_CHANNEL_OPTIONS,
            },
        ],
    },
    {
        id     : 'tiling',
        title  : 'Tiling',
        fields : [
            {
                kind      : 'point',
                id        : 'tilePosition',
                xKey      : 'tilePosition.x',
                yKey      : 'tilePosition.y',
                label     : 'tilePosition',
                step      : 1,
                dragAccel : 5,
            },
            {
                kind      : 'point',
                id        : 'tileScale',
                xKey      : 'tileScale.x',
                yKey      : 'tileScale.y',
                label     : 'tileScale',
                step      : 0.01,
                dragAccel : 0.1,
            },
            {
                kind      : 'number',
                key       : 'tileRotation',
                label     : 'tileRotation',
                step      : 0.025,
                dragAccel : 0.25,
            },
            {
                kind      : 'number',
                key       : 'clampMargin',
                label     : 'clampMargin',
                step      : 0.1,
                dragAccel : 0.5,
            },
            {
                kind  : 'boolean',
                key   : 'applyAnchorToTexture',
                label : 'applyAnchorToTexture',
            },
        ],
    },
];

const TEXT_CATALOG_SECTIONS: Array<CatalogSectionSpec> = [
    {
        id     : 'textContent',
        title  : 'Content',
        fields : [
            { kind: 'text', key: 'text', label: 'text' },
        ],
    },
    {
        id     : 'textFont',
        title  : 'Font',
        fields : [
            { kind: 'text', key: 'style.fontFamily', label: 'fontFamily' },
            {
                kind    : 'select',
                key     : 'style.fontName',
                label   : 'fontFamily',
                options : bitmapFontSelectOptions,
            },
            { kind: 'number', key: 'style.fontSize', label: 'fontSize', step: 1, dragAccel: 2 },
            {
                kind    : 'select',
                key     : 'style.fontWeight',
                label   : 'fontWeight',
                options : FONT_WEIGHT_OPTIONS,
            },
            {
                kind    : 'select',
                key     : 'style.fontStyle',
                label   : 'fontStyle',
                options : FONT_STYLE_OPTIONS,
            },
            {
                kind    : 'select',
                key     : 'style.fontVariant',
                label   : 'fontVariant',
                options : FONT_VARIANT_OPTIONS,
            },
        ],
    },
    {
        id     : 'textFill',
        title  : 'Fill',
        fields : [
            {
                kind    : 'select',
                key     : 'style.fillGradientType',
                label   : 'fillGradientType',
                options : FILL_GRADIENT_TYPE_OPTIONS,
            },
            { kind: 'fillStops', key: 'style.fill', label: 'fill' },
            { kind: 'color', key: 'style.tint', label: 'tint' },
        ],
    },
    {
        id     : 'textLayout',
        title  : 'Layout',
        fields : [
            {
                kind    : 'select',
                key     : 'style.align',
                label   : 'align',
                options : ALIGN_OPTIONS,
            },
            {
                kind      : 'number',
                key       : 'style.letterSpacing',
                label     : 'letterSpacing',
                step      : 0.5,
                dragAccel : 2,
            },
            {
                kind      : 'number',
                key       : 'style.maxWidth',
                label     : 'maxWidth',
                step      : 1,
                dragAccel : 5,
            },
            {
                kind      : 'number',
                key       : 'style.lineHeight',
                label     : 'lineHeight',
                step      : 1,
                dragAccel : 2,
            },
            {
                kind      : 'number',
                key       : 'style.leading',
                label     : 'leading',
                step      : 0.5,
                dragAccel : 2,
            },
            {
                kind      : 'number',
                key       : 'style.padding',
                label     : 'padding',
                step      : 1,
                dragAccel : 2,
            },
            { kind: 'boolean', key: 'style.wordWrap', label: 'wordWrap' },
            {
                kind      : 'number',
                key       : 'style.wordWrapWidth',
                label     : 'wordWrapWidth',
                step      : 1,
                dragAccel : 5,
            },
            { kind: 'boolean', key: 'style.breakWords', label: 'breakWords' },
            {
                kind    : 'select',
                key     : 'style.whiteSpace',
                label   : 'whiteSpace',
                options : WHITE_SPACE_OPTIONS,
            },
            {
                kind    : 'select',
                key     : 'style.textBaseline',
                label   : 'textBaseline',
                options : TEXT_BASELINE_OPTIONS,
            },
            { kind: 'boolean', key: 'style.trim', label: 'trim' },
        ],
    },
    {
        id     : 'textStroke',
        title  : 'Stroke',
        fields : [
            { kind: 'color', key: 'style.strokeColor', label: 'stroke' },
            {
                kind      : 'number',
                key       : 'style.strokeWidth',
                label     : 'strokeWidth',
                step      : 0.5,
                dragAccel : 2,
            },
            {
                kind    : 'select',
                key     : 'style.strokeJoin',
                label   : 'strokeJoin',
                options : STROKE_JOIN_OPTIONS,
            },
            {
                kind      : 'number',
                key       : 'style.strokeMiterLimit',
                label     : 'miterLimit',
                step      : 0.5,
                dragAccel : 2,
            },
        ],
    },
    {
        id     : 'textDropShadow',
        title  : 'Drop Shadow',
        fields : [
            { kind: 'boolean', key: 'style.dropShadow', label: 'dropShadow' },
            {
                kind  : 'number',
                key   : 'style.dropShadow.alpha',
                label : 'alpha',
                step  : 0.05,
                min   : 0,
                max   : 1,
            },
            {
                kind      : 'number',
                key       : 'style.dropShadow.angle',
                label     : 'angle',
                step      : 0.05,
                dragAccel : 0.5,
            },
            {
                kind      : 'number',
                key       : 'style.dropShadow.blur',
                label     : 'blur',
                step      : 0.5,
                dragAccel : 2,
            },
            { kind: 'color', key: 'style.dropShadow.color', label: 'color' },
            {
                kind      : 'number',
                key       : 'style.dropShadow.distance',
                label     : 'distance',
                step      : 0.5,
                dragAccel : 2,
            },
        ],
    },
];

function expandPointAxis(key: NumberPropertyKey, label: string, field: PointCatalogFieldSpec): SectionFieldSpec
{
    const result: { kind: 'number' } & NumberFieldSpec = {
        kind : 'number',
        key,
        label,
        step : field.step,
    };

    if (field.dragAccel !== undefined)
    {
        result.dragAccel = field.dragAccel;
    }

    if (field.min !== undefined)
    {
        result.min = field.min;
    }

    if (field.max !== undefined)
    {
        result.max = field.max;
    }

    if (field.integer === true)
    {
        result.integer = true;
    }

    return result;
}

function expandCatalogFieldToForm(field: CatalogFieldSpec): Array<SectionFieldSpec>
{
    if (field.kind === 'point')
    {
        const axes = [
            expandPointAxis(field.xKey, `${field.label}.x`, field),
            expandPointAxis(field.yKey, `${field.label}.y`, field),
        ];

        if (field.zKey)
        {
            axes.push(expandPointAxis(field.zKey, `${field.label}.z`, field));
        }

        return axes;
    }

    return [field];
}

function catalogFieldToExport(field: CatalogFieldSpec): ExportPropSpec
{
    if (field.kind === 'point')
    {
        const spec: PointExportSpec = {
            kind : 'point',
            id   : field.id,
            xKey : field.xKey,
            yKey : field.yKey,
        };

        if (field.zKey)
        {
            spec.zKey = field.zKey;
        }

        return spec;
    }

    if (field.kind === 'number')
    {
        return { kind: 'number', id: field.key, key: field.key };
    }

    if (field.kind === 'boolean')
    {
        return { kind: 'boolean', id: field.key, key: field.key };
    }

    if (field.kind === 'fillStops')
    {
        return { kind: 'fill', id: field.key, key: field.key };
    }

    return { kind: 'string', id: field.key, key: field.key };
}

function formSectionsFromCatalog(sections: Array<CatalogSectionSpec>): Array<SectionSpec>
{
    return sections.map((section) => ({
        id     : section.id,
        title  : section.title,
        fields : section.fields.flatMap(expandCatalogFieldToForm),
    }));
}

function exportPropsFromCatalog(sections: Array<CatalogSectionSpec>): Record<
    PropertyExportSectionId,
    Array<ExportPropSpec>
>
{
    const result = {} as Record<PropertyExportSectionId, Array<ExportPropSpec>>;

    for (const section of sections)
    {
        result[section.id] = section.fields.flatMap((field) =>
        {
            const spec = catalogFieldToExport(field);

            if (field.kind === 'texture' && field.uvSetKey !== undefined)
            {
                return [
                    spec,
                    { kind: 'string', id: field.uvSetKey, key: field.uvSetKey },
                ];
            }

            return [spec];
        });
    }

    return result;
}

export const OBJECT_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(OBJECT_CATALOG_SECTIONS);
export const MATERIAL_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(MATERIAL_CATALOG_SECTIONS);
export const TEXT_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(TEXT_CATALOG_SECTIONS);
export const LIGHT_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(LIGHT_CATALOG_SECTIONS);
export const CAMERA_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(CAMERA_CATALOG_SECTIONS);
export const VIEW_FORM_SECTIONS: Array<SectionSpec> = formSectionsFromCatalog(VIEW_CATALOG_SECTIONS);

const TEXTURE_EXPORT_PROPS: Array<ExportPropSpec> = [
    { kind: 'string', id: 'texture', key: 'texture' },
    { kind: 'number', id: 'leftWidth', key: 'leftWidth' },
    { kind: 'number', id: 'rightWidth', key: 'rightWidth' },
    { kind: 'number', id: 'topHeight', key: 'topHeight' },
    { kind: 'number', id: 'bottomHeight', key: 'bottomHeight' },
];

const ANIMATION_EXPORT_PROPS: Array<ExportPropSpec> = [
    { kind: 'animation', id: 'animation' },
    { kind: 'number', id: 'animation.timeScale', key: 'animation.timeScale' },
    { kind: 'number', id: 'animation.animationSpeed', key: 'animation.animationSpeed' },
    { kind: 'number', id: 'animation.speed', key: 'animation.speed' },
    { kind: 'number', id: 'animation.frame', key: 'animation.frame' },
];

const EXPORT_PROPS_BY_SECTION: Record<
    PropertyExportSectionId,
    Array<ExportPropSpec>
> = {
    ...exportPropsFromCatalog([
        ...OBJECT_CATALOG_SECTIONS,
        ...LIGHT_CATALOG_SECTIONS,
        ...CAMERA_CATALOG_SECTIONS,
        ...VIEW_CATALOG_SECTIONS,
        ...MATERIAL_CATALOG_SECTIONS,
        ...TEXT_CATALOG_SECTIONS,
    ]),
    texture   : TEXTURE_EXPORT_PROPS,
    animation : ANIMATION_EXPORT_PROPS,
};

export function exportPropsForSection(sectionId: PropertyExportSectionId): Array<ExportPropSpec>
{
    return EXPORT_PROPS_BY_SECTION[sectionId];
}
