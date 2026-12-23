// Sanity CLI configuration (backups, dataset inspection and migration scripts).
// Reads the same environment variables as the app; @next/env loads .env.local
// the way Next.js does, so the CLI and the site always target the same dataset.
import { loadEnvConfig } from '@next/env'
import { defineCliConfig } from 'sanity/cli'

loadEnvConfig(process.cwd())

export default defineCliConfig({
  api: {
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? 'production',
  },
})
