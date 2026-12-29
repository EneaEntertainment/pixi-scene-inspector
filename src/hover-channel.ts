export type HoverChannel = {
    publish: (pathId: string | null) => void;
    current: () => string | null;
    subscribe: (listener: (pathId: string | null) => void) => () => void;
};

export function createHoverChannel(): HoverChannel
{
    let current: string | null = null;
    const listeners = new Set<(pathId: string | null) => void>();

    return {
        publish(pathId)
        {
            if (current === pathId)
            {
                return;
            }

            current = pathId;

            for (const listener of listeners)
            {
                listener(current);
            }
        },

        current()
        {
            return current;
        },

        subscribe(listener)
        {
            listeners.add(listener);
            listener(current);

            return () =>
            {
                listeners.delete(listener);
            };
        },
    };
}
