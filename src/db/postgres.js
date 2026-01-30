const { Pool } = require('pg');
const config = require('../config');
const logger = require('../utils/logger');

let pool = null;

/**
 * Initialize the PostgreSQL connection pool
 */
function initPool() {
    if (pool) {
        return pool;
    }

    pool = new Pool(config.postgres);

    pool.on('error', (err) => {
        logger.error('Unexpected PostgreSQL pool error', { error: err.message });
    });

    pool.on('connect', () => {
        logger.debug('New client connected to PostgreSQL');
    });

    return pool;
}

/**
 * Get the database pool instance
 */
function getPool() {
    if (!pool) {
        return initPool();
    }
    return pool;
}

/**
 * Execute a query with automatic connection handling
 */
async function query(text, params) {
    const start = Date.now();
    const db = getPool();

    try {
        const result = await db.query(text, params);
        const duration = Date.now() - start;

        logger.debug('Executed query', {
            query: text.substring(0, 100),
            duration: `${duration}ms`,
            rows: result.rowCount
        });

        return result;
    } catch (error) {
        logger.error('Query failed', {
            query: text.substring(0, 100),
            error: error.message
        });
        throw error;
    }
}

/**
 * Get a client from the pool for transactions
 */
async function getClient() {
    const db = getPool();
    const client = await db.connect();

    // Wrap release to add logging
    const originalRelease = client.release.bind(client);
    client.release = () => {
        logger.debug('Client released back to pool');
        return originalRelease();
    };

    return client;
}

/**
 * Close the pool connection
 */
async function close() {
    if (pool) {
        await pool.end();
        pool = null;
        logger.info('PostgreSQL pool closed');
    }
}

/**
 * Health check for the database
 */
async function healthCheck() {
    try {
        const result = await query('SELECT 1 as health');
        return result.rows[0].health === 1;
    } catch (error) {
        return false;
    }
}

module.exports = {
    initPool,
    getPool,
    query,
    getClient,
    close,
    healthCheck,
};
