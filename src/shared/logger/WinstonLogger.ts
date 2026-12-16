import fs from "fs";
import path from "path";
import winston from "winston";
import { injectable } from "inversify";

import { ILogger } from "./ILogger";
import { errorFilter, warnFilter, infoFilter, debugFilter } from "./logFilters";

// ------------------------------------------------------------
// LOG DIRECTORY
// ------------------------------------------------------------

const logDirectory = path.join(process.cwd(), "logs");

if (!fs.existsSync(logDirectory)) {
  fs.mkdirSync(logDirectory, { recursive: true });
}

// ------------------------------------------------------------
// LOG FORMAT
// ------------------------------------------------------------

const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: "YYYY-MM-DD HH:mm:ss",
  }),

  winston.format.errors({ stack: true }),

  winston.format.printf((info) => {
    const { timestamp, level, message, stack, ...metadata } = info;

    const extraDetails = Object.keys(metadata).length > 0 ? JSON.stringify(metadata, null, 2) : "";

    const errorStack = stack ? `\n${stack}` : "";

    return `[${timestamp}] ${level.toUpperCase()} : ${message}${errorStack}${
      extraDetails ? `\n${extraDetails}` : ""
    }`;
  }),
);

// ------------------------------------------------------------
// WINSTON LOGGER CONFIGURATION
// ------------------------------------------------------------

const logger = winston.createLogger({
  level: "debug",

  transports: [
    // Console output
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), logFormat),
    }),

    // Error logs
    new winston.transports.File({
      filename: path.join(logDirectory, "error.log"),
      level: "error",
      format: winston.format.combine(errorFilter(), logFormat),
    }),

    // Warning logs
    new winston.transports.File({
      filename: path.join(logDirectory, "warn.log"),
      level: "warn",
      format: winston.format.combine(warnFilter(), logFormat),
    }),

    // Information logs
    new winston.transports.File({
      filename: path.join(logDirectory, "info.log"),
      level: "info",
      format: winston.format.combine(infoFilter(), logFormat),
    }),

    // Debug logs
    new winston.transports.File({
      filename: path.join(logDirectory, "debug.log"),
      level: "debug",
      format: winston.format.combine(debugFilter(), logFormat),
    }),

    // All logs
    new winston.transports.File({
      filename: path.join(logDirectory, "combined.log"),
      format: logFormat,
    }),
  ],
});

// ------------------------------------------------------------
// WINSTON LOGGER CLASS
// ------------------------------------------------------------

@injectable()
export class WinstonLogger implements ILogger {
  info(message: string, meta?: unknown): void {
    logger.info(message, meta);
  }

  warn(message: string, meta?: unknown): void {
    logger.warn(message, meta);
  }

  error(message: string, meta?: unknown): void {
    if (meta instanceof Error) {
      logger.error(message, { error: meta.message, stack: meta.stack });
      return;
    }

    logger.error(message, meta);
  }

  debug(message: string, meta?: unknown): void {
    logger.debug(message, meta);
  }
}
