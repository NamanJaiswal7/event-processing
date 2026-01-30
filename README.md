# Real-Time Event Processing Pipeline

A high-throughput event processing system designed to handle billions of user activity events. Built with Node.js, Redis queues, and PostgreSQL for reliable storage and real-time analytics.

![Node.js](https://img.shields.io/badge/Node.js-18.x-green)
![Redis](https://img.shields.io/badge/Redis-7.x-red)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15.x-blue)
![Docker](https://img.shields.io/badge/Docker-Ready-blue)

## Overview

This pipeline was built to solve the challenge of processing massive volumes of user activity data in real-time while maintaining reliability and cost efficiency. Whether you're tracking page views, clicks, purchases, or custom events, this system can handle the load.

### Key Features

- **High Throughput**: Processes thousands of events per second using Redis-backed queues
- **Batch Processing**: Smart batching reduces database writes by ~90%
- **Fault Tolerant**: Automatic retries, dead-letter queues, and graceful degradation
- **Real-time Metrics**: Prometheus-compatible metrics for monitoring
- **Horizontally Scalable**: Run multiple consumers to increase throughput
- **Docker Ready**: Full docker-compose setup for easy deployment

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│  Producer   │────▶│    Redis    │────▶│  Consumer   │
│  (HTTP)     │     │  (API)      │     │   Queue     │     │  (Worker)   │
└─────────────┘     └─────────────┘     └─────────────┘     └─────────────┘
                                                                   │
                                                                   ▼
                                                            ┌─────────────┐
                                                            │ PostgreSQL  │
                                                            │  (Storage)  │
                                                            └─────────────┘
                                                                   │
                    ┌─────────────┐                               ▼
                    │  Metrics    │◀─────────────────────────────────
                    │  Server     │
                    └─────────────┘
```

**Producer**: REST API that accepts events and pushes them to Redis  
**Consumer**: Workers that process events in batches and store to PostgreSQL  
**Metrics Server**: Exposes Prometheus metrics for monitoring

## Quick Start

### Prerequisites

- Node.js 18+ 
- Docker & Docker Compose
- npm or yarn

### 1. Clone and Install

```bash
git clone <repo-url>
cd event-processing

npm install
```

### 2. Start Infrastructure

```bash
# Start PostgreSQL and Redis
docker-compose up -d postgres redis
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your settings if needed
```

### 4. Run Migrations

```bash
npm run db:migrate
```

### 5. Start the Services

```bash
# Development mode (all services in one process)
npm run dev

# OR start services separately:
npm run start:producer  # API on port 3000
npm run start:consumer  # Queue processor
npm run start:metrics   # Metrics on port 9090
```

## Usage

### Sending Events

**Single Event:**

```bash
curl -X POST http://localhost:3000/events \
  -H "Content-Type: application/json" \
  -d '{
    "type": "page_view",
    "userId": "user-12345",
    "data": {
      "page": "/products",
      "referrer": "google.com"
    }
  }'
```

**Batch Events:**

```bash
curl -X POST http://localhost:3000/events/batch \
  -H "Content-Type: application/json" \
  -d '{
    "events": [
      { "type": "page_view", "userId": "user-1", "data": { "page": "/home" } },
      { "type": "click", "userId": "user-1", "data": { "element": "buy-button" } },
      { "type": "purchase", "userId": "user-1", "data": { "amount": 99.99 } }
    ]
  }'
```

### Event Types

The system supports these event types out of the box:

| Type | Description |
|------|-------------|
| `page_view` | User viewed a page |
| `click` | User clicked an element |
| `form_submit` | User submitted a form |
| `purchase` | Transaction completed |
| `signup` | New user registration |
| `login` | User logged in |
| `logout` | User logged out |
| `search` | User performed a search |
| `add_to_cart` | Item added to cart |
| `custom` | Custom event type |

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/events` | Submit single event |
| POST | `/events/batch` | Submit batch (up to 1000) |
| GET | `/health` | Health check |
| GET | `/stats` | Queue statistics |

### Metrics Endpoints

| Endpoint | Description |
|----------|-------------|
| `/metrics` | Prometheus metrics |
| `/health` | Health status |
| `/live` | Liveness probe |
| `/ready` | Readiness probe |
| `/stats` | Human-readable stats |

## Configuration

All configuration is done via environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | development | Environment mode |
| `PORT` | 3000 | Producer API port |
| `METRICS_PORT` | 9090 | Metrics server port |
| `POSTGRES_HOST` | localhost | Database host |
| `POSTGRES_PORT` | 5432 | Database port |
| `POSTGRES_DB` | events_db | Database name |
| `POSTGRES_USER` | postgres | Database user |
| `POSTGRES_PASSWORD` | - | Database password |
| `REDIS_HOST` | localhost | Redis host |
| `REDIS_PORT` | 6379 | Redis port |
| `QUEUE_CONCURRENCY` | 10 | Consumer concurrency |
| `BATCH_SIZE` | 100 | Events per batch |
| `BATCH_TIMEOUT_MS` | 5000 | Max wait before flush |

## Docker Deployment

Run the complete stack with Docker Compose:

```bash
# Start everything
docker-compose up -d

# View logs
docker-compose logs -f

# Scale consumers for more throughput
docker-compose up -d --scale consumer=3

# Stop everything
docker-compose down
```

## Testing

```bash
# Run unit tests
npm test

# Run with coverage
npm test -- --coverage

# Watch mode
npm run test:watch
```

### Load Testing

```bash
# Make sure producer is running first
npm run start:producer

# In another terminal, run the load test
node scripts/load-test.js

# Or with custom parameters
EVENTS_PER_SECOND=500 DURATION_SECONDS=120 node scripts/load-test.js
```

## Performance Tuning

### Scaling Consumers

More consumers = higher throughput. Each consumer uses connection pooling:

```bash
docker-compose up -d --scale consumer=5
```

### Batch Size Tuning

Larger batches = fewer DB operations but higher latency:

```bash
BATCH_SIZE=500 BATCH_TIMEOUT_MS=3000 npm run start:consumer
```

### Connection Pooling

PostgreSQL pool is configured for 20 connections by default. Adjust in `src/config/index.js` if needed.

### Redis Configuration

For production, consider:
- Redis Cluster for high availability
- Adjusting `maxRetriesPerRequest` based on your SLA

## Monitoring

### Prometheus Metrics

Key metrics exposed:

- `events_processed_total` - Counter by type and status
- `event_processing_duration_seconds` - Processing latency histogram
- `event_queue_size` - Current queue depths
- `event_batch_pending` - Events waiting in batch
- `events_stored_total` - Total events in database

### Example Prometheus Query

```promql
# Events processed per second by type
rate(events_processed_total[5m])

# 95th percentile processing time
histogram_quantile(0.95, rate(event_processing_duration_seconds_bucket[5m]))
```

### Grafana Dashboard

Import the provided dashboard or create your own using the exposed metrics.

## Project Structure

```
event-processing/
├── src/
│   ├── config/         # Configuration management
│   ├── db/             # Database clients (PostgreSQL, Redis)
│   ├── models/         # Data models
│   ├── queue/          # Queue management
│   ├── services/       # Business logic
│   ├── utils/          # Utilities (logging, etc.)
│   ├── producer.js     # HTTP API service
│   ├── consumer.js     # Queue worker service
│   ├── metrics-server.js # Metrics endpoint
│   └── index.js        # Main entry point
├── scripts/
│   ├── init.sql        # Database schema
│   ├── migrate.js      # Migration runner
│   ├── seed.js         # Sample data generator
│   └── load-test.js    # Performance testing
├── tests/
│   └── unit/           # Unit tests
├── docker-compose.yml
├── Dockerfile
└── package.json
```

## Troubleshooting

### Events stuck in queue

Check consumer logs and Redis connection:
```bash
docker-compose logs consumer
redis-cli monitor
```

### High memory usage

Reduce batch size or increase flush frequency:
```bash
BATCH_SIZE=50 BATCH_TIMEOUT_MS=2000
```

### Database connection errors

Check PostgreSQL is running and accessible:
```bash
docker-compose logs postgres
psql -h localhost -U postgres -d events_db -c "SELECT 1"
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests: `npm test`
5. Submit a pull request

## License

MIT License - feel free to use this in your own projects.

---

Built with ☕ and late nights. Questions? Open an issue!
