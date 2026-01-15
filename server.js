import express from 'express';
import cors from 'cors';
import { spawn } from 'child_process';

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());

const NAVER_CLIENT_ID = process.env.NAVER_CLIENT_ID;
const NAVER_CLIENT_SECRET = process.env.NAVER_CLIENT_SECRET;

console.log('🔧 Environment Check:');
console.log('- NAVER_CLIENT_ID:', NAVER_CLIENT_ID ? '✅ Set' : '❌ Missing');
console.log('- NAVER_CLIENT_SECRET:', NAVER_CLIENT_SECRET ? '✅ Set' : '❌ Missing');

if (!NAVER_CLIENT_ID || !NAVER_CLIENT_SECRET) {
  console.error('❌ Required environment variables are missing!');
  process.exit(1);
}

const sessions = new Map();

app.get('/', (req, res) => {
  res.json({ 
    status: 'ok',
    service: 'Naver Search MCP HTTP Server',
    version: '1.0.0',
    sessions: sessions.size,
    timestamp: new Date().toISOString(),
    endpoints: {
      sse: '/sse',
      message: '/message',
      health: '/health'
    }
  });
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    uptime: Math.floor(process.uptime()),
    sessions: sessions.size
  });
});

app.get('/sse', (req, res) => {
  const sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  console.log(`📡 New SSE connection: ${sessionId}`);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'X-Accel-Buffering': 'no'
  });

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 30000);

  const mcpProcess = spawn('npx', ['-y', '@isnow890/naver-search-mcp'], {
    env: {
      ...process.env,
      NAVER_CLIENT_ID,
      NAVER_CLIENT_SECRET
    },
    stdio: ['pipe', 'pipe', 'pipe']
  });

  sessions.set(sessionId, { res, mcpProcess, heartbeat });

  res.write(`event: endpoint\n`);
  res.write(`data: ${JSON.stringify({ 
    sessionId,
    url: `/message?sessionId=${sessionId}`
  })}\n\n`);

  let buffer = '';

  mcpProcess.stdout.on('data', (data) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    lines.forEach(line => {
      if (!line.trim()) return;
      
      try {
        const message = JSON.parse(line);
        res.write(`event: message\n`);
        res.write(`data: ${JSON.stringify(message)}\n\n`);
        console.log(`📤 [${sessionId}] Message sent`);
      } catch (e) {
        console.error(`⚠️  [${sessionId}] Parse error:`, e.message);
      }
    });
  });

  mcpProcess.stderr.on('data', (data) => {
    console.error(`🔴 [${sessionId}] stderr:`, data.toString());
  });

  mcpProcess.on('close', (code) => {
    console.log(`🔚 [${sessionId}] Process closed: ${code}`);
    clearInterval(heartbeat);
    sessions.delete(sessionId);
    res.end();
  });

  req.on('close', () => {
    console.log(`❌ [${sessionId}] Client disconnected`);
    clearInterval(heartbeat);
    mcpProcess.kill();
    sessions.delete(sessionId);
  });
});

app.post('/message', (req, res) => {
  const { sessionId } = req.query;
  const session = sessions.get(sessionId);

  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  console.log(`💬 [${sessionId}] Message received`);

  try {
    session.mcpProcess.stdin.write(JSON.stringify(req.body) + '\n');
    res.json({ status: 'accepted' });
  } catch (error) {
    console.error(`💥 [${sessionId}] Send error:`, error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log('🚀 =======================================');
  console.log('🚀 Naver MCP HTTP Server Started');
  console.log('🚀 =======================================');
  console.log(`📍 Port: ${PORT}`);
  console.log(`🌐 SSE: /sse`);
  console.log(`💬 Message: /message`);
  console.log(`❤️  Health: /health`);
  console.log('🚀 =======================================');
});

const shutdown = (signal) => {
  console.log(`\n⚠️  ${signal} received, shutting down...`);
  
  server.close(() => {
    sessions.forEach((session) => {
      clearInterval(session.heartbeat);
      session.mcpProcess.kill();
    });
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));