# FAQ

### Is this a public product?
No. Internal team tool. Manual user provisioning.

### Can every signed-in user update the Tracker?
Yes — intentional.

### Can every signed-in user sync pacing?
Yes — intentional (`requireUser`). Connection **validation** is admin-only.

### What is the difference between Inactive and Archived?
Inactive (`locked`): hidden from Dashboard, Tracker still editable.  
Archived: Tracker read-only; no structure generate.

### Does Timeline change the database?
No. It only reads.

### Where does history come from?
A Postgres trigger on tracker status changes.

### How do I apply schema changes?
SQL Editor + files in `supabase/migrations/`. See [supabase.md](./supabase.md).

### Where should AI assistants start?
[BRAIN.md](./BRAIN.md).
