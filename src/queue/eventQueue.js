const Queue = require('bull');
const config = require('../config');
const logger = require('../utils/logger');

let eventQueue = null;

/**
 * Initialize the Bull queue for event processing
 */
function initQueue() {
    if (eventQueue) {
        return eventQueue;
    }

    eventQueue = new Queue(config.queue.name, {
        redis: {
            host: config.redis.host,
            port: config.redis.port,
            password: config.redis.password,
        },
        defaultJobOptions: {
            attempts: 3,
            backoff: {
                type: 'exponential',
                delay: 1000,
            },
            removeOnComplete: 100, // Keep last 100 completed jobs
            removeOnFail: 500,     // Keep last 500 failed jobs
        },
    });

    // Queue event handlers
    eventQueue.on('error', (error) => {
        logger.error('Queue error', { error: error.message });
    });

    eventQueue.on('waiting', (jobId) => {
        logger.debug('Job waiting', { jobId });
    });

    eventQueue.on('active', (job) => {
        logger.debug('Job started', { jobId: job.id, eventType: job.data.type });
    });

    eventQueue.on('completed', (job, result) => {
        logger.debug('Job completed', { jobId: job.id });
    });

    eventQueue.on('failed', (job, err) => {
        logger.error('Job failed', {
            jobId: job.id,
            error: err.message,
            attempts: job.attemptsMade
        });
    });

    eventQueue.on('stalled', (job) => {
        logger.warn('Job stalled', { jobId: job.id });
    });

    logger.info('Event queue initialized', { queueName: config.queue.name });

    return eventQueue;
}

/**
 * Get the queue instance
 */
function getQueue() {
    if (!eventQueue) {
        return initQueue();
    }
    return eventQueue;
}

/**
 * Add an event to the queue
 */
async function addEvent(eventData, options = {}) {
    const queue = getQueue();
    const job = await queue.add(eventData, options);

    logger.debug('Event added to queue', {
        jobId: job.id,
        eventType: eventData.type
    });

    return job;
}

/**
 * Add multiple events in bulk
 */
async function addBulkEvents(eventsData) {
    const queue = getQueue();
    const jobs = eventsData.map(data => ({ data }));

    const result = await queue.addBulk(jobs);

    logger.info('Bulk events added to queue', { count: result.length });

    return result;
}

/**
 * Get queue statistics
 */
async function getStats() {
    const queue = getQueue();

    const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaitingCount(),
        queue.getActiveCount(),
        queue.getCompletedCount(),
        queue.getFailedCount(),
        queue.getDelayedCount(),
    ]);

    return { waiting, active, completed, failed, delayed };
}

/**
 * Close the queue
 */
async function close() {
    if (eventQueue) {
        await eventQueue.close();
        eventQueue = null;
        logger.info('Event queue closed');
    }
}

module.exports = {
    initQueue,
    getQueue,
    addEvent,
    addBulkEvents,
    getStats,
    close,
};
