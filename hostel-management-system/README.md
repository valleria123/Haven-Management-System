# Hostel Management System (HMS)

A beginner-friendly full-stack demo with a React + Vite frontend and Node.js + Express backend.

## Requirements
- Node.js 18+ (includes npm)
- VS Code (recommended)

## Run the backend
Open a terminal in `hostel-management-system/backend`:

```bash
npm install
npm run dev
```

Backend runs at http://localhost:5000

Useful endpoints:
- `GET /api/health`
- `GET /api/rooms`
- `POST /api/rooms/:id/check-in`
- `POST /api/rooms/:id/check-out`
- `GET /api/grievances`
- `POST /api/grievances`
- `PATCH /api/grievances/:id`

## Run the frontend
Open a second terminal in `hostel-management-system/frontend`:

```bash
npm install
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173).

## Important demo limitation
This version uses in-memory mock data. Changes remain while the backend process is running, but reset when you restart it. It is not production-ready: there is no login/authentication and no permanent database yet.
