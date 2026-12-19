# Backend quick start

Use Node.js 22.13+ on the 22.x line or Node.js 24 LTS. From the project root in PowerShell, run these commands on a fresh checkout.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open [the health endpoint](http://localhost:3000/health). An HTTP 200 response with `{"status":"ok"}` means Express is running. This check works without PostgreSQL. Press Ctrl+C to stop the server.

## Development checks

- `npm run typecheck` checks the app, tests and Prisma config using strict TypeScript.
- `npm test` runs Jest and Supertest against the Express app.
- `npm run build` compiles only the application to `dist/`. Run `npm start` to serve that build.
- `npm run lint` checks the code with ESLint. `npm run lint:fix` fixes what it can.
- `npm run format` formats the code with Prettier. `npm run format:check` only reports differences. Markdown files are excluded.

`npm ci` also runs `prisma generate`, because the generated Prisma client in `src/generated/prisma/` is not committed.

The project uses NodeNext modules. Relative imports in TypeScript use the emitted `.js` extension so Node can resolve them after compilation.

## Local PostgreSQL

With Docker Desktop running, use `docker compose up -d --wait db`. The example database URL matches the local Compose credentials. Keep those credentials for local development only. Stop the database with `docker compose down`. The named volume retains your data.

Run `npm run db:validate` to check the Prisma schema and `npm run db:generate` to regenerate the client after schema changes. Neither command creates tables. The first migration will follow the data model design.
