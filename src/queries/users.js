import { query } from '../db/database.js';

export async function createUser({ email, passwordHash, name }) {
    const result = await query(
        `INSERT INTO users (email, password_hash, name)
         VALUES ($1, $2, $3)
         RETURNING id, email, name, role, email_verified, created_at`,
        [email, passwordHash, name]
    );
    return result.rows[0];
}

export async function findUserByEmail(email) {
    const result = await query(
        'SELECT * FROM users WHERE email = $1',
        [email]
    );
    return result.rows[0] || null;
}

export async function findUserById(id) {
    const result = await query(
        'SELECT id, email, name, role, email_verified, created_at, updated_at FROM users WHERE id = $1',
        [id]
    );
    return result.rows[0] || null;
}

export async function saveRefreshToken({ userId, tokenHash, expiresAt }) {
    await query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, tokenHash, expiresAt]
    );
}

export async function findRefreshToken(tokenHash) {
    const result = await query(
        `SELECT rt.*, u.id AS uid, u.email, u.name, u.role
         FROM refresh_tokens rt
         JOIN users u ON u.id = rt.user_id
         WHERE rt.token_hash = $1 AND rt.expires_at > NOW()`,
        [tokenHash]
    );
    return result.rows[0] || null;
}

export async function deleteRefreshToken(tokenHash) {
    await query('DELETE FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
}

export async function deleteUserRefreshTokens(userId) {
    await query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
}
