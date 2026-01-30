/**
 * Seed Script - Generate sample data for testing
 * 
 * Creates sample events to test the pipeline.
 */

require('dotenv').config();
const { v4: uuidv4 } = require('uuid');
const { Pool } = require('pg');

const config = {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
    database: process.env.POSTGRES_DB || 'events_db',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
};

const eventTypes = [
    'page_view',
    'click',
    'form_submit',
    'purchase',
    'signup',
    'login',
    'search',
    'add_to_cart',
];

const pages = [
    '/home',
    '/products',
    '/product/123',
    '/cart',
    '/checkout',
    '/about',
    '/contact',
];

function randomChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateEvent(userId) {
    const type = randomChoice(eventTypes);
    const now = new Date();
    // Random time in the last 7 days
    const timestamp = new Date(now.getTime() - Math.random() * 7 * 24 * 60 * 60 * 1000);

    let data = {};

    switch (type) {
        case 'page_view':
            data = { page: randomChoice(pages), referrer: 'google.com' };
            break;
        case 'click':
            data = { element: 'button', page: randomChoice(pages) };
            break;
        case 'purchase':
            data = { amount: Math.floor(Math.random() * 500) + 10, currency: 'USD' };
            break;
        case 'search':
            data = { query: 'sample product', results: Math.floor(Math.random() * 100) };
            break;
        case 'add_to_cart':
            data = { productId: `prod-${Math.floor(Math.random() * 1000)}`, quantity: 1 };
            break;
        default:
            data = {};
    }

    return {
        id: uuidv4(),
        type,
        userId,
        data: JSON.stringify(data),
        metadata: JSON.stringify({
            userAgent: 'Mozilla/5.0 (Seed Script)',
            sessionId: uuidv4(),
        }),
        timestamp: timestamp.toISOString(),
        processedAt: now.toISOString(),
    };
}

async function seed() {
    const numEvents = parseInt(process.argv[2], 10) || 1000;
    const numUsers = parseInt(process.argv[3], 10) || 100;

    console.log(`Seeding ${numEvents} events for ${numUsers} users...`);

    const pool = new Pool(config);

    try {
        // Generate user IDs
        const userIds = Array.from({ length: numUsers }, () => `user-${uuidv4().slice(0, 8)}`);

        // Insert in batches
        const batchSize = 100;
        let inserted = 0;

        for (let i = 0; i < numEvents; i += batchSize) {
            const batch = [];
            const batchCount = Math.min(batchSize, numEvents - i);

            for (let j = 0; j < batchCount; j++) {
                const userId = randomChoice(userIds);
                batch.push(generateEvent(userId));
            }

            // Build bulk insert query
            const values = [];
            const placeholders = [];
            let paramIndex = 1;

            for (const event of batch) {
                placeholders.push(
                    `($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`
                );
                values.push(
                    event.id,
                    event.type,
                    event.userId,
                    event.data,
                    event.metadata,
                    event.timestamp,
                    event.processedAt
                );
            }

            const query = `
        INSERT INTO events (id, type, user_id, data, metadata, timestamp, processed_at)
        VALUES ${placeholders.join(', ')}
      `;

            await pool.query(query, values);
            inserted += batchCount;

            // Progress update
            if (inserted % 500 === 0 || inserted === numEvents) {
                console.log(`  Inserted ${inserted}/${numEvents} events`);
            }
        }

        console.log('\nSeed completed successfully!');

        // Show summary
        const summary = await pool.query(`
      SELECT type, COUNT(*) as count 
      FROM events 
      GROUP BY type 
      ORDER BY count DESC
    `);

        console.log('\nEvent distribution:');
        for (const row of summary.rows) {
            console.log(`  ${row.type}: ${row.count}`);
        }

    } catch (error) {
        console.error('Seed failed:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

seed();
