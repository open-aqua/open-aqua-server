import { query } from '../db/database.js';

export async function createAquarium({ userId, name, type, volumeLiters, setupDate, description }) {
    const result = await query(
        `INSERT INTO aquariums (user_id, name, type, volume_liters, setup_date, description)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [userId, name, type, volumeLiters || null, setupDate || null, description || null]
    );
    return result.rows[0];
}

export async function getUserAquariums(userId) {
    const result = await query(
        `SELECT a.*,
            (SELECT COUNT(*)::int FROM measurements m WHERE m.aquarium_id = a.id) AS measurement_count,
            (SELECT COUNT(*)::int FROM changelog_entries c WHERE c.aquarium_id = a.id) AS changelog_count,
            (SELECT url FROM aquarium_images ai WHERE ai.aquarium_id = a.id AND ai.is_cover = TRUE LIMIT 1) AS cover_image_url
         FROM aquariums a
         WHERE a.user_id = $1
         ORDER BY a.created_at DESC`,
        [userId]
    );
    return result.rows;
}

export async function getAquariumById(id, userId) {
    const result = await query(
        `SELECT a.*,
            (SELECT COUNT(*)::int FROM measurements m WHERE m.aquarium_id = a.id) AS measurement_count,
            (SELECT COUNT(*)::int FROM changelog_entries c WHERE c.aquarium_id = a.id) AS changelog_count,
            (SELECT url FROM aquarium_images ai WHERE ai.aquarium_id = a.id AND ai.is_cover = TRUE LIMIT 1) AS cover_image_url
         FROM aquariums a
         WHERE a.id = $1 AND a.user_id = $2`,
        [id, userId]
    );
    return result.rows[0] || null;
}

export async function updateAquarium(id, userId, fields) {
    const sets = [];
    const params = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
        const column = key === 'volumeLiters' ? 'volume_liters'
            : key === 'setupDate' ? 'setup_date'
            : key;
        sets.push(`${column} = $${idx++}`);
        params.push(value);
    }

    if (sets.length === 0) return null;

    sets.push(`updated_at = NOW()`);
    params.push(id, userId);

    const result = await query(
        `UPDATE aquariums SET ${sets.join(', ')} WHERE id = $${idx++} AND user_id = $${idx} RETURNING *`,
        params
    );
    return result.rows[0] || null;
}

export async function deleteAquarium(id, userId) {
    const result = await query(
        'DELETE FROM aquariums WHERE id = $1 AND user_id = $2 RETURNING id',
        [id, userId]
    );
    return result.rowCount > 0;
}
