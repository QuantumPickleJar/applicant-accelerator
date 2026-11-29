/** Only constant application-owned messages may be surfaced to the terminal. */
export class SafeError extends Error {}
export function diagnostic(error: unknown): string {
  return error instanceof SafeError
    ? error.message
    : "Check the selected profile schema, local files, browser installation and command arguments. Sensitive details omitted.";
}
