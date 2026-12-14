-- Price before discount, shown struck through on the website. Null = no discount.
ALTER TABLE "tickets" ADD COLUMN "original_price" DECIMAL(12,2);
