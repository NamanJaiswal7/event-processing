/**
 * Main entry point
 * 
 * This starts all services in a single process (for development)
 * In production, use docker-compose to run services separately.
 */

const config = require('./config');
const logger = require('./utils/logger');

logger.info('Event Processing Pipeline', {
    environment: config.env,
    nodeVersion: process.version,
});

// Determine which service to run based on args
const args = process.argv.slice(2);
const service = args[0] || 'all';

async function startServices() {
    switch (service) {
        case 'producer':
            logger.info('Starting producer only...');
            require('./producer');
            break;

        case 'consumer':
            logger.info('Starting consumer only...');
            require('./consumer');
            break;

        case 'metrics':
            logger.info('Starting metrics server only...');
            require('./metrics-server');
            break;

        case 'all':
        default:
            logger.info('Starting all services in development mode...');

            // Start producer (HTTP API)
            require('./producer');

            // Start consumer (queue processor)
            require('./consumer');

            // Note: Metrics server runs on different port
            // Uncomment to run metrics server too:
            // require('./metrics-server');

            logger.info('All services started');
            break;
    }
}

startServices().catch((error) => {
    logger.error('Failed to start services', { error: error.message });
    process.exit(1);
});
