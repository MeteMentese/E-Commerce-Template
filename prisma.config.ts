import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need a direct (session) connection. The app itself uses
// DATABASE_URL, which may point at Supabase's transaction pooler.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
