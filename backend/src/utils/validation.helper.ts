export const INPUT_LIMITS = {
  EMAIL_MAX: 254,
  PASSWORD_MIN_JUNIOR: 6,
  PASSWORD_MIN_ADMIN: 8,
  PASSWORD_MAX: 128,
  FULL_NAME_MAX: 120,
  CITY_MAX: 100,
  STATE_MAX: 100,
  ROOM_MAX: 30,
  HOBBIES_MAX: 300,
  INTERESTS_MAX: 300,
  BIO_MAX: 1000,
  URL_MAX: 1000,
  SUBJECT_NAME_MAX: 150,
  SUBJECT_CODE_MAX: 30,
  RESOURCE_TITLE_MAX: 200,
  RESOURCE_DESC_MAX: 2000,
  SEARCH_MAX: 100,
} as const;

export const isValidEmail = (email: string): boolean => {
  if (typeof email !== 'string' || email.length > INPUT_LIMITS.EMAIL_MAX) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim());
};

/**
 * Optional institutional G-Suite email domain allowlist.
 * Configured via ALLOWED_GSUITE_DOMAINS (comma-separated, e.g., "iiests.ac.in,students.iiests.ac.in").
 * When unset, allows any valid email format so existing/staging registrations are not broken unexpectedly.
 */
export const isAllowedRegistrationDomain = (email: string): boolean => {
  const configured = process.env.ALLOWED_GSUITE_DOMAINS?.trim();
  if (!configured) return true;

  const allowedDomains = configured
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  if (allowedDomains.length === 0) return true;

  const normalized = email.toLowerCase().trim();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex === -1) return false;

  const domain = normalized.slice(atIndex + 1);
  return allowedDomains.includes(domain);
};

export const isValidCuid = (id: unknown): boolean => {
  return typeof id === 'string' && /^[a-z0-9]{20,30}$/i.test(id);
};

/**
 * Validate standard web URLs (e.g., GitHub, LinkedIn).
 * Explicitly permits ONLY http:// or https:// protocols to block javascript:, data:, vbscript:, file:, etc.
 */
export const isValidHttpUrl = (url: string): boolean => {
  if (typeof url !== 'string' || url.trim().length === 0 || url.length > INPUT_LIMITS.URL_MAX) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Validate Google Drive / Google Docs links.
 * Explicitly requires HTTPS protocol and verified Google Drive/Docs hostnames.
 */
export const isValidGoogleDriveUrl = (url: string): boolean => {
  if (typeof url !== 'string' || url.trim().length === 0 || url.length > INPUT_LIMITS.URL_MAX) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    const isHttps = parsed.protocol === 'https:';
    const isGoogleDriveHost =
      parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com';
    const hasValidPath =
      parsed.pathname.includes('/file/d/') ||
      parsed.pathname.includes('/open') ||
      parsed.pathname.includes('/d/') ||
      parsed.pathname.includes('/uc');

    return isHttps && isGoogleDriveHost && hasValidPath;
  } catch {
    return false;
  }
};

/**
 * Validate string length bounds safely.
 */
export const exceedsMaxLength = (value: unknown, maxLength: number): boolean => {
  return typeof value === 'string' && value.trim().length > maxLength;
};
