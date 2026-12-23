import type { MetadataRoute } from 'next'
import { robotsTxt } from '@/lib/site/indexing'

// Fail-closed indexing policy: lib/site/indexing.ts (SITE_INDEXING).
export default function robots(): MetadataRoute.Robots {
  return robotsTxt()
}
