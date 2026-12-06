UPDATE "User"
SET "phone" = CASE
  WHEN btrim("phone") LIKE '+%' THEN '+' || regexp_replace(btrim("phone"), '[^0-9]', '', 'g')
  WHEN regexp_replace(btrim("phone"), '[^0-9]', '', 'g') LIKE '261%' THEN '+' || regexp_replace(btrim("phone"), '[^0-9]', '', 'g')
  WHEN regexp_replace(btrim("phone"), '[^0-9]', '', 'g') LIKE '0%' THEN '+261' || substr(regexp_replace(btrim("phone"), '[^0-9]', '', 'g'), 2)
  ELSE '+' || regexp_replace(btrim("phone"), '[^0-9]', '', 'g')
END
WHERE "phone" IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "phone" IS NOT NULL
    GROUP BY regexp_replace(btrim("phone"), '[^0-9+]', '', 'g')
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized phone numbers detected. Run db:check-duplicates and resolve conflicts manually.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_normalized_key"
ON "User" (regexp_replace(btrim("phone"), '[^0-9+]', '', 'g'))
WHERE "phone" IS NOT NULL;
