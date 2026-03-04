# Database Setup Guide

This directory contains the PostgreSQL database schema and setup files for the University Esports Management Platform.

## Files

- `schema.sql` - Complete database schema with all tables, indexes, and constraints
- `seed.sql` - Initial seed data (games, sample university, roles, users, teams)
- `README.md` - This file

## Prerequisites

### Option 1: Docker Desktop (Recommended)

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
2. Enable WSL 2 integration in Docker Desktop settings:
   - Open Docker Desktop
   - Go to Settings → Resources → WSL Integration
   - Enable integration with your WSL 2 distro

### Option 2: Native PostgreSQL Installation

Install PostgreSQL directly:

```bash
# Ubuntu/Debian
sudo apt update
sudo apt install postgresql postgresql-contrib

# macOS
brew install postgresql@16
```

## Quick Start with Docker

### 1. Start the Database

From the project root directory:

```bash
# Start PostgreSQL container
docker compose up -d

# View logs
docker compose logs -f postgres

# Check if container is running
docker compose ps
```

### 2. Verify the Database

```bash
# Connect to PostgreSQL
docker compose exec postgres psql -U esports_admin -d esports_manager

# Once connected, run:
\dt                          # List all tables
\d "User"                    # Describe User table
SELECT * FROM Game;          # View games
SELECT * FROM University;    # View universities
\q                           # Quit
```

### 3. Stop the Database

```bash
docker compose down          # Stop container (preserves data)
docker compose down -v       # Stop and remove data volumes
```

## Database Connection

The database is configured with these default credentials (see `.env` file):

- **Host**: `localhost`
- **Port**: `5432`
- **Database**: `esports_manager`
- **Username**: `esports_admin`
- **Password**: `dev_password_123`

**Connection String**:
```
postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager
```

**⚠️ IMPORTANT**: Change the password in production!

## Database Schema Overview

### Core Tables

1. **University** - Universities participating in the platform
2. **User** - User accounts linked to universities
3. **CommitteeRole** - Committee role definitions per university
4. **UserCommitteeRole** - Historical tracking of role assignments
5. **Game** - Supported games
6. **Team** - Teams organised by university and game
7. **TeamUser** - Historical tracking of team memberships

### Key Features

- **Historical Data Preservation**: All role assignments and team memberships maintain complete history
- **University Scoping**: Teams and roles are tied to specific universities
- **Temporal Tracking**: Composite primary keys allow users to hold multiple roles or join teams multiple times
- **Proper Indexing**: All foreign keys and common query patterns are indexed

## Manual Database Setup (Without Docker)

If you prefer to set up PostgreSQL manually:

```bash
# 1. Create database and user
sudo -u postgres psql
CREATE DATABASE esports_manager;
CREATE USER esports_admin WITH PASSWORD 'dev_password_123';
GRANT ALL PRIVILEGES ON DATABASE esports_manager TO esports_admin;
\q

# 2. Run schema and seed files
psql -U esports_admin -d esports_manager -f database/schema.sql
psql -U esports_admin -d esports_manager -f database/seed.sql
```

## Running Migrations

Migration files live in `database/migrations/` and follow the naming convention `###_description.sql` (e.g. `034_add_role_ratings.sql`). They are applied manually in order.

### With Docker (recommended)

```bash
# Run a single migration
docker exec -i esports-postgres psql -U esports_admin -d esports_manager < database/migrations/034_add_role_ratings.sql

# Run all migrations in order (from project root)
for f in database/migrations/[0-9]*.sql; do
  echo "Running $f..."
  docker exec -i esports-postgres psql -U esports_admin -d esports_manager < "$f"
done
```

### Without Docker

```bash
# Run a single migration
psql -U esports_admin -d esports_manager -f database/migrations/034_add_role_ratings.sql

# Run all migrations in order
for f in database/migrations/[0-9]*.sql; do
  echo "Running $f..."
  psql -U esports_admin -d esports_manager -f "$f"
done
```

> **Note**: Migrations are idempotent where possible (`IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`), but re-running data transforms (e.g. `UPDATE ... SET rating = rating * 10`) can cause issues. Check the migration SQL before re-running.

## Resetting the Database

To completely reset the database:

```bash
# With Docker
docker compose down -v
docker compose up -d

# Manual
psql -U esports_admin -d esports_manager -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
psql -U esports_admin -d esports_manager -f database/schema.sql
psql -U esports_admin -d esports_manager -f database/seed.sql
```

## Optional: pgAdmin

Uncomment the `pgadmin` service in `docker-compose.yml` to enable a web-based database management interface:

```bash
docker compose up -d pgadmin
```

Access at: http://localhost:5050
- Email: `admin@esports.local`
- Password: `admin`

## Troubleshooting

### Docker command not found

Enable WSL integration in Docker Desktop:
1. Open Docker Desktop
2. Settings → Resources → WSL Integration
3. Enable integration for your distro

### Port 5432 already in use

Another PostgreSQL instance is running. Either:
- Stop the other instance
- Change `POSTGRES_PORT` in `.env` to a different port (e.g., `5433`)

### Permission denied errors

```bash
# Fix file permissions
chmod +x database/*.sql
```

### Connection refused

```bash
# Check if container is running
docker compose ps

# Check container logs
docker compose logs postgres

# Verify health status
docker compose ps | grep healthy
```

## Environment Variables

All configuration is in the `.env` file at the project root:

```env
# Database
POSTGRES_DB=esports_manager
POSTGRES_USER=esports_admin
POSTGRES_PASSWORD=dev_password_123
POSTGRES_PORT=5432

# Connection string for application
DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager
```

**Note**: The `.env` file is excluded from git. Never commit credentials!

## Next Steps

After setting up the database, you'll need to:

1. Install a PostgreSQL client library in your Node.js application (e.g., `pg`, `node-postgres`)
2. Create database connection utilities in your server code
3. Implement API endpoints that interact with the database
4. Add data validation and error handling

See the main project README for backend implementation details.
