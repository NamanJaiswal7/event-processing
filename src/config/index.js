require('dotenv').config();

module.exports = {
  // Server settings
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  metricsPort: parseInt(process.env.METRICS_PORT, 10) || 9090,

  // PostgreSQL
  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
    database: process.env.POSTGRES_DB || 'events_db',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
    max: 20, // connection pool size
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },

  // Redis
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
  },

  // Queue settings
  queue: {
    name: 'events',
    concurrency: parseInt(process.env.QUEUE_CONCURRENCY, 10) || 10,
    batchSize: parseInt(process.env.BATCH_SIZE, 10) || 100,
    batchTimeout: parseInt(process.env.BATCH_TIMEOUT_MS, 10) || 5000,
  },

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',
};
