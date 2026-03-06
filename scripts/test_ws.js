/**
 * WebSocket connectivity test
 * Usage: node scripts/test_ws.js [ws://host:port/ws]
 */
import WebSocket from 'ws';

const HOST = process.argv[2] || 'ws://localhost:3000/ws';
console.error(`Connecting to ${HOST}...`);
const ws = new WebSocket(HOST);

ws.on('open', () => {
    console.error('Connected — subscribing to all devices');
    ws.send(JSON.stringify({ type: 'subscribe', device_id: '*' }));
});

ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    const ts = new Date().toISOString().substring(11, 23);
    console.error(`[${ts}] ${msg.type}:`, JSON.stringify(msg.data || msg, null, 2));
});

ws.on('close', () => { console.error('Disconnected'); process.exit(0); });
ws.on('error', (err) => { console.error('Error:', err.message); process.exit(1); });
process.on('SIGINT', () => ws.close());
