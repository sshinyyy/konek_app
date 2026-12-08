ALTER TABLE "ResidentProfile"
ADD COLUMN "streetAddressEncrypted" TEXT,
ADD COLUMN "sitio" VARCHAR(100);

CREATE INDEX "ResidentProfile_sitio_idx" ON "ResidentProfile"("sitio");

ALTER TABLE "DocumentRequest"
ADD CONSTRAINT "DocumentRequest_decidedById_fkey"
FOREIGN KEY ("decidedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "DocumentRequest_decidedById_submittedAt_idx"
ON "DocumentRequest"("decidedById", "submittedAt");
