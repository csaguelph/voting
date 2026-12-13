-- "isActive" now pauses voting: votes are only accepted while it's true and
-- the voting window is open. Until now it had no effect on voting, and the
-- admin pages created every election with it false and had no way to turn it
-- on, so existing elections must be switched on to keep working as before.

-- New elections are open for voting during their window unless paused
ALTER TABLE "elections" ALTER COLUMN "isActive" SET DEFAULT true;

-- Switch on existing elections, except any an admin explicitly changed
-- through the API (recorded in the audit log), and record each change
WITH activated AS (
    UPDATE "elections" AS e
    SET "isActive" = true, "updatedAt" = CURRENT_TIMESTAMP
    WHERE e."isActive" = false
      AND NOT EXISTS (
          SELECT 1 FROM "audit_logs" AS a
          WHERE a."electionId" = e.id
            AND a.action = 'ELECTION_UPDATE'
            AND a.details -> 'changes' ? 'isActive'
      )
    RETURNING e.id
)
INSERT INTO "audit_logs" ("id", "electionId", "action", "details", "timestamp")
SELECT
    gen_random_uuid()::text,
    activated.id,
    'ELECTION_UPDATE',
    jsonb_build_object(
        'performedBy', 'migration 20261213120000_election_active_by_default',
        'reason', 'isActive now pauses voting; elections created before it did are switched on so voting keeps working',
        'changes', jsonb_build_object(
            'isActive', jsonb_build_object('from', false, 'to', true)
        )
    ),
    CURRENT_TIMESTAMP
FROM activated;
