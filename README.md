# Async Document Processing Workflow System

This is a full-stack application built to handle asynchronous document processing. It features a Next.js frontend, a FastAPI backend, PostgreSQL for metadata, and Redis + Celery for background processing and pub/sub progress events.

## Architecture Overview
- **Frontend**: Next.js 14 App Router, React, TailwindCSS. Uses WebSocket to receive live updates.
- **Backend**: Python, FastAPI. Exposes REST API and WebSocket for live progress events.
- **Database**: PostgreSQL for persisting Document jobs and extracted data.
- **Worker**: Celery processing queue.
- **Message Broker & Event Bus**: Redis (used for both Celery broker/backend and Pub/Sub).

## Setup & Run Steps
### Prerequisites
- Docker & Docker Compose installed.

### Instructions
1. Clone the repository and cd into the folder.
2. Run `docker-compose up --build`.
3. The frontend will be available at `http://localhost:3000`.
4. The backend API documentation will be at `http://localhost:8000/docs`.

### Assumptions
- A mock extraction process is acceptable for the assignment as long as the async flow is implemented correctly.
- Local deployment with Docker Compose is sufficient.
- File storage is currently simulated. The files are parsed from memory/upload but not persisted to cloud storage.

### Tradeoffs
- Using a single Redis instance for both Celery broker/backend and custom Pub/Sub. In production, these might be separated.
- SSE vs WebSocket: Chose WebSockets to allow bidirectional communication in the future if needed, and it pairs well with FastAPI's native WebSocket support.
- Simulated Processing: The Celery worker implements `time.sleep()` to simulate long-running tasks.

### Limitations
- Uploaded files are not permanently stored to S3 or a local volume. Only metadata is stored.
- Authentication is not implemented.
- Error handling on websocket disconnects could be more robust.

### AI Tools
**Note**: AI tools (Gemini) were used during the development of this project for scaffolding the boilerplate code and generating the foundational structure.
