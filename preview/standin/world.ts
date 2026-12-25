/** Everyone in the preview, and what they share: friends, reactions, comments and new accounts. */
import { Account, type Bundle, type Write } from './account';
import * as clock from './clock';
import { addDays, clone, Refusal, type Row } from './lib';
import { stored } from './storage';

const WORLD_KEY = 'relay-preview:world';

/** The rows members share. Kept whole in the browser once anything changes. */
interface Shared {
  friendships: Row[];
  reactions: Row[];
  comments: Row[];
  comment_reactions: Row[];
  notices: Row[];
  blocks: Row[];
  /** Accounts made with Create account: id to their sign-in and profile. */
  created: Row;
}

export class World {
  base!: Row;
  shared!: Shared;
  private readonly bundles = new Map<string, Promise<Bundle>>();
  private readonly accounts = new Map<string, Promise<Account>>();
  private readonly ready = new Map<string, Account>();

  constructor(
    private readonly read: (name: string) => Promise<Row>,
    private readonly apply: (account: Account, write: Write) => void,
  ) {}

  async open() {
    if (this.base) return;
    const base = await this.read('world.json');
    this.shared = stored.read<Shared | null>(WORLD_KEY, null) ?? {
      friendships: base.friendships,
      reactions: base.reactions,
      comments: base.comments,
      comment_reactions: [],
      notices: base.comment_notices,
      blocks: [],
      created: {},
    };
    this.base = base;
  }

  save() {
    stored.set(WORLD_KEY, JSON.stringify(this.shared));
  }

  /** Every member's id with their key and the figures lists show. */
  members(): Row {
    const created = Object.fromEntries(
      Object.entries(this.shared.created).map(([id, item]) => [id, { key: id, ...item.summary }]),
    );
    return { ...this.base.members, ...created };
  }

  idOf(username: string): string | null {
    const name = username.trim().toLowerCase();
    return Object.entries(this.members()).find(([, item]) => item.username.toLowerCase() === name)?.[0] ?? null;
  }

  private bundle(key: string): Promise<Bundle> {
    let bundle = this.bundles.get(key);
    if (!bundle) {
      bundle = this.read(`${key}.json`) as unknown as Promise<Bundle>;
      this.bundles.set(key, bundle);
      bundle.catch(() => this.bundles.delete(key));
    }
    return bundle;
  }

  account(id: string): Promise<Account> {
    let account = this.accounts.get(id);
    if (!account) {
      account = this.make(id);
      this.accounts.set(id, account);
      account.catch(() => this.accounts.delete(id));
    }
    return account;
  }

  private async make(id: string): Promise<Account> {
    const member = this.members()[id];
    if (!member) throw new Refusal(404, 'That account was not found.', 'profile_not_found');
    const created = this.shared.created[id];
    let bundle = await this.bundle(created ? 'new' : member.key);
    if (created) {
      // A new account starts as empty as New does, with its own name and ids.
      bundle = clone(bundle);
      bundle.me = { ...bundle.me, ...created.me };
      bundle.last_active_at = null;
      bundle.db.sharing.visibility = 'private';
      bundle.db.celebrations_since = addDays(created.me.created_at.slice(0, 10), -1);
    }
    const account = new Account(member.key, bundle, this.base);
    account.replay((write) => this.apply(account, write));
    this.ready.set(id, account);
    return account;
  }

  async load(ids: Iterable<string>): Promise<Account[]> {
    return Promise.all([...ids].map((id) => this.account(id)));
  }

  /** An account that `load` has already brought in. */
  get(id: string): Account | null {
    return this.ready.get(id) ?? null;
  }

  friendship(a: string, b: string): Row | null {
    return (
      this.shared.friendships.find(
        (row) => (row.member_a_id === a && row.member_b_id === b) || (row.member_a_id === b && row.member_b_id === a),
      ) ?? null
    );
  }

  /** Friendships and requests of one member, with who the other is. */
  friendshipsOf(id: string): Array<{ other: string; row: Row }> {
    return this.shared.friendships
      .filter((row) => row.member_a_id === id || row.member_b_id === id)
      .map((row) => ({ other: row.member_a_id === id ? row.member_b_id : row.member_a_id, row }));
  }

  blocked(id: string): Set<string> {
    return new Set(
      this.shared.blocks
        .filter((row) => row.blocker === id || row.blocked === id)
        .map((row) => (row.blocker === id ? row.blocked : row.blocker)),
    );
  }

  friendIds(id: string): string[] {
    const blocked = this.blocked(id);
    return this.friendshipsOf(id)
      .filter(({ other, row }) => row.status === 'accepted' && !blocked.has(other))
      .map(({ other }) => other);
  }

  /** Friends of the sample members were online shortly before the preview's day began. */
  presence(account: Account): Row {
    return { online: false, last_active_at: account.lastActiveAt, workout: null };
  }

  now = () => clock.timestamp().replace('T', ' ');
}

/** A stored time as answers give it: with its zone. */
export const zoned = (time: string) => (/Z$/.test(time) ? time : `${time.replace(' ', 'T')}Z`);
