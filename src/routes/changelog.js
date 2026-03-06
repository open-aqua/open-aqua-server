import { Router } from 'express';
import { CreateChangelogSchema, UpdateChangelogSchema, ChangelogQuerySchema } from '../validation/changelog.schemas.js';
import * as changelogQueries from '../queries/changelog.js';
import * as aquariumQueries from '../queries/aquariums.js';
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

// POST / — create changelog entry
router.post('/', async (req, res) => {
    const parsed = CreateChangelogSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    try {
        const entry = await changelogQueries.createEntry({
            aquariumId: req.aquarium.id,
            userId: req.user.id,
            category: parsed.data.category,
            title: parsed.data.title,
            description: parsed.data.description,
            loggedAt: parsed.data.logged_at,
        });

        logger.info('Changelog entry created', { aquariumId: req.aquarium.id, entryId: entry.id });
        res.status(201).json(entry);
    } catch (err) {
        logger.error('Create changelog entry failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET / — list entries (paginated, filterable by category)
router.get('/', async (req, res) => {
    const parsed = ChangelogQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid params', details: parsed.error.flatten() });
    }

    try {
        const { data, total } = await changelogQueries.getEntries(req.aquarium.id, parsed.data);
        const { limit, offset } = parsed.data;

        res.json({
            data,
            pagination: { total, limit, offset, has_more: offset + limit < total },
        });
    } catch (err) {
        logger.error('Get changelog failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// PUT /:id — update entry
router.put('/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid entry ID' });

    const parsed = UpdateChangelogSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    try {
        const fields = {};
        if (parsed.data.category !== undefined) fields.category = parsed.data.category;
        if (parsed.data.title !== undefined) fields.title = parsed.data.title;
        if (parsed.data.description !== undefined) fields.description = parsed.data.description;
        if (parsed.data.logged_at !== undefined) fields.loggedAt = parsed.data.logged_at;

        const entry = await changelogQueries.updateEntry(id, req.aquarium.id, fields);
        if (!entry) {
            return res.status(404).json({ error: 'Entry not found' });
        }

        res.json(entry);
    } catch (err) {
        logger.error('Update changelog entry failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// DELETE /:id — delete entry
router.delete('/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid entry ID' });

    try {
        const deleted = await changelogQueries.deleteEntry(id, req.aquarium.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Entry not found' });
        }
        res.json({ status: 'deleted' });
    } catch (err) {
        logger.error('Delete changelog entry failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

export default router;
