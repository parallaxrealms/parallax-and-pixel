// src/routes/api/contact/+server.ts
import { createContactHandler } from '@parallaxrealms/pxp-utils/api-core';
import { CONTACT_EMAIL, FROM_EMAIL, RESEND_API_KEY } from '$env/static/private';
import { contactService } from '$lib/server/contact';

/**
 * Contact form API endpoint.
 *
 * Validation, spam checks (honeypot, signed timestamp, rate limit), branding
 * and sending live in the shared contact service (src/lib/server/contact.ts).
 *
 * Body: { name, email, message, honeypot, stamp }
 *
 * Environment variables:
 * - CONTACT_EMAIL: Where to send contact form submissions
 * - FROM_EMAIL: Email address to send from (optional, defaults to CONTACT_EMAIL)
 * - RESEND_API_KEY: Resend API key for sending emails
 */
export const POST = createContactHandler({
  recipientEmail: CONTACT_EMAIL || 'admin@parallaxandpixel.com',
  fromEmail: FROM_EMAIL || CONTACT_EMAIL || 'admin@parallaxandpixel.com',
  resendApiKey: RESEND_API_KEY,
  service: contactService
});
