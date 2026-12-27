import { createMcpHandler } from '@modelcontextprotocol/server';
import { pipeline } from '@supabase/middleware';
import { withOAuthProtectedResource, withSupabase } from '@supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';

import { goalStore } from './store';
import { juggleServer } from './tools';

declare const Deno: { serve(handler: (request: Request) => unknown): void };

/**
 * The service AI apps connect to, as a Supabase Edge Function. It first
 * sends an app that is not signed in to Juggle's own page to be let in.
 */
Deno.serve(
  pipeline(
    [withOAuthProtectedResource(), withSupabase({ auth: 'user' })],
    async (request, { supabase }) => {
      const goals = goalStore(supabase as unknown as SupabaseClient);
      return createMcpHandler(() => juggleServer(goals)).fetch(request);
    },
  ),
);
