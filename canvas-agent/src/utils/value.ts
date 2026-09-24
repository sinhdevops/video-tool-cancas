export type JsonRecord = Record<string, unknown>;

/** Safely read a specified field from an unknown object. */
export function field(value: unknown, key: string) {
    return value && typeof value === "object" ? (value as JsonRecord)[key] : undefined;
}

/** Convert an unknown exception into a displayable error message. */
export function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

