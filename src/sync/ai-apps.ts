import type { SupabaseClient } from '@supabase/supabase-js';

import type { Goal } from '@/goals/goals';
import { readGoals } from '@/goals/read';
import { type Change, same } from '@/goals/undo-change';

/** An AI app the person connected. */
export interface AiApp {
  id: string;
  name: string;
  /** Whether it may add and change goals when asked, or only read them. */
  canChange: boolean;
  /** Whether it may also delete whole goals. */
  canDelete: boolean;
}

/** An AI app asking to be let in. */
export interface AiRequest {
  clientId: string;
  name: string;
  /** The website it goes back to, or null for an app on this device. */
  site: string | null;
}

const MAX_NAME = 60;
const MAX_CHANGES = 30;

/** Apps name themselves, so the name is only ever shown, and kept short. */
function appName(name: string | undefined): string {
  const text = (name ?? '').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, MAX_NAME) : 'An AI app';
}

function siteOf(address: string): string | null {
  const { hostname, protocol } = new URL(address);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  return local || !protocol.startsWith('http') ? null : hostname;
}

const timeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** What an app asks for, or where to go when it was let in before. */
export async function readRequest(
  client: SupabaseClient,
  id: string,
): Promise<AiRequest | { goTo: string }> {
  const { data, error } = await client.auth.oauth.getAuthorizationDetails(id);
  if (error) throw error;
  if (!('authorization_id' in data)) return { goTo: data.redirect_url };
  return {
    clientId: data.client.id,
    name: appName(data.client.name),
    site: siteOf(data.redirect_uri),
  };
}

/** Lets an app in. Returns where to go next. */
export async function allowRequest(
  client: SupabaseClient,
  id: string,
  { clientId }: AiRequest,
  canChange: boolean,
): Promise<string> {
  // First what it may do: without this, being let in gives it nothing.
  await setCanChange(client, clientId, canChange);
  const { data, error } = await client.auth.oauth.approveAuthorization(id, {
    skipBrowserRedirect: true,
  });
  if (error) throw error;
  return data.redirect_url;
}

export async function refuseRequest(
  client: SupabaseClient,
  id: string,
): Promise<string> {
  const { data, error } = await client.auth.oauth.denyAuthorization(id, {
    skipBrowserRedirect: true,
  });
  if (error) throw error;
  return data.redirect_url;
}

/** Whether the project lacks what AI apps need: see "AI apps" in the README. */
export function isNotSetUp(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  // The sign-in for AI apps is off, or their table is not there.
  return code === 'feature_disabled' || code === 'PGRST205';
}

export async function listApps(client: SupabaseClient): Promise<AiApp[]> {
  const [grants, access] = await Promise.all([
    client.auth.oauth.listGrants(),
    client.from('ai_access').select('*').throwOnError(),
  ]);
  if (grants.error) throw grants.error;
  return grants.data.map(({ client: app }) => {
    const row = access.data.find(({ client_id }) => client_id === app.id);
    const canChange = Boolean(row?.can_change);
    return {
      id: app.id,
      name: appName(app.name),
      canChange,
      canDelete: canChange && Boolean(row?.can_delete),
    };
  });
}

export async function setCanChange(
  client: SupabaseClient,
  id: string,
  canChange: boolean,
): Promise<void> {
  await client
    .from('ai_access')
    .upsert(
      { client_id: id, can_change: canChange, time_zone: timeZone() },
      { onConflict: 'user_id,client_id' },
    )
    .throwOnError();
}

/** Only counts while the app may make changes. */
export async function setCanDelete(
  client: SupabaseClient,
  id: string,
  canDelete: boolean,
): Promise<void> {
  await client
    .from('ai_access')
    .update({ can_delete: canDelete })
    .eq('client_id', id)
    .throwOnError();
}

/** Cuts an app off at once, and signs it out. */
export async function disconnect(
  client: SupabaseClient,
  id: string,
): Promise<void> {
  await client.from('ai_access').delete().eq('client_id', id).throwOnError();
  const { error } = await client.auth.oauth.revokeGrant({ clientId: id });
  if (error) throw error;
}

/** What an AI app did to a goal in one go. */
export interface AiChange extends Change {
  id: number;
  /** The goal it was about, as last known. */
  goal: Goal;
  clientId: string;
  at: Date;
}

/** The newest changes made by AI apps, the last one first. */
export async function listChanges(client: SupabaseClient): Promise<AiChange[]> {
  const { data } = await client
    .from('ai_changes')
    .select('id, client_id, before, after, at')
    .order('at', { ascending: false })
    .limit(MAX_CHANGES)
    .throwOnError();
  return data.flatMap(({ id, client_id, before, after, at }) => {
    const [became = null] = readGoals([after]);
    const [was = null] = readGoals([before]);
    const goal = became ?? was;
    const unreadable = (before && !was) || (after && !became);
    // Nothing to take back when it ended where it began.
    if (!goal || unreadable || same(was, became)) return [];
    return {
      id,
      clientId: client_id,
      goal,
      before: was,
      after: became,
      at: new Date(at),
    };
  });
}

/** Drops changes that were taken back. */
export async function forgetChanges(
  client: SupabaseClient,
  changes: readonly AiChange[],
): Promise<void> {
  await client
    .from('ai_changes')
    .delete()
    .in(
      'id',
      changes.map(({ id }) => id),
    )
    .throwOnError();
}
