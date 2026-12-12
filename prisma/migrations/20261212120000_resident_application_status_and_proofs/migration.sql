ALTER TABLE "User"
ADD COLUMN "reviewMessage" VARCHAR(1000);

CREATE TABLE "ResidentApplicationProof" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResidentApplicationProof_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ResidentApplicationProof_objectKey_key"
ON "ResidentApplicationProof"("objectKey");

CREATE INDEX "ResidentApplicationProof_userId_status_idx"
ON "ResidentApplicationProof"("userId", "status");

ALTER TABLE "ResidentApplicationProof"
ADD CONSTRAINT "ResidentApplicationProof_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'konek_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ResidentApplicationProof" TO konek_app';
  END IF;
END
$$;

ALTER TABLE "ResidentApplicationProof" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ResidentApplicationProof" FORCE ROW LEVEL SECURITY;

CREATE POLICY "resident_application_proof_owner_or_staff" ON "ResidentApplicationProof"
  USING (
    "userId"::text = current_setting('app.current_user_id', true)
    OR current_setting('app.current_user_role', true) IN ('STAFF', 'ADMIN')
  )
  WITH CHECK (
    (
      "userId"::text = current_setting('app.current_user_id', true)
      AND current_setting('app.current_user_role', true) = 'RESIDENT'
    )
    OR current_setting('app.current_user_role', true) IN ('STAFF', 'ADMIN')
  );
