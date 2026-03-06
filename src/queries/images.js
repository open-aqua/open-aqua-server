import { query, transaction } from '../db/database.js';

export async function createImage({ aquariumId, userId, url, thumbnailUrl, caption, isCover }) {
    return transaction(async (client) => {
        // If setting as cover, unset existing cover
        if (isCover) {
            await client.query(
                'UPDATE aquarium_images SET is_cover = FALSE WHERE aquarium_id = $1 AND is_cover = TRUE',
                [aquariumId]
            );
        }

        const result = await client.query(
            `INSERT INTO aquarium_images (aquarium_id, user_id, url, thumbnail_url, caption, is_cover)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [aquariumId, userId, url, thumbnailUrl || null, caption || null, isCover || false]
        );

        // Update aquarium cover image_url if this is the cover
        if (isCover) {
            await client.query(
                'UPDATE aquariums SET image_url = $1, updated_at = NOW() WHERE id = $2',
                [url, aquariumId]
            );
        }

        return result.rows[0];
    });
}

export async function getImages(aquariumId) {
    const result = await query(
        'SELECT * FROM aquarium_images WHERE aquarium_id = $1 ORDER BY uploaded_at DESC',
        [aquariumId]
    );
    return result.rows;
}

export async function setCover(imageId, aquariumId) {
    return transaction(async (client) => {
        await client.query(
            'UPDATE aquarium_images SET is_cover = FALSE WHERE aquarium_id = $1',
            [aquariumId]
        );
        const result = await client.query(
            'UPDATE aquarium_images SET is_cover = TRUE WHERE id = $1 AND aquarium_id = $2 RETURNING *',
            [imageId, aquariumId]
        );

        if (result.rows[0]) {
            await client.query(
                'UPDATE aquariums SET image_url = $1, updated_at = NOW() WHERE id = $2',
                [result.rows[0].url, aquariumId]
            );
        }

        return result.rows[0] || null;
    });
}

export async function deleteImage(imageId, aquariumId) {
    const result = await query(
        'DELETE FROM aquarium_images WHERE id = $1 AND aquarium_id = $2 RETURNING url, thumbnail_url, is_cover',
        [imageId, aquariumId]
    );

    if (result.rows[0]?.is_cover) {
        await query(
            'UPDATE aquariums SET image_url = NULL, updated_at = NOW() WHERE id = $1',
            [aquariumId]
        );
    }

    return result.rows[0] || null;
}
