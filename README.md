# Sneaky's Esport SoC Manager

A full-stack application for managing esports trials, player assignments, and match organization.

## Project Structure

```
sneakys-esport-soc-manager/
├── client/               # React frontend
│   ├── src/
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/               # Express.js backend
│   ├── index.js
│   └── package.json
└── package.json         # Root package.json with scripts
```

## Getting Started

### Installation

Install dependencies for both client and server:

```bash
npm run install:all
```

Or install individually:
```bash
cd client && npm install
cd ../server && npm install
```

### Development

#### Run the full application (production-like):
```bash
npm run dev
```
This builds the client and serves it through Express on `http://localhost:3000`

The trials page is available at: **http://localhost:3000/trials**

#### Development with hot-reload:

For client development with Vite hot-reload:
```bash
npm run dev:client
```
This runs Vite dev server on `http://localhost:5173`

For server development:
```bash
npm run dev:server
```

### Production Build

Build the client and start the server:
```bash
npm start
```

Or build the client separately:
```bash
npm run build
```

## API Endpoints

- `GET /api/health` - Health check endpoint
- `GET /trials` - Serves the trials page (React app)
- `GET /*` - All other routes serve the React app (SPA routing)

## Features

- Player management and assignment
- Match creation and organization
- Lobby management
- Role-based team composition
- Drag-and-drop player assignments
- Context menu for quick actions
- Player notes and ratings

## Tech Stack

### Frontend
- React 18
- Vite
- TailwindCSS
- DND Kit (drag and drop)

### Backend
- Express.js
- Node.js (ES modules)
- CORS enabled

## Development Notes

- The server uses `node --watch` for auto-restart on file changes
- Client builds to `client/dist/` which is served by Express
- All routes serve the React app for SPA routing support
