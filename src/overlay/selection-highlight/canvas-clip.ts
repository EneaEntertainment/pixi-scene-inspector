const SHELL_ID = 'pixi-scene-inspector-shell';

export type VisibleRect = {
    left: number;
    top: number;
    right: number;
    bottom: number;
};

export function readVisibleCanvasRect(canvasRect: DOMRect): VisibleRect
{
    const shell = document.getElementById(SHELL_ID);

    if (!(shell instanceof HTMLElement))
    {
        return {
            left   : canvasRect.left,
            top    : canvasRect.top,
            right  : canvasRect.right,
            bottom : canvasRect.bottom,
        };
    }

    const shellRect = shell.getBoundingClientRect();

    return {
        left   : Math.max(canvasRect.left, shellRect.left),
        top    : Math.max(canvasRect.top, shellRect.top),
        right  : Math.min(canvasRect.right, shellRect.right),
        bottom : Math.min(canvasRect.bottom, shellRect.bottom),
    };
}

export function clipOverlayToVisible(root: HTMLDivElement, canvasRect: DOMRect, visible: VisibleRect)
{
    const top = Math.max(0, visible.top - canvasRect.top);
    const right = Math.max(0, canvasRect.right - visible.right);
    const bottom = Math.max(0, canvasRect.bottom - visible.bottom);
    const left = Math.max(0, visible.left - canvasRect.left);

    root.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;
}
