Browser-side code of the guest app (session C): typed fetch client for
/api/s/* and an in-browser fake backend (NEXT_PUBLIC_TAVOLA_MOCK=1) that
serves packages/qr-contracts/fixtures, so the UI runs without session B.
