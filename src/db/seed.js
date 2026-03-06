/**
 * seed.js — Generate demo data
 *
 * Creates a demo user, aquarium, measurements, and changelog entries.
 * Usage: npm run seed
 */
import bcrypt from 'bcrypt';
import { initDatabase, query, shutdown } from './database.js';
import logger from '../logger.js';
import env from '../env.js';

const DEMO_USER = {
    email: 'demo@openaqua.io',
    password: 'demo1234',
    name: 'Demo User',
};

const DEMO_AQUARIUM = {
    name: 'Main Reef Tank',
    type: 'mixed_reef',
    volume_liters: 450,
    description: 'Mixed reef with SPS, LPS, and soft corals. Running for 2 years.',
};

const MEASUREMENTS = [
    { parameter: 'ph', unit: 'pH', base: 8.2, variance: 0.15 },
    { parameter: 'temperature', unit: '°C', base: 25.5, variance: 0.5 },
    { parameter: 'salinity', unit: 'ppt', base: 35.0, variance: 0.5 },
    { parameter: 'calcium', unit: 'ppm', base: 420, variance: 20 },
    { parameter: 'alkalinity', unit: 'dKH', base: 8.5, variance: 1.0 },
    { parameter: 'magnesium', unit: 'ppm', base: 1300, variance: 30 },
    { parameter: 'phosphate', unit: 'ppm', base: 0.04, variance: 0.02 },
    { parameter: 'nitrate', unit: 'ppm', base: 2.0, variance: 1.5 },
];

const CHANGELOG_ENTRIES = [
    { category: 'water_change', title: '10% water change', description: 'Regular weekly water change. Used Red Sea Coral Pro salt.' },
    { category: 'dosing', title: 'Adjusted Ca dosing', description: 'Increased calcium dosing from 20ml to 25ml per day.' },
    { category: 'livestock', title: 'Added Torch Coral', description: 'New Euphyllia glabrescens from local reef store. Placed mid-tank.' },
    { category: 'maintenance', title: 'Cleaned skimmer', description: 'Full cleaning of protein skimmer cup and neck.' },
    { category: 'observation', title: 'Noticed cyano on sand bed', description: 'Small patch of cyanobacteria near front glass. Monitoring.' },
    { category: 'equipment', title: 'Replaced return pump', description: 'Old Jebao DCT-8000 replaced with Eheim CompactON 5000.' },
    { category: 'issue', title: 'Heater malfunction', description: 'Backup heater kicked in. Primary heater replaced.' },
    { category: 'note', title: 'Parameters looking stable', description: 'All parameters within optimal range for the past 2 weeks.' },
];

async function seed() {
    await initDatabase();
    logger.info('Seeding demo data...');

    // Create user
    const passwordHash = await bcrypt.hash(DEMO_USER.password, env.BCRYPT_ROUNDS);
    const userResult = await query(
        `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET name = $3
         RETURNING id`,
        [DEMO_USER.email, passwordHash, DEMO_USER.name]
    );
    const userId = userResult.rows[0].id;
    logger.info(`  User: ${DEMO_USER.email} / ${DEMO_USER.password}`);

    // Create aquarium
    const aquariumResult = await query(
        `INSERT INTO aquariums (user_id, name, type, volume_liters, setup_date, description)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [userId, DEMO_AQUARIUM.name, DEMO_AQUARIUM.type, DEMO_AQUARIUM.volume_liters,
         new Date(Date.now() - 730 * 86400000).toISOString().slice(0, 10), DEMO_AQUARIUM.description]
    );
    const aquariumId = aquariumResult.rows[0].id;
    logger.info(`  Aquarium: ${DEMO_AQUARIUM.name} (${aquariumId})`);

    // Generate 30 days of measurements (every 2 days per parameter)
    let measurementCount = 0;
    for (const m of MEASUREMENTS) {
        for (let day = 30; day >= 0; day -= 2) {
            const measuredAt = new Date(Date.now() - day * 86400000);
            const value = m.base + (Math.random() - 0.5) * 2 * m.variance;
            const rounded = Math.round(value * 100) / 100;

            await query(
                `INSERT INTO measurements (aquarium_id, user_id, parameter, value, unit, measured_at, source)
                 VALUES ($1, $2, $3, $4, $5, $6, 'manual')`,
                [aquariumId, userId, m.parameter, rounded, m.unit, measuredAt]
            );
            measurementCount++;
        }
    }
    logger.info(`  Measurements: ${measurementCount} readings`);

    // Changelog entries
    for (let i = 0; i < CHANGELOG_ENTRIES.length; i++) {
        const entry = CHANGELOG_ENTRIES[i];
        const loggedAt = new Date(Date.now() - (CHANGELOG_ENTRIES.length - i) * 3 * 86400000);

        await query(
            `INSERT INTO changelog_entries (aquarium_id, user_id, category, title, description, logged_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [aquariumId, userId, entry.category, entry.title, entry.description, loggedAt]
        );
    }
    logger.info(`  Changelog: ${CHANGELOG_ENTRIES.length} entries`);

    logger.info('Seed complete!');
    logger.info(`  Login: ${DEMO_USER.email} / ${DEMO_USER.password}`);
    await shutdown();
}

seed().catch(err => {
    console.error('Seed failed:', err.message);
    process.exit(1);
});
