import type { SupabaseClient } from '@supabase/supabase-js';

import type { Goal } from '@/goals/goals';
import { readGoals } from '@/goals/read';

import { knownZone } from './days';

/** Tries again when the app saved the same goal in between. */
const TRIES = 4;

interface Row {
  body: unknown;
  edited_at: string;
}

/** What the person lets this AI do, and where they are. */
export interface Access {
  canChange: boolean;
  canDelete: boolean;
  zone: string;
}

/**
 * The person's goals, through their own AI's sign-in: the database itself
 * decides what it may read and change.
 */
export function goalStore(client: SupabaseClient) {
  const fail = (error: { message: string }): never => {
    console.error('Juggle database:', error.message);
    throw new Error('Juggle could not be reached. Try again in a moment.');
  };

  const access = async (): Promise<Access> => {
    const { data, error } = await client
      .from('ai_access')
      .select('can_change, can_delete, time_zone')
      .limit(1);
    if (error) fail(error);
    const row = data?.[0];
    if (!row) {
      throw new Error(
        'The person disconnected this app from Juggle. They can connect it again from the AI app.',
      );
    }
    return {
      canChange: row.can_change,
      canDelete: row.can_change && row.can_delete,
      zone: knownZone(row.time_zone),
    };
  };
  const changing = async (): Promise<Access> => {
    const now = await access();
    if (!now.canChange) {
      throw new Error(
        'The person lets this app read their goals, not change them. They can allow changes in Juggle, under "AI apps" where they sign in. Give them your suggestion here instead.',
      );
    }
    return now;
  };

  const row = async (id: string): Promise<Row & { goal: Goal }> => {
    const { data, error } = await client
      .from('goals')
      .select('body, edited_at')
      .eq('id', id)
      .eq('deleted', false)
      .limit(1);
    if (error) fail(error);
    const found = data?.[0] as Row | undefined;
    const goal = readGoals([found?.body])[0];
    if (!found || !goal) {
      throw new Error('There is no goal with that id. List the goals first.');
    }
    return { ...found, goal };
  };

  const all = async (): Promise<Goal[]> => {
    const { data, error } = await client
      .from('goals')
      .select('body')
      .eq('deleted', false)
      .order('id')
      .limit(1000);
    if (error) fail(error);
    return readGoals((data ?? []).map(({ body }) => body));
  };

  /** Saves an edit, or deletes the goal with null. Returns what it became. */
  const save = async (id: string, edit: ((goal: Goal) => Goal) | null) => {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const { goal: before, edited_at } = await row(id);
      const goal = edit ? edit(before) : before;
      const newer = Math.max(Date.now(), Date.parse(edited_at) + 1);
      const { data, error } = await client
        .from('goals')
        .update({
          body: edit ? goal : null,
          deleted: !edit,
          edited_at: new Date(newer).toISOString(),
        })
        .eq('id', id)
        .eq('edited_at', edited_at)
        .eq('deleted', false)
        .select('id');
      if (error) fail(error);
      if (data?.length) return goal;
    }
    throw new Error('That goal is being changed right now. Try again.');
  };

  return {
    async list() {
      const [may, goals] = await Promise.all([access(), all()]);
      return { goals, ...may };
    },
    async get(id: string) {
      const { zone } = await access();
      return { goal: (await row(id)).goal, zone };
    },
    async add(make: (existing: readonly Goal[], zone: string) => Goal) {
      const { zone } = await changing();
      const goal = make(await all(), zone);
      const { error } = await client.from('goals').insert({
        id: goal.id,
        body: goal,
        edited_at: new Date().toISOString(),
      });
      if (error) fail(error);
      return { goal, zone };
    },
    /** Changes a goal as it is now, never one that changed meanwhile. */
    async change(id: string, edit: (goal: Goal, zone: string) => Goal) {
      const { zone } = await changing();
      const goal = await save(id, (before) => edit(before, zone));
      return { goal, zone };
    },
    /** Deletes a whole goal. Juggle keeps a copy, for the person to undo. */
    async remove(id: string): Promise<Goal> {
      const { canDelete } = await changing();
      if (!canDelete) {
        throw new Error(
          'The person does not let this app delete goals. They can allow it in Juggle, under Synced > AI apps, or delete the goal there themselves.',
        );
      }
      return save(id, null);
    },
  };
}

export type GoalsInCloud = ReturnType<typeof goalStore>;
