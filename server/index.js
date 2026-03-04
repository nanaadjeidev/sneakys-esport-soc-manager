import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { setupTrialSockets } from './sockets/trialSocket.js';

const { app, pool, sessionMiddleware, allowedOrigins, discordTrialBot } = await createApp();

const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});
io.engine.use(sessionMiddleware);
setupTrialSockets(io, pool, discordTrialBot);

const PORT = app.locals.port || process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
