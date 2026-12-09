-- Dates picked on the admin calendar, shown to buyers as the pass's valid dates.
ALTER TABLE "tickets" ADD COLUMN "valid_dates" DATE[] DEFAULT ARRAY[]::DATE[];
