/**
 * Event Producer Service
 * 
 * This service exposes an HTTP API for receiving events
 * and pushing them to the Redis queue for processing.
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');
const logger = require('./utils/logger');
const eventQueue = require('./queue/eventQueue');
const redis = require('./db/redis');
const Event = require('./models/Event');

const app = express();
app.use(express.json({ limit: '1mb' }));

// Request logging middleware
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.debug('HTTP Request', {
            method: req.method,
            path: req.path,
            status: res.statusCode,
            duration: `${duration}ms`,
        });
    });
    next();
});

/**
 * Health check endpoint
 */
app.get('/health', async (req, res) => {
    try {
        const redisOk = await redis.healthCheck();

        if (redisOk) {
            res.json({ status: 'ok', redis: 'connected' });
        } else {
            res.status(503).json({ status: 'degraded', redis: 'disconnected' });
        }
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
});

/**
 * Receive a single event
 */
app.post('/events', async (req, res) => {
    try {
        const { type, userId, data, metadata } = req.body;

        if (!type || !userId) {
            return res.status(400).json({
                error: 'Missing required fields: type and userId are required'
            });
        }

        const event = Event.createEvent(type, userId, data, {
            ...metadata,
            userAgent: req.headers['user-agent'],
            ipAddress: req.ip,
        });

        // Validate before queuing
        const validation = Event.validateEvent(event);
        if (!validation.isValid) {
            return res.status(400).json({
                error: 'Invalid event',
                details: validation.errors
            });
        }

        await eventQueue.addEvent(event);

        res.status(202).json({
            accepted: true,
            eventId: event.id,
            message: 'Event queued for processing'
        });
    } catch (error) {
        logger.error('Failed to queue event', { error: error.message });
        res.status(500).json({ error: 'Failed to process event' });
    }
});

/**
 * Receive multiple events in a batch
 */
app.post('/events/batch', async (req, res) => {
    try {
        const { events } = req.body;

        if (!Array.isArray(events) || events.length === 0) {
            return res.status(400).json({ error: 'events array is required' });
        }

        if (events.length > 1000) {
            return res.status(400).json({
                error: 'Batch size exceeds limit (max 1000 events)'
            });
        }

        const processedEvents = [];
        const errors = [];

        for (let i = 0; i < events.length; i++) {
            const { type, userId, data, metadata } = events[i];

            if (!type || !userId) {
                errors.push({ index: i, error: 'Missing type or userId' });
                continue;
            }

            const event = Event.createEvent(type, userId, data, {
                ...metadata,
                userAgent: req.headers['user-agent'],
                ipAddress: req.ip,
            });

            const validation = Event.validateEvent(event);
            if (!validation.isValid) {
                errors.push({ index: i, error: validation.errors });
                continue;
            }

            processedEvents.push(event);
        }

        if (processedEvents.length > 0) {
            await eventQueue.addBulkEvents(processedEvents);
        }

        res.status(202).json({
            accepted: processedEvents.length,
            rejected: errors.length,
            errors: errors.length > 0 ? errors : undefined,
            message: `${processedEvents.length} events queued for processing`,
        });
    } catch (error) {
        logger.error('Failed to queue batch events', { error: error.message });
        res.status(500).json({ error: 'Failed to process events' });
    }
});

/**
 * Get queue statistics
 */
app.get('/stats', async (req, res) => {
    try {
        const stats = await eventQueue.getStats();
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: 'Failed to get stats' });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    logger.error('Unhandled error', { error: err.message, stack: err.stack });
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
const server = app.listen(config.port, () => {
    logger.info(`Producer service started on port ${config.port}`);
});

// Graceful shutdown
async function shutdown(signal) {
    logger.info(`Received ${signal}, shutting down gracefully...`);

    server.close(() => {
        logger.info('HTTP server closed');
    });

    await eventQueue.close();
    await redis.close();

    process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
