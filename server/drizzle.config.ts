import { config } from 'dotenv'
import { defineConfig } from 'drizzle-kit'

const env = process.env.APP_ENV || 'development'
config({ path: env === 'production' ? '.env.production' : '.env' })

export default defineConfig({
  schema: './src/database/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
})
