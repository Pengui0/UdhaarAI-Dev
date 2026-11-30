import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pino from 'pino';

export function sendApiError(
  res: Response,
  statusCode: number,
  code: string,
  message: string
) {
  return res.status(statusCode).json({
    error: {
      code,
      message,
    },
  });
}

export const appLogger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'udhaarai' },
  redact: {
    paths: [
      'req.headers.authorization',
      'headers.authorization',
      'authorization',
      '*.authorization',
      'memo',
      '*.memo',
      'text',
      '*.text',
      'statement',
      '*.statement',
      'rawText',
      '*.rawText',
      'fileBase64',
      '*.fileBase64',
    ],
    censor: '[REDACTED]',
  },
});

export function requestLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const incomingId = req.get('x-request-id');
  const reqId = incomingId && incomingId.length <= 64 ? incomingId : crypto.randomUUID();
  res.setHeader('X-Request-Id', reqId);
  res.locals.reqId = reqId;

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    appLogger.info({
      reqId,
      ip: req.ip,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration: Math.round(durationMs * 100) / 100,
      ...(res.locals.providerUsed ? { providerUsed: res.locals.providerUsed } : {}),
    });
  });

  next();
}

export function createHelmetMiddleware() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: ["'self'", 'https:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  });
}

export function createCorsMiddleware(rawAllowedOrigins = process.env.ALLOWED_ORIGINS) {
  const allowedList = (rawAllowedOrigins || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return (req: Request, res: Response, next: NextFunction) => {
    const corsHandler = cors((corsReq, callback) => {
      const originHeader = corsReq.headers.origin;
      const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
      if (!origin) {
        return callback(null, { origin: true });
      }

      const hostHeader = corsReq.headers.host;
      const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
      const isSameHost =
        Boolean(host) && (origin === `http://${host}` || origin === `https://${host}`);

      if (isSameHost || allowedList.includes(origin)) {
        return callback(null, {
          origin: true,
          methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
        });
      }

      return callback(new Error('CORS_ORIGIN_DENIED'));
    });

    corsHandler(req, res, (err) => {
      if (err) {
        return sendApiError(
          res,
          403,
          'CORS_ORIGIN_DENIED',
          'Origin is not allowed by CORS policy.'
        );
      }
      next();
    });
  };
}

function buildRateLimiter(maxRequests: number, windowMs: number, scope: string) {
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      sendApiError(
        res,
        429,
        'RATE_LIMIT_EXCEEDED',
        `Too many ${scope} requests. Please wait and try again.`
      );
    },
  });
}

export function createRouteRateLimiters() {
  const windowMs = 15 * 60 * 1000;
  return {
    uploadLimiter: buildRateLimiter(
      Number(process.env.RATE_LIMIT_UPLOAD_MAX) || 25,
      windowMs,
      'statement upload'
    ),
    llmLimiter: buildRateLimiter(
      Number(process.env.RATE_LIMIT_LLM_MAX) || 30,
      windowMs,
      'explanation'
    ),
    speakLimiter: buildRateLimiter(
      Number(process.env.RATE_LIMIT_SPEAK_MAX) || 40,
      windowMs,
      'speech synthesis'
    ),
  };
}
