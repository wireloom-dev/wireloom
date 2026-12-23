// Where the renderer's `actionHandler` delivers; a real adapter sends this back to the agent.
export const actions: { listener: (action: unknown) => void } = { listener: () => undefined };
