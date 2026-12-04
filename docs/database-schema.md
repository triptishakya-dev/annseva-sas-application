# Database schema

The SQL migration enables PostGIS before table creation, adds a GiST location index, case-insensitive email uniqueness, one pending organiser verification, and time/serving/image/token constraints. All 21 entities use UUID primary keys. Foreign-key deletion behavior is explicit in the schema.

## users (User)

Accounts; normalized unique email, nullable hash for non-login demo identity, status and timestamps.

| Field                 | Type                      | Rules / relationship               |
| --------------------- | ------------------------- | ---------------------------------- |
| id                    | String                    | @id @default(uuid()) @db.Uuid      |
| email                 | String                    | @unique @db.VarChar(254)           |
| passwordHash          | String?                   |                                    |
| status                | AccountStatus             | @default(ACTIVE)                   |
| emailVerifiedAt       | DateTime?                 | @db.Timestamptz(3)                 |
| createdAt             | DateTime                  | @default(now()) @db.Timestamptz(3) |
| updatedAt             | DateTime                  | @updatedAt @db.Timestamptz(3)      |
| profile               | UserProfile?              |                                    |
| roles                 | UserRole[]                |                                    |
| organiser             | OrganiserProfile?         |                                    |
| favourites            | EventFavourite[]          |                                    |
| visitorReports        | EventVisitorReport[]      |                                    |
| reports               | EventReport[]             | @relation("Reporter")              |
| moderatedReports      | EventReport[]             | @relation("Moderator")             |
| reviewedVerifications | OrganiserVerification[]   | @relation("Reviewer")              |
| availabilityUpdates   | EventAvailabilityUpdate[] |                                    |
| notifications         | Notification[]            |                                    |
| preferences           | NotificationPreference?   |                                    |
| devices               | DeviceToken[]             |                                    |
| auditLogs             | AdminAuditLog[]           |                                    |
| refreshTokens         | RefreshToken[]            |                                    |

## user_profiles (UserProfile)

Personal display/contact data; one per account.

| Field       | Type     | Rules / relationship                                             |
| ----------- | -------- | ---------------------------------------------------------------- |
| id          | String   | @id @default(uuid()) @db.Uuid                                    |
| userId      | String   | @unique @db.Uuid                                                 |
| displayName | String   | @db.VarChar(100)                                                 |
| phone       | String?  | @db.VarChar(30)                                                  |
| city        | String?  | @db.VarChar(100)                                                 |
| createdAt   | DateTime | @default(now()) @db.Timestamptz(3)                               |
| updatedAt   | DateTime | @updatedAt @db.Timestamptz(3)                                    |
| user        | User     | @relation(fields: [userId], references: [id], onDelete: Cascade) |

## roles (Role)

Unique role names USER, ORGANISER, ADMIN.

| Field | Type       | Rules / relationship          |
| ----- | ---------- | ----------------------------- |
| id    | String     | @id @default(uuid()) @db.Uuid |
| name  | RoleName   | @unique                       |
| users | UserRole[] |                               |

## user_roles (UserRole)

Role assignments with unique user/role pairs.

| Field     | Type     | Rules / relationship                                              |
| --------- | -------- | ----------------------------------------------------------------- |
| id        | String   | @id @default(uuid()) @db.Uuid                                     |
| userId    | String   | @db.Uuid                                                          |
| roleId    | String   | @db.Uuid                                                          |
| createdAt | DateTime | @default(now()) @db.Timestamptz(3)                                |
| user      | User     | @relation(fields: [userId], references: [id], onDelete: Cascade)  |
| role      | Role     | @relation(fields: [roleId], references: [id], onDelete: Restrict) |

## organiser_profiles (OrganiserProfile)

One organisation profile per account; parent for events.

| Field            | Type                    | Rules / relationship                                              |
| ---------------- | ----------------------- | ----------------------------------------------------------------- |
| id               | String                  | @id @default(uuid()) @db.Uuid                                     |
| userId           | String                  | @unique @db.Uuid                                                  |
| organisationName | String                  | @db.VarChar(160)                                                  |
| description      | String?                 |                                                                   |
| verifiedAt       | DateTime?               | @db.Timestamptz(3)                                                |
| createdAt        | DateTime                | @default(now()) @db.Timestamptz(3)                                |
| updatedAt        | DateTime                | @updatedAt @db.Timestamptz(3)                                     |
| user             | User                    | @relation(fields: [userId], references: [id], onDelete: Restrict) |
| verifications    | OrganiserVerification[] |                                                                   |
| events           | Event[]                 |                                                                   |

## organiser_verifications (OrganiserVerification)

Verification evidence keys, reviewer and decision history.

| Field        | Type               | Rules / relationship                                                                |
| ------------ | ------------------ | ----------------------------------------------------------------------------------- |
| id           | String             | @id @default(uuid()) @db.Uuid                                                       |
| organiserId  | String             | @db.Uuid                                                                            |
| status       | VerificationStatus | @default(PENDING)                                                                   |
| evidenceKey  | String             |                                                                                     |
| reviewedById | String?            | @db.Uuid                                                                            |
| reviewedAt   | DateTime?          | @db.Timestamptz(3)                                                                  |
| reviewNote   | String?            |                                                                                     |
| createdAt    | DateTime           | @default(now()) @db.Timestamptz(3)                                                  |
| organiser    | OrganiserProfile   | @relation(fields: [organiserId], references: [id], onDelete: Restrict)              |
| reviewer     | User?              | @relation("Reviewer", fields: [reviewedById], references: [id], onDelete: Restrict) |

## event_categories (EventCategory)

Unique category slugs and labels.

| Field  | Type    | Rules / relationship          |
| ------ | ------- | ----------------------------- |
| id     | String  | @id @default(uuid()) @db.Uuid |
| slug   | String  | @unique @db.VarChar(80)       |
| name   | String  | @db.VarChar(100)              |
| events | Event[] |                               |

## events (Event)

Event schedule, geography, menu relationships, servings, status and demo flag.

| Field                 | Type                                 | Rules / relationship                                                   |
| --------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| id                    | String                               | @id @default(uuid()) @db.Uuid                                          |
| organiserId           | String                               | @db.Uuid                                                               |
| categoryId            | String                               | @db.Uuid                                                               |
| title                 | String                               | @db.VarChar(180)                                                       |
| description           | String                               |                                                                        |
| address               | String                               |                                                                        |
| city                  | String                               | @db.VarChar(100)                                                       |
| state                 | String                               | @db.VarChar(100)                                                       |
| postalCode            | String                               | @db.VarChar(12)                                                        |
| location              | Unsupported("geography(Point,4326)") |                                                                        |
| startsAt              | DateTime                             | @db.Timestamptz(3)                                                     |
| endsAt                | DateTime                             | @db.Timestamptz(3)                                                     |
| timezone              | String                               | @default("Asia/Kolkata") @db.VarChar(64)                               |
| diet                  | Diet                                 | @default(VEGETARIAN)                                                   |
| estimatedServings     | Int                                  |                                                                        |
| remainingServings     | Int                                  |                                                                        |
| availability          | Availability                         | @default(AVAILABLE)                                                    |
| availabilityUpdatedAt | DateTime?                            | @db.Timestamptz(3)                                                     |
| status                | EventStatus                          | @default(DRAFT)                                                        |
| verificationStatus    | VerificationStatus                   | @default(PENDING)                                                      |
| contactPhone          | String?                              | @db.VarChar(30)                                                        |
| isDemo                | Boolean                              | @default(false)                                                        |
| createdAt             | DateTime                             | @default(now()) @db.Timestamptz(3)                                     |
| updatedAt             | DateTime                             | @updatedAt @db.Timestamptz(3)                                          |
| organiser             | OrganiserProfile                     | @relation(fields: [organiserId], references: [id], onDelete: Restrict) |
| category              | EventCategory                        | @relation(fields: [categoryId], references: [id], onDelete: Restrict)  |
| foodItems             | EventFoodItem[]                      |                                                                        |
| images                | EventImage[]                         |                                                                        |
| availabilityUpdates   | EventAvailabilityUpdate[]            |                                                                        |
| visitorReports        | EventVisitorReport[]                 |                                                                        |
| favourites            | EventFavourite[]                     |                                                                        |
| views                 | EventView[]                          |                                                                        |
| reports               | EventReport[]                        |                                                                        |
| notifications         | Notification[]                       |                                                                        |

## food_items (FoodItem)

Reusable food names and dietary classification.

| Field  | Type            | Rules / relationship          |
| ------ | --------------- | ----------------------------- |
| id     | String          | @id @default(uuid()) @db.Uuid |
| name   | String          | @unique @db.VarChar(100)      |
| diet   | Diet            | @default(VEGETARIAN)          |
| events | EventFoodItem[] |                               |

## event_food_items (EventFoodItem)

Unique event/food item joins with notes.

| Field      | Type     | Rules / relationship                                                  |
| ---------- | -------- | --------------------------------------------------------------------- |
| id         | String   | @id @default(uuid()) @db.Uuid                                         |
| eventId    | String   | @db.Uuid                                                              |
| foodItemId | String   | @db.Uuid                                                              |
| notes      | String?  |                                                                       |
| event      | Event    | @relation(fields: [eventId], references: [id], onDelete: Cascade)     |
| foodItem   | FoodItem | @relation(fields: [foodItemId], references: [id], onDelete: Restrict) |

## event_images (EventImage)

Private object keys, alt text, ordering, validated size/type metadata.

| Field      | Type     | Rules / relationship                                              |
| ---------- | -------- | ----------------------------------------------------------------- |
| id         | String   | @id @default(uuid()) @db.Uuid                                     |
| eventId    | String   | @db.Uuid                                                          |
| storageKey | String   | @unique                                                           |
| altText    | String   | @db.VarChar(240)                                                  |
| mimeType   | String   | @db.VarChar(40)                                                   |
| sizeBytes  | Int      |                                                                   |
| sortOrder  | Int      | @default(0)                                                       |
| createdAt  | DateTime | @default(now()) @db.Timestamptz(3)                                |
| event      | Event    | @relation(fields: [eventId], references: [id], onDelete: Cascade) |

## event_availability_updates (EventAvailabilityUpdate)

Official availability history with actor and serving estimate.

| Field             | Type         | Rules / relationship                                               |
| ----------------- | ------------ | ------------------------------------------------------------------ |
| id                | String       | @id @default(uuid()) @db.Uuid                                      |
| eventId           | String       | @db.Uuid                                                           |
| actorId           | String       | @db.Uuid                                                           |
| availability      | Availability |                                                                    |
| remainingServings | Int          |                                                                    |
| createdAt         | DateTime     | @default(now()) @db.Timestamptz(3)                                 |
| event             | Event        | @relation(fields: [eventId], references: [id], onDelete: Restrict) |
| actor             | User         | @relation(fields: [actorId], references: [id], onDelete: Restrict) |

## event_visitor_reports (EventVisitorReport)

Untrusted community availability observations, separate from official status.

| Field        | Type         | Rules / relationship                                               |
| ------------ | ------------ | ------------------------------------------------------------------ |
| id           | String       | @id @default(uuid()) @db.Uuid                                      |
| eventId      | String       | @db.Uuid                                                           |
| userId       | String       | @db.Uuid                                                           |
| availability | Availability |                                                                    |
| createdAt    | DateTime     | @default(now()) @db.Timestamptz(3)                                 |
| event        | Event        | @relation(fields: [eventId], references: [id], onDelete: Restrict) |
| user         | User         | @relation(fields: [userId], references: [id], onDelete: Restrict)  |

## event_favourites (EventFavourite)

Unique user/event saved-event joins.

| Field     | Type     | Rules / relationship                                              |
| --------- | -------- | ----------------------------------------------------------------- |
| id        | String   | @id @default(uuid()) @db.Uuid                                     |
| eventId   | String   | @db.Uuid                                                          |
| userId    | String   | @db.Uuid                                                          |
| createdAt | DateTime | @default(now()) @db.Timestamptz(3)                                |
| event     | Event    | @relation(fields: [eventId], references: [id], onDelete: Cascade) |
| user      | User     | @relation(fields: [userId], references: [id], onDelete: Cascade)  |

## event_views (EventView)

Daily deduplicated pseudonymous views; no raw IP or user coordinates.

| Field      | Type     | Rules / relationship                                              |
| ---------- | -------- | ----------------------------------------------------------------- |
| id         | String   | @id @default(uuid()) @db.Uuid                                     |
| eventId    | String   | @db.Uuid                                                          |
| viewerHash | String   | @db.VarChar(64)                                                   |
| day        | DateTime | @db.Date                                                          |
| createdAt  | DateTime | @default(now()) @db.Timestamptz(3)                                |
| event      | Event    | @relation(fields: [eventId], references: [id], onDelete: Cascade) |

## event_reports (EventReport)

Moderation reasons, decisions and reviewer history.

| Field         | Type         | Rules / relationship                                                                  |
| ------------- | ------------ | ------------------------------------------------------------------------------------- |
| id            | String       | @id @default(uuid()) @db.Uuid                                                         |
| eventId       | String       | @db.Uuid                                                                              |
| reporterId    | String       | @db.Uuid                                                                              |
| reason        | String       | @db.VarChar(1000)                                                                     |
| status        | ReportStatus | @default(OPEN)                                                                        |
| moderatedById | String?      | @db.Uuid                                                                              |
| resolution    | String?      |                                                                                       |
| resolvedAt    | DateTime?    | @db.Timestamptz(3)                                                                    |
| createdAt     | DateTime     | @default(now()) @db.Timestamptz(3)                                                    |
| event         | Event        | @relation(fields: [eventId], references: [id], onDelete: Restrict)                    |
| reporter      | User         | @relation("Reporter", fields: [reporterId], references: [id], onDelete: Restrict)     |
| moderator     | User?        | @relation("Moderator", fields: [moderatedById], references: [id], onDelete: Restrict) |

## notifications (Notification)

Per-user in-app messages, read state and optional related event.

| Field     | Type             | Rules / relationship                                              |
| --------- | ---------------- | ----------------------------------------------------------------- |
| id        | String           | @id @default(uuid()) @db.Uuid                                     |
| userId    | String           | @db.Uuid                                                          |
| eventId   | String?          | @db.Uuid                                                          |
| type      | NotificationType |                                                                   |
| title     | String           | @db.VarChar(180)                                                  |
| body      | String           |                                                                   |
| readAt    | DateTime?        | @db.Timestamptz(3)                                                |
| createdAt | DateTime         | @default(now()) @db.Timestamptz(3)                                |
| user      | User             | @relation(fields: [userId], references: [id], onDelete: Cascade)  |
| event     | Event?           | @relation(fields: [eventId], references: [id], onDelete: SetNull) |

## notification_preferences (NotificationPreference)

Per-user opt-in email/nearby settings; coarse city preference only.

| Field               | Type     | Rules / relationship                                             |
| ------------------- | -------- | ---------------------------------------------------------------- |
| id                  | String   | @id @default(uuid()) @db.Uuid                                    |
| userId              | String   | @unique @db.Uuid                                                 |
| inApp               | Boolean  | @default(true)                                                   |
| email               | Boolean  | @default(false)                                                  |
| nearbyEvents        | Boolean  | @default(false)                                                  |
| availabilityChanges | Boolean  | @default(true)                                                   |
| city                | String?  | @db.VarChar(100)                                                 |
| updatedAt           | DateTime | @updatedAt @db.Timestamptz(3)                                    |
| user                | User     | @relation(fields: [userId], references: [id], onDelete: Cascade) |

## device_tokens (DeviceToken)

Reserved push delivery registrations; no push service in Phase 1.

| Field     | Type     | Rules / relationship                                             |
| --------- | -------- | ---------------------------------------------------------------- |
| id        | String   | @id @default(uuid()) @db.Uuid                                    |
| userId    | String   | @db.Uuid                                                         |
| token     | String   | @unique                                                          |
| platform  | String   | @db.VarChar(30)                                                  |
| createdAt | DateTime | @default(now()) @db.Timestamptz(3)                               |
| user      | User     | @relation(fields: [userId], references: [id], onDelete: Cascade) |

## admin_audit_logs (AdminAuditLog)

Administrator action history; metadata must be scrubbed of sensitive data.

| Field      | Type     | Rules / relationship                                               |
| ---------- | -------- | ------------------------------------------------------------------ |
| id         | String   | @id @default(uuid()) @db.Uuid                                      |
| actorId    | String   | @db.Uuid                                                           |
| action     | String   | @db.VarChar(100)                                                   |
| entityType | String   | @db.VarChar(80)                                                    |
| entityId   | String   | @db.Uuid                                                           |
| metadata   | Json     | @default("{}")                                                     |
| createdAt  | DateTime | @default(now()) @db.Timestamptz(3)                                 |
| actor      | User     | @relation(fields: [actorId], references: [id], onDelete: Restrict) |

## refresh_tokens (RefreshToken)

Hashed refresh-token storage with expiry, revocation and family identifier.

| Field     | Type      | Rules / relationship                                             |
| --------- | --------- | ---------------------------------------------------------------- |
| id        | String    | @id @default(uuid()) @db.Uuid                                    |
| userId    | String    | @db.Uuid                                                         |
| tokenHash | String    | @unique @db.VarChar(64)                                          |
| familyId  | String    | @db.Uuid                                                         |
| expiresAt | DateTime  | @db.Timestamptz(3)                                               |
| revokedAt | DateTime? | @db.Timestamptz(3)                                               |
| createdAt | DateTime  | @default(now()) @db.Timestamptz(3)                               |
| user      | User      | @relation(fields: [userId], references: [id], onDelete: Cascade) |

## Relationships

```mermaid
erDiagram
  User ||--o| UserProfile : user
  User ||--o{ UserRole : user
  Role ||--o{ UserRole : role
  User ||--o| OrganiserProfile : user
  OrganiserProfile ||--o{ OrganiserVerification : organiser
  User ||--o{ OrganiserVerification : reviewer
  OrganiserProfile ||--o{ Event : organiser
  EventCategory ||--o{ Event : category
  Event ||--o{ EventFoodItem : event
  FoodItem ||--o{ EventFoodItem : foodItem
  Event ||--o{ EventImage : event
  Event ||--o{ EventAvailabilityUpdate : event
  User ||--o{ EventAvailabilityUpdate : actor
  Event ||--o{ EventVisitorReport : event
  User ||--o{ EventVisitorReport : user
  Event ||--o{ EventFavourite : event
  User ||--o{ EventFavourite : user
  Event ||--o{ EventView : event
  Event ||--o{ EventReport : event
  User ||--o{ EventReport : reporter
  User ||--o{ EventReport : moderator
  User ||--o{ Notification : user
  Event ||--o{ Notification : event
  User ||--o| NotificationPreference : user
  User ||--o{ DeviceToken : user
  User ||--o{ AdminAuditLog : actor
  User ||--o{ RefreshToken : user
```

One-to-one uniqueness is specified in field constraints above. Required relations restrict historical deletion; profile/preferences/device/favourite joins cascade; optional notification event links become null. Event geography is not exposed by Prisma Client: all spatial writes and reads must use parameterized SQL with longitude first, latitude second, SRID 4326. Do not interpolate user input into SQL text.

The availability timestamp is nullable deliberately: a seeded/default status is not an organiser confirmation. No trigger promotes visitor reports into official status. Nullable password hashes cannot authenticate; Phase 2 must explicitly reject them.
