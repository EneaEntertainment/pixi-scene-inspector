type NumberToken =
    | { kind: 'number'; value: number }
    | { kind: 'plus' }
    | { kind: 'minus' }
    | { kind: 'star' }
    | { kind: 'slash' }
    | { kind: 'lparen' }
    | { kind: 'rparen' };

type ParserState = {
    tokens: Array<NumberToken>;
    index: number;
};

function isDigit(char: string): boolean
{
    return char >= '0' && char <= '9';
}

function readNumberToken(source: string, start: number): { token: NumberToken; next: number } | undefined
{
    let index = start;
    let sawDigit = false;

    while (index < source.length && isDigit(source[index]))
    {
        sawDigit = true;
        index += 1;
    }

    if (source[index] === '.')
    {
        index += 1;

        while (index < source.length && isDigit(source[index]))
        {
            sawDigit = true;
            index += 1;
        }
    }

    if (!sawDigit)
    {
        return undefined;
    }

    if (source[index] === 'e' || source[index] === 'E')
    {
        let expIndex = index + 1;

        if (source[expIndex] === '+' || source[expIndex] === '-')
        {
            expIndex += 1;
        }

        if (expIndex >= source.length || !isDigit(source[expIndex]))
        {
            return undefined;
        }

        index = expIndex + 1;

        while (index < source.length && isDigit(source[index]))
        {
            index += 1;
        }
    }

    const value = Number(source.slice(start, index));

    if (!Number.isFinite(value))
    {
        return undefined;
    }

    return {
        token : { kind: 'number', value },
        next  : index,
    };
}

function tokenize(source: string): Array<NumberToken> | undefined
{
    const tokens: Array<NumberToken> = [];
    let index = 0;

    while (index < source.length)
    {
        const char = source[index];

        if (char === ' ' || char === '\t')
        {
            index += 1;
            continue;
        }

        if (isDigit(char) || char === '.')
        {
            const numberToken = readNumberToken(source, index);

            if (numberToken === undefined)
            {
                return undefined;
            }

            tokens.push(numberToken.token);
            index = numberToken.next;
            continue;
        }

        if (char === '+')
        {
            tokens.push({ kind: 'plus' });
        }
        else if (char === '-')
        {
            tokens.push({ kind: 'minus' });
        }
        else if (char === '*')
        {
            tokens.push({ kind: 'star' });
        }
        else if (char === '/')
        {
            tokens.push({ kind: 'slash' });
        }
        else if (char === '(')
        {
            tokens.push({ kind: 'lparen' });
        }
        else if (char === ')')
        {
            tokens.push({ kind: 'rparen' });
        }
        else
        {
            return undefined;
        }

        index += 1;
    }

    return tokens;
}

function peek(state: ParserState): NumberToken | undefined
{
    return state.tokens[state.index];
}

function parsePrimary(state: ParserState): number | undefined
{
    const token = peek(state);

    if (token === undefined)
    {
        return undefined;
    }

    if (token.kind === 'number')
    {
        state.index += 1;

        return token.value;
    }

    if (token.kind === 'lparen')
    {
        state.index += 1;

        const value = parseExpr(state);
        const closing = peek(state);

        if (value === undefined || closing === undefined || closing.kind !== 'rparen')
        {
            return undefined;
        }

        state.index += 1;

        return value;
    }

    return undefined;
}

function parseUnary(state: ParserState): number | undefined
{
    const token = peek(state);

    if (token !== undefined && token.kind === 'plus')
    {
        state.index += 1;

        return parseUnary(state);
    }

    if (token !== undefined && token.kind === 'minus')
    {
        state.index += 1;

        const value = parseUnary(state);

        return value === undefined ? undefined : -value;
    }

    return parsePrimary(state);
}

function parseTerm(state: ParserState): number | undefined
{
    let left = parseUnary(state);

    if (left === undefined)
    {
        return undefined;
    }

    while (true)
    {
        const token = peek(state);

        if (token === undefined || (token.kind !== 'star' && token.kind !== 'slash'))
        {
            return left;
        }

        state.index += 1;

        const right = parseUnary(state);

        if (right === undefined)
        {
            return undefined;
        }

        left = token.kind === 'star' ? left * right : left / right;
    }
}

function parseExpr(state: ParserState): number | undefined
{
    let left = parseTerm(state);

    if (left === undefined)
    {
        return undefined;
    }

    while (true)
    {
        const token = peek(state);

        if (token === undefined || (token.kind !== 'plus' && token.kind !== 'minus'))
        {
            return left;
        }

        state.index += 1;

        const right = parseTerm(state);

        if (right === undefined)
        {
            return undefined;
        }

        left = token.kind === 'plus' ? left + right : left - right;
    }
}

export function parseNumberInput(value: string): number | undefined
{
    const source = value.trim();

    if (source === '')
    {
        return undefined;
    }

    const tokens = tokenize(source);

    if (tokens === undefined || tokens.length === 0)
    {
        return undefined;
    }

    const state: ParserState = { tokens, index: 0 };
    const result = parseExpr(state);

    if (result === undefined || state.index !== tokens.length || !Number.isFinite(result))
    {
        return undefined;
    }

    return result;
}
