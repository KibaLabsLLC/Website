/* =========================================================================
   KibaOS Account — Clerk configuration
   =========================================================================
   The publishable key for the KibaOS Clerk instance. It is public by design:
   it only tells the browser which Clerk Frontend API to talk to, and it is
   meant to ship to every visitor. The *secret* key must never appear here or
   anywhere else in this static site.

   clerk.js derives the Frontend API host from this key. In the Clerk
   Dashboard, keep https://kibaos.com (and any local development origin)
   under Allowed origins, or sign-in requests will be refused.
   ========================================================================= */

window.KIBA_CLERK = {
  publishableKey: 'pk_live_Y2xlcmsua2liYW9zLmNvbSQ'
};
