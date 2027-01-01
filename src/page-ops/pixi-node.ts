export type PixiPoint = {
    x: number;
    y: number;
    z?: number;
};

export type PixiTextureFrame = {
    x: number;
    y: number;
    width: number;
    height: number;
};

export type PixiTextureGpuData = {
    internalFormat?: number | string;
    format?: number | string;
    mipmap?: boolean;
};

export type PixiTextureStyle = {
    minFilter?: string;
    magFilter?: string;
    addressModeU?: string;
    addressModeV?: string;
    addressModeW?: string;
    maxAnisotropy?: number;
};

export type PixiTexture = {
    label?: string;
    isTexture?: boolean;
    destroyed?: boolean;
    width?: number;
    height?: number;
    frame?: PixiTextureFrame;
    rotate?: number;
    textureCacheIds?: Array<string>;
    baseTexture?: {
        label?: string;
        width?: number;
        height?: number;
        realWidth?: number;
        realHeight?: number;
        resolution?: number;
        format?: number | string;
        type?: number | string;
        scaleMode?: number | string;
        wrapMode?: number | string;
        mipmap?: number | string;
        anisotropicLevel?: number;
        textureCacheIds?: Array<string>;
        resource?: {
            url?: string;
            src?: string;
            source?: unknown;
            format?: number | string;
            type?: number | string;
            levels?: number;
            levelBuffers?: Array<{
                levelBuffer?: {
                    byteLength?: number;
                };
            }>;
        };
        _updateID?: number;
        _glTextures?: Record<string, PixiTextureGpuData | undefined>;
        on?: (event: string, listener: () => void) => unknown;
    };
    source?: PixiTextureSource;
};

export type PixiTextureSource = {
    uid?: number;
    label?: string;
    _sourceOrigin?: string;
    resource?: unknown;
    width?: number;
    height?: number;
    pixelWidth?: number;
    pixelHeight?: number;
    resolution?: number;
    _resolution?: number;
    _resourceId?: number;
    _updateID?: number;
    on?: (event: string, listener: () => void) => unknown;
    format?: string;
    mipLevelCount?: number;
    autoGenerateMipmaps?: boolean;
    maxAnisotropy?: number;
    uploadMethodId?: string;
    addressModeU?: string;
    addressModeV?: string;
    addressModeW?: string;
    style?: PixiTextureStyle;
    destroyed?: boolean;
    _gpuData?: Record<string, PixiTextureGpuData | undefined>;
};

export type PixiNode = {
    children?: Array<PixiNode> | { list?: Array<PixiNode> };
    list?: Array<PixiNode>;
    particleChildren?: Array<PixiNode>;
    root?: PixiNode;
    visible?: boolean;
    alpha?: number;
    x?: number;
    y?: number;
    z?: number;
    width?: number;
    height?: number;
    depth?: number;
    leftWidth?: number;
    rightWidth?: number;
    topHeight?: number;
    bottomHeight?: number;
    rotation?: number | PixiPoint;
    angle?: number | PixiPoint;
    quaternion?: { x?: number; y?: number; z?: number; w?: number };
    rotationDirty?: boolean;
    zIndex?: number;
    sortableChildren?: boolean;
    cullable?: boolean;
    renderable?: boolean;
    includeInBuild?: boolean;
    cacheAsBitmap?: boolean;
    isCachedAsTexture?: boolean;
    roundPixels?: boolean;
    eventMode?: string;
    hitArea?: unknown;
    hitVolume?: unknown;
    mask?: unknown;
    _mask?: unknown;
    _maskOptions?: {
        inverse?: boolean;
        channel?: string;
    };
    _maskEffect?: {
        mask?: unknown;
        pipe?: string;
    };
    isMask?: boolean;
    measurable?: boolean;
    setMask?: (options: {
        mask?: unknown;
        inverse?: boolean;
        channel?: string;
    }) => void;
    cursor?: string;
    interactive?: boolean;
    buttonMode?: boolean;
    interactiveChildren?: boolean;
    blendMode?: string | number;
    position?: PixiPoint;
    scale?: PixiPoint;
    scaleX?: number;
    scaleY?: number;
    scaleZ?: number;
    anchor?: PixiPoint;
    anchorX?: number;
    anchorY?: number;
    pivot?: PixiPoint;
    origin?: PixiPoint;
    _origin?: PixiPoint | null;
    skew?: PixiPoint;
    tilePosition?: PixiPoint;
    tileScale?: PixiPoint;
    tileRotation?: number;
    clampMargin?: number;
    applyAnchorToTexture?: boolean;
    uvRespectAnchor?: boolean;
    billboardMode?: string;
    type?: string;
    label?: unknown;
    name?: unknown;
    texture?: PixiTexture;
    material?: unknown;
    text?: string | number;
    style?: Record<string, unknown>;
    styleKey?: string;
    fontName?: string;
    _fontName?: string;
    _font?: unknown;
    font?: unknown;
    _gpuData?: Record<string, unknown>;
    _style?: Record<string, unknown>;
    renderPipeId?: string;
    chars?: Array<PixiNode>;
    fontSize?: number;
    align?: string;
    letterSpacing?: number;
    maxWidth?: number;
    tint?: unknown;
    _activePagesMeshData?: Array<{ mesh?: PixiNode } | null>;
    parent?: PixiNode | null;
    destroyed?: boolean;
    addChild?: (...children: Array<PixiNode>) => unknown;
    addChildAt?: (child: PixiNode, index: number) => unknown;
    removeChild?: (...children: Array<PixiNode>) => unknown;
    getLocalBounds?: () => unknown;
    getBounds?: (...args: Array<unknown>) => unknown;
    _didViewChangeTick?: number;
    _localBoundsCacheData?: unknown;
    _boundsID?: number;
    toGlobal?: (position: { x: number; y: number; z?: number }, out?: unknown, skipUpdate?: boolean) => unknown;
    toLocal?: (
        position: { x: number; y: number; z?: number },
        from?: unknown,
        out?: unknown,
        skipUpdate?: boolean,
    ) => unknown;
    getGlobalPosition?: (out?: unknown, skipUpdate?: boolean) => unknown;
    worldTransform?: {
        a?: number;
        b?: number;
        c?: number;
        d?: number;
        tx?: number;
        ty?: number;
        elements?: ArrayLike<number>;
    };
    _view3d?: {
        root?: PixiNode;
        camera?: (PixiNode & {
            parent?: PixiNode | null;
            getGlobalPosition?: (out?: unknown, skipUpdate?: boolean) => unknown;
        }) | null;
        worldToScreen?: (
            position: { x: number; y: number; z: number },
            out?: { x?: number; y?: number },
            skipUpdate?: boolean,
        ) => { x: number; y: number } | null;
        screenToWorld?: (
            position: { x: number; y: number },
            distance: number,
            out?: unknown,
            skipUpdate?: boolean,
        ) => { x: number; y: number; z: number } | null;
        screenToRay?: (
            position: { x: number; y: number },
            out?: unknown,
            skipUpdate?: boolean,
        ) => {
            origin: { x: number; y: number; z: number };
            direction: { x: number; y: number; z: number };
        };
    };
};

export function isNodeAlive(node: PixiNode | null | undefined): node is PixiNode
{
    return !!node && (!('destroyed' in node) || !node.destroyed);
}

export type PixiRendererViewHandle = {
    antialias?: boolean;
    autoDensity?: boolean;
    texture?: {
        source?: {
            autoDensity?: boolean;
        };
    };
};

export type PixiRendererHandle = {
    lastObjectRendered?: PixiNode;
    _lastObjectRendered?: PixiNode;
    canvas?: HTMLCanvasElement;
    view?: HTMLCanvasElement | PixiRendererViewHandle;
    width?: number;
    height?: number;
    resolution?: number;
    screen?: {
        width?: number;
        height?: number;
    };

    uid?: number;
    CONTEXT_UID?: number;
    type?: number;
    roundPixels?: boolean;

    gl?: {
        webGLVersion?: number;
        getContextAttributes?: () => {
            powerPreference?: string;
            premultipliedAlpha?: boolean;
            preserveDrawingBuffer?: boolean;
            failIfMajorPerformanceCaveat?: boolean;
        } | null;
    };

    context?: {
        webGLVersion?: number;
    };

    texture?: {
        managedTextures?: ReadonlyArray<PixiTextureSource | PixiTexture | null | undefined>;
        _managedTextures?: unknown;
    };

    buffer?: {
        _managedBuffers?: unknown;
        managedBuffers?: unknown;
    };

    geometry?: {
        managedGeometries?: unknown;
    };

    background?: {
        color?: string | number | { toHex?: () => string };
        alpha?: number;
        clearBeforeRender?: boolean;
    };

    gc?: {
        enabled?: boolean;
        maxUnusedTime?: number;
        _frequency?: number;
    };

    textureGC?: {
        active?: boolean;
        maxIdle?: number;
        checkCountMax?: number;
    };

    renderableGC?: {
        enabled?: boolean;
        maxUnusedTime?: number;
        _frequency?: number;
    };

    options?: {
        antialias?: boolean;
    };

    extract?: {
        canvas?: (target: unknown) => unknown;
    };

    canvasText?: {
        _activeTextures?: Record<string, { texture?: unknown } | null>;
    };

    htmlText?: {
        _activeTextures?: Record<string, { texture?: unknown } | null>;
    };

    render?: (target: unknown) => unknown;

    renderPipes?: {
        dom?: unknown;
    };
};

export type PixiAppHandle = {
    stage?: PixiNode;
    canvas?: HTMLCanvasElement;
    view?: HTMLCanvasElement;
    screen?: {
        width?: number;
        height?: number;
    };
    renderer?: PixiRendererHandle;
    render?: () => void;
    ticker?: {
        started?: boolean;
        start?: () => void;
        stop?: () => void;
    };
};

export type PixiInitHook = (arg: unknown, version?: string) => unknown;

export type PixiHookCapture = {
    app?: PixiAppHandle;
    stage?: PixiNode;
    renderer?: PixiRendererHandle;
    version?: string;
};

export type PixiDevtoolsHandle = {
    app?: PixiAppHandle;
    stage?: PixiNode;
    renderer?: PixiRendererHandle;
};

export type PageGlobals = typeof globalThis & {
    PIXI?: {
        VERSION?: string;
        Cache?: unknown;
        Assets?: {
            cache?: unknown;
        };
        [name: string]: unknown;
    };

    Cache?: unknown;

    Assets?: {
        cache?: unknown;
    };

    __PIXI_CACHE__?: unknown;

    __PIXI_APP__?: PixiAppHandle;

    __PIXI_STAGE__?: PixiNode;

    __PIXI_RENDERER__?: PixiRendererHandle;

    __PIXI_APP_INIT__?: PixiInitHook;

    __PIXI_RENDERER_INIT__?: PixiInitHook;

    __PIXI_DEVTOOLS__?: PixiDevtoolsHandle;

    __PIXI_SCENE_INSPECTOR_CAPTURE__?: PixiHookCapture;

    __PIXI_SCENE_INSPECTOR_HOOK_STATE__?: {
        until: number;
        looping: boolean;
    };

    $pixi?: PixiNode;
};

export function ctorName(node: PixiNode): string
{
    const ctor = (node as { constructor?: { name?: string } }).constructor;

    return ctor?.name ?? '';
}

export function walkConstructorNames(node: object, visit: (name: string) => boolean)
{
    let proto = Object.getPrototypeOf(node) as object | null;

    while (proto !== undefined && proto !== null && proto !== Object.prototype)
    {
        const name = (proto as { constructor?: { name?: string } }).constructor?.name;

        if (typeof name === 'string' && name !== '' && visit(name))
        {
            return;
        }

        proto = Object.getPrototypeOf(proto) as object | null;
    }
}

export function hasAncestor(node: PixiNode, ancestor: PixiNode, includeSelf: boolean): boolean
{
    let cur: PixiNode | null | undefined = includeSelf ? node : node.parent;

    while (cur !== undefined && cur !== null)
    {
        if (cur === ancestor)
        {
            return true;
        }

        cur = cur.parent;
    }

    return false;
}
