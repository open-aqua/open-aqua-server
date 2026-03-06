import winston from 'winston';
import { mkdirSync, existsSync } from 'fs';
import env from './env.js';

if (!existsSync(env.LOG_DIR)) mkdirSync(env.LOG_DIR, { recursive: true });

const logger = winston.createLogger({
    level: env.LOG_LEVEL,
    format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
        winston.format.errors({ stack: true }),
        winston.format.json()
    ),
    defaultMeta: { service: 'open-aqua' },
    transports: [
        new winston.transports.File({
            filename: `${env.LOG_DIR}/app.log`,
            maxsize: env.LOG_MAX_SIZE,
            maxFiles: env.LOG_MAX_FILES,
        }),
        new winston.transports.File({
            filename: `${env.LOG_DIR}/error.log`,
            level: 'error',
            maxsize: env.LOG_MAX_SIZE,
            maxFiles: 3,
        }),
    ],
});

// Console output only in non-production environments
if (env.NODE_ENV !== 'production') {
    logger.add(new winston.transports.Console({
        format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
        ),
    }));
}

export default logger;
