-- DropIndex
DROP INDEX "votes_voteHash_idx";

-- DropIndex
DROP INDEX "eligible_voters_electionId_idx";

-- DropIndex
DROP INDEX "eligible_voters_studentId_idx";

-- CreateIndex
CREATE INDEX "votes_electionId_id_idx" ON "votes"("electionId", "id");

-- CreateIndex
CREATE INDEX "votes_electionId_timestamp_id_idx" ON "votes"("electionId", "timestamp", "id");

-- CreateIndex
CREATE INDEX "eligible_voters_electionId_hasVoted_idx" ON "eligible_voters"("electionId", "hasVoted");

-- CreateIndex
CREATE INDEX "eligible_voters_electionId_college_hasVoted_idx" ON "eligible_voters"("electionId", "college", "hasVoted");

-- CreateIndex
CREATE INDEX "eligible_voters_electionId_votedAt_idx" ON "eligible_voters"("electionId", "votedAt");

-- CreateIndex
CREATE INDEX "audit_logs_electionId_timestamp_idx" ON "audit_logs"("electionId", "timestamp");
