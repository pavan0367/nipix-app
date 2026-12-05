const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { io: ioClient } = require(path.resolve(__dirname, '../../../nipix-frontend/node_modules/socket.io-client'));
const jwt = require('jsonwebtoken');

const SOCKET_URL = process.env.SOCKET_URL || 'https://nipix-app-q6cl.onrender.com';
const JWT_SECRET = process.env.JWT_SECRET || 'NipixSecret2024!!';
const MAX_CONNECT_ATTEMPTS = 4;

async function connectWithFallback(transports, token, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let attempts = 0;

    const socket = ioClient(SOCKET_URL, {
      auth: { token },
      query: { token },
      transports,
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: MAX_CONNECT_ATTEMPTS - 1,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 3000,
      timeout: 10000
    });

    const cleanup = () => {
      clearTimeout(overallTimer);
      socket.removeAllListeners();
    };

    const overallTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      socket.disconnect();
      reject(new Error(`Connection timed out after ${timeoutMs / 1000}s`));
    }, timeoutMs);

    socket.on('connect', () => {
      if (settled) return;
      settled = true;
      console.log('✓ Successfully connected to production Socket.IO server! Socket ID:', socket.id);
      console.log('  Transport being used:', socket.io.engine.transport.name);
      cleanup();
      socket.disconnect();
      resolve(true);
    });

    socket.on('connect_error', (err) => {
      attempts += 1;
      console.warn(`⚠ Connection attempt ${attempts}/${MAX_CONNECT_ATTEMPTS} (${transports.join(' -> ')}) error: ${err.message}`);
      if (attempts >= MAX_CONNECT_ATTEMPTS && !settled) {
        settled = true;
        cleanup();
        socket.disconnect();
        reject(err);
      }
    });
  });
}

async function testProductionConnection() {
  console.log(`Testing live connection to ${SOCKET_URL} ...`);
  const token = jwt.sign({ id: 210001 }, JWT_SECRET);

  try {
    return await connectWithFallback(['websocket', 'polling'], token, 15000);
  } catch (wsFirstErr) {
    console.warn(`↻ Falling back to polling-first transport order after error: ${wsFirstErr.message}`);
    return await connectWithFallback(['polling', 'websocket'], token, 15000);
  }
}

testProductionConnection()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Test finished with error:', err.message);
    process.exit(1);
  });
