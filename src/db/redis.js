const Redis = require('ioredis');
const config = require('../config');
const logger = require('../utils/logger');

let client = null;

/**
 * Initialize the Redis client
 */
function initClient() {
    if (client) {
        return client;
    }

    client = new Redis({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
        retryDelayOnFailover: 100,
        enableReadyCheck: true,
        lazyConnect: false,
    });

    client.on('connect', () => {
        logger.info('Redis client connected');
    });

    client.on('ready', () => {
        logger.info('Redis client ready');
    });

    client.on('error', (err) => {
        logger.error('Redis client error', { error: err.message });
    });

    client.on('close', () => {
        logger.warn('Redis connection closed');
    });

    client.on('reconnecting', () => {
        logger.info('Redis client reconnecting...');
    });

    return client;
}

/**
 * Get the Redis client instance
 */
function getClient() {
    if (!client) {
        return initClient();
    }
    return client;
}

/**
 * Close the Redis connection
 */
async function close() {
    if (client) {
        await client.quit();
        client = null;
        logger.info('Redis connection closed');
    }
}

/**
 * Health check for Redis
 */
async function healthCheck() {
    try {
        const redis = getClient();
        const pong = await redis.ping();
        return pong === 'PONG';
    } catch (error) {
        return false;
    }
}

module.exports = {
    initClient,
    getClient,
    close,
    healthCheck,
};
