const config = require('../config');
const logger = require('../utils/logger');
const Event = require('../models/Event');

/**
 * EventProcessor handles the processing of events from the queue
 * Uses batching for efficient database writes
 */
class EventProcessor {
    constructor() {
        this.batch = [];
        this.batchTimeout = null;
        this.isProcessing = false;
        this.processedCount = 0;
        this.errorCount = 0;
    }

    /**
     * Process a single event - adds to batch for efficient processing
     */
    async processEvent(job) {
        const event = job.data;

        // Validate the event
        const validation = Event.validateEvent(event);
        if (!validation.isValid) {
            logger.warn('Invalid event received', {
                eventId: event.id,
                errors: validation.errors
            });
            throw new Error(`Invalid event: ${validation.errors.join(', ')}`);
        }

        // Add to batch
        this.batch.push(event);

        // Check if we should flush
        if (this.batch.length >= config.queue.batchSize) {
            await this.flushBatch();
        } else if (!this.batchTimeout) {
            // Set a timeout to flush if batch doesn't fill up quickly
            this.batchTimeout = setTimeout(() => {
                this.flushBatch().catch(err => {
                    logger.error('Batch flush timeout error', { error: err.message });
                });
            }, config.queue.batchTimeout);
        }

        return { processed: true, eventId: event.id };
    }

    /**
     * Flush the current batch to the database
     */
    async flushBatch() {
        if (this.batch.length === 0 || this.isProcessing) {
            return;
        }

        // Clear the timeout
        if (this.batchTimeout) {
            clearTimeout(this.batchTimeout);
            this.batchTimeout = null;
        }

        this.isProcessing = true;
        const eventsToProcess = [...this.batch];
        this.batch = [];

        const startTime = Date.now();

        try {
            await Event.saveEventsBatch(eventsToProcess);

            const duration = Date.now() - startTime;
            this.processedCount += eventsToProcess.length;

            logger.info('Batch processed successfully', {
                count: eventsToProcess.length,
                duration: `${duration}ms`,
                throughput: `${Math.round(eventsToProcess.length / (duration / 1000))}/s`,
                totalProcessed: this.processedCount,
            });
        } catch (error) {
            this.errorCount += eventsToProcess.length;
            logger.error('Batch processing failed', {
                count: eventsToProcess.length,
                error: error.message
            });
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Get processing statistics
     */
    getStats() {
        return {
            pendingBatch: this.batch.length,
            processedCount: this.processedCount,
            errorCount: this.errorCount,
            isProcessing: this.isProcessing,
        };
    }

    /**
     * Shutdown gracefully - flush remaining events
     */
    async shutdown() {
        logger.info('Shutting down processor, flushing remaining events...');

        if (this.batchTimeout) {
            clearTimeout(this.batchTimeout);
        }

        if (this.batch.length > 0) {
            await this.flushBatch();
        }
    }
}

// Singleton instance
let processorInstance = null;

function getProcessor() {
    if (!processorInstance) {
        processorInstance = new EventProcessor();
    }
    return processorInstance;
}

module.exports = {
    EventProcessor,
    getProcessor,
};
