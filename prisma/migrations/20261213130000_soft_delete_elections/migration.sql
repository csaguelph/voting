-- Elections are soft-deleted: admin.deleteElection sets "deletedAt" (and who
-- did it) instead of deleting the row, so the election's votes, voters list,
-- ballots, reports and audit log are kept.
--
-- The foreign keys from those tables to elections no longer cascade. A hard
-- delete of an election with any history (every election has at least its
-- creation audit entry) now fails instead of silently erasing it.

-- DropForeignKey
ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_electionId_fkey";

-- DropForeignKey
ALTER TABLE "ballots" DROP CONSTRAINT "ballots_electionId_fkey";

-- DropForeignKey
ALTER TABLE "eligible_voters" DROP CONSTRAINT "eligible_voters_electionId_fkey";

-- DropForeignKey
ALTER TABLE "voter_reports" DROP CONSTRAINT "voter_reports_electionId_fkey";

-- DropForeignKey
ALTER TABLE "votes" DROP CONSTRAINT "votes_electionId_fkey";

-- AlterTable
ALTER TABLE "elections" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedByEmail" TEXT,
ADD COLUMN     "deletedById" TEXT;

-- CreateIndex
CREATE INDEX "elections_deletedAt_idx" ON "elections"("deletedAt");

-- AddForeignKey
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eligible_voters" ADD CONSTRAINT "eligible_voters_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_reports" ADD CONSTRAINT "voter_reports_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

