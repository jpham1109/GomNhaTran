import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { visionTool } from '@sanity/vision'
import { schemaTypes } from './schemas'
import { structure } from './sanity/structure'
import { documentActions, newDocumentOptions } from './sanity/singletonGuards'

export default defineConfig({
  basePath: '/studio',
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? 'production',
  plugins: [
    structureTool({ structure }),
    // GROQ query tool for local development only; never on hosted Studios.
    ...(process.env.NODE_ENV === 'development' ? [visionTool()] : []),
  ],
  schema: { types: schemaTypes },
  document: {
    newDocumentOptions,
    actions: documentActions,
    // Comments are a paid Sanity feature we don't use; hide the interface.
    comments: { enabled: false },
  },
})
