import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Canvas from '@/components/Canvas'
import PreviewBanner from '@/components/PreviewBanner'
import { getPreviewState } from '@/lib/preview/server'
import { NOINDEX } from '@/lib/site/indexing'

// Draft preview (PR 6): every page rendered in preview (Draft Mode enabled,
// whether the session is active or has ended) is noindex, whatever
// SITE_INDEXING says, and shows the preview indicator. Ordinary and static
// renders are 'off': the root layout's robots policy applies unchanged.
export async function generateMetadata(): Promise<Metadata> {
  return (await getPreviewState()) === 'off' ? {} : { robots: NOINDEX }
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const preview = await getPreviewState()
  return (
    <Canvas>
      <Navbar />
      {children}
      <Footer />
      {preview !== 'off' && <PreviewBanner state={preview} />}
    </Canvas>
  )
}
