-- Initialize the events database schema
-- Run this when setting up a new database

-- Create events table
CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    data JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ NOT NULL,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_events_user_id ON events(user_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_user_timestamp ON events(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_events_type_timestamp ON events(type, timestamp DESC);

-- For JSONB queries on event data
CREATE INDEX IF NOT EXISTS idx_events_data ON events USING gin(data);

-- Partitioning support (optional - for really high volume)
-- Uncomment to enable time-based partitioning

-- CREATE TABLE events_partitioned (
--     id UUID NOT NULL,
--     type VARCHAR(50) NOT NULL,
--     user_id VARCHAR(255) NOT NULL,
--     data JSONB DEFAULT '{}',
--     metadata JSONB DEFAULT '{}',
--     timestamp TIMESTAMPTZ NOT NULL,
--     processed_at TIMESTAMPTZ,
--     created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
--     PRIMARY KEY (id, timestamp)
-- ) PARTITION BY RANGE (timestamp);

-- Create a function to auto-create partitions
-- CREATE OR REPLACE FUNCTION create_partition_if_needed()
-- RETURNS TRIGGER AS $$
-- ...
-- $$ LANGUAGE plpgsql;

-- Summary table for analytics (optional)
CREATE TABLE IF NOT EXISTS event_summaries (
    id SERIAL PRIMARY KEY,
    date DATE NOT NULL,
    type VARCHAR(50) NOT NULL,
    count BIGINT DEFAULT 0,
    unique_users BIGINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(date, type)
);

-- Index for summary queries
CREATE INDEX IF NOT EXISTS idx_summaries_date ON event_summaries(date);

COMMENT ON TABLE events IS 'Stores all user activity events';
COMMENT ON TABLE event_summaries IS 'Daily aggregated event counts for quick analytics';
