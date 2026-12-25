export const INSPECTOR_UI_HOST_ID = 'pixi-scene-inspector-ui';

const UI_ROOT_CLASS = 'psi-ui-root';

const UI_RESET_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  pointer-events: none;
  display: block;
}
.psi-ui-root {
  pointer-events: none;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 12px;
  font-weight: 400;
  font-style: normal;
  line-height: normal;
  letter-spacing: normal;
  text-transform: none;
  text-align: left;
  color: #eee;
  cursor: auto;
}
.psi-ui-root *,
.psi-ui-root *::before,
.psi-ui-root *::after {
  box-sizing: border-box;
}
`;

const STANDALONE_RESET_CSS = `
:host {
  all: initial;
  display: block;
  box-sizing: border-box;
}
.psi-ui-root {
  pointer-events: auto;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 12px;
  font-weight: 400;
  font-style: normal;
  line-height: normal;
  letter-spacing: normal;
  text-transform: none;
  text-align: left;
  color: #eee;
  cursor: auto;
}
.psi-ui-root *,
.psi-ui-root *::before,
.psi-ui-root *::after {
  box-sizing: border-box;
}
`;

function inspectorUiHost(): HTMLElement | null
{
    const host = document.getElementById(INSPECTOR_UI_HOST_ID);

    return host instanceof HTMLElement ? host : null;
}

function inspectorUiShadow(): ShadowRoot | null
{
    return inspectorUiHost()?.shadowRoot ?? null;
}

function isInspectorHostShadow(root: Node): boolean
{
    const shadow = inspectorUiShadow();

    return shadow !== null && root === shadow;
}

function isStandaloneInspectorShadow(root: Node): boolean
{
    if (!(root instanceof ShadowRoot))
    {
        return false;
    }

    if (isInspectorHostShadow(root))
    {
        return false;
    }

    return root.querySelector(`.${UI_ROOT_CLASS}`) !== null;
}

function fillShadow(shadow: ShadowRoot, css: string, pointerEvents: string): HTMLElement
{
    const style = document.createElement('style');

    style.textContent = css;

    const container = document.createElement('div');

    container.className = UI_ROOT_CLASS;
    container.style.pointerEvents = pointerEvents;
    container.style.width = '100%';
    container.style.height = '100%';

    shadow.replaceChildren(style, container);

    return container;
}

function readUiContainer(shadow: ShadowRoot): HTMLElement | null
{
    const container = shadow.querySelector(`.${UI_ROOT_CLASS}`);

    return container instanceof HTMLElement ? container : null;
}

export function ensureInspectorUiRoot(): HTMLElement
{
    const existing = inspectorUiHost();

    if (existing?.shadowRoot)
    {
        const container = readUiContainer(existing.shadowRoot);

        if (container !== null)
        {
            return container;
        }

        return fillShadow(existing.shadowRoot, UI_RESET_CSS, 'none');
    }

    existing?.remove();

    const host = document.createElement('div');

    host.id = INSPECTOR_UI_HOST_ID;

    Object.assign(host.style, {
        position      : 'fixed',
        inset         : '0',
        zIndex        : '2147483647',
        pointerEvents : 'none',
        display       : 'block',
    });

    const shadow = host.attachShadow({ mode: 'open' });
    const container = fillShadow(shadow, UI_RESET_CSS, 'none');

    document.documentElement.appendChild(host);

    return container;
}

export function appendInspectorUi(node: Node)
{
    ensureInspectorUiRoot().appendChild(node);
}

export function inspectorUiQuery<T extends Element>(selector: string): T | null
{
    const shadow = inspectorUiShadow();

    if (shadow === null)
    {
        return null;
    }

    return shadow.querySelector<T>(selector);
}

export function inspectorUiGetById(id: string): HTMLElement | null
{
    const shadow = inspectorUiShadow();

    if (shadow === null)
    {
        return null;
    }

    return shadow.getElementById(id);
}

export function isInspectorUiNode(node: Node | null): boolean
{
    if (node === null)
    {
        return false;
    }

    const host = inspectorUiHost();

    if (host === null)
    {
        return false;
    }

    if (node === host)
    {
        return true;
    }

    const shadow = host.shadowRoot;

    if (shadow === null)
    {
        return false;
    }

    return shadow.contains(node) || node.getRootNode() === shadow;
}

export function eventTargetElement(event: Event): Element | null
{
    for (const entry of event.composedPath())
    {
        if (entry instanceof Element)
        {
            return entry;
        }
    }

    return event.target instanceof Element ? event.target : null;
}

export function inspectorActiveElement(): Element | null
{
    let active: Element | null = document.activeElement;

    while (active instanceof HTMLElement && active.shadowRoot?.activeElement)
    {
        active = active.shadowRoot.activeElement;
    }

    return active;
}

export function destroyInspectorUiRoot()
{
    inspectorUiHost()?.remove();
}

export function ensureShadowMount(target: HTMLElement): HTMLElement
{
    const root = target.getRootNode();

    if (isInspectorHostShadow(root) || isStandaloneInspectorShadow(root))
    {
        return target;
    }

    const shadow = target.shadowRoot ?? target.attachShadow({ mode: 'open' });
    const existing = readUiContainer(shadow);

    if (existing !== null)
    {
        return existing;
    }

    return fillShadow(shadow, STANDALONE_RESET_CSS, 'auto');
}
