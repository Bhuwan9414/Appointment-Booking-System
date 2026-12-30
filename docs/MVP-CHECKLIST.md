# Appointment Booking System MVP checklist

**Current milestone — customer booking.** Customers can check times and confirm an appointment. Next, verify the flow in Postman and add the owner's appointment list. Keep request examples in the [API guide](api/README.md).

## Already implemented

- [x] Owner registration, login, session refresh, logout and protected routes.
- [x] One business per owner with a unique slug and business time zone.
- [x] Service creation, listing, duration changes and deactivation.
- [x] Weekly working hours, days off and same-day closure review.
- [x] Owner actions for completed appointments, no-shows and closure cancellations.
- [x] PostgreSQL migrations, overlap protection and a unique booking request key per business.
- [x] Integration test setup, API health endpoint and local PostgreSQL in Docker Compose.

## 1. Calculate available times

- [x] Offer starts every 15 minutes from opening.
- [ ] Decide how far ahead to book and whether a minimum lead time applies.
- [x] Write tests for a service that fits exactly, one that runs past closing, and one that overlaps another appointment.
- [x] Write a TypeScript function that generates valid starts from working hours, service duration and occupied intervals.
- [x] Load the selected business's active service, local working hours, time off and appointments. Exclude past starts and let cancelled bookings free their slots.
- [x] Test local midnight, closing at 24:00, daylight-saving transitions, and a start exactly when another booking ends.

**Check:** With 10:00–12:00 hours, an 11:00–11:30 booking and 15-minute starts, a 45-minute service has exactly two options, 10:00 and 10:15.

## 2. Let customers book without an account

- [x] Look up a public business by slug and list only its active services.
- [x] Return available starts for a service and date. Test that responses exclude owner and customer private data.
- [x] Validate customer contact details and the chosen start. Derive the end time from the saved service duration.
- [x] Recheck the service, schedule, time off and conflicts when saving. Coordinate concurrent schedule changes and booking requests.
- [x] Translate a PostgreSQL overlap rejection into a clear conflict response. Test two simultaneous requests for the same slot.
- [x] Use the existing idempotency key to return the original booking on retry. Reject the same key with different booking details.
- [ ] Document the public endpoints and verify the whole flow in Postman.

**Check:** Two customers compete for one slot. Exactly one booking succeeds. Retrying the successful request returns the same appointment ID.

## 3. Let owners manage appointments

- [ ] List appointments by date and status, including upcoming, cancelled, completed and missed visits.
- [ ] Let owners cancel a single confirmed appointment and record when and why it was cancelled.
- [ ] Define what happens to existing bookings when hours, services or the business time zone change.
- [ ] Test that another owner cannot read or change a booking. Verify that cancelling frees a slot only when the business is open.

## 4. Send confirmations and reminders

- [ ] Configure Redis, BullMQ, an email provider and a worker.
- [ ] Reliably hand off notification jobs after a booking commits, including recovery if the queue is unavailable.
- [ ] Send confirmations and schedule reminders. Decide how to handle bookings made close to the start time.
- [ ] Recheck status before sending, skip cancelled bookings, retry temporary failures and handle duplicate jobs.
- [ ] Test worker restarts, failed sends, cancellations and retries while preserving the saved booking.

## 5. Build the minimal frontend

- [ ] Build the public booking page with service, date, available times, contact form and confirmation.
- [ ] Handle a slot being taken during checkout and a lost response on submission.
- [ ] Build owner login, business setup, service and schedule screens, and a shareable booking link.
- [ ] Build the owner appointment list, attendance actions and closure review.

## 6. Prepare for a pilot

- [ ] Guard the test setup against targeting the development database before migrations or table cleanup.
- [ ] Reconcile README progress and setup instructions with the code, including the access-token lifetime in the API guide.
- [ ] Add structured logs, dependency readiness checks and a review of authentication, rate limits and customer privacy.
- [ ] Run type checks, lint, build and tests against PostgreSQL in CI.
- [ ] Package and deploy the API, worker and frontend. Verify migrations and environment settings on a fresh deployment.
- [ ] Have an owner share a link and a customer book independently. Verify the owner sees it and the customer receives the emails. Record pilot feedback.

## After the MVP

Customer self-service cancellation and rescheduling, multiple staff, buffers, calendar sync and additional notification channels can wait until the pilot.
