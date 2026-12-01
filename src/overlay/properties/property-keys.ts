import type {
    ThreeDBooleanPropertyKey,
    ThreeDNumberPropertyKey,
    ThreeDPropertyKey,
    ThreeDStringPropertyKey,
} from './keys-3d';

type CorePropertyKey =
    | 'position.x'
    | 'position.y'
    | 'position.z'
    | 'width'
    | 'height'
    | 'depth'
    | 'leftWidth'
    | 'rightWidth'
    | 'topHeight'
    | 'bottomHeight'
    | 'rotation'
    | 'rotation.x'
    | 'rotation.y'
    | 'rotation.z'
    | 'angle'
    | 'angle.x'
    | 'angle.y'
    | 'angle.z'
    | 'scale.x'
    | 'scale.y'
    | 'scale.z'
    | 'anchor.x'
    | 'anchor.y'
    | 'pivot.x'
    | 'pivot.y'
    | 'origin.x'
    | 'origin.y'
    | 'origin.z'
    | 'skew.x'
    | 'skew.y'
    | 'tilePosition.x'
    | 'tilePosition.y'
    | 'tileScale.x'
    | 'tileScale.y'
    | 'tileRotation'
    | 'clampMargin'
    | 'applyAnchorToTexture'
    | 'alpha'
    | 'visible'
    | 'sortableChildren'
    | 'zIndex'
    | 'cullable'
    | 'renderable'
    | 'roundPixels'
    | 'blendMode'
    | 'eventMode'
    | 'cursor'
    | 'interactive'
    | 'buttonMode'
    | 'interactiveChildren'
    | 'hitArea.type'
    | 'hitArea.x'
    | 'hitArea.y'
    | 'hitArea.radius'
    | 'hitArea.width'
    | 'hitArea.height'
    | 'label'
    | 'name'
    | 'texture'
    | 'tint'
    | 'animation.name'
    | 'animation.loop';

export type PropertyKey = CorePropertyKey | ThreeDPropertyKey;

export type BooleanPropertyKey =
    | 'visible'
    | 'sortableChildren'
    | 'cullable'
    | 'renderable'
    | 'roundPixels'
    | 'applyAnchorToTexture'
    | 'interactive'
    | 'buttonMode'
    | 'interactiveChildren'
    | 'animation.loop'
    | ThreeDBooleanPropertyKey;

export type StringPropertyKey =
    | 'eventMode'
    | 'cursor'
    | 'blendMode'
    | 'label'
    | 'name'
    | 'texture'
    | 'tint'
    | 'animation.name'
    | 'hitArea.type'
    | ThreeDStringPropertyKey;

export type NumberPropertyKey =
    | Exclude<CorePropertyKey, BooleanPropertyKey | StringPropertyKey>
    | ThreeDNumberPropertyKey;
