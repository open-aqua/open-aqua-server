/**
 * env.js — Startup environment validation
 *
 * Fails fast if required config is missing.
 * No silent fallbacks in production.
 */
import 'dotenv/config';

const required = ['DATABASE_URL', 'JWT_SECRET'];
const missing = required.filter(k => !process.env[k]?.trim());

if (missing.length > 0) {
    console.error(`\n  FATAL: Missing required environment variables:\n`);
    missing.forEach(k => console.error(`    - ${k}`));
    console.error(`\n  Copy .env.example to .env and configure all required values.\n`);
    process.exit(1);
}

const env = {
    NODE_ENV:        process.env.NODE_ENV || 'production',
    PORT:            parseInt(process.env.PORT) || 3000,

    DATABASE_URL:    process.env.DATABASE_URL,
    PG_POOL_MIN:     parseInt(process.env.PG_POOL_MIN) || 2,
    PG_POOL_MAX:     parseInt(process.env.PG_POOL_MAX) || 20,

    JWT_SECRET:          process.env.JWT_SECRET,
    JWT_EXPIRES_IN:      process.env.JWT_EXPIRES_IN || '15m',
    REFRESH_EXPIRES_IN:  process.env.REFRESH_EXPIRES_IN || '7d',

    BCRYPT_ROUNDS:   parseInt(process.env.BCRYPT_ROUNDS) || 12,

    CORS_ORIGINS:    (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),

    WS_ENABLED:      process.env.WS_ENABLED !== 'false',
    WS_HEARTBEAT_MS: parseInt(process.env.WS_HEARTBEAT_MS) || 30000,

    RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
    RATE_LIMIT_MAX:       parseInt(process.env.RATE_LIMIT_MAX) || 120,

    UPLOAD_DIR:      process.env.UPLOAD_DIR || './uploads',
    UPLOAD_MAX_SIZE: parseInt(process.env.UPLOAD_MAX_SIZE) || 5 * 1024 * 1024,

    LOG_LEVEL:     process.env.LOG_LEVEL || 'info',
    LOG_DIR:       process.env.LOG_DIR || './logs',
    LOG_MAX_SIZE:  parseInt(process.env.LOG_MAX_SIZE) || 10 * 1024 * 1024,
    LOG_MAX_FILES: parseInt(process.env.LOG_MAX_FILES) || 5,
};

if (env.JWT_SECRET.length < 32) {
    console.error('\n  FATAL: JWT_SECRET must be at least 32 characters.\n');
    process.exit(1);
}

export default env;
