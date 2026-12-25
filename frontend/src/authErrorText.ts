import { requestFailureText } from './requestErrors';

/** An answer from the server: its HTTP status, the error code it sent and its message. */
export interface ServerError {
  status: number;
  code?: string;
  message: string;
}

/** Friendly, specific copy for each error code the auth and profile endpoints can return. */
export function authErrorText(error: ServerError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That username and password do not match. Check them and try again.';
    case 'too_many_attempts':
      return 'Too many attempts. Wait a few minutes before trying again.';
    case 'username_taken':
      return 'An account with that username already exists. Try signing in instead.';
    case 'display_name_taken':
      return 'Another account already uses that name. Add a surname, initial or nickname.';
    case 'username_locked':
      return 'Only an administrator can change your username.';
    case 'registration_closed':
      return 'New accounts are not being accepted right now.';
    case 'setup_required':
      return 'This server is not set up yet. Its owner needs to set an invite code or create the first account.';
    case 'invalid_invite_code':
      return 'That invite code is not valid. Check it and try again.';
    case 'invalid_password':
      return 'That password is not correct.';
    case 'password_unchanged':
      return 'Choose a different password from the temporary one.';
    case 'account_disabled':
      return 'This account has been disabled. Contact the person who runs this server.';
    case 'not_authenticated':
      return 'Your session has ended. Sign in again to continue.';
    // Not a fault: the server says it is busy saving, and that trying again soon helps.
    case 'database_busy':
      return error.message;
  }
  if (error.status === 422) return 'Check your details and try again.';
  if (error.status === 429) return 'Too many attempts. Wait a few minutes before trying again.';
  if (error.status >= 500) return requestFailureText(error.status);
  return error.message;
}
