UPDATE "ResidentProfile"
SET "firstNameEncrypted" = "fullNameEncrypted"
WHERE "lastNameEncrypted" IS NULL;

ALTER TABLE "ResidentProfile"
DROP COLUMN "fullNameEncrypted";
