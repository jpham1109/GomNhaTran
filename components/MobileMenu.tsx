'use client'

import { useState, useEffect, useRef } from 'react'
import type { SanityNavItem } from '@/lib/sanity/types'
import NavLink from '@/components/NavLink'

type MobileMenuProps = {
  // CMS navigation, or the Navbar's fallback when none is published.
  items: SanityNavItem[]
}

// Same underline treatment as the desktop nav (::after, see Navbar.tsx).
const mobileLink =
  "relative inline-block py-1 font-serif text-h3 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:scale-x-0 after:bg-current after:content-[''] data-active:after:scale-x-100"

export default function MobileMenu({ items }: MobileMenuProps) {
  const [open, setOpen] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const isFirstRender = useRef(true)

  // Close on outside click (pointerdown covers touch) and Escape key.
  // Listeners are only attached while the menu is open.
  useEffect(() => {
    if (!open) return

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }

    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open])

  // Focus management: open → first link; close → toggle button.
  // Guarded on first render so the button doesn't steal focus on mount.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    if (open) {
      const firstLink = navRef.current?.querySelector<HTMLElement>('a[href]')
      firstLink?.focus()
    } else {
      buttonRef.current?.focus()
    }
  }, [open])

  return (
    <div ref={containerRef} className="md:hidden">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? 'Close menu' : 'Open menu'}
        className="-mr-2 flex h-12 items-center gap-2 px-2 text-nav font-medium sm:gap-3"
      >
        <span aria-hidden="true">{open ? 'Close' : 'Menu'}</span>
        <span aria-hidden="true" className="flex w-6 flex-col gap-1.5">
          <span className="h-px w-full bg-current" />
          <span className="h-px w-4 self-end bg-current" />
        </span>
      </button>

      {/* Positioned against the sticky <header>, so it spans the full width below it. */}
      {open && (
        <nav
          ref={navRef}
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="absolute inset-x-0 top-full border-b border-border-subtle bg-panel text-text-primary"
        >
          <ul className="container-page m-0 flex list-none flex-col py-2">
            {items.map((item) => (
              <li key={item._key} className="border-b border-border-subtle py-3 last:border-b-0">
                <NavLink link={item.link} className={mobileLink} onClick={() => setOpen(false)}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
