export type CanvasRect = {
    left: number;
    top: number;
    width: number;
    height: number;
};

export type CanvasOptions = {
    width?: number;
    height?: number;
    left?: number;
    top?: number;
    cssWidth?: number;
    cssHeight?: number;
    attach?: boolean;
};

const DEFAULT_RECT: CanvasRect = {
    left   : 0,
    top    : 0,
    width  : 800,
    height : 600,
};

export function stubCanvasRect(canvas: HTMLCanvasElement, rect: CanvasRect)
{
    canvas.getBoundingClientRect = () => ({
        x      : rect.left,
        y      : rect.top,
        left   : rect.left,
        top    : rect.top,
        width  : rect.width,
        height : rect.height,
        right  : rect.left + rect.width,
        bottom : rect.top + rect.height,
        toJSON : () => ({}),
    });
}

export function createCanvas(options: CanvasOptions = {}): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');
    const cssWidth = options.cssWidth ?? options.width ?? DEFAULT_RECT.width;
    const cssHeight = options.cssHeight ?? options.height ?? DEFAULT_RECT.height;
    const rect: CanvasRect = {
        left   : options.left ?? DEFAULT_RECT.left,
        top    : options.top ?? DEFAULT_RECT.top,
        width  : cssWidth,
        height : cssHeight,
    };

    canvas.width = options.width ?? cssWidth;
    canvas.height = options.height ?? cssHeight;
    stubCanvasRect(canvas, rect);

    Object.defineProperty(canvas, 'clientWidth', {
        configurable : true,
        get          : () => cssWidth,
    });
    Object.defineProperty(canvas, 'clientHeight', {
        configurable : true,
        get          : () => cssHeight,
    });

    if (options.attach !== false)
    {
        document.body.appendChild(canvas);
    }

    return canvas;
}

export function removeCanvases()
{
    const canvases = document.querySelectorAll('canvas');

    for (const canvas of canvases)
    {
        canvas.remove();
    }
}
