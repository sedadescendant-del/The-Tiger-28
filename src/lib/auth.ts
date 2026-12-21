// Internal mapping layer so users sign in strictly with a plain username and password.
const INTERNAL_AUTH_DOMAIN = 'accounts.ak28movement.local';

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(raw));
}

export function usernameToAuthIdentifier(raw: string): string {
  return `${normalizeUsername(raw)}@${INTERNAL_AUTH_DOMAIN}`;
}

export function authIdentifierToUsername(identifier: string | null | undefined): string {
  if (!identifier) return '';
  const atIdx = identifier.indexOf('@');
  return atIdx === -1 ? identifier : identifier.slice(0, atIdx);
}

export function mapAuthErrorMessage(err: unknown, mode: 'login' | 'register'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'Username and password sign-in is not enabled yet. Open the Firebase Console -> Authentication -> Sign-in method -> Email/Password and turn it on.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid username or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'That username is already registered. Please sign in or choose a different username.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Check your connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Contact the Super Admin.';
  }

  return mode === 'register'
    ? 'Unable to create account. Please verify your username and password.'
    : 'Unable to sign in. Please verify your username and password.';
}
