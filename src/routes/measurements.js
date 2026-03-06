import { Router } from 'express';
import { CreateMeasurementSchema, MeasurementBatchSchema, MeasurementQuerySchema } from '../validation/measurement.schemas.js';
import { PARAMETERS, getParameterStatus } from '../validation/parameters.js';
import * as measurementQueries from '../queries/measurements.js';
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

// POST / — add single measurement
router.post('/', async (req, res) => {
    const parsed = CreateMeasurementSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const { parameter, value, notes } = parsed.data;
    const paramDef = PARAMETERS[parameter];
    const unit = parsed.data.unit || paramDef?.unit || '';
    const measuredAt = parsed.data.measured_at || new Date().toISOString();

    try {
        const measurement = await measurementQueries.createMeasurement({
            aquariumId: req.aquarium.id,
            userId: req.user.id,
            parameter,
            value,
            unit,
            measuredAt,
            notes,
            source: 'manual',
        });

        const status = getParameterStatus(parameter, value);

        res.status(201).json({
            ...measurement,
            status,
            thresholds: paramDef || null,
        });
    } catch (err) {
        logger.error('Create measurement failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// POST /batch — add multiple measurements at once
router.post('/batch', async (req, res) => {
    const parsed = MeasurementBatchSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    try {
        const items = parsed.data.map(item => ({
            ...item,
            unit: item.unit || PARAMETERS[item.parameter]?.unit || '',
            measured_at: item.measured_at || new Date().toISOString(),
        }));

        const measurements = await measurementQueries.createMeasurementBatch(
            req.aquarium.id, req.user.id, items
        );

        res.status(201).json({
            status: 'ok',
            inserted: measurements.length,
            data: measurements,
        });
    } catch (err) {
        logger.error('Batch measurement failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET / — paginated list
router.get('/', async (req, res) => {
    const parsed = MeasurementQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid params', details: parsed.error.flatten() });
    }

    try {
        const { data, total } = await measurementQueries.getMeasurements(req.aquarium.id, parsed.data);
        const { limit, offset } = parsed.data;

        res.json({
            data: data.map(m => ({
                ...m,
                status: getParameterStatus(m.parameter, m.value),
            })),
            pagination: { total, limit, offset, has_more: offset + limit < total },
        });
    } catch (err) {
        logger.error('Get measurements failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /latest — latest value for each parameter
router.get('/latest', async (req, res) => {
    try {
        const measurements = await measurementQueries.getLatestMeasurements(req.aquarium.id);

        const data = measurements.map(m => ({
            ...m,
            status: getParameterStatus(m.parameter, m.value),
            thresholds: PARAMETERS[m.parameter] || null,
        }));

        res.json({ count: data.length, data });
    } catch (err) {
        logger.error('Get latest measurements failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /history — time series for charts
router.get('/history', async (req, res) => {
    const parameter = req.query.parameter;
    const from = req.query.from || new Date(Date.now() - 30 * 86400000).toISOString();
    const to = req.query.to || new Date().toISOString();

    try {
        const data = await measurementQueries.getMeasurementHistory(req.aquarium.id, { parameter, from, to });
        res.json({ from, to, count: data.length, data });
    } catch (err) {
        logger.error('Get history failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /stats — aggregate statistics
router.get('/stats', async (req, res) => {
    const parameter = req.query.parameter;
    const from = req.query.from;
    const to = req.query.to;

    try {
        const stats = await measurementQueries.getMeasurementStats(req.aquarium.id, { parameter, from, to });

        const data = stats.map(s => ({
            ...s,
            thresholds: PARAMETERS[s.parameter] || null,
        }));

        res.json({ count: data.length, data });
    } catch (err) {
        logger.error('Get stats failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// DELETE /:id — delete a measurement
router.delete('/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid measurement ID' });

    try {
        const deleted = await measurementQueries.deleteMeasurement(id, req.aquarium.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Measurement not found' });
        }
        res.json({ status: 'deleted' });
    } catch (err) {
        logger.error('Delete measurement failed', { error: err.message });
        res.status(500).json({ error: 'Database error' });
    }
});

// GET /parameters — available parameter definitions
router.get('/parameters', (_req, res) => {
    res.json(PARAMETERS);
});

export default router;
