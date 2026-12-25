import { pino } from "pino";
import { config } from "../config/env.js";

const usePrettyOutput = !config.isProduction && !config.isTest && process.stdout.isTTY;

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.newPassword",
      "*.token",
      "*.resetPasswordToken",
    ],
    censor: "[redacted]",
  },
  ...(usePrettyOutput && {
    transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
  }),
});
