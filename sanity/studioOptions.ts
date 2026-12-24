/**
 * Studio feature settings (sanity.config.ts).
 *
 * Releases and Scheduled drafts are off: we do not use them, and while either
 * is on Sanity installs the Releases tool, which enables the Draft chip's
 * context menu — a "Discard" entry point that bypasses the singleton guard in
 * sanity/singletonGuards.ts (checked against Sanity 5.12.0).
 */
export const STUDIO_FEATURES = {
  releases: { enabled: false },
  scheduledDrafts: { enabled: false },
} as const
