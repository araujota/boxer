export class BoxerError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: string
  ) {
    super(message);
    this.name = "BoxerError";
  }
}

export function formatToolError(error: unknown): { content: Array<{ type: "text"; text: string }>; isError: true } {
  if (error instanceof BoxerError) {
    return {
      content: [{ type: "text", text: `[${error.code}] ${error.message}${error.details ? `\n${error.details}` : ""}` }],
      isError: true,
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}
