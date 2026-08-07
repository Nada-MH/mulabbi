const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { initDb, getDb, closeDb, startAutoSave } = require('./db/database');
const { JWT_SECRET } = require('./middleware/auth');
const { updateLocation } = require('./services/locationService');

// Import routes
const authRoutes = require('./routes/auth');
const incidentRoutes = require('./routes/incidents');
const volunteerRoutes = require('./routes/volunteers');
const taskRoutes = require('./routes/tasks');
const messageRoutes = require('./routes/messages');
const locationRoutes = require('./routes/locations');
const healthRiskRoutes = require('./routes/healthRisk');
const crowdRoutes = require('./routes/crowd');
const missingPersonsRoutes = require('./routes/missingPersons');
const iotSimulatorRoutes = require('./routes/iotSimulator');
const plannerRoutes = require('./routes/planner');
const facilitiesRoutes = require('./routes/facilities');
const ritualsRoutes = require('./routes/rituals');
const aiRoutes = require('./routes/ai');
const internalOpsRoutes = require('./routes/internalOps');
const { router: teamChatRoutes, DEFAULT_CHANNEL_ID, TEAM_ROOM_PREFIX } = require('./routes/teamChat');

const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = new Server(server, {
    cors: {
        origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
        methods: ['GET', 'POST', 'PATCH', 'DELETE'],
        credentials: true
    }
});

// Middleware
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
}));
app.use(express.json());

// Inject socket.io into every request for route-level access
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Request logging
app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
    next();
});

// Database is initialized async in startServer() below

// Pass io to routes that need it
incidentRoutes.setIo(io);
taskRoutes.setIo(io);
locationRoutes.setIo(io);
missingPersonsRoutes.setIo(io);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/volunteers', volunteerRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/health', healthRiskRoutes);
app.use('/api/health', iotSimulatorRoutes);
app.use('/api/crowd', crowdRoutes);
app.use('/api/missing-persons', missingPersonsRoutes);
app.use('/api/planner', plannerRoutes);
app.use('/api/facilities', facilitiesRoutes);
app.use('/api/rituals', ritualsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/internal', internalOpsRoutes);
app.use('/api/team-chat', teamChatRoutes);

// Notifications endpoint
const { getUnreadNotifications, markAsRead } = require('./services/notificationService');
const { authenticate } = require('./middleware/auth');

app.get('/api/notifications', authenticate, (req, res) => {
    const notifications = getUnreadNotifications(req.user.userId);
    res.json({ notifications });
});

app.patch('/api/notifications/:id/read', authenticate, (req, res) => {
    markAsRead(req.params.id, req.user.userId);
    res.json({ message: 'Notification marked as read' });
});

// Zones endpoint
app.get('/api/zones', (req, res) => {
    const db = getDb();
    const zones = db.prepare('SELECT * FROM Zones').all();
    res.json({ zones });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'Mulabbi Platform v3 API',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});
// ============================================
// Socket.IO Connection Handler
// ============================================
io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        socket.user = decoded;
        next();
    } catch (err) {
        next(new Error('Invalid token'));
    }
});

io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`🔌 Socket connected: ${user.full_name} (${user.role}) [${socket.id}]`);

    // Join personal room for targeted messages
    socket.join(`user:${user.userId}`);

    // Join role-based room
    socket.join(`role:${user.role}`);

    if (user.role === 'VOLUNTEER') {
        const roomId = `${TEAM_ROOM_PREFIX}${DEFAULT_CHANNEL_ID}`;
        socket.join(roomId);
        io.to(roomId).emit('team-chat:presence', {
            channelId: DEFAULT_CHANNEL_ID,
            onlineCount: io.sockets.adapter.rooms.get(roomId)?.size || 0,
        });
    }

    // Location updates via WebSocket
    socket.on('location:update', (data) => {
        const { latitude, longitude, accuracy, heading, speed } = data;
        if (latitude != null && longitude != null) {
            updateLocation(user.userId, latitude, longitude, accuracy, heading, speed);

            // Broadcast to relevant parties (handled in location service)
            socket.broadcast.to(`user:${user.userId}`).emit('location:updated', {
                userId: user.userId,
                latitude,
                longitude,
                timestamp: new Date().toISOString()
            });
        }
    });

    // Direct messaging via WebSocket
    socket.on('message:send', (data) => {
        const { incident_id, receiver_id, message, message_type } = data;
        if (incident_id && receiver_id && message) {
            const db = getDb();
            const { v4: uuidv4 } = require('uuid');
            const msgId = uuidv4();

            db.prepare(`
        INSERT INTO Support_Messages (id, incident_id, sender_id, receiver_id, message, message_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      `).run(msgId, incident_id, user.userId, receiver_id, message, message_type || 'TEXT');

            io.to(`user:${receiver_id}`).emit('message:new', {
                id: msgId,
                incident_id,
                sender_id: user.userId,
                sender_name: user.full_name,
                receiver_id,
                message,
                message_type: message_type || 'TEXT',
                created_at: new Date().toISOString()
            });
        }
    });

    socket.on('disconnect', () => {
        if (user.role === 'VOLUNTEER') {
            const roomId = `${TEAM_ROOM_PREFIX}${DEFAULT_CHANNEL_ID}`;
            setTimeout(() => {
                io.to(roomId).emit('team-chat:presence', {
                    channelId: DEFAULT_CHANNEL_ID,
                    onlineCount: io.sockets.adapter.rooms.get(roomId)?.size || 0,
                });
            }, 0);
        }
        console.log(`🔌 Socket disconnected: ${user.full_name} [${socket.id}]`);
    });
});

// ============================================
// Start Server
// ============================================
const PORT = process.env.PORT || 3001;

async function startServer() {
    try {
        await initDb();
        startAutoSave();

        server.listen(PORT, () => {
            console.log(`
╔═══════════════════════════════════════════════╗
║     🕌 Mulabbi Platform v3 — API Server       ║
║                                               ║
║  REST API:    http://localhost:${PORT}/api       ║
║  WebSocket:   ws://localhost:${PORT}             ║
║  Health:      http://localhost:${PORT}/api/health ║
╚═══════════════════════════════════════════════╝
            `);
        });
    } catch (err) {
        console.error('❌ Failed to start server:', err);
        process.exit(1);
    }
}

startServer();

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down...');
    closeDb();
    server.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    closeDb();
    server.close();
    process.exit(0);
});
