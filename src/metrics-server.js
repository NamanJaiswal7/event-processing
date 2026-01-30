/**
 * Metrics Server
 * 
 * Exposes Prometheus metrics endpoint and health checks
 * for monitoring the event processing pipeline.
 */

const express = require('express');
const config = require('./config');
const logger = require('./utils/logger');
const metrics = require('./services/MetricsCollector');
const eventQueue = require('./queue/eventQueue');
const db = require('./db/postgres');
const redis = require('./db/redis');

const app = express();

/**
 * Prometheus metrics endpoint
 */
app.get('/metrics', async (req, res) => {
    try {
        // Update metrics before sending
        await metrics.updateQueueMetrics();

        res.set('Content-Type', metrics.register.contentType);
        const metricsData = await metrics.register.metrics();
        res.send(metricsData);
    } catch (error) {
        logger.error('Failed to generate metrics', { error: error.message });
        res.status(500).send('Failed to generate metrics');
    }
});

/**
 * Health check endpoint
 */
app.get('/health', async (req, res) => {
    try {
        const health = await metrics.getHealth();
        const statusCode = health.status === 'healthy' ? 200 : 503;
        res.status(statusCode).json(health);
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: error.message,
            timestamp: new Date().toISOString(),
        });
    }
});

/**
 * Liveness probe
 */
app.get('/live', (req, res) => {
    res.json({ status: 'alive' });
});

/**
 * Readiness probe
 */
app.get('/ready', async (req, res) => {
    try {
        const [dbOk, redisOk] = await Promise.all([
            db.healthCheck(),
            redis.healthCheck(),
        ]);

        if (dbOk && redisOk) {
            res.json({ status: 'ready' });
        } else {
            res.status(503).json({
                status: 'not ready',
                database: dbOk ? 'ok' : 'failed',
                redis: redisOk ? 'ok' : 'failed',
            });
        }
    } catch (error) {
        res.status(503).json({ status: 'not ready', error: error.message });
    }
});

/**
 * Dashboard-style stats endpoint (human readable)
 */
app.get('/stats', async (req, res) => {
    try {
        const queueStats = await eventQueue.getStats();
        const health = await metrics.getHealth();

        res.json({
            pipeline: {
                status: health.status,
                uptime: process.uptime(),
            },
            queue: {
                waiting: queueStats.waiting,
                active: queueStats.active,
                completed: queueStats.completed,
                failed: queueStats.failed,
                delayed: queueStats.delayed,
            },
            infrastructure: health.checks,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Initialize connections
async function init() {
    db.initPool();
    redis.initClient();
    eventQueue.initQueue();
    metrics.startCollecting();
}

// Start server
const server = app.listen(config.metricsPort, async () => {
    await init();
    logger.info(`Metrics server started on port ${config.metricsPort}`);
});

// Graceful shutdown
async function shutdown(signal) {
    logger.info(`Received ${signal}, shutting down metrics server...`);

    server.close(() => {
        logger.info('HTTP server closed');
    });

    metrics.stopCollecting();
    await eventQueue.close();
    await redis.close();
    await db.close();

    process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
