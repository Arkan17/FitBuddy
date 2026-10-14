// Deletes the calling user's account. Every user table references auth.users with
// `on delete cascade`, so this removes all of their data too.
// Runs on Supabase, the only place the service-role key may live.
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const authorization = req.headers.get('Authorization');
  if (!authorization) return Response.json({ error: 'Not signed in' }, { status: 401 });

  // Find out who is calling from their own token, never from the request body.
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await asUser.auth.getUser();
  if (error || !data.user) return Response.json({ error: 'Not signed in' }, { status: 401 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) return Response.json({ error: deleteError.message }, { status: 500 });

  return Response.json({ deleted: true });
});
