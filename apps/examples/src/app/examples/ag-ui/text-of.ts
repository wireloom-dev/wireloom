/** What an agent sent as a text; nothing when it is something else. */
export const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
