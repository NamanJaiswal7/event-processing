/**
 * Event Consumer Service
 * 
 * This service consumes events from the Redis queue
 * and processes them in batches for efficient database writes.
 */

const config = require('./config');
const logger = require('./utils/logger');
const eventQueue = require('./queue/eventQueue');
const { getProcessor } = require('./services/EventProcessor');
const metrics = require('./services/MetricsCollector');
const db = require('./db/postgres');
const redis = require('./db/redis');

let isShuttingDown = false;

/**
 * Initialize and start the consumer
 */
async function startConsumer() {
    logger.info('Starting event consumer...');

    // Initialize connections
    db.initPool();
    redis.initClient();

    // Get the queue
    const queue = eventQueue.getQueue();

    // Get the processor instance
    const processor = getProcessor();

    // Process jobs with concurrency from config
    queue.process(config.queue.concurrency, async (job) => {
        if (isShuttingDown) {
            throw new Error('Consumer is shutting down');
        }

        const startTime = Date.now();

        try {
            const result = await processor.processEvent(job);

            // Record metrics
            const duration = Date.now() - startTime;
            metrics.recordEvent(job.data.type, 'success');
            metrics.recordDuration(job.data.type, duration);

            return result;
        } catch (error) {
            metrics.recordEvent(job.data.type, 'error');
            throw error;
        }
    });

    // Start collecting metrics
    metrics.startCollecting();

    logger.info('Event consumer started', {
        concurrency: config.queue.concurrency,
        batchSize: config.queue.batchSize,
    });

    // Log stats periodically
    setInterval(async () => {
        const queueStats = await eventQueue.getStats();
        const processorStats = processor.getStats();

        logger.info('Consumer stats', {
            queue: queueStats,
            processor: processorStats,
        });
    }, 30000); // Every 30 seconds
}

/**
 * Graceful shutdown
 */
async function shutdown(signal) {
    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;
    logger.info(`Received ${signal}, shutting down consumer...`);

    // Stop accepting new jobs
    const queue = eventQueue.getQueue();
    await queue.pause(true);
    logger.info('Queue paused');

    // Flush any remaining events in the processor
    const processor = getProcessor();
    await processor.shutdown();

    // Stop metrics collection
    metrics.stopCollecting();

    // Close connections
    await eventQueue.close();
    await redis.close();
    await db.close();

    logger.info('Consumer shutdown complete');
    process.exit(0);
}

// Handle termination signals
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Handle uncaught errors
process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error: error.message, stack: error.stack });
    shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled rejection', { reason });
});

// Start the consumer
startConsumer().catch((error) => {
    logger.error('Failed to start consumer', { error: error.message });
    process.exit(1);
});
