# Appointment Booking System

A multi-business appointment scheduling platform for small service-based businesses.

**Project status:** Planning — features and engineering capabilities described below are planned, not yet implemented.

## 1. Project overview

The Appointment Booking System enables businesses to publish their services and availability through a unique, shareable booking link. Customers can open the link, select a service and an available time, and book an appointment without calling or messaging the business.

The platform will manage booking conflicts, appointment confirmations and scheduled reminders. Every business will manage its own schedule independently through a single shared application.

Example booking links (illustrative):

- `/book/urban-cuts`
- `/book/fit-studio`

The initial release will focus on a small, functional, reliable product rather than a large feature set.

## 2. Problem statement

Small businesses such as salons, personal trainers, tutors and independent consultants may manage appointments manually through calls, messages or notebooks. This can result in:

- Repeated conversations about available times.
- Conflicting bookings or inaccurate availability information.
- Customers waiting unnecessarily or forgetting appointments.
- Difficulty organizing and maintaining a daily appointment schedule.
- Lost booking opportunities when the owner is unavailable to respond.

**Proposed solution:** Provide a simple self-service booking platform that lets customers check availability and book appointments online while giving business owners control over their schedules.

These pain points are hypotheses. Before treating the product as validated, speak to potential users and establish whether the current workflow causes problems they would actually use this application to solve.

## 3. Project goals

### Product goals

- Make booking an appointment simple without requiring customers to install an application.
- Reduce manual scheduling and repetitive communication.
- Prevent overlapping appointments for the same business resource.
- Provide accurate availability based on working hours, existing bookings and service duration.
- Send confirmation and reminder emails.
- Give owners a clear view of upcoming appointments.
- Deploy a usable MVP and collect feedback from a small group of real users.

### Engineering and learning goals

This is the first project being built from scratch with TypeScript. It is intended to strengthen existing backend knowledge and develop practical experience with new engineering concepts.

- Write maintainable, type-safe Node.js APIs using strict TypeScript and runtime validation.
- Design a relational database and apply schema changes using migrations.
- Use Prisma while retaining the ability to reason about SQL, indexes, constraints and transactions.
- Build resource scheduling and time-interval overlap logic.
- Prevent race conditions and duplicate bookings under concurrent requests.
- Learn background jobs, BullMQ workers, delayed jobs, retries and idempotency.
- Test business logic, real database operations and failure scenarios.
- Introduce structured logging, health checks, containerization and CI/CD.
- Practice independent design decisions, debugging, trade-off analysis and documentation.

The goal is to build a portfolio project whose engineering decisions can be explained confidently, not to use every technology for its own sake.

## 4. Target users

| User | Needs |
| --- | --- |
| Business owner | Configure availability, publish services, share booking links and manage appointments. |
| Customer | See available times, book a service easily and receive confirmations and reminders. |

The first MVP assumes each business can serve only one customer at a time. This simplifies resource scheduling while still introducing meaningful concurrency challenges. Multiple employees and independent resources may be supported later.

## 5. MVP features

### Business owner

- [ ] Register and sign in securely.
- [ ] Create and manage a business profile with a unique booking link.
- [ ] Define working days, opening hours and closing hours.
- [ ] Configure non-working days or holidays.
- [ ] Create and manage services, including the duration of each service.
- [ ] View upcoming, cancelled and completed appointments.
- [ ] Cancel appointments and mark them as completed.

### Customer

- [ ] Open a business-specific booking page without creating an account.
- [ ] View services and select a date.
- [ ] View available time slots for the chosen service.
- [ ] Provide necessary contact details and confirm the appointment.
- [ ] Receive a booking confirmation email.
- [ ] Receive an email reminder before the appointment.

Customer self-service cancellation and rescheduling can be added after the initial booking flow is stable. Public availability must never expose other customers' personal details.

## 6. User flows

### Business setup

1. The owner signs up and creates a business profile.
2. The owner configures working days, hours and service durations.
3. The system generates a business-specific booking link.
4. The owner shares the link with customers.
5. The owner manages appointments through a simple dashboard.

### Customer booking

1. The customer opens the business's booking link.
2. The customer chooses a service and date.
3. The backend calculates available start times for the selected service.
4. The customer chooses a time and enters contact details.
5. The backend validates availability again and creates the booking atomically.
6. After a successful database commit, the system arranges a confirmation and reminder job.
7. A background worker sends the emails independently of the booking request.

A notification failure should not undo a successfully created appointment. Reliable job handoff and retry handling will be designed during implementation.

## 7. Core business rules and engineering challenges

### Dynamic availability

Availability must account for working hours, holidays, service duration, existing appointments and past time slots. A service must fit entirely within the available period.

For example, given an existing appointment from 11:00 AM to 11:30 AM, a 60-minute service requested for 10:30 AM must be rejected because it overlaps.

Represent appointment intervals as half-open ranges: the start is included and the end is excluded. A booking ending at 11:30 AM can therefore be followed by one starting at 11:30 AM, assuming no buffer time is required.

### Concurrent bookings and data consistency

Two customers may see the same slot as available and attempt to book it at the same time. A simple availability check followed by an insert is insufficient because both requests could pass the check.

The booking engine must enforce non-overlapping active appointments at the database level or with a correctly synchronized transaction. We will evaluate PostgreSQL exclusion constraints, appropriate locking and transaction handling during database design. Prisma-generated queries may be supplemented with SQL when necessary.

### Idempotency

Repeated submissions or network retries must not create multiple bookings for the same request. We will design an idempotency mechanism for the booking endpoint and consider duplicate processing when executing background jobs.

### Background jobs and email reminders

- Confirmation emails should be processed after a booking is successfully committed.
- Reminder jobs should become eligible for processing before an appointment, for example 30 minutes in advance.
- Failed temporary email operations can be retried with backoff.
- Workers should check that an appointment is still valid before sending a reminder.
- Job execution time is not guaranteed to be exact; delayed jobs can run late if workers are busy.
- The system must consider the possibility of repeated job execution and a failure between database commit and queue submission.

### Time and appointment lifecycle

The business time zone must be explicit. Store appointment instants consistently and convert them for display in the business's local time. The MVP will define rules for past bookings, cancellations, completed appointments and how schedule changes affect existing bookings.

### Access control and privacy

One business owner must not be able to read or modify another business's appointments or settings. Public booking endpoints should expose only the information needed for booking. Collect only necessary customer information, protect credentials and avoid logging sensitive data.

## 8. Technology stack and rationale

| Technology | Role | Why we are using it |
| --- | --- | --- |
| TypeScript | Primary backend language | Practice strict typing, typed services and DTOs, interfaces, generics and type inference in a real project. |
| Node.js | Runtime | Build asynchronous HTTP APIs and integrate background workers using existing Node.js knowledge. |
| Express.js | API framework | Reuse familiar routing, controllers, middleware and error handling while focusing on product logic. |
| PostgreSQL | Primary database | Model businesses, services, schedules and appointments; enforce consistency and practice constraints, transactions and query optimization. |
| Prisma ORM | Database access | Learn type-safe database operations, relationships and transactions with an ORM. Use raw SQL for database-specific requirements when appropriate. |
| Prisma Migrate | Schema migrations | Track incremental schema changes in version control and apply them consistently across development, testing and production. |
| Zod | Runtime validation | Validate incoming request data and environment configuration; infer useful TypeScript types from schemas. |
| JWT + bcrypt | Owner authentication | Reapply authentication, password hashing and authorization knowledge. Exact session/token design will be finalized later. |
| Redis | Job queue storage | Provide the Redis-backed infrastructure required by BullMQ. Add caching only when a demonstrated need exists. |
| BullMQ | Background processing | Enqueue confirmations and delayed reminders, manage workers and handle retries and failures. |
| Nodemailer | Email integration | Deliver confirmation and reminder emails through a configured email provider. |
| Jest + Supertest | Automated testing | Test services and HTTP endpoints, including failure cases, using a real test PostgreSQL instance for concurrency checks. |
| Pino | Structured logging | Record useful operational events and errors for debugging without exposing sensitive information. |
| Docker + Docker Compose | Local infrastructure and packaging | Run the API, PostgreSQL, Redis and worker in a reproducible environment. |
| Git + GitHub | Version control | Track implementation and design evolution through commits and documentation. |
| GitHub Actions | CI/CD | Automatically run type checks, tests and build checks; introduce deployment automation when the hosting plan is chosen. |
| React + Tailwind CSS | Minimal frontend | Provide usable booking pages and an owner dashboard while keeping the project backend-focused. |
| ESLint + Prettier | Code quality | Maintain consistent formatting and catch common code issues. |

The stack is a plan, not a requirement to install everything on day one. Deployment provider, email provider, exact package versions, and authentication details will be chosen during implementation.

## 9. Development roadmap

| Phase | Focus | Expected outcome |
| --- | --- | --- |
| 1 | Requirements and business rules | Validated problem, agreed MVP, booking rules and user flows. |
| 2 | Project setup and design | TypeScript configuration, database schema, migrations, API contracts and basic development environment. |
| 3 | Core backend | Authentication, business profiles, services and working schedules. |
| 4 | Booking engine | Dynamic availability, atomic booking, cancellation, concurrency handling and duplicate request protection. |
| 5 | Background processing | Confirmation emails, delayed reminders, retry handling and reliable notification processing. |
| 6 | Quality and reliability | Automated tests, structured logging, health checks and security review. |
| 7 | MVP release | Minimal frontend, containerization, CI/CD, deployment and pilot user feedback. |

Testing, input validation and documentation should be practiced throughout development, not deferred entirely to the final phases.

## 10. Initial scope boundaries

To keep the project achievable while learning TypeScript and other technologies:

- One backend application with modular features; no microservices or Kubernetes.
- Database operations will remain in the service layer using Prisma. No repository layer for now.
- One bookable resource per business initially; no complex employee scheduling.
- No online payments, marketplace discovery, reviews or advanced analytics.
- No SMS or WhatsApp integrations in the initial release.
- No Python or AI integration at this stage.
- Minimal functional frontend instead of a large UI project.

Additional abstractions and infrastructure will be introduced only if implementation or measurable requirements justify them.

## 11. MVP completion criteria

The MVP will be considered ready for a pilot when:

- An owner can configure a business and share a working booking link.
- A customer can independently book an available service.
- Invalid, overlapping and duplicate booking requests are handled safely.
- Simultaneous requests for conflicting appointments cannot both succeed.
- Availability reflects cancellations and the current schedule.
- Confirmation and reminder processing works, including retry and cancellation scenarios.
- Business data isolation and public customer privacy are tested.
- Database migrations, automated tests, logging and health checks are in place.
- The application can be deployed, and a few potential users can try it and provide feedback.

## 12. Future enhancements

After the initial MVP is working and user feedback is collected, consider:

- Multiple employees and bookable resources per business.
- Customer cancellation and rescheduling links.
- Service-specific buffers and more advanced scheduling rules.
- Calendar integrations and additional notification channels.
- Booking analytics.
- Python or AI-powered features only where they address a validated user need, such as conversational booking.


## 13. Proposed backend folder structure

The project will follow a feature-based modular monolith architecture. Related files are grouped by business feature rather than by technical layer across the entire application. Each feature can contain its routes, controllers, services, validation schemas and types.

Database operations will remain in the service layer using Prisma. A separate repository layer is intentionally excluded for now.

The intended structure as the project evolves is:

```text
appointment-booking/
│
├── src/
│   ├── config/
│   │   ├── env.ts
│   │   ├── db.ts
│   │   ├── redis.ts
│   │   └── mail.ts
│   │
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.routes.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   ├── auth.schema.ts
│   │   │   └── auth.types.ts
│   │   ├── businesses/
│   │   ├── services/
│   │   ├── availability/
│   │   └── appointments/
│   │
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── error.middleware.ts
│   │   ├── validate.middleware.ts
│   │   └── rateLimit.middleware.ts
│   │
│   ├── queues/
│   │   └── notification.queue.ts
│   │
│   ├── workers/
│   │   └── notification.worker.ts
│   │
│   ├── utils/
│   │   ├── AppError.ts
│   │   ├── asyncHandler.ts
│   │   ├── logger.ts
│   │   └── jwt.ts
│   │
│   ├── types/
│   │   └── express.d.ts
│   │
│   ├── routes/
│   │   └── index.ts
│   │
│   ├── app.ts
│   └── server.ts
│
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
│
├── tests/
│   ├── unit/
│   └── integration/
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── .env
├── .env.example
├── .gitignore
├── .dockerignore
├── Dockerfile
├── docker-compose.yml
├── package.json
├── tsconfig.json
└── README.md
```

This is the planned backend structure, not a list of files that already exist. We will create files and folders gradually as their functionality is needed. Any additional Prisma configuration or generated client files required by the selected version will be decided during setup.

### 13.1 Configuration — `src/config/`

Contains environment configuration and initialized clients for external dependencies.

| File | Responsibility |
| --- | --- |
| `env.ts` | Validate environment variables using Zod. |
| `db.ts` | Initialize and configure the Prisma client. |
| `redis.ts` | Configure Redis connections for queues and workers. |
| `mail.ts` | Configure the Nodemailer transporter. |

### 13.2 Feature modules — `src/modules/`

Each module represents a distinct area of business functionality.

| Module | Responsibility |
| --- | --- |
| `auth/` | Owner registration, login and authentication. |
| `businesses/` | Business profiles, settings and unique booking links. |
| `services/` | Services offered by businesses, their durations and prices where applicable. |
| `availability/` | Working hours, holidays and dynamic available-slot calculation. |
| `appointments/` | Appointment booking, cancellation and lifecycle management. |

Example module structure:

```text
appointments/
├── appointment.routes.ts
├── appointment.controller.ts
├── appointment.service.ts
├── appointment.schema.ts
└── appointment.types.ts
```

| File | Responsibility |
| --- | --- |
| `*.routes.ts` | Define HTTP endpoints and attach middleware. |
| `*.controller.ts` | Receive requests, call services and return HTTP responses. |
| `*.service.ts` | Handle business rules and database operations using Prisma. |
| `*.schema.ts` | Define Zod schemas for runtime request validation. |
| `*.types.ts` | Define feature-specific TypeScript types and interfaces where required. |

Avoid manually duplicating types that can already be inferred from Zod schemas or generated by Prisma. Services should not depend on HTTP request or response objects.

The main business logic is expected to be in the availability and appointments modules.

### 13.3 Shared middleware — `src/middleware/`

Reusable middleware for authentication, authorization, request validation, centralized error handling and rate limiting.

Business-specific ownership and scheduling checks should also be enforced at the service boundary, where appropriate.

### 13.4 Background processing — `src/queues/` and `src/workers/`

- `notification.queue.ts`: Submit booking confirmation and delayed reminder jobs to BullMQ.
- `notification.worker.ts`: Process notification jobs, check current appointment state and send emails using the configured mail provider.

```mermaid
flowchart TD
    A[Appointment service] --> B[Notification queue]
    B --> C[(Redis)]
    C --> D[Notification worker]
    D --> E[Email provider]
```

The worker will run as a separate process from the API server while sharing the same codebase. This provides independent background processing without introducing microservices.

Reliable delivery between the database and job queue, retries and duplicate job handling will be designed during the background processing phase.

### 13.5 Shared utilities — `src/utils/`

| File | Responsibility |
| --- | --- |
| `AppError.ts` | Reusable application error class. |
| `asyncHandler.ts` | Async controller error forwarding, if needed by the Express version and chosen approach. |
| `logger.ts` | Configure structured logging with Pino. |
| `jwt.ts` | JWT signing and verification utilities. |

### 13.6 Shared types — `src/types/`

Contains TypeScript declarations shared across multiple modules.

For example, `express.d.ts` can extend the Express Request type to describe an authenticated user's information attached by authentication middleware.

### 13.7 Central router — `src/routes/`

The `index.ts` file combines feature routers and defines common API route prefixes.

### 13.8 Prisma — `prisma/`

| File or folder | Responsibility |
| --- | --- |
| `schema.prisma` | Define database models, relationships and supported constraints. |
| `migrations/` | Track and apply version-controlled schema changes. |
| `seed.ts` | Insert sample or initial development data. |

### 13.9 Testing — `tests/`

- `unit/`: Test isolated business logic such as time interval overlap and availability calculation.
- `integration/`: Test REST API endpoints, database transactions, concurrent booking attempts and data isolation.

### 13.10 Application and server entry points

| File | Responsibility |
| --- | --- |
| `app.ts` | Create and configure the Express application, middleware, routes and error handling. |
| `server.ts` | Start the HTTP server and manage its lifecycle, including graceful shutdown. |

Separating these files allows Supertest to test the Express application without requiring the production entry point to start listening on a dedicated port.

### 13.11 Root configuration and infrastructure

- `package.json`: Dependencies and development, build, test and start scripts.
- `tsconfig.json`: TypeScript compiler configuration.
- `.env`: Local secrets and configuration; never commit this file.
- `.env.example`: Document required environment variables using non-secret example values.
- `.gitignore` and `.dockerignore`: Exclude secrets, dependencies, generated output and other unnecessary files as appropriate.
- `Dockerfile`: Application container build definition.
- `docker-compose.yml`: Coordinate the API, PostgreSQL, Redis and worker.
- `.github/workflows/ci.yml`: Automate type checking, tests and build verification.

## 14. Overall backend architecture

```mermaid
flowchart TD
    A[Frontend] --> B[Routes]
    B --> C[Middleware]
    C --> D[Controllers]
    D --> E[Services]
    E --> F[Prisma ORM]
    F --> G[(PostgreSQL)]
    E --> H[BullMQ queue]
    H --> I[(Redis)]
    I --> J[Background worker]
    J --> K[Email provider]
```

| Layer | Responsibility |
| --- | --- |
| Routes | Define API endpoints. |
| Middleware | Authentication, authorization, validation and request-level concerns. |
| Controllers | Handle HTTP requests and responses. |
| Services | Execute business logic and database operations. |
| Prisma ORM | Provide typed database access and transactions. |
| PostgreSQL | Persist data and enforce database integrity. |
| BullMQ and Redis | Store and coordinate asynchronous jobs. |
| Workers | Execute background tasks. |

## 15. Gradual implementation of the folder structure

| Stage | Components to introduce |
| --- | --- |
| Initial setup | `config/`, `app.ts`, `server.ts`, TypeScript configuration and initial Prisma setup. |
| Authentication | `modules/auth/`, middleware, shared types and utilities. |
| Business management | `modules/businesses/` and `modules/services/`. |
| Booking engine | `modules/availability/` and `modules/appointments/`. |
| Background processing | `queues/`, `workers/`, Redis and email configuration. |
| Testing and deployment | Automated tests throughout development, Docker and GitHub Actions as needed. |

Keep the feature-based modular monolith simple. Do not introduce a repository layer, dependency injection framework, microservices or additional design patterns unless there is a practical reason.

**Next implementation step:** Initialize the Node.js and TypeScript project, configure the compiler, install the initial dependencies and create a basic Express server. Understand each configuration before moving on.

POSTGRES_HOST_PORT=5433