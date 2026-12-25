ALTER TYPE "appointment_status" ADD VALUE 'NO_SHOW';
CREATE TYPE "cancellation_reason" AS ENUM ('BUSINESS_CLOSED');

-- Leave the reason unknown for cancellations recorded before this migration.
ALTER TABLE "appointments"
  ADD COLUMN "cancellation_reason" "cancellation_reason",
  ADD COLUMN "no_show_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "appointments_reason_only_when_cancelled"
    CHECK ("cancellation_reason" IS NULL OR "status" = 'CANCELLED'),
  ADD CONSTRAINT "appointments_no_show_at_matches_status"
    CHECK (("status" = 'NO_SHOW') = ("no_show_at" IS NOT NULL)),
  ADD CONSTRAINT "appointments_no_show_after_end"
    CHECK ("no_show_at" IS NULL OR "no_show_at" >= "ends_at");
