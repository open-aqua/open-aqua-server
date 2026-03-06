/**
 * Open Aqua Server v3.0.0
 *
 * Commercial marine aquarium management platform.
 * PostgreSQL + Express + JWT Auth.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { createServer } from 'http';
import { existsSync, mkdirSync } from 'fs';

import env from './env.js';
import logger from './logger.js';
import { initDatabase, shutdown as dbShutdown } from './db/database.js';
import { requestLogger, errorHandler } from './middleware/error-handler.js';
import { globalRateLimiter } from './middleware/rate-limit.js';
import { authenticate } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import aquariumsRouter from './routes/aquariums.js';
import measurementsRouter from './routes/measurements.js';
import changelogRouter from './routes/changelog.js';
import imagesRouter from './routes/images.js';

async function start() {
    // Ensure upload directories exist
    if (!existsSync(env.UPLOAD_DIR)) mkdirSync(env.UPLOAD_DIR, { recursive: true });

    // ── Database ──
    logger.info('Connecting to PostgreSQL...');
    await initDatabase();

    // ── Express ──
    const app = express();
    const server = createServer(app);

    app.set('trust proxy', 1);

    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(compression());
    app.use(cors({
        origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        credentials: true,
    }));
    app.use(express.json({ limit: '1mb' }));
    app.use(requestLogger);
    app.use(globalRateLimiter());

    // Static uploads
    app.use('/uploads', express.static(env.UPLOAD_DIR));

    // Health check — no auth (for load balancers / Docker)
    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', version: '3.0.0', ts: new Date().toISOString() });
    });

    // ── Public routes ──
    app.use('/api/v1/auth', authRouter);

    // ── Authenticated routes ──
    app.use('/api/v1/aquariums', authenticate, aquariumsRouter);
    app.use('/api/v1/aquariums/:aquariumId/measurements', authenticate, measurementsRouter);
    app.use('/api/v1/aquariums/:aquariumId/changelog', authenticate, changelogRouter);
    app.use('/api/v1/aquariums/:aquariumId/images', authenticate, imagesRouter);

    // API health (authenticated)
    app.get('/api/v1/health', authenticate, (_req, res) => {
        res.json({
            status: 'ok',
            version: '3.0.0',
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            timestamp: new Date().toISOString(),
        });
    });

    // Error handler (must be last)
    app.use(errorHandler);

    // ── Graceful shutdown ──
    let shutdownInProgress = false;

    async function shutdown(signal) {
        if (shutdownInProgress) return;
        shutdownInProgress = true;

        logger.info(`${signal} received — shutting down`);

        server.close(async () => {
            await dbShutdown();
            logger.info('Clean shutdown complete');
            process.exit(0);
        });

        setTimeout(() => {
            logger.error('Forced shutdown after timeout');
            process.exit(1);
        }, 15000).unref();
    }

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('uncaughtException', (err) => {
        logger.error('Uncaught exception', { error: err.message, stack: err.stack });
        shutdown('uncaughtException');
    });
    process.on('unhandledRejection', (reason) => {
        logger.error('Unhandled rejection', { reason: String(reason) });
    });

    // ── Start ──
    server.listen(env.PORT, () => {
        logger.info(`Open Aqua Server v3.0.0 started`, {
            port: env.PORT,
            env: env.NODE_ENV,
        });
    });
}

start().catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
});
