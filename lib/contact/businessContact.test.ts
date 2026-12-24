// Business contact source transition checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import siteSettings from '../../schemas/documents/siteSettings'
import { BUSINESS_CONTACT_SOURCE } from './contentSources'
import { resolveBusinessContact } from './businessContact'

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SITE_SETTINGS_QUERY }: typeof import('../sanity/queries') = require('../sanity/queries')

const contactPage = {
  email: 'legacy@example.com',
  phone: '+84 000',
  instagramUrl: 'https://instagram.com/legacy',
  facebookUrl: 'https://facebook.com/legacy',
}
const settings = {
  businessContact: { publicEmail: 'shared@example.com', phone: '+84 111' },
  socialLinks: { instagram: 'https://instagram.com/shared', facebook: null, zalo: 'https://zalo.me/shared', pinterest: null },
}

test('before cutover the Contact page keeps its own fields (current state)', () => {
  assert.equal(BUSINESS_CONTACT_SOURCE, 'contactPage', 'changing the source is a reviewed cutover: update this test with it')
  assert.deepEqual(resolveBusinessContact('contactPage', { contactPage, siteSettings: settings }), {
    email: 'legacy@example.com',
    phone: '+84 000',
    instagram: 'https://instagram.com/legacy',
    facebook: 'https://facebook.com/legacy',
    zalo: null,
    pinterest: null,
  })
})

test('after cutover only site settings are used, never the legacy fields', () => {
  assert.deepEqual(resolveBusinessContact('siteSettings', { contactPage, siteSettings: settings }), {
    email: 'shared@example.com',
    phone: '+84 111',
    instagram: 'https://instagram.com/shared',
    facebook: null,
    zalo: 'https://zalo.me/shared',
    pinterest: null,
  })
})

test('clearing a field after cutover does not resurrect the legacy value', () => {
  const cleared = { businessContact: { publicEmail: ' ', phone: null }, socialLinks: null }
  assert.deepEqual(resolveBusinessContact('siteSettings', { contactPage, siteSettings: cleared }), {
    email: null, phone: null, instagram: null, facebook: null, zalo: null, pinterest: null,
  })
  assert.deepEqual(resolveBusinessContact('siteSettings', { contactPage, siteSettings: null }).email, null)
})

test('site settings: public contact in businessContact, social links only in socialLinks', () => {
  type F = { name: string; fields?: F[] }
  const fields = siteSettings.fields as unknown as F[]
  const contact = fields.find((f) => f.name === 'businessContact')!
  const social = fields.find((f) => f.name === 'socialLinks')!
  assert.deepEqual(contact.fields!.map((f) => f.name), ['publicEmail', 'phone'])
  assert.deepEqual(social.fields!.map((f) => f.name), ['instagram', 'facebook', 'zalo', 'pinterest'])
  assert.ok(!fields.some((f) => /recipient|inquiry/i.test(f.name)), 'no inquiry recipient stored in Sanity')
})

test('the site settings query projects the shared contact fields', () => {
  const q = SITE_SETTINGS_QUERY.replace(/\s+/g, ' ')
  assert.match(q, /"businessContact": businessContact \{ publicEmail, phone \}/)
  assert.match(q, /"socialLinks": socialLinks \{ instagram, facebook, zalo, pinterest \}/)
})
