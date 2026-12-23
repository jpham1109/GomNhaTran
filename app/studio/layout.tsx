import type { Metadata } from 'next'
import { STUDIO_ROBOTS } from '@/lib/site/indexing'

// The Studio is never indexed, before or after launch, whatever SITE_INDEXING
// says (lib/site/indexing.ts). Applies to /studio and every descendant route.
export const metadata: Metadata = { robots: STUDIO_ROBOTS }

// Bare layout — NextStudio provides its own full-page UI.
// Inherits only the root layout (html/body/globals.css); no site chrome.
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
