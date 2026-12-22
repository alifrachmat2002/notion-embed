# 03: Passphrase auth & write guard

**What to build:** Add single-user Passphrase/PIN authentication that keeps all read views public while locking all write operations behind a signed, long-lived `httpOnly` session cookie, with a clean mobile-friendly unlock modal/prompt triggered whenever an unauthenticated user attempts to log, edit, or manage data.

**Blocked by:** 01: Database foundation & read-only Overview shell

**Status:** ready-for-agent

- [ ] Passphrase/PIN is verified server-side against a hashed environment variable using constant-time comparison
- [ ] Successful unlock issues an HMAC-signed `httpOnly` cookie (`SameSite=Lax`, `Secure` in production, 1-year max-age) and supports sign-out
- [ ] Reusable server-side write guard rejects unauthenticated mutation requests with HTTP `401`
- [ ] Unauthenticated users can still view `Overview`, `Strength`, `Cardio`, and read endpoints without being redirected to a login screen
- [ ] Automated tests at the HTTP/action boundary cover valid login, invalid PIN rejection, cookie verification, `401` on protected writes, and `200` on public reads
