ALTER TABLE "sessions" ADD COLUMN "valid_until" TIMESTAMPTZ(6);

UPDATE "sessions"
SET "valid_until" = "start_at";

ALTER TABLE "sessions"
ALTER COLUMN "valid_until" SET NOT NULL;
