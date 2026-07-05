#!/usr/bin/env bash
# Start backend and frontend dev servers.
# Run this from the project root.

# Set AGNES_KEY_SECRET in your environment or backend/.env file.
# It must be at least 32 bytes for AES-256-GCM encryption.
export PORT=3001
export NODE_ENV=development
export DATABASE_URL="./data/agnes.db"

echo "Starting backend on port $PORT..."
cd backend && npm run dev &
BACKEND_PID=$!

echo "Starting frontend on port 5175..."
cd ../frontend && npm run dev &
FRONTEND_PID=$!

echo ""
echo "Backend: http://localhost:$PORT"
echo "Frontend: http://localhost:5175"
echo ""
echo "Press Ctrl+C to stop both servers."

wait $BACKEND_PID
wait $FRONTEND_PID
