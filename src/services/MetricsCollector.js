const client = require('prom-client');
const eventQueue = require('../queue/eventQueue');
const { getProcessor } = require('../services/EventProcessor');
const db = require('../db/postgres');
const redis = require('../db/redis');
const Event = require('../models/Event');
const logger = require('../utils/logger');

// Create a Registry to register the metrics
const register = new client.Registry();

// Add default labels
register.setDefaultLabels({
    app: 'event-processing-pipeline',
});

// Collect default metrics (CPU, memory, etc.)
client.collectDefaultMetrics({ register });

// Custom metrics
const eventsProcessedTotal = new client.Counter({
    name: 'events_processed_total',
    help: 'Total number of events processed',
    labelNames: ['type', 'status'],
    registers: [register],
});

const eventProcessingDuration = new client.Histogram({
    name: 'event_processing_duration_seconds',
    help: 'Duration of event processing in seconds',
    labelNames: ['type'],
    buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
    registers: [register],
});

const queueSize = new client.Gauge({
    name: 'event_queue_size',
    help: 'Current size of the event queue',
    labelNames: ['status'],
    registers: [register],
});

const batchSize = new client.Gauge({
    name: 'event_batch_pending',
    help: 'Number of events pending in the current batch',
    registers: [register],
});

const totalEventsStored = new client.Gauge({
    name: 'events_stored_total',
    help: 'Total number of events stored in the database',
    registers: [register],
});

const dbConnectionPool = new client.Gauge({
    name: 'db_connection_pool',
    help: 'PostgreSQL connection pool stats',
    labelNames: ['status'],
    registers: [register],
});

/**
 * Record a processed event
 */
function recordEvent(type, status) {
    eventsProcessedTotal.inc({ type, status });
}

/**
 * Record processing duration
 */
function recordDuration(type, durationMs) {
    eventProcessingDuration.observe({ type }, durationMs / 1000);
}

/**
 * Update queue metrics
 */
async function updateQueueMetrics() {
    try {
        const stats = await eventQueue.getStats();

        queueSize.set({ status: 'waiting' }, stats.waiting);
        queueSize.set({ status: 'active' }, stats.active);
        queueSize.set({ status: 'completed' }, stats.completed);
        queueSize.set({ status: 'failed' }, stats.failed);
        queueSize.set({ status: 'delayed' }, stats.delayed);
    } catch (error) {
        logger.error('Failed to update queue metrics', { error: error.message });
    }
}

/**
 * Update processor metrics
 */
function updateProcessorMetrics() {
    try {
        const processor = getProcessor();
        const stats = processor.getStats();
        batchSize.set(stats.pendingBatch);
    } catch (error) {
        logger.error('Failed to update processor metrics', { error: error.message });
    }
}

/**
 * Update database metrics
 */
async function updateDbMetrics() {
    try {
        const pool = db.getPool();
        dbConnectionPool.set({ status: 'total' }, pool.totalCount);
        dbConnectionPool.set({ status: 'idle' }, pool.idleCount);
        dbConnectionPool.set({ status: 'waiting' }, pool.waitingCount);

        const totalEvents = await Event.getTotalEventCount();
        totalEventsStored.set(totalEvents);
    } catch (error) {
        logger.debug('Failed to update db metrics', { error: error.message });
    }
}

/**
 * Start collecting metrics at regular intervals
 */
let metricsInterval = null;

function startCollecting(intervalMs = 5000) {
    if (metricsInterval) {
        return;
    }

    metricsInterval = setInterval(async () => {
        await updateQueueMetrics();
        updateProcessorMetrics();
        await updateDbMetrics();
    }, intervalMs);

    logger.info('Metrics collection started', { interval: `${intervalMs}ms` });
}

/**
 * Stop collecting metrics
 */
function stopCollecting() {
    if (metricsInterval) {
        clearInterval(metricsInterval);
        metricsInterval = null;
        logger.info('Metrics collection stopped');
    }
}

/**
 * Get health status
 */
async function getHealth() {
    const [dbHealth, redisHealth] = await Promise.all([
        db.healthCheck(),
        redis.healthCheck(),
    ]);

    const queueStats = await eventQueue.getStats();

    return {
        status: dbHealth && redisHealth ? 'healthy' : 'unhealthy',
        checks: {
            database: dbHealth ? 'ok' : 'failed',
            redis: redisHealth ? 'ok' : 'failed',
        },
        queue: queueStats,
        timestamp: new Date().toISOString(),
    };
}

module.exports = {
    register,
    recordEvent,
    recordDuration,
    startCollecting,
    stopCollecting,
    getHealth,
    updateQueueMetrics,
};
