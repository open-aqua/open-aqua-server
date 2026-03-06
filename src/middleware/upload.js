import multer from 'multer';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { join, extname } from 'node:path';
import { mkdir } from 'node:fs/promises';
import env from '../env.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const storage = multer.memoryStorage();

export const upload = multer({
    storage,
    limits: { fileSize: env.UPLOAD_MAX_SIZE },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_TYPES.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
        }
    },
});

export async function processImage(buffer, aquariumId) {
    const imageDir = join(env.UPLOAD_DIR, 'images', aquariumId);
    const thumbDir = join(env.UPLOAD_DIR, 'thumbnails', aquariumId);
    await mkdir(imageDir, { recursive: true });
    await mkdir(thumbDir, { recursive: true });

    const filename = `${randomUUID()}.webp`;
    const imagePath = join(imageDir, filename);
    const thumbPath = join(thumbDir, filename);

    await sharp(buffer)
        .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(imagePath);

    await sharp(buffer)
        .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toFile(thumbPath);

    return {
        url: `/uploads/images/${aquariumId}/${filename}`,
        thumbnailUrl: `/uploads/thumbnails/${aquariumId}/${filename}`,
    };
}
