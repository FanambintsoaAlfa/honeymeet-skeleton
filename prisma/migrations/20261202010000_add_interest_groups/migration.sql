CREATE TABLE "InterestGroup" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "interest" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "InterestGroup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterestGroupMember" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'MEMBER',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InterestGroupMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InterestGroup_name_interest_key"
ON "InterestGroup" ("name", "interest");

CREATE INDEX "InterestGroup_interest_isActive_idx"
ON "InterestGroup" ("interest", "isActive");

CREATE UNIQUE INDEX "InterestGroupMember_groupId_userId_key"
ON "InterestGroupMember" ("groupId", "userId");

CREATE INDEX "InterestGroupMember_userId_idx"
ON "InterestGroupMember" ("userId");

ALTER TABLE "InterestGroup"
ADD CONSTRAINT "InterestGroup_creatorId_fkey"
FOREIGN KEY ("creatorId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InterestGroupMember"
ADD CONSTRAINT "InterestGroupMember_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "InterestGroup"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InterestGroupMember"
ADD CONSTRAINT "InterestGroupMember_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
