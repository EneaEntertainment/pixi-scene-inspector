export function isApplePlatform(): boolean
{
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const platform = nav.userAgentData?.platform ?? navigator.platform ?? '';

    return (/mac|iphone|ipad|ipod/i).test(platform) || (/Mac OS X/).test(navigator.userAgent);
}

export function guideSnapModifierKey(): 'Meta' | 'Control'
{
    return isApplePlatform() ? 'Meta' : 'Control';
}

export function isGuideSnapModifier(event: { metaKey: boolean; ctrlKey: boolean }): boolean
{
    return isApplePlatform() ? event.metaKey : event.ctrlKey;
}
