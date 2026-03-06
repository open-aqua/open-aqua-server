import { query } from '../db/database.js';

export async function createMeasurement({ aquariumId, userId, parameter, value, unit, measuredAt, notes, source }) {
    const result = await query(
        `INSERT INTO measurements (aquarium_id, user_id, parameter, value, unit, measured_at, notes, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [aquariumId, userId, parameter, value, unit, measuredAt, notes || null, source || 'manual']
    );
    return result.rows[0];
}

export async function createMeasurementBatch(aquariumId, userId, items) {
    const values = [];
    const params = [];
    let idx = 1;

    for (const item of items) {
        values.push(`($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`);
        params.push(
            aquariumId, userId, item.parameter, item.value,
            item.unit, item.measured_at || new Date().toISOString(),
            item.notes || null, 'manual'
        );
    }

    const result = await query(
        `INSERT INTO measurements (aquarium_id, user_id, parameter, value, unit, measured_at, notes, source)
         VALUES ${values.join(', ')}
         RETURNING *`,
        params
    );
    return result.rows;
}

export async function getMeasurements(aquariumId, { parameter, limit, offset, from, to }) {
    const conditions = ['aquarium_id = $1'];
    const params = [aquariumId];
    let idx = 2;

    if (parameter) {
        conditions.push(`parameter = $${idx++}`);
        params.push(parameter);
    }
    if (from) {
        conditions.push(`measured_at >= $${idx++}`);
        params.push(from);
    }
    if (to) {
        conditions.push(`measured_at <= $${idx++}`);
        params.push(to);
    }

    const where = 'WHERE ' + conditions.join(' AND ');
    params.push(limit, offset);

    const data = await query(
        `SELECT * FROM measurements ${where} ORDER BY measured_at DESC LIMIT $${idx++} OFFSET $${idx}`,
        params
    );

    const countParams = params.slice(0, -2);
    const total = await query(
        `SELECT COUNT(*)::int AS count FROM measurements ${where}`,
        countParams
    );

    return { data: data.rows, total: total.rows[0].count };
}

export async function getLatestMeasurements(aquariumId) {
    const result = await query(
        `SELECT DISTINCT ON (parameter) *
         FROM measurements
         WHERE aquarium_id = $1
         ORDER BY parameter, measured_at DESC`,
        [aquariumId]
    );
    return result.rows;
}

export async function getMeasurementHistory(aquariumId, { parameter, from, to }) {
    const conditions = ['aquarium_id = $1'];
    const params = [aquariumId];
    let idx = 2;

    if (parameter) {
        conditions.push(`parameter = $${idx++}`);
        params.push(parameter);
    }
    if (from) {
        conditions.push(`measured_at >= $${idx++}`);
        params.push(from);
    }
    if (to) {
        conditions.push(`measured_at <= $${idx++}`);
        params.push(to);
    }

    const where = 'WHERE ' + conditions.join(' AND ');
    const result = await query(
        `SELECT * FROM measurements ${where} ORDER BY measured_at ASC`,
        params
    );
    return result.rows;
}

export async function getMeasurementStats(aquariumId, { parameter, from, to }) {
    const conditions = ['aquarium_id = $1'];
    const params = [aquariumId];
    let idx = 2;

    if (parameter) {
        conditions.push(`parameter = $${idx++}`);
        params.push(parameter);
    }
    if (from) {
        conditions.push(`measured_at >= $${idx++}`);
        params.push(from);
    }
    if (to) {
        conditions.push(`measured_at <= $${idx++}`);
        params.push(to);
    }

    const where = 'WHERE ' + conditions.join(' AND ');
    const result = await query(
        `SELECT parameter,
                COUNT(*)::int AS count,
                MIN(value) AS min,
                MAX(value) AS max,
                AVG(value) AS avg,
                MIN(measured_at) AS first_measured,
                MAX(measured_at) AS last_measured
         FROM measurements ${where}
         GROUP BY parameter
         ORDER BY parameter`,
        params
    );
    return result.rows;
}

export async function deleteMeasurement(id, aquariumId) {
    const result = await query(
        'DELETE FROM measurements WHERE id = $1 AND aquarium_id = $2 RETURNING id',
        [id, aquariumId]
    );
    return result.rowCount > 0;
}
