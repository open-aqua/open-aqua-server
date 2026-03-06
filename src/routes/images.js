import { Router } from 'express';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import * as imageQueries from '../queries/images.js';
import * as aquariumQueries from '../queries/aquariums.js';
import { upload, processImage } from '../middleware/upload.js';
import env from '../env.js';
import logger from '../logger.js';

const router = Router({ mergeParams: true });

// Middleware: verify aquarium belongs to user
async function verifyAquariumAccess(req, res, next) {
    try {
        const aquarium = await aquariumQueries.getAquariumById(req.params.aquariumId, req.user.id);
        if (!aquarium) {
            return res.status(404).json({ error: 'Aquarium not found' });
        }
        req.aquarium = aquarium;
        next();
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
}

router.use(verifyAquariumAccess);

// POST / — upload image
router.post('/', upload.single('image'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
    }

    try {
        const { url, thumbnailUrl } = await processImage(req.file.buffer, req.aquarium.id);
        const isCover = req.body.is_cover === 'true' || req.body.is_cover === '1';

        const image = await imageQueries.createImage({
            aquariumId: req.aquarium.id,
            userId: req.user.id,
            url,
            thumbnailUrl,
            caption: req.body.caption || null,
            isCover,
        });

        logger.info('Image uploaded', { aquariumId: req.aquarium.id, imageId: image.id });
        res.status(201).json(image);
    } catch (err) {
        logger.error('Image upload failed', { error: err.message });
        res.status(500).json({ error: 'Image upload failed' });
    }
});

// GET / — list images
router.get('/', async (req, res) => {
    try {
        const images = await imageQueries.getImages(req.aquarium.id);
        res.json({ count: images.length, data: images });
    } catch (err) {
        logger.error('Get images failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// PUT /:id/cover — set as cover image
router.put('/:id/cover', async (req, res) => {
    try {
        const image = await imageQueries.setCover(req.params.id, req.aquarium.id);
        if (!image) {
            return res.status(404).json({ error: 'Image not found' });
        }
        res.json(image);
    } catch (err) {
        logger.error('Set cover failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// DELETE /:id — delete image
router.delete('/:id', async (req, res) => {
    try {
        const deleted = await imageQueries.deleteImage(req.params.id, req.aquarium.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Image not found' });
        }

        // Clean up files from disk (best effort)
        try {
            if (deleted.url) await unlink(join('.', deleted.url));
            if (deleted.thumbnail_url) await unlink(join('.', deleted.thumbnail_url));
        } catch {
            // File may already be deleted
        }

        res.json({ status: 'deleted' });
    } catch (err) {
        logger.error('Delete image failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

export default router;
