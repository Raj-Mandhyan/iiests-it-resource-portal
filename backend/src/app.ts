import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/error.middleware';
import healthRouter from './routes/health.routes';
import subjectRouter from './routes/subject.routes';
import resourceRouter from './routes/resource.routes';
import authRouter from './routes/auth.routes';
import adminRouter from './routes/admin.routes';
import profileRouter from './routes/profile.routes';

// Load environment variables
dotenv.config();

const app = express();

// Trust reverse proxy (needed for Render hosting to support correct client IP detection in rate limiting)
app.set('trust proxy', 1);

// Apply basic security hardening headers
app.use(helmet());

// Configure CORS (normalize by removing any trailing slash)
const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
const frontendUrl = rawFrontendUrl.endsWith('/') ? rawFrontendUrl.slice(0, -1) : rawFrontendUrl;
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like server-to-server or postman/curl)
      if (!origin) return callback(null, true);

      // During development, allow localhost easily. In production, check configured frontend URL.
      const isAllowed =
        origin === frontendUrl ||
        origin.startsWith('http://localhost:') ||
        process.env.NODE_ENV !== 'production';

      if (isAllowed) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);

// Body Parser Middleware
app.use(express.json());

// Cookie Parser Middleware
app.use(cookieParser());

// Mount routers
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
    app.use('/api/admins', adminRouter);
app.use('/api/admin', adminRouter);
app.use('/api/profile', profileRouter);
app.use('/api/subjects', subjectRouter);
app.use('/api/resources', resourceRouter);

// Global Error Handler
app.use(errorHandler);

export default app;
