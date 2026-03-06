/**
 * migrate.js — Database schema migrations
 *
 * Creates tables, indexes, and extensions.
 * Safe to run multiple times (IF NOT EXISTS + tracking table).
 *
 * Usage: npm run migrate
 */
import { initDatabase, query, shutdown } from './database.js';
import logger from '../logger.js';

const MIGRATIONS = [
    {
        name: '001_create_migrations_tracking',
        sql: `
            CREATE TABLE IF NOT EXISTS _migrations (
                name        VARCHAR(128) PRIMARY KEY,
                applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `
    },
    {
        name: '002_create_users',
        sql: `
            CREATE EXTENSION IF NOT EXISTS "pgcrypto";

            CREATE TABLE IF NOT EXISTS users (
                id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email           VARCHAR(255) UNIQUE NOT NULL,
                password_hash   VARCHAR(255) NOT NULL,
                name            VARCHAR(128) NOT NULL,
                role            VARCHAR(20) NOT NULL DEFAULT 'user',
                email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        `
    },
    {
        name: '003_create_refresh_tokens',
        sql: `
            CREATE TABLE IF NOT EXISTS refresh_tokens (
                id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash      VARCHAR(255) NOT NULL UNIQUE,
                expires_at      TIMESTAMPTZ NOT NULL,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);
        `
    },
    {
        name: '004_create_aquariums',
        sql: `
            CREATE TABLE IF NOT EXISTS aquariums (
                id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name            VARCHAR(128) NOT NULL,
                type            VARCHAR(32) NOT NULL DEFAULT 'reef',
                volume_liters   REAL,
                setup_date      DATE,
                description     TEXT,
                image_url       TEXT,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_aquariums_user ON aquariums(user_id);
        `
    },
    {
        name: '005_create_measurements',
        sql: `
            CREATE TABLE IF NOT EXISTS measurements (
                id              BIGSERIAL PRIMARY KEY,
                aquarium_id     UUID NOT NULL REFERENCES aquariums(id) ON DELETE CASCADE,
                user_id         UUID NOT NULL REFERENCES users(id),
                parameter       VARCHAR(32) NOT NULL,
                value           REAL NOT NULL,
                unit            VARCHAR(16) NOT NULL,
                measured_at     TIMESTAMPTZ NOT NULL,
                notes           TEXT,
                source          VARCHAR(16) NOT NULL DEFAULT 'manual',
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_meas_aquarium_time
                ON measurements(aquarium_id, measured_at DESC);
            CREATE INDEX IF NOT EXISTS idx_meas_param
                ON measurements(aquarium_id, parameter, measured_at DESC);
        `
    },
    {
        name: '006_create_changelog_entries',
        sql: `
            CREATE TABLE IF NOT EXISTS changelog_entries (
                id              BIGSERIAL PRIMARY KEY,
                aquarium_id     UUID NOT NULL REFERENCES aquariums(id) ON DELETE CASCADE,
                user_id         UUID NOT NULL REFERENCES users(id),
                category        VARCHAR(32) NOT NULL DEFAULT 'note',
                title           VARCHAR(255) NOT NULL,
                description     TEXT,
                logged_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_changelog_aquarium
                ON changelog_entries(aquarium_id, logged_at DESC);
        `
    },
    {
        name: '007_create_aquarium_images',
        sql: `
            CREATE TABLE IF NOT EXISTS aquarium_images (
                id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                aquarium_id     UUID NOT NULL REFERENCES aquariums(id) ON DELETE CASCADE,
                user_id         UUID NOT NULL REFERENCES users(id),
                url             TEXT NOT NULL,
                thumbnail_url   TEXT,
                caption         VARCHAR(255),
                is_cover        BOOLEAN NOT NULL DEFAULT FALSE,
                uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_images_aquarium ON aquarium_images(aquarium_id);
        `
    },
];

async function run() {
    await initDatabase();
    logger.info('Running migrations...');

    // Ensure tracking table exists first
    await query(MIGRATIONS[0].sql);

    for (const migration of MIGRATIONS) {
        const { rows } = await query('SELECT 1 FROM _migrations WHERE name = $1', [migration.name]);
        if (rows.length > 0) {
            logger.info(`  skip: ${migration.name} (already applied)`);
            continue;
        }

        await query(migration.sql);
        await query('INSERT INTO _migrations (name) VALUES ($1)', [migration.name]);
        logger.info(`  done: ${migration.name}`);
    }

    logger.info('All migrations applied');
    await shutdown();
}

run().catch(err => {
    logger.error('Migration failed', { error: err.message, stack: err.stack });
    process.exit(1);
});
