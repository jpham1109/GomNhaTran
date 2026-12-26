/**
 * The approved v0 button styles for links styled as buttons (v0 `ButtonLink`).
 * Used by the Homepage hero and stores CTAs. The outlined variant still lives
 * inline in HomeFallbackSection and CollectionsGallerySection.
 *
 * Primary: ivory on bamboo-main (5.8:1), canvas on hover (7.2:1). The text
 * colour is marked important because the global, unlayered `a { color: inherit }`
 * in app/globals.css otherwise overrides Tailwind utilities on links.
 */
export const buttonPrimary =
  'inline-flex min-h-12 items-center justify-center gap-3 rounded-xs bg-bamboo-main px-6 text-nav font-medium text-panel! transition-colors duration-300 ease-calm hover:bg-canvas'
