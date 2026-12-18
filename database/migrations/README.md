# Versioned MIA migrations

New migrations belong in this directory as `YYYYMMDDHHMMSS_description.php`.
Each returns a callable accepting the MIA `PDO` connection. Keep migrations
additive, small, reviewed, and compatible with existing data. Never modify an
applied file: create a new migration instead. Historical SQL files in the parent
directory are **not** automatically replayed or registered as applied.

Inspect the target and pending migrations:

```powershell
& 'D:\xammpp\php\php.exe' scripts\migrate.php status
```

Before applying: take a verified backup, test against a restored copy of the
target database, review each migration and stop active writers as required.
Then run `scripts\migrate.php migrate` using the appropriate PHP executable.

MySQL DDL can commit implicitly. A failed migration can therefore have partial
effects even if it throws an exception. The runner records the failure and
refuses further changes. Inspect and repair the database deliberately; do not
blindly rerun or delete its history. Restore from a verified backup if needed.
