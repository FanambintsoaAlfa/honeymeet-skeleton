ALTER TABLE "Transaction"
ADD COLUMN IF NOT EXISTS "papiReference" TEXT,
ADD COLUMN IF NOT EXISTS "papiPaymentId" TEXT,
ADD COLUMN IF NOT EXISTS "papiNotificationToken" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Transaction_papiReference_key"
ON "Transaction"("papiReference");

CREATE UNIQUE INDEX IF NOT EXISTS "Transaction_papiPaymentId_key"
ON "Transaction"("papiPaymentId");
