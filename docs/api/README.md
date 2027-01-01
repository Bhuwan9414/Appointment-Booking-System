# Appointment Booking API

## Postman setup

1. Set the Postman environment variable `baseUrl` to `http://localhost:3000`. Use the port from your `.env` if it differs.
2. For requests with a JSON body, choose **Body → raw → JSON**. Postman sets `Content-Type: application/json`.
3. Keep Postman's cookie jar enabled and use the same hostname for all requests. Register or log in first so Postman can store the `access_token` and `refresh_token` cookies. Set **Authorization** to **No Auth** because the API reads cookies.

Use the [backend setup guide](../../SETUP.md) to start the API and prepare PostgreSQL. The health endpoint checks whether the API responds. Auth flows that read or write accounts or sessions need the migrated database.

## Endpoints

In development, open [the customer preview](http://localhost:3000/ui-preview.html) after starting `npm run dev`. It uses `bhuwan-salon` by default. To test another business, append `?slug=priya-salon` with its actual slug. Customer bookings are saved in the development database. The owner tab uses sample data.

| Method | Postman URL | Body | Cookie required | Success |
| --- | --- | --- | --- | --- |
| GET | `{{baseUrl}}/health` | None | None | `200` |
| GET | `{{baseUrl}}/api/public/businesses/{{slug}}` | None | None | `200` |
| GET | `{{baseUrl}}/api/public/businesses/{{slug}}/availability?serviceId={{serviceId}}&date={{date}}` | None | None | `200` |
| POST | `{{baseUrl}}/api/public/businesses/{{slug}}/appointments` | Service, start, contact details and request UUID | None | `201` or `200` on retry |
| POST | `{{baseUrl}}/api/auth/register` | `name`, `email`, `password` | None | `201` |
| POST | `{{baseUrl}}/api/auth/login` | `email`, `password` | None | `200` |
| GET | `{{baseUrl}}/api/auth/me` | None | `access_token` | `200` |
| POST | `{{baseUrl}}/api/auth/refresh` | None | `refresh_token` | `204` |
| POST | `{{baseUrl}}/api/auth/logout` | None | Optional `refresh_token` | `204` |

| Business profile method | Postman URL | Body | Cookie required | Success |
| --- | --- | --- | --- | --- |
| POST | `{{baseUrl}}/api/businesses/me` | `name`, `slug`, `timeZone` | `access_token` | `201` |
| GET | `{{baseUrl}}/api/businesses/me` | None | `access_token` | `200` |
| PATCH | `{{baseUrl}}/api/businesses/me` | `name` or `timeZone` or both | `access_token` | `200` |

| Service method | Postman URL | Body | Cookie required | Success |
| --- | --- | --- | --- | --- |
| POST | `{{baseUrl}}/api/businesses/me/services` | `name`, `durationMinutes` | `access_token` | `201` |
| GET | `{{baseUrl}}/api/businesses/me/services` | None | `access_token` | `200` |
| PATCH | `{{baseUrl}}/api/businesses/me/services/{{serviceId}}` | Any of `name`, `durationMinutes`, `isActive` | `access_token` | `200` |

| Availability method | Postman URL | Body | Cookie required | Success |
| --- | --- | --- | --- | --- |
| GET | `{{baseUrl}}/api/businesses/me/working-hours` | None | `access_token` | `200` |
| PUT | `{{baseUrl}}/api/businesses/me/working-hours` | `workingHours` | `access_token` | `200` |
| GET | `{{baseUrl}}/api/businesses/me/time-off` | None | `access_token` | `200` |
| GET | `{{baseUrl}}/api/businesses/me/time-off/review?date={{date}}` | None | `access_token` | `200` |
| POST | `{{baseUrl}}/api/businesses/me/time-off` | `date`, optional `reason` and `cancelAppointmentIds` | `access_token` | `201` |
| PATCH | `{{baseUrl}}/api/businesses/me/appointments/{{appointmentId}}/status` | `status` | `access_token` | `200` |
| DELETE | `{{baseUrl}}/api/businesses/me/time-off/{{timeOffId}}` | None | `access_token` | `204` |

### Health

`GET {{baseUrl}}/health` returns `200 OK` with this body.

```json
{
  "status": "ok"
}
```

### Open a business's booking page

Send `GET {{baseUrl}}/api/public/businesses/{{slug}}` with **No Auth** and **Body → none**. It returns `200 OK` with the business and its active services sorted by name. Use a service's `id` as `serviceId` when checking available times.

```json
{
  "business": { "name": "Priya Salon", "slug": "priya-salon", "timeZone": "Asia/Kolkata" },
  "services": [
    { "id": "20c9ebf0-50ab-4099-82b3-f54f88a55927", "name": "Haircut", "durationMinutes": 30 }
  ]
}
```

- `"services": []` means the business has no active services.
- `400` means the slug format is invalid.
- `404` means no business uses that slug.

### Check available appointment times

Use **GET** with **No Auth** and **Body → none**. For a local test, copy the slug from your business profile and the ID of an active service from the owner services list. Pick an open date in the business's time zone.

```http
GET {{baseUrl}}/api/public/businesses/{{slug}}/availability?serviceId={{serviceId}}&date=2030-01-07
```

Suppose a salon opens Monday from 10:00 to 12:00, has an 11:00–11:30 appointment, and the customer wants a 45-minute service. The response is `200 OK` with the following starts.

```json
{
  "date": "2030-01-07",
  "timeZone": "Asia/Kolkata",
  "slots": ["2030-01-07T10:00:00+05:30", "2030-01-07T10:15:00+05:30"]
}
```

Starts are spaced every 15 minutes from opening. Each timestamp includes its UTC offset so repeated times during daylight-saving changes stay distinct. Checking availability does not reserve a slot.

- `200` with `"slots": []` means the day is closed, has passed, or has no remaining time that fits the service.
- `400` means the slug, service UUID or calendar date (`YYYY-MM-DD`) is invalid.
- `404` means the business or service is unknown, the service belongs to another business, or it is inactive.

### Confirm a customer booking

Send `POST {{baseUrl}}/api/public/businesses/{{slug}}/appointments` with **No Auth** and **Body → raw → JSON**. Copy the active service ID and one full start timestamp from the availability request. The server calculates the end using the current service duration.

```json
{
  "serviceId": "20c9ebf0-50ab-4099-82b3-f54f88a55927",
  "startsAt": "2030-01-07T10:00:00+05:30",
  "customerName": "Priya Sharma",
  "customerEmail": "priya@example.com",
  "customerPhone": "+91 98765 43210",
  "idempotencyKey": "f4c75590-9b21-43db-b59e-29d3ee1363ad"
}
```

Use a name of 1–100 characters and a valid email. Phone is optional. If supplied, include 7–15 digits. Send the start with seconds and its UTC offset or `Z`. Generate a fresh UUID for each new booking attempt and save it before sending.

Example `201 Created` for a 30-minute service. The confirmation uses UTC. The start below is the same instant as 10 AM in India.

```json
{
  "appointment": {
    "id": "b4607446-c66c-47c5-aaac-5f313daae924",
    "serviceId": "20c9ebf0-50ab-4099-82b3-f54f88a55927",
    "startsAt": "2030-01-07T04:30:00.000Z",
    "endsAt": "2030-01-07T05:00:00.000Z",
    "status": "CONFIRMED"
  }
}
```

- **Lost the response?** Send the same body again, including the same `idempotencyKey`. A matching retry returns `200 OK` with the original appointment ID and its current status. In Postman, keep the UUID fixed across retries.
- **Changed the details?** Reusing a saved key for different details returns `409`. Use a new key for a new booking.
- **Slot unavailable?** A taken, past, closed or off-schedule start returns `409`. Refresh availability and let the customer choose again.
- Invalid fields or a missing key return `400`. An unknown business or unavailable service returns `404`.

### Register an owner

Send this JSON to `POST {{baseUrl}}/api/auth/register`.

```json
{
  "name": "Priya Sharma",
  "email": "priya@example.com",
  "password": "DemoPass!123"
}
```

- `name` must be 1–100 characters after trimming.
- `email` must be valid. The server trims and lowercases it.
- `password` must have at least 8 characters, an uppercase letter, and a special character. The maximum is 72 bytes.

A successful registration returns `201 Created`, sets both session cookies, and returns the new owner.

```json
{
  "owner": {
    "id": "06b99603-e347-49a5-8dc5-d3ad57268326",
    "name": "Priya Sharma",
    "email": "priya@example.com"
  }
}
```

An existing email returns `409 Conflict`. Use a fresh email for another registration or use login with the existing account.

### Log in

Send this JSON to `POST {{baseUrl}}/api/auth/login` after registering the account.

```json
{
  "email": "priya@example.com",
  "password": "DemoPass!123"
}
```

Login returns `200 OK` with the same `owner` response shape as registration and sets both session cookies. Invalid credentials return `401 Unauthorized`.

### Get the signed-in owner

Send `GET {{baseUrl}}/api/auth/me` after registering or logging in. It returns `200 OK` with the same `owner` response shape. An absent, expired, or invalid access cookie returns `401 Unauthorized`.

### Refresh the session

Send `POST {{baseUrl}}/api/auth/refresh` with **Body → none**. A successful response is `204 No Content` and replaces both cookies. The access token lasts 15 minutes and the refresh token lasts 7 days. Let Postman save the new cookies from the response. If refresh returns `401 Unauthorized`, log in again.

### Log out

Send `POST {{baseUrl}}/api/auth/logout` with **Body → none**. It revokes the session associated with the refresh cookie when one is supplied, clears both cookies, and returns `204 No Content`. Calling logout without a session also returns `204`.

## Owner business profile

Register or log in first. All three requests use the owner identified by the access cookie. Missing or expired access cookies return `401`.

### Create a profile

Send this JSON to `POST {{baseUrl}}/api/businesses/me`.

```json
{
  "name": "Priya Salon",
  "slug": "priya-salon",
  "timeZone": "Asia/Kolkata"
}
```

Use a name of 1–100 characters after trimming, a slug of lowercase letters or digits separated by optional single hyphens, and a named IANA time zone. The slug stays fixed so the future booking link stays valid. An existing profile for this owner or a slug already in use returns `409`.

Example `201 Created` response:

```json
{
  "business": {
    "id": "06b99603-e347-49a5-8dc5-d3ad57268326",
    "name": "Priya Salon",
    "slug": "priya-salon",
    "timeZone": "Asia/Kolkata"
  }
}
```

### Read or edit your profile

Send `GET {{baseUrl}}/api/businesses/me` with **Body → none** to retrieve your profile. To edit it, send one or both editable fields to `PATCH {{baseUrl}}/api/businesses/me`.

```json
{
  "name": "Priya Hair Studio"
}
```

Both return `200 OK` with the business object shown above and `404` if the signed-in owner has no profile. Invalid fields, an empty update, and attempts to set `ownerId` or change the slug return `400`.

## Owner services

Log in as the business owner and create a business profile before using these endpoints.

### Create a service

Send this JSON to `POST {{baseUrl}}/api/businesses/me/services`. Use a name of 1–100 characters after trimming and a positive whole number of minutes. New services start active.

```json
{ "name": "Haircut", "durationMinutes": 30 }
```

The response is `201 Created` with the saved service. Save its `id` as the Postman variable `serviceId` for editing.

```json
{
  "service": {
    "id": "20c9ebf0-50ab-4099-82b3-f54f88a55927",
    "name": "Haircut",
    "durationMinutes": 30,
    "isActive": true
  }
}
```

### List services

Send `GET {{baseUrl}}/api/businesses/me/services` with **Body → none**. The `200 OK` response contains a `services` array sorted by name. Each entry has the fields shown above. This owner view includes inactive services. A new business receives `{"services":[]}`.

### Edit or deactivate a service

Send a partial update to `PATCH {{baseUrl}}/api/businesses/me/services/{{serviceId}}`. For example, send `{"durationMinutes":45}` to change the duration, or send this body to deactivate it.

```json
{ "isActive": false }
```

The `200 OK` response contains the updated `service`. Send `{"isActive":true}` to reactivate it. Existing appointments keep their stored end times and service reference.

All three endpoints require a valid access cookie (`401`) and an existing business profile (`404`). An invalid body or malformed service ID returns `400`. Updating an unknown service or one belonging to another business returns `404`.

## Owner availability

Log in as the business owner and create a business profile before using these endpoints. All times and dates are in the business's own time zone.

### Set working hours

Send the whole week to `PUT {{baseUrl}}/api/businesses/me/working-hours`. This replaces the previous schedule. A weekday that is left out is closed, and an empty list closes every day.

```json
{
  "workingHours": [
    { "weekday": 1, "opensAt": "09:00", "closesAt": "18:00" },
    { "weekday": 2, "opensAt": "10:00", "closesAt": "16:30" }
  ]
}
```

- `weekday` runs from 0 (Sunday) to 6 (Saturday) and can appear only once.
- Times use the 24-hour `HH:MM` format. Closing must be after opening. Use `24:00` to close at midnight.

The `200 OK` response contains the saved `workingHours` sorted by weekday. `GET` on the same URL returns the same shape. Changing the hours does not affect existing appointments.

### Review earlier appointments before closing today

Set `date` to today's date in the business time zone (`YYYY-MM-DD`). Send `GET {{baseUrl}}/api/businesses/me/time-off/review?date={{date}}` with **Body → none**. The response lists this owner's confirmed appointments that have started today, including any still in progress. Times are UTC. A different date returns `400`.

```json
{
  "appointments": [
    {
      "id": "987b21c2-d268-4177-9284-df65cb397001",
      "customerName": "Priya Sharma",
      "startsAt": "2027-01-26T04:30:00.000Z",
      "endsAt": "2027-01-26T05:00:00.000Z"
    }
  ]
}
```

### Add a day off

Send this JSON to `POST {{baseUrl}}/api/businesses/me/time-off`. `reason` is optional, up to 200 characters.

```json
{ "date": "2027-01-26", "reason": "Republic Day" }
```

**Future confirmed appointments on that local date are cancelled automatically.** If the business closed earlier today, include only the IDs from the review that the business could not serve. Replace the example date and ID with today's local date and a real ID.

```json
{
  "date": "2027-01-26",
  "reason": "Salon closed for repairs",
  "cancelAppointmentIds": ["987b21c2-d268-4177-9284-df65cb397001"]
}
```

Omitting the list preserves all earlier and ongoing appointments. Each cancellation records `BUSINESS_CLOSED`. The response counts both automatic and selected cancellations. Customers are not notified yet.

```json
{
  "timeOff": {
    "id": "5b0f7c3e-54a5-4c55-9a0e-0a4f0f6c2b11",
    "date": "2027-01-26",
    "reason": "Republic Day"
  },
  "cancelledAppointments": 2
}
```

A past date or duplicate IDs return `400`. A duplicate closure or an ineligible selection returns `409` and rolls back the entire request. Refresh the review before retrying.

### List or remove days off

`GET {{baseUrl}}/api/businesses/me/time-off` returns a `timeOff` array sorted by date. `DELETE {{baseUrl}}/api/businesses/me/time-off/{{timeOffId}}` reopens the day and returns `204 No Content`. Appointments cancelled earlier stay cancelled.

### Record attendance

After the scheduled end, send `PATCH {{baseUrl}}/api/businesses/me/appointments/{{appointmentId}}/status` with the appointment ID from the review. Use `NO_SHOW` when the business was open and the customer missed the appointment. Use `COMPLETED` when the customer was served.

```json
{ "status": "NO_SHOW" }
```

Example `200 OK` response

```json
{
  "appointment": {
    "id": "987b21c2-d268-4177-9284-df65cb397001",
    "status": "NO_SHOW",
    "noShowAt": "2027-01-26T05:10:00.000Z",
    "completedAt": null
  }
}
```

Only confirmed appointments can receive an outcome. Early or repeated updates return `409`. Unknown appointments and appointments belonging to another owner return `404`.

All owner scheduling endpoints require a valid access cookie (`401`) and an existing business profile (`404`). An invalid body or malformed ID returns `400`. Removing an unknown day off or one belonging to another business returns `404`.

## Common errors

Errors use an `error.message` field. Request validation errors return `400 Bad Request` and include field-level details.

```json
{
  "error": {
    "message": "Invalid request data",
    "details": [
      {
        "field": "password",
        "message": "Password must be at least 8 characters"
      }
    ]
  }
}
```

Register and login share a limit of 10 requests per IP address per 15 minutes outside the test environment. After the limit is reached, they return `429 Too Many Requests`.

## Keeping this reference current

When adding or changing a route, update this README in the same change. Include its method, full path, required cookies or headers, example request body, success status and response, and expected errors.
