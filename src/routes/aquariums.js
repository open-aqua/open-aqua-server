import { Router } from 'express';
import { CreateAquariumSchema, UpdateAquariumSchema } from '../validation/aquarium.schemas.js';
import * as aquariumQueries from '../queries/aquariums.js';
import * as measurementQueries from '../queries/measurements.js';
import * as changelogQueries from '../queries/changelog.js';
import * as imageQueries from '../queries/images.js';
import { PARAMETERS, getParameterStatus } from '../validation/parameters.js';
import logger from '../logger.js';

const router = Router();

// GET /aquariums — dashboard (list or single details)
router.get('/', async (req, res) => {
    try {
        const aquariums = await aquariumQueries.getUserAquariums(req.user.id);

        // If user has exactly one aquarium, return full details
        if (aquariums.length === 1) {
            const aquarium = aquariums[0];
            const [latestMeasurements, images] = await Promise.all([
                measurementQueries.getLatestMeasurements(aquarium.id),
                imageQueries.getImages(aquarium.id),
            ]);

            const parameters = latestMeasurements.map(m => ({
                ...m,
                status: getParameterStatus(m.parameter, m.value),
                thresholds: PARAMETERS[m.parameter] || null,
            }));

            return res.json({
                mode: 'detail',
                aquarium: { ...aquarium, parameters, images },
            });
        }

        res.json({
            mode: 'list',
            count: aquariums.length,
            data: aquariums,
        });
    } catch (err) {
        logger.error('Get aquariums failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// POST /aquariums — create new aquarium
router.post('/', async (req, res) => {
    const parsed = CreateAquariumSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    try {
        const aquarium = await aquariumQueries.createAquarium({
            userId: req.user.id,
            ...parsed.data,
            volumeLiters: parsed.data.volume_liters,
            setupDate: parsed.data.setup_date,
        });

        logger.info('Aquarium created', { userId: req.user.id, aquariumId: aquarium.id });
        res.status(201).json(aquarium);
    } catch (err) {
        logger.error('Create aquarium failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /aquariums/:id — details with latest parameters, recent changelog, images
router.get('/:id', async (req, res) => {
    try {
        const aquarium = await aquariumQueries.getAquariumById(req.params.id, req.user.id);
        if (!aquarium) {
            return res.status(404).json({ error: 'Aquarium not found' });
        }

        const [latestMeasurements, recentChangelog, images] = await Promise.all([
            measurementQueries.getLatestMeasurements(aquarium.id),
            changelogQueries.getEntries(aquarium.id, { limit: 10, offset: 0 }),
            imageQueries.getImages(aquarium.id),
        ]);

        const parameters = latestMeasurements.map(m => ({
            ...m,
            status: getParameterStatus(m.parameter, m.value),
            thresholds: PARAMETERS[m.parameter] || null,
        }));

        res.json({
            ...aquarium,
            parameters,
            recent_changelog: recentChangelog.data,
            images,
        });
    } catch (err) {
        logger.error('Get aquarium failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// PUT /aquariums/:id — update
router.put('/:id', async (req, res) => {
    const parsed = UpdateAquariumSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    try {
        const fields = {};
        if (parsed.data.name !== undefined) fields.name = parsed.data.name;
        if (parsed.data.type !== undefined) fields.type = parsed.data.type;
        if (parsed.data.volume_liters !== undefined) fields.volumeLiters = parsed.data.volume_liters;
        if (parsed.data.setup_date !== undefined) fields.setupDate = parsed.data.setup_date;
        if (parsed.data.description !== undefined) fields.description = parsed.data.description;

        const aquarium = await aquariumQueries.updateAquarium(req.params.id, req.user.id, fields);
        if (!aquarium) {
            return res.status(404).json({ error: 'Aquarium not found' });
        }

        res.json(aquarium);
    } catch (err) {
        logger.error('Update aquarium failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// DELETE /aquariums/:id
router.delete('/:id', async (req, res) => {
    try {
        const deleted = await aquariumQueries.deleteAquarium(req.params.id, req.user.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Aquarium not found' });
        }

        logger.info('Aquarium deleted', { userId: req.user.id, aquariumId: req.params.id });
        res.json({ status: 'deleted' });
    } catch (err) {
        logger.error('Delete aquarium failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /aquariums/:id/summary — dashboard summary for single aquarium
router.get('/:id/summary', async (req, res) => {
    try {
        const aquarium = await aquariumQueries.getAquariumById(req.params.id, req.user.id);
        if (!aquarium) {
            return res.status(404).json({ error: 'Aquarium not found' });
        }

        const latestMeasurements = await measurementQueries.getLatestMeasurements(aquarium.id);

        const parameters = latestMeasurements.map(m => ({
            parameter: m.parameter,
            value: m.value,
            unit: m.unit,
            measured_at: m.measured_at,
            status: getParameterStatus(m.parameter, m.value),
            thresholds: PARAMETERS[m.parameter] || null,
        }));

        const overallStatus = parameters.some(p => p.status === 'critical') ? 'critical'
            : parameters.some(p => p.status === 'warning') ? 'warning'
            : parameters.length > 0 ? 'optimal'
            : 'no_data';

        res.json({
            aquarium_id: aquarium.id,
            name: aquarium.name,
            type: aquarium.type,
            status: overallStatus,
            parameters,
            measurement_count: aquarium.measurement_count,
            changelog_count: aquarium.changelog_count,
            cover_image_url: aquarium.cover_image_url,
        });
    } catch (err) {
        logger.error('Get summary failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

export default router;
