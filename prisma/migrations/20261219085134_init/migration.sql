-- CreateEnum
CREATE TYPE "appointment_status" AS ENUM ('CONFIRMED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "owners" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "owners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "businesses" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "working_hours" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_at_minutes" INTEGER NOT NULL,
    "closes_at_minutes" INTEGER NOT NULL,

    CONSTRAINT "working_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_off" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,

    CONSTRAINT "time_off_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "customer_name" TEXT NOT NULL,
    "customer_email" TEXT NOT NULL,
    "customer_phone" TEXT,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "appointment_status" NOT NULL DEFAULT 'CONFIRMED',
    "idempotency_key" UUID NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "owners_email_key" ON "owners"("email");

-- CreateIndex
CREATE UNIQUE INDEX "businesses_owner_id_key" ON "businesses"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "businesses_slug_key" ON "businesses"("slug");

-- CreateIndex
CREATE INDEX "services_business_id_idx" ON "services"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "services_id_business_id_key" ON "services"("id", "business_id");

-- CreateIndex
CREATE UNIQUE INDEX "working_hours_business_id_weekday_key" ON "working_hours"("business_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "time_off_business_id_date_key" ON "time_off"("business_id", "date");

-- CreateIndex
CREATE INDEX "appointments_business_id_starts_at_idx" ON "appointments"("business_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_business_id_idempotency_key_key" ON "appointments"("business_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_off" ADD CONSTRAINT "time_off_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_service_id_business_id_fkey" FOREIGN KEY ("service_id", "business_id") REFERENCES "services"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written rules. Prisma's schema language cannot express these, so they
-- live only in this migration. Prisma leaves them alone in later migrations.
-- ---------------------------------------------------------------------------

-- Emails are stored lowercase and trimmed, so the unique index on email also
-- rejects "Priya@x.com" when "priya@x.com" already exists.
ALTER TABLE "owners" ADD CONSTRAINT "owners_email_normalized"
  CHECK ("email" = lower(btrim("email")));

-- Booking-link slugs: lowercase letters and digits in groups joined by single
-- hyphens, e.g. "priya-salon". No spaces, capitals or leading/trailing hyphens.
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_slug_format"
  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Services must take some time.
ALTER TABLE "services" ADD CONSTRAINT "services_duration_positive"
  CHECK ("duration_minutes" > 0);

-- Weekday 0-6, and the business opens before it closes, within one day.
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_weekday_range"
  CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_valid_block"
  CHECK ("opens_at_minutes" >= 0
     AND "opens_at_minutes" < "closes_at_minutes"
     AND "closes_at_minutes" <= 1440);

-- An appointment ends after it starts.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_ends_after_start"
  CHECK ("ends_at" > "starts_at");

-- The timestamps match the status: cancelled_at is set exactly when the
-- appointment is CANCELLED, completed_at exactly when it is COMPLETED.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_cancelled_at_matches_status"
  CHECK (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL));
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_completed_at_matches_status"
  CHECK (("status" = 'COMPLETED') = ("completed_at" IS NOT NULL));

-- An appointment can only be completed once it has started.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_completed_after_start"
  CHECK ("completed_at" IS NULL OR "completed_at" >= "starts_at");

-- No double booking: two appointments of the same business that are not
-- cancelled may not overlap. '[)' makes the range half-open, so one booking can
-- end at 11:30 and the next start at 11:30. btree_gist lets the GiST index
-- compare business_id with = alongside the range overlap operator &&.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "business_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" <> 'CANCELLED');
