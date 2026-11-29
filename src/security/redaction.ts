// Diagnostics deliberately log codes, never page text, URLs, field labels or values.
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [
        key,
        /password|token|cookie|secret|code|email|phone|name|address|value|answer|url|resume|summary/i.test(
          key,
        )
          ? "[REDACTED]"
          : redact(v),
      ]),
    );
  if (typeof value === "string") return "[REDACTED]";
  return value;
}
