import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import env from '../env.js';
import logger from '../logger.js';

export function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized', message: 'Bearer token required' });
    }

    const token = header.slice(7);
    try {
        const payload = jwt.verify(token, env.JWT_SECRET);
        req.user = { id: payload.sub, email: payload.email, role: payload.role };
        next();
    } catch (err) {
        logger.warn('JWT verification failed', { error: err.message, ip: req.ip });
        const message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
        return res.status(401).json({ error: 'Unauthorized', message });
    }
}

export function requireOwnership(paramName = 'id') {
    return (req, res, next) => {
        // Ownership checks are done at the query level (user_id = $X)
        // This middleware just ensures the user is authenticated
        if (!req.user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
        next();
    };
}

export function generateAccessToken(user) {
    return jwt.sign(
        { sub: user.id, email: user.email, role: user.role },
        env.JWT_SECRET,
        { expiresIn: env.JWT_EXPIRES_IN }
    );
}

export function generateRefreshToken() {
    return randomBytes(48).toString('base64url');
}
