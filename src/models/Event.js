const { v4: uuidv4 } = require('uuid');
const db = require('../db/postgres');
const logger = require('../utils/logger');

/**
 * Event types we support
 */
const EventTypes = {
    PAGE_VIEW: 'page_view',
    CLICK: 'click',
    FORM_SUBMIT: 'form_submit',
    PURCHASE: 'purchase',
    SIGNUP: 'signup',
    LOGIN: 'login',
    LOGOUT: 'logout',
    SEARCH: 'search',
    ADD_TO_CART: 'add_to_cart',
    CUSTOM: 'custom',
};

/**
 * Create a new event object
 */
function createEvent(type, userId, data = {}, metadata = {}) {
    return {
        id: uuidv4(),
        type,
        userId,
        data,
        metadata: {
            ...metadata,
            userAgent: metadata.userAgent || null,
            ipAddress: metadata.ipAddress || null,
            sessionId: metadata.sessionId || null,
        },
        timestamp: new Date().toISOString(),
        processedAt: null,
    };
}

/**
 * Validate event structure
 */
function validateEvent(event) {
    const errors = [];

    if (!event.type) {
        errors.push('Event type is required');
    } else if (!Object.values(EventTypes).includes(event.type)) {
        errors.push(`Invalid event type: ${event.type}`);
    }

    if (!event.userId) {
        errors.push('User ID is required');
    }

    if (!event.timestamp) {
        errors.push('Timestamp is required');
    }

    return {
        isValid: errors.length === 0,
        errors,
    };
}

/**
 * Save a single event to the database
 */
async function saveEvent(event) {
    const query = `
    INSERT INTO events (id, type, user_id, data, metadata, timestamp, processed_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
  `;

    const values = [
        event.id,
        event.type,
        event.userId,
        JSON.stringify(event.data),
        JSON.stringify(event.metadata),
        event.timestamp,
        new Date().toISOString(),
    ];

    try {
        const result = await db.query(query, values);
        return result.rows[0];
    } catch (error) {
        logger.error('Failed to save event', { eventId: event.id, error: error.message });
        throw error;
    }
}

/**
 * Save multiple events in a batch (much faster for bulk inserts)
 */
async function saveEventsBatch(events) {
    if (events.length === 0) return [];

    const client = await db.getClient();

    try {
        await client.query('BEGIN');

        const insertQuery = `
      INSERT INTO events (id, type, user_id, data, metadata, timestamp, processed_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `;

        const processedAt = new Date().toISOString();

        for (const event of events) {
            await client.query(insertQuery, [
                event.id,
                event.type,
                event.userId,
                JSON.stringify(event.data),
                JSON.stringify(event.metadata),
                event.timestamp,
                processedAt,
            ]);
        }

        await client.query('COMMIT');

        logger.info('Batch events saved', { count: events.length });
        return events;
    } catch (error) {
        await client.query('ROLLBACK');
        logger.error('Failed to save batch events', { error: error.message });
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get events by user ID
 */
async function getEventsByUserId(userId, limit = 100, offset = 0) {
    const query = `
    SELECT * FROM events 
    WHERE user_id = $1 
    ORDER BY timestamp DESC 
    LIMIT $2 OFFSET $3
  `;

    const result = await db.query(query, [userId, limit, offset]);
    return result.rows;
}

/**
 * Get events by type within a time range
 */
async function getEventsByType(type, startDate, endDate, limit = 1000) {
    const query = `
    SELECT * FROM events 
    WHERE type = $1 
      AND timestamp >= $2 
      AND timestamp <= $3
    ORDER BY timestamp DESC
    LIMIT $4
  `;

    const result = await db.query(query, [type, startDate, endDate, limit]);
    return result.rows;
}

/**
 * Get event counts grouped by type for a time period
 */
async function getEventCountsByType(startDate, endDate) {
    const query = `
    SELECT type, COUNT(*) as count
    FROM events
    WHERE timestamp >= $1 AND timestamp <= $2
    GROUP BY type
    ORDER BY count DESC
  `;

    const result = await db.query(query, [startDate, endDate]);
    return result.rows;
}

/**
 * Get total event count
 */
async function getTotalEventCount() {
    const query = 'SELECT COUNT(*) as count FROM events';
    const result = await db.query(query);
    return parseInt(result.rows[0].count, 10);
}

module.exports = {
    EventTypes,
    createEvent,
    validateEvent,
    saveEvent,
    saveEventsBatch,
    getEventsByUserId,
    getEventsByType,
    getEventCountsByType,
    getTotalEventCount,
};
