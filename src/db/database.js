/**
 * database.js — PostgreSQL connection pool + query helpers
 *
 * Uses pg Pool with automatic connection management.
 * All queries parameterized ($1, $2...) — SQL injection proof.
 * Retry logic on startup for Docker orchestration timing.
 */
import pg from 'pg';
import env from '../env.js';
import logger from '../logger.js';

const { Pool } = pg;

let pool;

export async function initDatabase() {
    pool = new Pool({
        connectionString: env.DATABASE_URL,
        min: env.PG_POOL_MIN,
        max: env.PG_POOL_MAX,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
        statement_timeout: 30000,
    });

    pool.on('error', (err) => {
        logger.error('PostgreSQL pool error', { error: err.message });
    });

    // Retry connection — Docker Compose may start app before PG is ready
    const maxRetries = 10;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const client = await pool.connect();
            const res = await client.query('SELECT version()');
            client.release();
            logger.info('PostgreSQL connected', { version: res.rows[0].version.split(' ').slice(0, 2).join(' ') });
            return;
        } catch (err) {
            logger.warn(`PostgreSQL connection attempt ${attempt}/${maxRetries} failed`, { error: err.message });
            if (attempt === maxRetries) {
                logger.error('Could not connect to PostgreSQL — exiting');
                process.exit(1);
            }
            await new Promise(r => setTimeout(r, 3000));
        }
    }
}

export function getPool() { return pool; }

export async function query(text, params) {
    const start = Date.now();
    const result = await pool.query(text, params);
    const ms = Date.now() - start;
    if (ms > 500) {
        logger.warn('Slow query', { ms, text: text.substring(0, 80) });
    }
    return result;
}

export async function transaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

export async function shutdown() {
    if (pool) {
        await pool.end();
        logger.info('PostgreSQL pool closed');
    }
}
