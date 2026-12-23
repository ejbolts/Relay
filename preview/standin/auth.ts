/** Signing in and out and making an account: accounts.py. Nothing leaves this browser. */
import { validateUsername } from '../../frontend/src/authRules';
import { makeId } from './account';
import { type Row, Refusal } from './lib';
import { stored } from './storage';
import type { World } from './world';

const SESSION_KEY = 'relay-preview:session';
export const INVITE_CODE = 'RELAY-SAMPLE';
const invalid = (message: string) => new Refusal(422, message, 'validation_error');

export const session = {
  get: () => stored.get(SESSION_KEY),
  start: (id: string) => stored.set(SESSION_KEY, id),
  end: () => stored.remove(SESSION_KEY),
};

/** So a password someone typed is never kept as it is. */
async function scramble(password: string, salt: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function rightPassword(world: World, id: string, password: string): Promise<boolean> {
  const created = world.shared.created[id];
  if (!created) return password === world.base.password;
  return created.password === null || created.password === (await scramble(password, id));
}

const cleanName = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ');
const comparable = (name: string) => cleanName(name).toLowerCase();

export function nameInUse(world: World, name: string, except?: string): boolean {
  return Object.entries(world.members()).some(
    ([id, item]) =>
      id !== except && comparable(world.get(id)?.me.display_name ?? item.display_name) === comparable(name),
  );
}

/** The username, or its first free variation: sam2, or sam90.2 after a number. */
function freeUsername(world: World, wanted: string): string {
  const separator = /\d$/.test(wanted) ? '.' : '';
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? '' : `${separator}${number}`;
    const option = wanted.slice(0, 32 - ending.length) + ending;
    if (!world.idOf(option)) return option;
  }
}

function checkInvite(code: unknown) {
  if (code !== INVITE_CODE) throw new Refusal(403, 'That invite code is not valid.', 'invalid_invite_code');
}

function username(value: unknown): string {
  const wanted = String(value ?? '').trim();
  const problem = validateUsername(wanted);
  if (problem) throw invalid(problem);
  return wanted.toLowerCase();
}

async function register(world: World, body: Row): Promise<Row> {
  checkInvite(body.invite_code);
  const wanted = username(body.username);
  const name = cleanName(body.display_name);
  if (!name || name.length > 80) throw invalid('Enter a profile name of up to 80 characters.');
  if (String(body.password ?? '').length < 10) throw invalid('Use at least 10 characters.');
  if (world.idOf(wanted)) throw new Refusal(409, 'An account with that username already exists.', 'username_taken');
  if (nameInUse(world, name))
    throw new Refusal(409, 'Another account already uses that name.', 'display_name_taken');
  const id = makeId();
  const { key: _, ...listed } = Object.values(world.base.members).find((item) => (item as Row).key === 'new') as Row;
  const me = { id, username: wanted, display_name: name, created_at: `${world.now().replace(' ', 'T')}Z`, sex: null };
  world.shared.created[id] = {
    me,
    password: await scramble(body.password, id),
    summary: { ...listed, id, username: wanted, display_name: name, member_since: me.created_at, visibility: 'private' },
  };
  world.save();
  return (await world.account(id)).me;
}

export async function auth(world: World, method: string, action: string, body: Row): Promise<unknown> {
  switch (`${method} ${action}`) {
    case 'GET config':
      return world.base.shared.auth_config;
    case 'GET friend-invite':
      return { invite_code: INVITE_CODE };
    case 'GET me': {
      const id = session.get();
      if (!id || !world.members()[id]) throw new Refusal(401, 'Sign in to continue.', 'not_authenticated');
      return (await world.account(id)).me;
    }
    case 'POST signup-check': {
      checkInvite(body.invite_code);
      const wanted = body.username == null ? null : username(body.username);
      const suggestion = wanted && freeUsername(world, wanted);
      return {
        display_name_available: body.display_name == null ? null : !nameInUse(world, body.display_name),
        username_available: wanted && suggestion === wanted,
        username_suggestion: suggestion,
      };
    }
    case 'POST register':
      return register(world, body);
    case 'POST login': {
      const id = world.idOf(String(body.username ?? ''));
      if (!id || !(await rightPassword(world, id, String(body.password ?? ''))))
        throw new Refusal(401, 'Incorrect username or password.', 'invalid_credentials');
      session.start(id);
      return { ...(await world.account(id)).me, session_token: null };
    }
    case 'POST logout':
    case 'POST logout-session':
      session.end();
      return null;
    case 'POST password-reset-request':
    case 'POST username-reminder-request':
      return null;
    default:
      return undefined;
  }
}

/** The preview keeps the sample password as it is, so the accounts can always be opened again. */
export async function changePassword(world: World, id: string, body: Row) {
  if (!(await rightPassword(world, id, String(body.current_password ?? ''))))
    throw new Refusal(400, 'That password is not correct.', 'invalid_password');
  if (String(body.new_password ?? '').length < 10) throw invalid('Use at least 10 characters.');
  const created = world.shared.created[id];
  if (!created) return false;
  created.password = await scramble(body.new_password, id);
  world.save();
  return true;
}

export async function deleteAccount(world: World, id: string, body: Row) {
  if (!(await rightPassword(world, id, String(body.password ?? ''))))
    throw new Refusal(400, 'That password is not correct.', 'invalid_password');
  if (!world.shared.created[id]) return false;
  delete world.shared.created[id];
  const mine = (row: Row) => Object.values(row).includes(id);
  for (const list of ['friendships', 'reactions', 'comments', 'comment_reactions', 'notices', 'blocks'] as const)
    world.shared[list] = world.shared[list].filter((row) => !mine(row));
  world.save();
  session.end();
  return true;
}
