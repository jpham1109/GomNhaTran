import type { SanityContactPage } from '@/lib/sanity/types'
import type { BusinessContact } from '@/lib/contact/businessContact'
import type { ContactLocations } from '@/lib/contact/locations'
import { getSafeHref } from '@/lib/links/getSafeHref'
import ContactForm from '@/components/forms/ContactForm'
import EditorialPanel from '@/components/EditorialPanel'
import StoreLocations from '@/components/sections/StoreLocations'

type ContactSectionProps = {
  page: SanityContactPage
  /** Public contact details from the active source (lib/contact/contentSources.ts). */
  contact: BusinessContact
  /** Locations from the active source; never mixed. */
  locations: ContactLocations
  /** Today's date in Vietnam ("YYYY-MM-DD"), for dated store notices. */
  today: string
}

const safe = (href: string | null) => {
  const value = getSafeHref(href)
  return value === '#' ? null : value
}

export default function ContactSection({ page, contact, locations, today }: ContactSectionProps) {
  const facebook = safe(contact.facebook)
  const instagram = safe(contact.instagram)
  const zalo = safe(contact.zalo)
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 md:px-8">
      <EditorialPanel>
      <header className="mb-16 max-w-xl">
        <h1 className="text-4xl font-semibold text-text-primary">{page.headline}</h1>
        {page.subheadline && (
          <p className="mt-4 text-lg text-text-secondary">{page.subheadline}</p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-2">
        {/* Contact details */}
        {/* TODO: Replace div groups with semantic <ul>/<li> lists in a later polish pass. */}
        <div className="flex flex-col gap-10">
          {/* Direct contact */}
          {(contact.email || contact.phone) && (
          <div className="flex flex-col gap-3">
            <p className="text-xs uppercase tracking-widest text-text-secondary">Contact</p>
            {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              className="text-text-primary hover:text-bamboo-main transition-colors"
            >
              {contact.email}
            </a>
            )}
            {contact.phone && (
            <a
              href={`tel:${contact.phone}`}
              className="text-text-primary hover:text-bamboo-main transition-colors"
            >
              {contact.phone}
            </a>
            )}
          </div>
          )}

          {/* Locations: legacy embedded locations before cutover, shared stores after. */}
          {locations.source === 'contactPage' && locations.locations.length > 0 && (
            <div className="flex flex-col gap-6">
              <p className="text-xs uppercase tracking-widest text-text-secondary">Visit</p>
              {locations.locations.map((location) => (
                <div key={location._key}>
                  <p className="text-sm font-medium text-text-primary">{location.label}</p>
                  <p className="mt-1 text-text-secondary whitespace-pre-line">{location.address}</p>
                </div>
              ))}
            </div>
          )}
          {locations.source === 'stores' && <StoreLocations stores={locations.stores} today={today} />}

          {/* Social */}
          {(instagram || facebook || zalo) && (
            <div className="flex flex-col gap-3">
              <p className="text-xs uppercase tracking-widest text-text-secondary">Follow</p>
              {facebook && (
                <a
                  href={facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-primary hover:text-bamboo-main transition-colors"
                >
                  Facebook
                </a>
              )}
              {instagram && (
                <a
                  href={instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-primary hover:text-bamboo-main transition-colors"
                >
                  Instagram
                </a>
              )}
              {zalo && (
                <a
                  href={zalo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-primary hover:text-bamboo-main transition-colors"
                >
                  Zalo
                </a>
              )}
            </div>
          )}
        </div>

        {/* Inquiry form */}
        {page.formEnabled && (
          <div>
            <p className="text-xs uppercase tracking-widest text-text-secondary">Inquire</p>
            <h2 className="mt-3 text-2xl font-semibold text-text-primary">Send us a message</h2>
            <p className="mt-2 mb-8 text-text-secondary">
              Whether you have a question about a piece, a custom order, or a wholesale inquiry —
              we would love to hear from you.
            </p>
            <ContactForm />
          </div>
        )}
      </div>
      </EditorialPanel>
    </div>
  )
}
