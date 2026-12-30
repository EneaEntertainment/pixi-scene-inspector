import { describe, expect, it } from 'vitest';
import { colorToString, parseColorString } from '../../src/overlay/text/colors';

describe('colorToString and parseColorString', () =>
{
    it('formats a numeric color as hex', () =>
    {
        expect(colorToString(0xff0000)).toBe('#ff0000');
    });

    it('keeps a CSS string', () =>
    {
        expect(colorToString('#00ff00')).toBe('#00ff00');
        expect(parseColorString('#00ff00')).toBe('#00ff00');
    });

    it('reads toHex and toNumber objects', () =>
    {
        expect(colorToString({ toHex: () => '#112233' })).toBe('#112233');
        expect(colorToString({ toNumber: () => 0x0000ff })).toBe('#0000ff');
    });

    it('reads rgb arrays', () =>
    {
        expect(colorToString([255, 0, 0])).toBe('#ff0000');
        expect(colorToString([1, 0, 0])).toBe('#ff0000');
    });

    it('parses 0x and decimal strings as numbers', () =>
    {
        expect(parseColorString('0xff0000')).toBe(0xff0000);
        expect(parseColorString('255')).toBe(255);
    });
});
