-- Whether the public site may show how many of this ticket are left.
ALTER TABLE "tickets" ADD COLUMN "show_remaining" BOOLEAN NOT NULL DEFAULT true;
