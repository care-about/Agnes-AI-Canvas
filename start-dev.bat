@echo off
REM Start backend and frontend dev servers.
REM Run this from the project root.

REM Set AGNES_KEY_SECRET in your environment or backend/.env file.
REM It must be at least 32 bytes for AES-256-GCM encryption.
set PORT=3001
set NODE_ENV=development
set DATABASE_URL=./data/agnes.db

echo Starting backend on port %PORT%...
start cmd /k "cd backend && npm run dev"

echo Starting frontend on port 5175...
start cmd /k "cd frontend && npm run dev"

echo.
echo Backend: http://localhost:%PORT%
echo Frontend: http://localhost:5175
echo.
pause
