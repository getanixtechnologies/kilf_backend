-- Guests can sign in with Google: password becomes optional, Google account id is stored.
ALTER TABLE "guests" ALTER COLUMN "password_hash" DROP NOT NULL;
ALTER TABLE "guests" ADD COLUMN "google_id" TEXT;
CREATE UNIQUE INDEX "guests_google_id_key" ON "guests"("google_id");
