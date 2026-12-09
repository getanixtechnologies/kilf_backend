-- GenZ registration types are tickets flagged is_genz.
ALTER TABLE "tickets" ADD COLUMN "is_genz" BOOLEAN NOT NULL DEFAULT false;

-- GenZ page sign-ups, one per booking.
CREATE TABLE "genz_registrations" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "college" TEXT NOT NULL,
    "categories" TEXT[],
    "consent_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "genz_registrations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "genz_registrations_booking_id_key" ON "genz_registrations"("booking_id");
CREATE INDEX "genz_registrations_ticket_id_idx" ON "genz_registrations"("ticket_id");
CREATE INDEX "genz_registrations_email_idx" ON "genz_registrations"("email");
CREATE INDEX "genz_registrations_college_idx" ON "genz_registrations"("college");
CREATE INDEX "genz_registrations_created_at_idx" ON "genz_registrations"("created_at");

ALTER TABLE "genz_registrations" ADD CONSTRAINT "genz_registrations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "genz_registrations" ADD CONSTRAINT "genz_registrations_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
