import rateLimit from 'express-rate-limit';
import env from '../env.js';
import logger from '../logger.js';

export function globalRateLimiter() {
    return rateLimit({
        windowMs: env.RATE_LIMIT_WINDOW_MS,
        max: env.RATE_LIMIT_MAX,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too Many Requests', retry_after_ms: env.RATE_LIMIT_WINDOW_MS },
        handler: (req, res, _next, opts) => {
            logger.warn('Rate limit exceeded', { ip: req.ip, path: req.path });
            res.status(429).json(opts.message);
        },
    });
}

export function authRateLimiter() {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too Many Requests', message: 'Auth rate limit: 20 attempts per 15 minutes' },
        handler: (req, res, _next, opts) => {
            logger.warn('Auth rate limit exceeded', { ip: req.ip, path: req.path });
            res.status(429).json(opts.message);
        },
    });
}
