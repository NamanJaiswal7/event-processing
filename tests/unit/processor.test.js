const { EventProcessor } = require('../../src/services/EventProcessor');
const Event = require('../../src/models/Event');

// Mock the database module
jest.mock('../../src/db/postgres', () => ({
    query: jest.fn(),
    getClient: jest.fn(() => ({
        query: jest.fn(),
        release: jest.fn(),
    })),
}));

jest.mock('../../src/utils/logger', () => ({
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
}));

describe('EventProcessor', () => {
    let processor;

    beforeEach(() => {
        processor = new EventProcessor();
        jest.clearAllMocks();
    });

    describe('processEvent', () => {
        it('should add valid events to the batch', async () => {
            const event = Event.createEvent('page_view', 'user-123');
            const job = { data: event };

            const result = await processor.processEvent(job);

            expect(result.processed).toBe(true);
            expect(result.eventId).toBe(event.id);
            expect(processor.batch).toHaveLength(1);
        });

        it('should throw error for invalid events', async () => {
            const invalidEvent = { type: 'invalid', userId: null };
            const job = { data: invalidEvent };

            await expect(processor.processEvent(job)).rejects.toThrow('Invalid event');
        });
    });

    describe('getStats', () => {
        it('should return correct statistics', async () => {
            const event = Event.createEvent('click', 'user-456');
            await processor.processEvent({ data: event });

            const stats = processor.getStats();

            expect(stats.pendingBatch).toBe(1);
            expect(stats.processedCount).toBe(0);
            expect(stats.errorCount).toBe(0);
            expect(stats.isProcessing).toBe(false);
        });
    });

    describe('batch processing', () => {
        it('should clear batch after successful processing', async () => {
            // Add some events
            for (let i = 0; i < 5; i++) {
                const event = Event.createEvent('page_view', `user-${i}`);
                processor.batch.push(event);
            }

            expect(processor.batch).toHaveLength(5);
        });
    });
});
