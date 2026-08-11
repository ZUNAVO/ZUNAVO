# Deploying ZUNAVO to a public URL

Two free accounts, no credit card: **Supabase** (database + auth + realtime)
and **Vercel** (hosts the website). ~15–20 minutes.

---

## Part 1 — Supabase (backend)

### 1. Create the project
1. Go to https://supabase.com → **Start your project** → sign up (GitHub or email).
2. Click **New project**.
3. Pick an organization, name it `zunavo`, set a database password (save it
   somewhere — you won't need it day-to-day, but keep it), pick the region
   closest to you, click **Create new project**. Wait ~2 minutes while it provisions.

### 2. Create the database tables
1. In the left sidebar, click **SQL Editor**.
2. Click **New query**.
3. Open `supabase/schema.sql` from this project, copy the **entire file**,
   paste it into the SQL editor.
4. Click **Run** (bottom right). You should see "Success. No rows returned."
   This creates every table, security rule, and helper function ZUNAVO needs.

### 3. Turn on 6-digit email codes (not magic links)
By default Supabase emails a "click here" link. We want a 6-digit code instead.
1. Left sidebar → **Authentication** → **Email Templates**.
2. Click **Confirm signup**.
3. In the message body, find `{{ .ConfirmationURL }}` and replace the whole
   line/button containing it with plain text that includes `{{ .Token }}`,
   e.g.:
   ```
   Your ZUNAVO verification code is: {{ .Token }}
   This code expires in 10 minutes.
   ```
4. Click **Save**.
5. Still under **Authentication**, click **Providers** → **Email**, and confirm
   **Enable email provider** is ON, and **Confirm email** is ON (this is what
   forces verification before login).
6. (Optional but recommended) Left sidebar → **Authentication** → **Rate Limits**:
   confirm "OTP" send limits are set to something reasonable (defaults are fine
   for testing two accounts).

### 4. Get your API keys
1. Left sidebar → **Project Settings** (gear icon) → **API**.
2. Copy the **Project URL** (looks like `https://xxxxxxxx.supabase.co`).
3. Copy the **anon public** key (a long string). You'll paste both into Vercel next.

> These two values are safe to put in frontend code — they're the *public*
> keys. Row Level Security (already set up by `schema.sql`) is what actually
> protects your data, not secrecy of this key.

### 5. Email sending on the free tier
Supabase's built-in email sender works out of the box for testing (a modest
hourly limit, easily enough for you and one other person to register and
verify). If you outgrow it later: **Authentication → Settings → SMTP Settings**,
and connect a provider like Resend or Postmark (free tiers exist) — a few
fields, no code changes needed.

---

## Part 2 — Get the code onto GitHub

1. Go to https://github.com → sign up if needed → **New repository** → name
   it `zunavo` → **Create repository**.
2. On your computer, unzip the ZUNAVO project folder you downloaded from this
   chat.
3. Follow GitHub's "…or push an existing repository from the command line"
   instructions shown on that new repo's page — it's three copy-pasteable
   commands. (If you'd rather not use git/command line at all, GitHub's web
   UI also has an **Add file → Upload files** button — drag the whole
   unzipped folder in and commit.)

---

## Part 3 — Vercel (public website)

1. Go to https://vercel.com → sign up with GitHub.
2. Click **Add New** → **Project**, then **Import** your `zunavo` repository.
3. Vercel auto-detects Vite — leave the build settings as default.
4. Before clicking Deploy, open **Environment Variables** and add two:
   - `VITE_SUPABASE_URL` = the Project URL you copied from Supabase
   - `VITE_SUPABASE_ANON_KEY` = the anon public key you copied from Supabase
5. Click **Deploy**. Wait ~1 minute.
6. You'll get a public URL like `https://zunavo-yourname.vercel.app` — this is
   the link you send to the other person.

### Keep the Site URL in sync
1. Back in Supabase → **Authentication → URL Configuration**.
2. Set **Site URL** to your new Vercel URL.
3. Add it to **Redirect URLs** too.

---

## Part 4 — Test it for real (do this before sharing the link)

1. Open the Vercel URL in one browser (or incognito window).
2. Register Account A with a real email you can check → you should receive a
   6-digit code within a minute or two → enter it → you land on the chat
   dashboard with a ZUNAVO ID like `ZNV-7K4P92`.
3. Open the same URL in a **different browser or device** (this matters — a
   second tab in the same browser won't test realtime properly across
   devices, though it will still work).
4. Register Account B with a different real email, verify it the same way.
5. In Account B, go to **Find people**, paste Account A's ZUNAVO ID, click
   **Message**.
6. Send a message from B → it should appear on A's screen within a second or
   two, with a notification sound and unread badge, with no page refresh.
7. Reply from A → confirm it arrives on B instantly.
8. In the Supabase dashboard → **Table Editor → messages**, look at the
   `ciphertext` column — it should be unreadable base64, never your typed
   text. That confirms the server never saw plaintext.

Once that all works, send the URL to the person you actually want to talk to.

---

## Limitations to know about (V1, honest by design)

- **One device per account for encryption.** Logging into the same account
  on a second browser/device generates a *new* encryption key there. Old
  messages won't decrypt on the new device — this is called out explicitly
  rather than faked. A future version could add a "link a new device"
  flow, but that's real cryptographic work, intentionally out of scope here.
- **No key recovery.** If someone clears their browser data, their private
  key is gone permanently — by design, because a recoverable key would mean
  someone other than the user could read messages.
- **Supabase's free tier** pauses a project after a week of no activity (it
  wakes back up automatically on the next request, with a short delay) and
  has modest email-sending limits. Fine for personal use and testing; if
  this becomes a real product for more people, you'd move to a paid Supabase
  plan and a dedicated transactional email provider.
