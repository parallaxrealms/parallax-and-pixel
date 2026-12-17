import { createContactService, type EmailBranding } from '@parallaxrealms/pxp-utils/contact';
import { CONTACT_EMAIL, FROM_EMAIL, RESEND_API_KEY } from '$env/static/private';

/** Name, logo and theme used in emails this site sends. */
export const emailBranding: EmailBranding = {
	brandName: 'Parallax & Pixel'
	// logoUrl: add a publicly hosted logo URL to show it in the email header
};

const recipientEmail = CONTACT_EMAIL || 'admin@parallaxandpixel.com';

/**
 * One contact service for the site: the page that renders the form issues the
 * stamp, and /api/contact verifies it and applies the rate limit.
 */
export const contactService = createContactService({
	resendApiKey: RESEND_API_KEY,
	recipientEmail,
	fromEmail: FROM_EMAIL || recipientEmail,
	branding: emailBranding
});
