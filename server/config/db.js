// server/config/db.js
import mongoose from 'mongoose';

/**
 * Connect to MongoDB via Mongoose.
 * Does NOT call process.exit() on failure — the Express server stays alive
 * so the frontend and proxy routes still work if MongoDB is temporarily offline.
 */
export async function connectDB() {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000, // fail fast during boot if Mongo is down
    });
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    console.error(`[DB] Connection failed: ${err.message}`);
    console.warn('[DB] Server will continue without database — API routes will return 503.');
  }
}

