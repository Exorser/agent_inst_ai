import express, { Application } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import session from 'express-session';
import { setupErrorHandlers } from "./config/logger";
import dotenv from 'dotenv';
import { connectDB } from "./config/db";
import apiRoutes from "./routes/api";
import { InstagramManagerBot } from './client/IG-bot/telegram-bot';
import { InstagramManager } from "./client/IG-bot/instagram-manager";

dotenv.config();
// ТОЛЬКО для локального развития
if (process.env.NODE_ENV !== 'production') {
    require('dotenv').config();
}

// Set up process-level error handlers
setupErrorHandlers();

// Initialize Express app
const app: Application = express();

// Connect to the database
connectDB();

// Middleware setup
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            ...helmet.contentSecurityPolicy.getDefaultDirectives(),
            "script-src": ["'self'", "'unsafe-inline'"],
        },
    },
}));
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true, limit: "1kb" }));
app.use(cookieParser());
app.use(session({
  secret: process.env.SESSION_SECRET || 'supersecretkey',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 2 * 60 * 60 * 1000, sameSite: 'lax' },
}));

// API Routes
app.use('/api', apiRoutes);

// ПРОВЕРКА ПЕРЕМЕННЫХ ОКРУЖЕНИЯ
console.log('=== ENVIRONMENT VARIABLES ===');
console.log('BOT_TOKEN:', process.env.BOT_TOKEN ? `EXISTS (length: ${process.env.BOT_TOKEN.length})` : 'MISSING');
console.log('MONGODB_URI:', process.env.MONGODB_URI ? 'EXISTS' : 'MISSING');
console.log('=============================');

// ПРОВЕРКА ПЕРЕД СОЗДАНИЕМ БОТА
if (!process.env.BOT_TOKEN) {
    console.error('❌ CRITICAL: BOT_TOKEN is not defined');
    console.error('Available environment variables:', Object.keys(process.env));
    // Не завершаем процесс, пусть сервер запустится без бота
    console.error('Bot will not be initialized');
} else {
    console.log('✅ Initializing bot with token...');
    const instagramManager = new InstagramManager();
    const telegramBot = new InstagramManagerBot(process.env.BOT_TOKEN);
    app.locals.instagramManager = instagramManager;
    console.log('✅ Bot initialized successfully');
}

app.listen(5000, () => {
    console.log(`🚀 Server running on port ${5000}`);
});

export default app;