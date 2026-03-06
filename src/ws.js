/**
 * ws.js — WebSocket real-time broadcast manager
 *
 * Protocol:
 *   Client -> { type: "subscribe",   device_id: "..." | "*" }
 *   Client -> { type: "unsubscribe", device_id: "..." }
 *   Server <- { type: "telemetry",   device_id, data, ts }
 *   Server <- { type: "alert",       device_id, data, ts }
 *
 * Heartbeat: server pings every WS_HEARTBEAT_MS, terminates dead clients.
 */
import { WebSocketServer } from 'ws';
import logger from './logger.js';
import env from './env.js';

class WsManager {
    constructor() {
        this.wss = null;
        this.subs = new Map();          // ws -> Set<device_id>
        this.deviceClients = new Map(); // device_id -> Set<ws>
        this.heartbeatTimer = null;
    }

    init(server) {
        this.wss = new WebSocketServer({ server, path: '/ws' });

        this.wss.on('connection', (ws, req) => {
            const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
            logger.info('WS client connected', { ip });
            ws.isAlive = true;
            this.subs.set(ws, new Set());

            ws.on('pong', () => { ws.isAlive = true; });

            ws.on('message', (raw) => {
                try {
                    const msg = JSON.parse(raw.toString());
                    this._handleMessage(ws, msg);
                } catch {
                    ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
                }
            });

            ws.on('close', () => this._removeClient(ws));
            ws.on('error', () => this._removeClient(ws));

            ws.send(JSON.stringify({ type: 'connected', ts: Date.now() }));
        });

        // Heartbeat — detect and clean dead connections
        this.heartbeatTimer = setInterval(() => {
            this.wss.clients.forEach((ws) => {
                if (!ws.isAlive) {
                    this._removeClient(ws);
                    return ws.terminate();
                }
                ws.isAlive = false;
                ws.ping();
            });
        }, env.WS_HEARTBEAT_MS);

        logger.info('WebSocket server initialized on /ws');
    }

    _handleMessage(ws, msg) {
        const deviceId = msg.device_id || '*';

        switch (msg.type) {
            case 'subscribe':
                this.subs.get(ws)?.add(deviceId);
                if (!this.deviceClients.has(deviceId)) this.deviceClients.set(deviceId, new Set());
                this.deviceClients.get(deviceId).add(ws);
                ws.send(JSON.stringify({ type: 'subscribed', device_id: deviceId }));
                break;

            case 'unsubscribe':
                this.subs.get(ws)?.delete(deviceId);
                this.deviceClients.get(deviceId)?.delete(ws);
                break;

            case 'ping':
                ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
                break;
        }
    }

    _removeClient(ws) {
        const subscriptions = this.subs.get(ws);
        if (subscriptions) {
            for (const id of subscriptions) {
                const clients = this.deviceClients.get(id);
                if (clients) {
                    clients.delete(ws);
                    if (clients.size === 0) this.deviceClients.delete(id);
                }
            }
        }
        this.subs.delete(ws);
    }

    _broadcast(deviceId, payload) {
        const json = JSON.stringify(payload);
        const targets = new Set();

        // Direct subscribers
        this.deviceClients.get(deviceId)?.forEach(ws => targets.add(ws));
        // Wildcard subscribers
        this.deviceClients.get('*')?.forEach(ws => targets.add(ws));

        for (const ws of targets) {
            if (ws.readyState === ws.OPEN) ws.send(json);
        }
    }

    broadcastTelemetry(deviceId, data) {
        this._broadcast(deviceId, { type: 'telemetry', device_id: deviceId, data, ts: Date.now() });
    }

    broadcastAlert(deviceId, data) {
        this._broadcast(deviceId, { type: 'alert', device_id: deviceId, data, ts: Date.now() });
    }

    getStats() {
        return {
            connections: this.wss?.clients?.size || 0,
            subscriptions: this.deviceClients.size,
        };
    }

    shutdown() {
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        if (this.wss) this.wss.close();
        logger.info('WebSocket server closed');
    }
}

export default new WsManager();
