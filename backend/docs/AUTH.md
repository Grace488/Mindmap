# Autentikasi Supabase untuk frontend

Gunakan `createSupabaseBrowserClient()` dari `src/lib/supabase/browser.ts`.
Klien memakai URL proyek dan anon key publik, tidak pernah service-role key.

```ts
const supabase = createSupabaseBrowserClient();

const { data, error } = await supabase.auth.signUp({
  email,
  password,
});
if (error) throw error;

const { data: sessionData, error: signInError } =
  await supabase.auth.signInWithPassword({ email, password });
if (signInError) throw signInError;

const { error: signOutError } = await supabase.auth.signOut();
if (signOutError) throw signOutError;
```

Klien browser berbasis `@supabase/ssr`; sesi cookie akan dikirim otomatis saat
memanggil `/api/**` pada origin aplikasi yang sama. Skrip dan tes dapat memakai
`Authorization: Bearer <access_token>`.

Generate/expand dapat dipakai tamu bila `ALLOW_GUEST_AI=true`. Semua endpoint
proyek tetap mewajibkan akun login. Tangani `401 UNAUTHORIZED` dengan meminta
pengguna masuk kembali. Untuk demo, konfirmasi email dapat dimatikan pada
pengaturan Authentication proyek Supabase.
