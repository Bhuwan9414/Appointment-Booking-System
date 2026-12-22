# Backend quick start

Use Node.js 22.13+ on the 22.x line or Node.js 24 LTS. From the project root in PowerShell, run these commands on a fresh checkout.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

On Linux or macOS use `cp .env.example .env`. Then set `JWT_SECRET` in `.env` to a long random value. The comment above it in `.env.example` shows a command that generates one. The app refuses to start with the placeholder.

Open [the health endpoint](http://localhost:3000/health). An HTTP 200 response with `{"status":"ok"}` means Express is running. This check works without PostgreSQL. Press Ctrl+C to stop the server.

## Development checks

- `npm run typecheck` checks the app, tests and Prisma config using strict TypeScript.
- `npm test` runs Jest and Supertest against the Express app. The database must be running. Tests use a separate database, `TEST_DATABASE_URL`, which they create, migrate and empty automatically, so your development data is never touched.
- `npm run build` compiles only the application to `dist/`. Run `npm start` to serve that build.
- `npm run lint` checks the code with ESLint. `npm run lint:fix` fixes what it can.
- `npm run format` formats the code with Prettier. `npm run format:check` only reports differences. Markdown files are excluded.

`npm ci` also runs `prisma generate`, because the generated Prisma client in `src/generated/prisma/` is not committed.

The project uses NodeNext modules. Relative imports in TypeScript use the emitted `.js` extension so Node can resolve them after compilation.

## Local PostgreSQL

With Docker Desktop running, use `docker compose up -d --wait db`. If Docker says `'compose' is not a docker command`, Compose is installed as a separate program: use `docker-compose` (with a hyphen) instead. The example database URL matches the local Compose credentials. Keep those credentials for local development only. Stop the database with `docker compose down`. The named volume retains your data.

Run `npx prisma migrate dev` to create the tables, and again after changing `prisma/schema.prisma` to create a new migration. Then run `npm run db:generate` to update the generated client; Prisma 7 does not do this automatically. `npm run db:validate` checks the schema without touching the database.
