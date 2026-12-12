ALTER TABLE "ResidentProfile"
ADD COLUMN IF NOT EXISTS "streetAddressEncrypted" TEXT;

UPDATE "ResidentProfile"
SET "streetAddressEncrypted" = "addressEncrypted"
WHERE "streetAddressEncrypted" IS NULL
  AND "addressEncrypted" IS NOT NULL;

ALTER TABLE "ResidentProfile"
DROP COLUMN "addressEncrypted",
DROP COLUMN "houseNumberEncrypted",
DROP COLUMN "provinceEncrypted",
DROP COLUMN "postalCodeEncrypted",
DROP COLUMN "streetEncrypted",
DROP COLUMN "sitio";

DROP INDEX IF EXISTS "ResidentProfile_sitio_idx";

ALTER TABLE "StaffProfile"
ADD COLUMN "firstNameEncrypted" TEXT,
ADD COLUMN "middleNameEncrypted" TEXT,
ADD COLUMN "lastNameEncrypted" TEXT;

UPDATE "StaffProfile"
SET "firstNameEncrypted" = "fullNameEncrypted";

ALTER TABLE "StaffProfile"
ALTER COLUMN "firstNameEncrypted" SET NOT NULL,
DROP COLUMN "fullNameEncrypted";
