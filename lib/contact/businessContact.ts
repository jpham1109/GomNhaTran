/**
 * Public business contact details (email, phone, social links), resolved from
 * exactly one source (lib/contact/contentSources.ts). Never falls back from
 * one source to the other.
 *
 * The public email is for display only. Inquiry form submissions go to a
 * server-side recipient configured in the environment (PR 8), never to a
 * value stored in Sanity.
 */

import type { BusinessContactSource } from './contentSources'

export type BusinessContact = {
  email: string | null
  phone: string | null
  instagram: string | null
  facebook: string | null
  zalo: string | null
  pinterest: string | null
}

export type ContactPageContactFields = {
  email?: string | null
  phone?: string | null
  instagramUrl?: string | null
  facebookUrl?: string | null
} | null

export type SiteSettingsContactFields = {
  businessContact?: { publicEmail?: string | null; phone?: string | null } | null
  socialLinks?: { instagram?: string | null; facebook?: string | null; zalo?: string | null; pinterest?: string | null } | null
} | null

const text = (value: string | null | undefined) => value?.trim() || null

export function resolveBusinessContact(
  source: BusinessContactSource,
  { contactPage, siteSettings }: { contactPage: ContactPageContactFields; siteSettings: SiteSettingsContactFields },
): BusinessContact {
  if (source === 'siteSettings') {
    return {
      email: text(siteSettings?.businessContact?.publicEmail),
      phone: text(siteSettings?.businessContact?.phone),
      instagram: text(siteSettings?.socialLinks?.instagram),
      facebook: text(siteSettings?.socialLinks?.facebook),
      zalo: text(siteSettings?.socialLinks?.zalo),
      pinterest: text(siteSettings?.socialLinks?.pinterest),
    }
  }
  // Before cutover: exactly the Contact page's own fields, as rendered before PR 3.
  return {
    email: text(contactPage?.email),
    phone: text(contactPage?.phone),
    instagram: text(contactPage?.instagramUrl),
    facebook: text(contactPage?.facebookUrl),
    zalo: null,
    pinterest: null,
  }
}
