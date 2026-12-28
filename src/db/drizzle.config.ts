import { defineConfig } from 'drizzle-kit';

// Only used for `npm run db:generate` (diffs schema.ts into ./drizzle). Applying migrations: `npm run db:migrate`.
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
});
