#!/bin/bash

echo "🚀 Starting Sneaky's Esport SOC Manager..."

# Start the database
echo "📦 Starting PostgreSQL database..."
docker compose up -d

# Wait for the database to be healthy
echo "⏳ Waiting for database to be ready..."
until docker compose exec postgres pg_isready -U esports_admin -d esports_manager > /dev/null 2>&1; do
  echo "   Still waiting for database..."
  sleep 2
done

echo "✅ Database is ready!"

# Start the server
echo "🖥️  Starting development server..."
npm run dev:server

# Note: To also start the client, open another terminal and run: npm run dev:client

