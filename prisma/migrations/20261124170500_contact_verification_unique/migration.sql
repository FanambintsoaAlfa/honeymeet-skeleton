DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "email" IS NOT NULL
    GROUP BY lower(btrim("email"))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized emails detected. Run db:check-identity-duplicates and resolve conflicts manually.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "phone" IS NOT NULL
    GROUP BY regexp_replace(btrim("phone"), '[^0-9+]', '', 'g')
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized phone numbers detected. Run db:check-identity-duplicates and resolve conflicts manually.';
  END IF;
END $$;

UPDATE "User"
SET "email" = lower(btrim("email"))
WHERE "email" IS NOT NULL
  AND "email" <> lower(btrim("email"));

ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "phoneVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_email_normalized_key"
ON "User" (lower(btrim("email")))
WHERE "email" IS NOT NULL;

DO $$
BEGIN
  CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'PHONE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "ContactVerificationCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "channel" "VerificationChannel" NOT NULL,
  "destination" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContactVerificationCode_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContactVerificationCode_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ContactVerificationCode_userId_channel_createdAt_idx"
ON "ContactVerificationCode"("userId", "channel", "createdAt");

CREATE INDEX IF NOT EXISTS "ContactVerificationCode_destination_channel_createdAt_idx"
ON "ContactVerificationCode"("destination", "channel", "createdAt");
