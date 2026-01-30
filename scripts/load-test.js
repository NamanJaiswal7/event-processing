/**
 * Load Test Script
 * 
 * Simulates high-volume event ingestion to test the pipeline.
 * Run this against a running producer service.
 */

const http = require('http');

const TARGET_HOST = process.env.TARGET_HOST || 'localhost';
const TARGET_PORT = process.env.TARGET_PORT || 3000;
const EVENTS_PER_SECOND = parseInt(process.env.EVENTS_PER_SECOND, 10) || 100;
const DURATION_SECONDS = parseInt(process.env.DURATION_SECONDS, 10) || 60;

const eventTypes = [
    'page_view',
    'click',
    'form_submit',
    'purchase',
    'signup',
    'login',
    'search',
    'add_to_cart',
];

function randomChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateEvent() {
    return {
        type: randomChoice(eventTypes),
        userId: `user-${Math.floor(Math.random() * 10000)}`,
        data: {
            page: `/page-${Math.floor(Math.random() * 100)}`,
            value: Math.random() * 1000,
        },
        metadata: {
            sessionId: `session-${Math.floor(Math.random() * 1000)}`,
        },
    };
}

function sendEvent(event) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(event);

        const options = {
            hostname: TARGET_HOST,
            port: TARGET_PORT,
            path: '/events',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length,
            },
        };

        const req = http.request(options, (res) => {
            resolve(res.statusCode);
        });

        req.on('error', (err) => {
            reject(err);
        });

        req.write(data);
        req.end();
    });
}

async function sendBatch(events) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({ events });

        const options = {
            hostname: TARGET_HOST,
            port: TARGET_PORT,
            path: '/events/batch',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
            },
        };

        const req = http.request(options, (res) => {
            resolve(res.statusCode);
        });

        req.on('error', (err) => {
            reject(err);
        });

        req.write(data);
        req.end();
    });
}

async function runLoadTest() {
    console.log('========================================');
    console.log('Event Processing Pipeline - Load Test');
    console.log('========================================');
    console.log(`Target: ${TARGET_HOST}:${TARGET_PORT}`);
    console.log(`Rate: ${EVENTS_PER_SECOND} events/second`);
    console.log(`Duration: ${DURATION_SECONDS} seconds`);
    console.log(`Total events: ${EVENTS_PER_SECOND * DURATION_SECONDS}`);
    console.log('----------------------------------------\n');

    let totalSent = 0;
    let totalErrors = 0;
    const startTime = Date.now();
    const batchSize = 50; // Send in batches for efficiency

    // Use batch endpoint for better performance
    const interval = setInterval(async () => {
        const elapsed = (Date.now() - startTime) / 1000;

        if (elapsed >= DURATION_SECONDS) {
            clearInterval(interval);
            printSummary();
            return;
        }

        // Generate batch
        const events = [];
        for (let i = 0; i < EVENTS_PER_SECOND; i++) {
            events.push(generateEvent());
        }

        // Send in smaller batches
        for (let i = 0; i < events.length; i += batchSize) {
            const batch = events.slice(i, i + batchSize);
            try {
                await sendBatch(batch);
                totalSent += batch.length;
            } catch (err) {
                totalErrors += batch.length;
            }
        }

        // Progress
        process.stdout.write(`\rSent: ${totalSent} | Errors: ${totalErrors} | Elapsed: ${elapsed.toFixed(1)}s`);
    }, 1000);

    function printSummary() {
        const duration = (Date.now() - startTime) / 1000;
        console.log('\n\n========================================');
        console.log('Load Test Complete');
        console.log('========================================');
        console.log(`Duration: ${duration.toFixed(2)} seconds`);
        console.log(`Total sent: ${totalSent}`);
        console.log(`Total errors: ${totalErrors}`);
        console.log(`Actual rate: ${(totalSent / duration).toFixed(2)} events/second`);
        console.log(`Success rate: ${((totalSent / (totalSent + totalErrors)) * 100).toFixed(2)}%`);
        console.log('========================================\n');
        process.exit(0);
    }
}

// Check if producer is reachable
http.get(`http://${TARGET_HOST}:${TARGET_PORT}/health`, (res) => {
    if (res.statusCode === 200) {
        console.log('Producer is healthy, starting load test...\n');
        runLoadTest();
    } else {
        console.error(`Producer returned status ${res.statusCode}`);
        process.exit(1);
    }
}).on('error', (err) => {
    console.error(`Cannot reach producer at ${TARGET_HOST}:${TARGET_PORT}`);
    console.error('Make sure the producer service is running.');
    console.error(err.message);
    process.exit(1);
});
