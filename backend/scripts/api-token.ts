import { createClient } from '@supabase/supabase-js';

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.TEST_EMAIL;
  const password = process.env.TEST_PASSWORD;

  if (!url || !anonKey || !email || !password) {
    throw new Error(
      'Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, TEST_EMAIL, dan TEST_PASSWORD.',
    );
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error('Login Supabase gagal. Periksa kredensial dan pengaturan email.');
  }
  if (!data.session?.access_token) {
    throw new Error('Supabase tidak mengembalikan access token.');
  }

  // Token adalah rahasia; jangan ditempel ke chat atau dimasukkan ke commit.
  process.stdout.write(`${data.session.access_token}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Kesalahan tak terduga.';
  console.error(message);
  process.exitCode = 1;
});
