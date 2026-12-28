# Security: the storefronts

The full standing brief, the prompt to give anyone reviewing security, and the Vercel dashboard
settings live in the main app's repo: `suppli_afya/docs/SECURITY.md`. Run that prompt against
this repo too. What is specific to the storefronts:

## What a storefront holds

No accounts, no passwords, no payments. A customer's assessment answers stay in their own
browser (sessionStorage) unless they tap "Send to {distributor} on WhatsApp"; their order details
stay in their browser (localStorage) until they place or send an order. The server sees an order
or a lead only when the customer sends one, and passes it on to the Suppli Afya portal with
`STOREFRONT_SECRET`.

## In place (December 2026)

- Orders are re-priced on the server from the storefront's own price list; prices, totals and
  product names from the browser are never used (`src/app/api/orders/route.ts`).
- Every input is checked: references by pattern, carts sanitised and capped at 40 lines, answers
  capped at 20 KB, phone numbers capped, unknown storefronts refused.
- `/api/orders` and `/api/leads` refuse bodies over 32 KB, requests sent from another website,
  and more than 20 orders or 30 leads per connection in 10 minutes (`src/server/guard.ts`,
  tested). The counts are per server instance; the Vercel Firewall rule in the main brief is the
  hard limit.
- The morning job (`/api/cron/orders`) needs `CRON_SECRET`, compared in constant time.
- Preview storefronts send nothing on: no leads, no orders, nothing filed.
- Security headers on every response (`next.config.ts`): a Content Security Policy that allows
  only this site's own files and no framing, HSTS, `X-Frame-Options: DENY`, `nosniff`, a strict
  referrer policy, and no camera, microphone, location or payment APIs. `X-Powered-By` removed.
- Slow or failed loading never leaves a dead page: a loading bar, a "Still loading" note after
  12 seconds, one automatic reload if a page script fails to download (`src/app/boot.ts`), and
  product photos that fall back to the drawn pack if they fail twice
  (`src/components/product/PackPhoto.tsx`).
- The engine is a pinned, checked copy (`engine.lock.json`, `npm run engine:check`); never edit
  `src/engine` here.

## Before a storefront goes live

- Every placeholder in `src/storefronts/<slug>.ts` replaced with the distributor's real details,
  and `status` set to "live" only then.
- The privacy page reviewed under Kenya's Data Protection Act.
- `STOREFRONT_SECRET` and `SUPPLI_AFYA_URL` set (Sensitive) in Vercel, and an order placed end to
  end on the preview, landing in the portal once.
