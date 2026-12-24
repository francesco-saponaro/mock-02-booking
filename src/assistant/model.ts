// A model takes a prompt and returns its text answer. The real client and the tests' fakes both fit this shape.
export type Model = (prompt: string, options: { signal: AbortSignal }) => Promise<string>;
