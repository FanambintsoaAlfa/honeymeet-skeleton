ALTER TABLE "Match"
ADD COLUMN IF NOT EXISTS "user1SeenAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "user2SeenAt" TIMESTAMP(3);

UPDATE "Match"
SET
  "user1SeenAt" = COALESCE("user1SeenAt", "createdAt"),
  "user2SeenAt" = COALESCE("user2SeenAt", "createdAt")
WHERE "user1SeenAt" IS NULL OR "user2SeenAt" IS NULL;
