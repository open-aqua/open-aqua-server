import { Router } from 'express';
import bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { RegisterSchema, LoginSchema, RefreshSchema } from '../validation/auth.schemas.js';
import * as userQueries from '../queries/users.js';
import { authenticate, generateAccessToken, generateRefreshToken } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rate-limit.js';
import env from '../env.js';
import logger from '../logger.js';

const router = Router();

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

function parseExpiry(str) {
    const match = str.match(/^(\d+)([smhd])$/);
    if (!match) return 7 * 24 * 3600 * 1000;
    const val = parseInt(match[1]);
    const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]];
    return val * unit;
}

// POST /auth/register
router.post('/register', authRateLimiter(), async (req, res) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const { email, password, name } = parsed.data;

    try {
        const existing = await userQueries.findUserByEmail(email);
        if (existing) {
            return res.status(409).json({ error: 'Email already registered' });
        }

        const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
        const user = await userQueries.createUser({ email, passwordHash, name });

        const accessToken = generateAccessToken(user);
        const refreshToken = generateRefreshToken();
        const refreshHash = hashToken(refreshToken);
        const expiresAt = new Date(Date.now() + parseExpiry(env.REFRESH_EXPIRES_IN));

        await userQueries.saveRefreshToken({ userId: user.id, tokenHash: refreshHash, expiresAt });

        logger.info('User registered', { userId: user.id, email });

        res.status(201).json({
            user: { id: user.id, email: user.email, name: user.name },
            access_token: accessToken,
            refresh_token: refreshToken,
            expires_in: env.JWT_EXPIRES_IN,
        });
    } catch (err) {
        logger.error('Registration failed', { error: err.message });
        res.status(500).json({ error: 'Registration failed' });
    }
});

// POST /auth/login
router.post('/login', authRateLimiter(), async (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const { email, password } = parsed.data;

    try {
        const user = await userQueries.findUserByEmail(email);
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) {
            logger.warn('Failed login attempt', { email, ip: req.ip });
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const accessToken = generateAccessToken(user);
        const refreshToken = generateRefreshToken();
        const refreshHash = hashToken(refreshToken);
        const expiresAt = new Date(Date.now() + parseExpiry(env.REFRESH_EXPIRES_IN));

        await userQueries.saveRefreshToken({ userId: user.id, tokenHash: refreshHash, expiresAt });

        logger.info('User logged in', { userId: user.id, email });

        res.json({
            user: { id: user.id, email: user.email, name: user.name },
            access_token: accessToken,
            refresh_token: refreshToken,
            expires_in: env.JWT_EXPIRES_IN,
        });
    } catch (err) {
        logger.error('Login failed', { error: err.message });
        res.status(500).json({ error: 'Login failed' });
    }
});

// POST /auth/refresh
router.post('/refresh', async (req, res) => {
    const parsed = RefreshSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed' });
    }

    try {
        const tokenHash = hashToken(parsed.data.refresh_token);
        const record = await userQueries.findRefreshToken(tokenHash);

        if (!record) {
            return res.status(401).json({ error: 'Invalid or expired refresh token' });
        }

        // Rotate: delete old, create new
        await userQueries.deleteRefreshToken(tokenHash);

        const user = { id: record.uid, email: record.email, role: record.role };
        const accessToken = generateAccessToken(user);
        const newRefreshToken = generateRefreshToken();
        const newRefreshHash = hashToken(newRefreshToken);
        const expiresAt = new Date(Date.now() + parseExpiry(env.REFRESH_EXPIRES_IN));

        await userQueries.saveRefreshToken({ userId: user.id, tokenHash: newRefreshHash, expiresAt });

        res.json({
            access_token: accessToken,
            refresh_token: newRefreshToken,
            expires_in: env.JWT_EXPIRES_IN,
        });
    } catch (err) {
        logger.error('Token refresh failed', { error: err.message });
        res.status(500).json({ error: 'Token refresh failed' });
    }
});

// POST /auth/logout
router.post('/logout', authenticate, async (req, res) => {
    try {
        await userQueries.deleteUserRefreshTokens(req.user.id);
        res.json({ status: 'ok' });
    } catch (err) {
        logger.error('Logout failed', { error: err.message });
        res.status(500).json({ error: 'Logout failed' });
    }
});

// GET /auth/me
router.get('/me', authenticate, async (req, res) => {
    try {
        const user = await userQueries.findUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        res.json(user);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch user' });
    }
});

export default router;
