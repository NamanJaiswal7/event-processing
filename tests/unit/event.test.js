const Event = require('../../src/models/Event');

describe('Event Model', () => {
    describe('createEvent', () => {
        it('should create an event with required fields', () => {
            const event = Event.createEvent('page_view', 'user-123', { page: '/home' });

            expect(event).toHaveProperty('id');
            expect(event.type).toBe('page_view');
            expect(event.userId).toBe('user-123');
            expect(event.data).toEqual({ page: '/home' });
            expect(event).toHaveProperty('timestamp');
            expect(event.processedAt).toBeNull();
        });

        it('should include metadata if provided', () => {
            const event = Event.createEvent(
                'click',
                'user-456',
                {},
                { sessionId: 'session-abc' }
            );

            expect(event.metadata.sessionId).toBe('session-abc');
        });

        it('should generate unique IDs for each event', () => {
            const event1 = Event.createEvent('login', 'user-1');
            const event2 = Event.createEvent('login', 'user-1');

            expect(event1.id).not.toBe(event2.id);
        });
    });

    describe('validateEvent', () => {
        it('should pass validation for valid events', () => {
            const event = Event.createEvent('purchase', 'user-789', { amount: 99.99 });
            const result = Event.validateEvent(event);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });

        it('should fail validation when type is missing', () => {
            const event = {
                id: '123',
                userId: 'user-1',
                timestamp: new Date().toISOString(),
            };
            const result = Event.validateEvent(event);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Event type is required');
        });

        it('should fail validation for invalid event types', () => {
            const event = {
                id: '123',
                type: 'invalid_type',
                userId: 'user-1',
                timestamp: new Date().toISOString(),
            };
            const result = Event.validateEvent(event);

            expect(result.isValid).toBe(false);
            expect(result.errors.some(e => e.includes('Invalid event type'))).toBe(true);
        });

        it('should fail validation when userId is missing', () => {
            const event = {
                id: '123',
                type: 'page_view',
                timestamp: new Date().toISOString(),
            };
            const result = Event.validateEvent(event);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('User ID is required');
        });

        it('should fail validation when timestamp is missing', () => {
            const event = {
                id: '123',
                type: 'page_view',
                userId: 'user-1',
            };
            const result = Event.validateEvent(event);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Timestamp is required');
        });
    });

    describe('EventTypes', () => {
        it('should contain all expected event types', () => {
            expect(Event.EventTypes.PAGE_VIEW).toBe('page_view');
            expect(Event.EventTypes.CLICK).toBe('click');
            expect(Event.EventTypes.PURCHASE).toBe('purchase');
            expect(Event.EventTypes.SIGNUP).toBe('signup');
            expect(Event.EventTypes.LOGIN).toBe('login');
        });
    });
});
