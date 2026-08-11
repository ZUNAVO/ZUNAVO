# ZUNAVO — Private, encrypted 1-to-1 messaging (V1)

ZUNAVO is a real-time, end-to-end encrypted, 1-to-1 messaging web app.
This is the source for **V1**, scoped exactly to what's described in
`DEPLOYMENT.md`.

## What's implemented

- Public landing page
- Real email registration (full name, username, email, password)
- Real 6-digit email OTP verification (Supabase Auth), 10-minute expiry,
  single-use, 60-second resend cooldown, resend rate limiting
- Secure login/logout with session management
- Unverified accounts are blocked from chat (route + database level)
- Unique, random, non-guessable ZUNAVO ID (`ZNV-XXXXXX`) issued after verification
- Search another user by ZUNAVO ID (never by email)
- Private 1-to-1 conversations (exactly two participants, enforced in the DB)
- Real-time message delivery over Supabase Realtime (WebSockets)
- Client-side end-to-end encryption: ECDH (P-256) key exchange +
  AES-GCM 256 authenticated encryption. Private keys are generated
  non-extractable and never leave the browser (see `src/lib/crypto.ts`
  for the full design writeup and its V1 limitations).
- In-app new-message notification + unread badges, synced in realtime
- Notification sound for incoming messages only (togglable), respecting
  browser autoplay rules
- Browser/desktop notifications (asked for after a user interaction, never
  on page load; app works fully if denied)
- Basic online/offline presence (togglable per user)
- Basic profile (name, username, ZUNAVO ID, avatar URL, private email)
- Basic settings (password change, privacy, notifications)
- Responsive layout: single-column chat on mobile, three-pane on desktop
- Row Level Security on every table: a user can only ever read/write
  their own account, their own conversations, and messages inside
  conversations they're a participant of

## What's deliberately NOT in V1

Group chat, voice/video calls, file/image sharing, stories, public posts,
likes/comments, channels, payments, ads, social feed, AI chatbot — all
excluded by design, per spec.

## Stack

- **Frontend:** React 18 + TypeScript + Vite, plain CSS (no UI kit)
- **Backend:** Supabase (Postgres + Auth + Realtime), accessed only via
  the public anon key and Row Level Security — there is no custom server
- **Deployment:** Static frontend on Vercel (or any static host); backend
  is Supabase's managed infrastructure

This keeps V1 to two moving parts (a static site + Supabase) instead of
standing up and operating a custom backend server, while still meeting
every "real infrastructure, not localhost" requirement.

## Local development

```
npm install
cp .env.example .env.local   # fill in your Supabase project URL + anon key
npm run dev
```

## Deploying to a public URL

See `DEPLOYMENT.md` for the exact, step-by-step walkthrough (Supabase
project + SQL setup, email template configuration, Vercel deployment).

## Encryption design

Full writeup with the exact cryptographic primitives, key lifecycle, and
the explicit single-device-per-account limitation for V1 lives at the top
of `src/lib/crypto.ts`.
