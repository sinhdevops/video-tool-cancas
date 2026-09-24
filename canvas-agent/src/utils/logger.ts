import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {inspect} from "node:util";

import winston, {format, transports, type Logger as WinstonLogger} from "winston";

import {formatDateForFilename} from "./date.js";

/** Manage Canvas Agent terminal and file debug logs. */
export class Logger {
    readonly enabled = process.argv.includes("--debug");
    readonly filePath = this.enabled ? path.join(os.homedir(), ".infinite-canvas", "logs", `canvas-agent-${formatDateForFilename()}.log`) : "";
    private readonly logger: WinstonLogger;

    /** Normal mode prints Info and above; Debug mode additionally prints Debug messages and writes them to a file. */
    constructor() {
        const line = format.printf(({level, message, timestamp, details}) => `${timestamp} ${level.toUpperCase()} ${message}${formatDetails(details)}`);
        const output = format.combine(format.timestamp({format: "YYYY-MM-DD HH:mm:ss"}), line);
        if (this.enabled) fs.mkdirSync(path.dirname(this.filePath), {recursive: true});
        this.logger = winston.createLogger({
            level: this.enabled ? "debug" : "info",
            transports: [
                new transports.Console({format: output}),
                ...(this.enabled ? [new transports.File({filename: this.filePath, format: output})] : []),
            ],
        });
    }

    /** Write a Debug-level log. */
    debug(message: string, details?: unknown) {
        if (details === undefined) this.logger.debug(message);
        else this.logger.debug(message, {details: sanitize(details)});
    }

    /** Write an Info-level log. */
    info(message: string, details?: unknown) {
        if (details === undefined) this.logger.info(message);
        else this.logger.info(message, {details: sanitize(details)});
    }

    /** Write a Warn-level log. */
    warn(message: string, details?: unknown) {
        if (details === undefined) this.logger.warn(message);
        else this.logger.warn(message, {details: sanitize(details)});
    }

    /** Write an Error-level log. */
    error(message: string, details?: unknown) {
        if (details === undefined) this.logger.error(message);
        else this.logger.error(message, {details: sanitize(details)});
    }
}

/** Format log details as compact single-line text. */
function formatDetails(details: unknown) {
    if (details === undefined) return "";
    if (!details || typeof details !== "object" || Array.isArray(details)) return ` ${inspect(details, {depth: null, breakLength: Infinity})}`;
    const text = Object.entries(details).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}=${inspect(value, {depth: null, breakLength: Infinity})}`).join(" ");
    return text ? ` ${text}` : "";
}

/** Sanitize sensitive data and non-serializable references from log content. */
function sanitize(value: unknown, key = "", seen = new WeakSet<object>()): unknown {
    if (/token|authorization|api.?key|dataurl/i.test(key)) return "[REDACTED]";
    if (typeof value === "string" && value.startsWith("data:")) return `[DATA URL ${value.length} chars]`;
    if (value instanceof Error) return {name: value.name, message: value.message, stack: value.stack};
    if (!value || typeof value !== "object") return value;
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => sanitize(item, key, seen));
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([field, item]) => [field, sanitize(item, field, seen)]));
}

export const logger = new Logger();

