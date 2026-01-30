/**
 * Database Migration Script
 * 
 * Runs the SQL init script to set up the database schema.
 * In a real project you'd probably use something like knex or node-pg-migrate.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const config = {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
    database: process.env.POSTGRES_DB || 'events_db',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
};

async function migrate() {
    console.log('Running database migrations...');
    console.log(`Connecting to ${config.host}:${config.port}/${config.database}`);

    const pool = new Pool(config);

    try {
        // Read the init SQL file
        const sqlPath = path.join(__dirname, 'init.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');

        // Run the migration
        await pool.query(sql);

        console.log('Migration completed successfully!');

        // Show table info
        const result = await pool.query(`
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
      ORDER BY table_name, ordinal_position
    `);

        console.log('\nDatabase schema:');
        let currentTable = '';
        for (const row of result.rows) {
            if (row.table_name !== currentTable) {
                currentTable = row.table_name;
                console.log(`\n  ${currentTable}:`);
            }
            console.log(`    - ${row.column_name}: ${row.data_type}`);
        }

    } catch (error) {
        console.error('Migration failed:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

migrate();
