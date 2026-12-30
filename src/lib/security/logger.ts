type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const SENSITIVE =
  /pass(word)?|secret|token|authorization|cookie|api[-_]?key|card|cvv|cvc|bin|iban|identity|tckn|phone|gsm|email|address|signature|^ip$/i;

/** Removes anything that could be a credential, card detail or personal data. */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== "object") {
    return typeof value === "string" && value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE.test(key) ? "[redacted]" : redact(item, depth + 1),
    ]),
  );
}

function describeError(error: unknown): Fields {
  if (!(error instanceof Error)) return { error: "non-error thrown" };
  // Database errors can quote row values in their message, so log the code only.
  const code = "code" in error ? String(error.code) : undefined;
  const isDatabase = error.name.startsWith("Prisma");
  return {
    error: error.name,
    ...(code ? { code } : {}),
    ...(isDatabase ? {} : { message: error.message.slice(0, 300) }),
    ...(process.env.NODE_ENV !== "production" ? { stack: error.stack } : {}),
  };
}

function write(level: Level, event: string, fields: Fields = {}) {
  if (process.env.VITEST) return;
  const { error, ...rest } = fields;
  const line = {
    time: new Date().toISOString(),
    level,
    event,
    ...(redact(rest) as Fields),
    ...(error === undefined ? {} : describeError(error)),
  };
  console[level](JSON.stringify(line));
}

export const logger = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
