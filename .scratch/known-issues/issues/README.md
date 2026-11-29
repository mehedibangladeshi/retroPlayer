# Known issue tickets

These tickets cover the items the research recommends tracking now, plus one owner decision record for scope and budget-dependent issues. Follow TDD, keep the pre-commit hook green, and report node:test, cargo test, and CDP evidence where applicable.

| # | Ticket | Type | Depends on |
|---|--------|------|-----------|
| 01 | Verify window lock on Windows and macOS CI | validation | – |
| 02 | Reproduce power-deck aspect drift on openbox | bug | – |
| 03 | Parse bounded SYLT synchronized lyrics | feat | – |
| 04 | Check cover dimensions before image decode | hardening | – |
| 05 | Cap audio file size before metadata probing | hardening | – |
| 06 | Decide product and distribution follow-ups | decision | – |

Suggested order: 01–05 can proceed independently; 06 records decisions before any dependent scope or budget work begins.

Open decisions for the owner:
- Decide whether recursive album scanning, signing/notarization, and the macOS drag behavior follow-up should be scheduled; set budget and scope.
- Decide whether session restore should gain a CI-capable null/file output mode.
- Supply assets if the power window border reslicing limitation is to be revisited.
- Confirm any additional known issues after these researched items are resolved.
