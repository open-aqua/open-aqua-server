import logger from '../logger.js';
import env from '../env.js';

export function requestLogger(req, res, next) {
    const start = Date.now();
    res.on('finish', () => {
        const ms = Date.now() - start;
        const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
        logger[level](`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`, {
            ip: req.ip,
            ua: req.get('user-agent')?.substring(0, 80),
        });
    });
    next();
}

export function errorHandler(err, req, res, _next) {
    logger.error('Unhandled error', { error: err.message, stack: err.stack, path: req.path });

    if (err.name === 'ZodError') {
        return res.status(400).json({ error: 'Validation Error', details: err.errors });
    }

    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'File too large' });
    }

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Invalid JSON' });
    }

    res.status(err.status || 500).json({
        error: 'Internal Server Error',
        ...(env.NODE_ENV !== 'production' && { message: err.message }),
    });
}
