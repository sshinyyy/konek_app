import "dotenv/config";
import { defineConfig, env } from "prisma/config";
export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
        seed: "node prisma/seed.cjs",
    },
    engine: "classic",
    datasource: {
        url: env("DIRECT_URL"),
    },
});
