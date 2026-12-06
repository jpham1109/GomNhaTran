'use client'

import { usePathname } from 'next/navigation'
import type { SanityLink } from '@/lib/sanity/types'
import { resolveLink } from '@/lib/links/resolveLink'
import SmartLink from '@/components/SmartLink'

type NavLinkProps = {
  link: SanityLink
  children: React.ReactNode
  className?: string
  onClick?: () => void
}

// Route-aware wrapper around SmartLink for site navigation.
// An exact route match is the current page: aria-current="page".
// A descendant route (e.g. /collections/x under /collections) keeps the
// section's visual active state but is not announced as the current page.
// Both states set data-active, which components style (e.g. an underline).
export default function NavLink({ link, children, className, onClick }: NavLinkProps) {
  const pathname = usePathname()
  const { href, isExternal } = resolveLink(link)
  const isRoute = !isExternal && href !== '#'
  const exact = isRoute && pathname === href
  const section = isRoute && !exact && href !== '/' && pathname.startsWith(`${href}/`)

  return (
    <SmartLink
      link={link}
      className={className}
      onClick={onClick}
      aria-current={exact ? 'page' : undefined}
      data-active={exact ? 'page' : section ? 'section' : undefined}
    >
      {children}
    </SmartLink>
  )
}
