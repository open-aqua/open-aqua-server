import { query } from '../db/database.js';

export async function createEntry({ aquariumId, userId, category, title, description, loggedAt }) {
    const result = await query(
        `INSERT INTO changelog_entries (aquarium_id, user_id, category, title, description, logged_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [aquariumId, userId, category, title, description || null, loggedAt || new Date().toISOString()]
    );
    return result.rows[0];
}

export async function getEntries(aquariumId, { category, limit, offset }) {
    const conditions = ['aquarium_id = $1'];
    const params = [aquariumId];
    let idx = 2;

    if (category) {
        conditions.push(`category = $${idx++}`);
        params.push(category);
    }

    const where = 'WHERE ' + conditions.join(' AND ');
    params.push(limit, offset);

    const data = await query(
        `SELECT * FROM changelog_entries ${where} ORDER BY logged_at DESC LIMIT $${idx++} OFFSET $${idx}`,
        params
    );

    const countParams = params.slice(0, -2);
    const total = await query(
        `SELECT COUNT(*)::int AS count FROM changelog_entries ${where}`,
        countParams
    );

    return { data: data.rows, total: total.rows[0].count };
}

export async function updateEntry(id, aquariumId, fields) {
    const sets = [];
    const params = [];
    let idx = 1;

    const columnMap = { category: 'category', title: 'title', description: 'description', loggedAt: 'logged_at' };

    for (const [key, value] of Object.entries(fields)) {
        const column = columnMap[key] || key;
        sets.push(`${column} = $${idx++}`);
        params.push(value);
    }

    if (sets.length === 0) return null;

    params.push(id, aquariumId);
    const result = await query(
        `UPDATE changelog_entries SET ${sets.join(', ')} WHERE id = $${idx++} AND aquarium_id = $${idx} RETURNING *`,
        params
    );
    return result.rows[0] || null;
}

export async function deleteEntry(id, aquariumId) {
    const result = await query(
        'DELETE FROM changelog_entries WHERE id = $1 AND aquarium_id = $2 RETURNING id',
        [id, aquariumId]
    );
    return result.rowCount > 0;
}
