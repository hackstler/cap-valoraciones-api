export type LogLevel = "debug" | "info" | "warn" | "error";

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

const REDACTED_KEYS = /authorization|token|secret|credential|password/i;

const sanitize = (value: unknown, key = "", depth = 0): unknown => {
  if (REDACTED_KEYS.test(key)) return "[REDACTED]";
  if (depth >= 6) return "[MAX_DEPTH]";
  if (Array.isArray(value)) return value.map((item) => sanitize(item, "", depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([childKey, childValue]) => [childKey, sanitize(childValue, childKey, depth + 1)]),
    );
  }
  return value;
};

export class JsonLogger implements Logger {
  private readonly levels: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

  constructor(private readonly minimumLevel: LogLevel) {}

  debug(message: string, context: Record<string, unknown> = {}): void {
    this.write("debug", message, context);
  }

  info(message: string, context: Record<string, unknown> = {}): void {
    this.write("info", message, context);
  }

  warn(message: string, context: Record<string, unknown> = {}): void {
    this.write("warn", message, context);
  }

  error(message: string, context: Record<string, unknown> = {}): void {
    this.write("error", message, context);
  }

  private write(level: LogLevel, message: string, context: Record<string, unknown>): void {
    if (this.levels[level] < this.levels[this.minimumLevel]) return;
    const entry = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      ...sanitize(context) as Record<string, unknown>,
    });
    const output = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    output(entry);
  }
}
