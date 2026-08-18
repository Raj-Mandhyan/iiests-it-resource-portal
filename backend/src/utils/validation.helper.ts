export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const isValidCuid = (id: any): boolean => {
  return typeof id === 'string' && /^[a-z0-9]{20,30}$/i.test(id);
};

export const isValidGoogleDriveUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return (
      (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com') &&
      (parsed.pathname.includes('/file/d/') || parsed.pathname.includes('/open') || parsed.pathname.includes('/d/'))
    );
  } catch {
    return false;
  }
};
