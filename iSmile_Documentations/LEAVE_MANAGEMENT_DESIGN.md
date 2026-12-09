# Dentist Availability & Leave Management — Design (rev. 2)

Status: **rev. 2 approved. Phases A (provider profiles) and B (working hours) implemented 2026-12-01; C–E not started.** Decided since rev. 2: B10–B13, N1, N2 (primary specialty + extra practice areas, 7 seeded), N3, N5. Still to present: N4 (before Phase C).
As built in Phase B: the weekly schedule is a `weekly_hours` JSON column on `dentist_profiles` (NULL = clinic hours, [] on a day = not working) instead of a separate table; date changes live in `dentist_schedule_overrides`, one row per dentist per date.
Rev. 2 adds: clinical provider profiles (owner as dentist), dentist capabilities, individual working hours, manual patient-contact tracking, and the business decisions confirmed on 2026-12-01.

---

## 1. Existing system assessment (unchanged findings, summarised)

| Area | Today |
|---|---|
| Tenancy | One `Clinic` per tenant, no branches. |
| Roles | `OWNER`, `GENERAL_MANAGER`, `DENTIST`, `FRONT_DESK`, `ACCOUNTS`, `DENTAL_ASSISTANT`. One role per user (`user.userRoles[0]`). |
| Access | Window templates (NONE/VIEW/FULL + tab toggles) per role, per-user overrides in Settings → Team & roles; permissions derived and enforced server-side ([access.ts](../backend/src/config/access.ts)). Only `DENTIST` is limited to own records (`recordScope`). |
| Who is bookable | Any active user with role `DENTIST`. Decided in **4 queries**: `dentistsRepository.list`, `patientsRepository.isClinicDentist`, `patientsRepository.formOptions`, `reportsRepository` dentist list. |
| Availability | Clinic opening hours (`clinics.settings.profile.hours`) minus the dentist's appointments. Single engine: `openSlotsFor()` / `assertSlotFree()` in [appointments.service.ts](../backend/src/features/appointments/appointments.service.ts), under `SELECT … FOR UPDATE` on the dentist's user row. Used by the staff calendar, lead conversion (`bookInTransaction`), Mia (`upcomingOpenSlots`) and the dentist dashboard. |
| Capabilities | None. `service_catalog` exists; no dentist ↔ service link, no specialty. |
| Notifications | Typed event registry, permission-based recipients, unique dedupe key per recipient, email outbox, DB-driven scheduler. |
| Patient messaging | Channel conversations exist; delivery is simulated in development and "not sent" otherwise. No provider connected. |
| Audit | `audit_logs` (actor, action, entity, before/after, time). |
| Leave | None. |

## 2. Business decisions — all 16

| # | Decision | Status | Outcome |
|---|---|---|---|
| B1 | Approval authority | **Decided** | Owner and GM approve, through permissions (not role names). One approval is enough. |
| B2 | Owner as practising dentist | **Decided** | Supported through clinical provider profiles (§3). |
| B3 | Self-approval | **Decided** | Never for dentists or GM. Owner only, with a mandatory reason, audited as a separate action. |
| B4 | Pending leave and booking | **Decided** | Pending does not block. Staff see indicators and get a warning when booking into it. Impact is recalculated at approval. Approved leave blocks every channel. |
| B5 | Leave types and confidentiality | **Decided** | 10 configurable types (§8). Confidential details visible to the dentist and holders of the confidential permission only. No entitlements. |
| B6 | Leave balances | **Deferred (agreed)** | Not built. Leave history makes it possible later. |
| B7 | Supporting documents | **Deferred (agreed)** | Not built. |
| B8 | GM access to confidential reasons | **Resolved by B1/B5** | Separate "confidential leave" permission. Owner has it; GM only if granted. |
| B9 | Half-day split | **Decided** | 13:00 default, configurable. Full / morning / afternoon / custom hours / multiple days. |
| B10 | Minimum notice for planned leave | **Open** | Recommend: no hard block; warn when the start date is less than 7 days away. |
| B11 | Who owns resolution tasks | **Partly decided** (must be assigned) | Recommend: tasks go to a configurable default assignee (e.g. head receptionist); unassigned tasks show in a shared queue any front-desk user can claim. |
| B12 | Escalation timing | **Open** | Recommend: escalate to the leave approvers 72 h before the appointment, and again as urgent 24 h before. |
| B13 | Patient message wording | **Open** | Needed as copy-ready scripts for manual WhatsApp/email/phone (§11). Draft wording for approval at Phase 4. |
| B14 | Dentist specialties / services | **Decided (in scope)** | Provider profiles with specialty and supported services (§4). |
| B15 | Public holidays | **Deferred (agreed)** | A clinic-wide closure later becomes the same kind of "unavailable interval" (§5), so nothing in this design blocks it. |
| B16 | Draft requests | **Decided** | Drafts allowed; they never block, notify, create tasks or show as leave. Editable and deletable by the dentist. |

New decisions raised by this revision:

| # | Decision | Recommendation |
|---|---|---|
| N1 | Which roles may be clinical providers? | Owner, General manager, Dentist. Not front desk, accounts or assistants. |
| N2 | Specialty list | Configurable list in settings, seeded with: General dentistry, Orthodontics, Pediatric dentistry, Endodontics, Periodontics, Prosthodontics, Oral surgery. |
| N3 | Should booking refuse a service the dentist isn't configured for? | **Not now.** Advisory only (warning + "verified" label) until every dentist's services are configured; then a clinic setting can turn enforcement on. |
| N4 | Must an emergency absence be reviewed afterwards? | Only when the person recording it doesn't hold leave approval. Owner/GM-recorded emergencies are already authorised decisions. |
| N5 | Dentists with no working hours configured | Fall back to clinic opening hours (today's behaviour), so nothing changes until a schedule is entered. |

## 3. Owner as a practising dentist — clinical provider profiles

**Problem.** "Bookable dentist" is inferred from the access role, so an Owner or GM can't receive appointments.

**Rejected alternative: multiple roles per user.** `user_roles` is already many-to-many, but sign-in, access templates, overrides, the Team & roles screen, `recordScope`, notifications and the audit snapshot all assume one role (`userRoles[0]`). Merging two role templates would also mean deciding whether an owner-dentist is "assigned records only" (dentist) or clinic-wide (owner). That's a large, risky change for one capability.

**Chosen design: separate *what you may access* (role) from *whether you treat patients* (provider profile).**

- New table `dentist_profiles`, one optional row per user: `bookable`, `specialty`, timestamps.
- "Bookable dentist" becomes **active user + profile with `bookable = true`**. The 4 queries listed in §1 change to that condition, behind one shared repository helper so the rule exists once.
- The role keeps deciding access and record scope. An owner-dentist keeps clinic-wide access and simply also appears in dentist pickers, the calendar's dentist columns, Mia's slots and the dentist reports.
- Profiles may be added only to roles from N1. A user created with role `DENTIST` gets a bookable profile automatically.
- Migration backfills a bookable profile for every existing `DENTIST` user, so behaviour is identical on day one.
- Edited in Settings → Team & roles → member → **Clinical profile** (requires `users.update`).

**Dependencies and regression risks**

| Area | Effect | Mitigation |
|---|---|---|
| Calendar, booking dialog, open slots | Owner-dentist appears as a column/option | Intended. Covered by booking tests. |
| Mia suggestions (`upcomingOpenSlots`) | Owner-dentist's free slots offered | Intended. Test. |
| Patient primary dentist picker, invoices' dentist | Owner selectable | Intended. |
| Dentist reports | Owner-dentist appears with own production | Intended. Check report totals unchanged for existing data. |
| Dentist dashboard | Owner keeps the clinic-wide view (scope comes from role) | No change. "My schedule" for an owner-dentist = calendar filtered to self. |
| `recordScope` / patient privacy | Unchanged: still role-based | No change. |
| Deactivating a dentist / turning `bookable` off | Disappears from pickers; existing appointments stay | Warn in UI when future appointments exist; this is also the hook for leave conflicts. |
| Team invite flow | Must create the profile for `DENTIST` | Inside the same transaction; test. |

## 4. Dentist specialties and treatment capabilities

- `dentist_profiles.primary_specialty` plus `practice_areas` (JSON list of extra keys), both from the configurable specialty list (N2, decided 2026-12-01: seeded with the 7 common specialties; entries can be renamed or switched off, never deleted). No extra table. A specialty is a practice label, never proof of qualification.
- `dentist_services` (user ↔ service): the treatments a dentist performs, chosen from the existing service catalog. **This is the capability model.** A separate "clinical capabilities" table would duplicate the catalog. Anything that matters for booking is already a service.
- Nothing is assumed: a dentist with no services configured is **unverified** for every service, not qualified for all.

**Replacement rule (used by leave resolution and transfers):**
- *Verified*: the candidate's services include every service on the appointment.
- *Unverified*: anything else, including appointments without services or candidates without configured services.
- The picker lists verified dentists first. Unverified dentists are shown with an "Not verified for this treatment" label, and picking one needs an explicit confirmation by staff with `appointments.update`, recorded in the audit entry. Nothing is ever labelled "qualified" without data behind it.
- Booking enforcement stays off (N3).

## 5. Individual working hours

**Model**
- `dentist_working_hours`: weekly template, one row per working interval (`weekday`, `start_minute`, `end_minute`). A break is the gap between two intervals on the same day; a day with no rows is a regular day off.
- `dentist_schedule_overrides`: date-specific replacement of that day's template. Rows with times = "works these hours that day"; a single row with no times = "not working that day". Used for temporary adjustments (extra Saturday, shorter day). Managed by staff with `users.update`; no approval workflow, since this is rostering, not leave.
- Leave is **not** an override: it has its own approval workflow and resolution tasks, and is subtracted separately.

**Availability engine.** For a dentist and a clinic-local date:

```
working = (override for that date ?? weekly template ?? clinic hours)   // N5 fallback
          ∩ clinic opening hours                                       // clinic closed ⇒ unavailable
available = working − approved leave − (future: clinic closures / holidays)
slots     = start times inside `available` not touching existing appointments
```

This replaces only the "opening hours" input of `computeOpenSlots()` with a list of available intervals. Locking, patient double-booking checks and every caller stay as they are. The engine remains the single authority, and any future booking integration must call `assertSlotFree()`. This rule goes in the engineering docs.

**Sequencing (answering "before or alongside Phase 1")**
- **Provider profiles: before leave.** Leave needs to know who is a provider, and B3 (owner self-approval) needs an owner who can *be* a provider.
- **Working hours: before leave, as its own phase.** Leave blocking and working hours both change the same function. Changing it once to "available intervals" and then adding leave as one more subtraction is cheaper and safer than changing it twice. Conflict detection, "working days on leave" and pre-approval impact are also only accurate with real schedules.
- Both are small and independently shippable. Leave work starts on a tested engine.

## 6. Permissions

All checks are permission-based. Role names are used only for (a) default templates and (b) the owner self-approval identity rule (B3), because that rule is about *being* the owner and `OWNER` is the only role whose access can't be edited.

New Team & roles window **Leave** (VIEW opens it; tabs act as individual capability toggles, the same mechanism billing uses for tabs):

| Permission | Toggle | Owner | GM | Dentist | Front desk | Accounts | Assistant |
|---|---|---|---|---|---|---|---|
| `leave.read`: leave board, absences, affected appointments | window VIEW | ✔ | ✔ | – | ✔ | – | ✔ |
| `leave.approve`: approve / reject / request changes | tab "Approve" | ✔ | ✔ | – | – | – | – |
| `leave.on_behalf`: apply for another provider | tab "Apply on behalf" | ✔ | ✔ | – | – | – | – |
| `leave.emergency`: immediate availability block | tab "Emergency block" | ✔ | ✔ | – | – | – | – |
| `leave.cancel_approved`: cancel/shorten approved leave, decide cancellation requests | tab "Cancel approved" | ✔ | ✔ | – | – | – | – |
| `leave.confidential`: see reasons and notes of confidential types | tab "Confidential details" | ✔ | grantable | – | – | – | – |
| `leave.settings`: types, split time, policy, scripts | tab "Settings" | ✔ | ✔ | – | – | – | – |

- **Own leave** (create/edit/delete drafts, submit, withdraw pending, request change/cancellation) needs no toggle: it requires an active provider profile and acts only on the user's own requests.
- A dentist always sees their own requests in full.
- Rescheduling or cancelling affected appointments uses the existing `appointments.update` / `appointments.cancel` permissions.
- Self-approval check, in the service: `actor.id === leave.dentistId` → refuse unless the actor's role is `OWNER` and a reason is given. GM and dentists can never approve their own leave, whatever toggles they hold.

## 7. Lifecycle

```
draft ─submit─► pending ─approve─► approved ─request change/cancel─► cancellation_requested ─decide─► cancelled | approved
  ▲  │            │ ▲                  │
  │  delete       │ └─resubmit─ changes_requested ◄─request changes─┘(from pending)
  │               ├─reject─► rejected
  │               └─withdraw─► withdrawn
emergency block ─────────────► approved (is_emergency; needs_review per N4)
```

- Draft: invisible to everyone but its author (and `leave.on_behalf` holders for drafts they created); no notifications, no tasks, no blocking.
- Approve with conditions = approve + required decision note. Not a separate state.
- **Change to approved leave** = a new request with `supersedes_id`. The original stays in force until the change is approved, then becomes `cancelled`. History is never edited in place.
- **One approval** is final. A future multi-level policy would add an approvals table; the single `decided_by` columns don't block that.
- Every transition is audited: actor, time, from → to, reason/note. The confidential reason itself is never copied into audit metadata.

**Approval-time recalculation (B4).** Approve runs in one transaction: lock the dentist row → recompute overlapping appointments → if the number differs from the count the approver was shown (sent with the request), abort with "The schedule changed; review the updated impact" → otherwise approve, block and create tasks.

## 8. Leave request

- Types (settings, each with `active`, `confidential`): Annual, Sick (confidential), Emergency, Personal, Conference/professional training, Maternity (confidential), Paternity (confidential), Bereavement (confidential), Unpaid, Other. The type key and label are copied onto the request so renaming a type doesn't rewrite history. Recommend confirming the confidential flags; they are editable.
- Duration: **single day** (full / morning / afternoon / custom from–to) or **date range** (first day full or afternoon-only, last day full or morning-only).
- Stored as one UTC interval. Full day = clinic-local 00:00 to 24:00, which is correct for any working schedule. Morning = 00:00 to split; afternoon = split to 24:00.
- "Working days affected" is computed for display against the dentist's schedule (§5); non-working days are listed but don't count and produce no conflicts.
- Fields: dentist (fixed to self unless `leave.on_behalf`), type, duration, reason, emergency flag, proposed replacement (optional, verified label per §4), handover notes, remarks.
- Before submitting: affected appointments (count + list; patient names only if the viewer can see them), other providers off in that period, and a short-notice warning (B10).
- Overlap guard: no two pending/approved requests of the same dentist may overlap (checked under the dentist lock).

## 9. Emergency absence

- Who: `leave.emergency`. The dentist doesn't need to log in.
- Action: **Mark unavailable now** from the calendar (dentist column menu) or the leave board: dentist, from (default now), until (default end of day), reason (required, confidential by default).
- Effect, in one transaction: approved leave with `is_emergency`, slots removed immediately, tasks created for every affected appointment with urgent priority, `leave.emergency` notice to approvers and the default task assignee.
- Review: `needs_review` only per N4.

## 10. Appointment resolution

Separate from approval. On approval or emergency block, inside the same transaction:
1. Find `booked`/`confirmed` appointments overlapping the leave (partial overlap counts).
2. Insert one task per appointment. A unique key on `(appointment_id)` among **open** tasks (enforced with an `open_key` column, see §12) makes concurrent approvals and retries produce exactly one open task.
3. Assign to the default assignee (B11) or leave unassigned in the shared queue.

**Task status** (separate from leave status):
`open` → `awaiting_patient` | `unable_to_contact` | `escalated` → resolved as `rescheduled_same_dentist` | `rescheduled_other_dentist` | `cancelled` | `released` (leave shortened/cancelled, appointment no longer affected).

- Reschedule/transfer call the existing `rescheduleAppointment()`: same slot validation, lock, audit and dentist notices. Transfers follow the verified/unverified rule (§4).
- Cancel uses the existing cancel with a **required reason** (new nullable `appointments.cancel_reason`).
- A task resolves itself when its appointment is moved out of the leave or cancelled through any screen.
- Concurrent edits: tasks carry `version`. A stale save returns "Someone else just updated this appointment" and reloads.
- Bulk actions: assign, set status, cancel with one reason. Confirm dialog shows the count; each item is validated individually and failures are reported per appointment.
- Never automatic: no task ever moves or cancels an appointment by itself.
- Escalation (B12): the scheduler raises `leave.task_escalated` at 72 h and urgent at 24 h before the appointment, deduped per task per stage.

## 11. Patient communication (manual first)

- New `appointment_contact_logs`: method (`phone_call`, `whatsapp_manual`, `sms_manual`, `email_manual`, `in_person`, later `system_message`), outcome (`attempted_no_answer`, `contacted`, `no_response`, `alternative_offered`, `new_appointment_confirmed`), note, recorded by, time, `source` (`manual` | `system`), optional `message_id`.
- The task timeline shows manual entries with a "Logged by staff" label. System-sent messages, once a provider exists, appear with their delivery status from `messages`.
- No simulated delivery is written for leave communication.
- Copy-ready scripts (B13) per situation, filled with patient name, original date/time and clinic phone, never the reason or the word "leave": "Dr. X is unavailable on …".
- Future providers: a "Send" action creates a `messages` row through the existing messaging service and a `system` contact log linked to it. The leave module only reads the contact log, so it doesn't change.
- Duplicate prevention: the UI warns when the same method + outcome was logged for the task in the last hour.

## 12. Database schema (one additive migration per phase)

```prisma
model DentistProfile {                       // Phase A
  userId    String   @id @map("user_id") @db.Char(36)
  clinicId  String   @map("clinic_id") @db.Char(36)
  bookable         Boolean @default(true)
  primarySpecialty String? @db.VarChar(40)   // key from settings.clinical.specialties
  practiceAreas    Json                      // further keys from the same list
  createdAt / updatedAt                      // (as built: see backend/prisma/schema.prisma)
  @@index([clinicId, bookable])
  @@map("dentist_profiles")
}

model DentistService {                       // Phase A
  userId    String @map("user_id") @db.Char(36)
  serviceId String @map("service_id") @db.Char(36)
  @@id([userId, serviceId])
  @@index([serviceId])
  @@map("dentist_services")
}

model DentistWorkingHours {                  // Phase B
  id          String @id @default(uuid()) @db.Char(36)
  clinicId    String @map("clinic_id") @db.Char(36)
  userId      String @map("user_id") @db.Char(36)
  weekday     Int    @db.TinyInt             // 0 = Monday, matching settings WEEKDAYS
  startMinute Int    @map("start_minute") @db.SmallInt
  endMinute   Int    @map("end_minute") @db.SmallInt
  @@index([userId, weekday])
  @@map("dentist_working_hours")
}

model DentistScheduleOverride {              // Phase B
  id          String   @id @default(uuid()) @db.Char(36)
  clinicId    String   @map("clinic_id") @db.Char(36)
  userId      String   @map("user_id") @db.Char(36)
  date        DateTime @db.Date
  startMinute Int?     @map("start_minute") @db.SmallInt   // both null = not working
  endMinute   Int?     @map("end_minute") @db.SmallInt
  note        String?  @db.VarChar(255)
  createdById String   @map("created_by") @db.Char(36)
  @@index([userId, date])
  @@map("dentist_schedule_overrides")
}

model DentistLeave {                         // Phase C
  id                    String    @id @default(uuid()) @db.Char(36)
  clinicId              String    @map("clinic_id") @db.Char(36)
  dentistId             String    @map("dentist_id") @db.Char(36)
  typeKey               String    @map("type_key") @db.VarChar(40)
  typeLabel             String    @map("type_label") @db.VarChar(80)
  confidential          Boolean                        // snapshot of the type flag
  startsAt              DateTime  @map("starts_at")
  endsAt                DateTime  @map("ends_at")
  durationKind          String    @map("duration_kind") @db.VarChar(12)  // full | am | pm | hours | range
  status                String    @db.VarChar(24)
  isEmergency           Boolean   @default(false) @map("is_emergency")
  needsReview           Boolean   @default(false) @map("needs_review")
  reason                String?   @db.Text
  handoverNotes         String?   @map("handover_notes") @db.Text
  remarks               String?   @db.Text
  proposedReplacementId String?   @map("proposed_replacement_id") @db.Char(36)
  createdById           String    @map("created_by") @db.Char(36)       // differs from dentist when on behalf
  submittedAt           DateTime? @map("submitted_at")
  decidedById           String?   @map("decided_by") @db.Char(36)
  decidedAt             DateTime? @map("decided_at")
  decisionNote          String?   @map("decision_note") @db.Text
  selfApproved          Boolean   @default(false) @map("self_approved")
  reviewedById          String?   @map("reviewed_by") @db.Char(36)
  reviewedAt            DateTime? @map("reviewed_at")
  supersedesId          String?   @map("supersedes_id") @db.Char(36)
  version               Int       @default(0)
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @default(now()) @updatedAt @map("updated_at")
  @@index([clinicId, dentistId, status, startsAt])
  @@index([clinicId, status, startsAt])
  @@map("dentist_leaves")
}

model LeaveAppointmentTask {                 // Phase C
  id            String    @id @default(uuid()) @db.Char(36)
  clinicId      String    @map("clinic_id") @db.Char(36)
  leaveId       String    @map("leave_id") @db.Char(36)
  appointmentId String    @map("appointment_id") @db.Char(36)
  openKey       String?   @unique @map("open_key") @db.Char(36)  // = appointmentId while unresolved, NULL once resolved
  status        String    @db.VarChar(30)
  priority      String    @default("normal") @db.VarChar(10)
  assignedToId  String?   @map("assigned_to") @db.Char(36)
  resolvedById  String?   @map("resolved_by") @db.Char(36)
  resolvedAt    DateTime? @map("resolved_at")
  resolutionNote String?  @map("resolution_note") @db.Text
  version       Int       @default(0)
  createdAt     DateTime  @default(now()) @map("created_at")
  @@unique([leaveId, appointmentId])
  @@index([clinicId, status])
  @@index([assignedToId, status])
  @@map("leave_appointment_tasks")
}

model AppointmentContactLog {                // Phase D
  id            String   @id @default(uuid()) @db.Char(36)
  clinicId      String   @map("clinic_id") @db.Char(36)
  appointmentId String   @map("appointment_id") @db.Char(36)
  taskId        String?  @map("task_id") @db.Char(36)
  method        String   @db.VarChar(20)
  outcome       String   @db.VarChar(30)
  source        String   @default("manual") @db.VarChar(10)
  messageId     String?  @map("message_id") @db.Char(36)
  note          String?  @db.Text
  recordedById  String   @map("recorded_by") @db.Char(36)
  recordedAt    DateTime @default(now()) @map("recorded_at")
  @@index([appointmentId, recordedAt])
  @@map("appointment_contact_logs")
}

// Appointment: + cancelReason String? @map("cancel_reason") @db.VarChar(255)   (Phase C)
```

All foreign keys use `onDelete: Restrict`, like the rest of the schema. Settings JSON additions: `clinical.specialties`, `leave.types`, `leave.halfDaySplit` ("13:00"), `leave.shortNoticeDays`, `leave.escalationHours` ([72, 24]), `leave.defaultAssigneeId`, `leave.scripts`.

Reused instead of new tables: status history → `audit_logs`; internal notifications → `notifications`; delegation → access overrides.

Kept open for later without building anything now: branches (add `branch_id` to profiles/hours), balances (computed from `dentist_leaves`), documents (attach to leave id), holidays (another subtraction in §5), multi-level approval (approvals table keyed by leave id).

## 13. Calendar and screens

| Need | Placement |
|---|---|
| Apply for leave | Calendar toolbar button for providers; "Request leave" in the day/column context menu, prefilled. |
| My leave | Profile page section (every user has a profile, including an owner-dentist): drafts, pending, decided, with actions. |
| Pending leave | Hatched block in the dentist's column, label "Leave pending". Shown to the dentist and `leave.read` holders only. Booking dialog warns when the slot falls inside it. |
| Approved leave | Solid muted block "Unavailable", plus the type label when it isn't confidential. Month view: one chip per dentist per day. |
| Emergency | Same block with a red edge and "Emergency" label. |
| Affected appointments | Existing card with a red outline and a "Needs rescheduling" badge. |
| Task ownership and actions | In the existing appointment side panel: task status, assignee (claim/assign), contact timeline, Reschedule / Transfer / Cancel / Log contact. |
| Remaining unresolved | Compact toolbar chip "7 to reschedule" (red when any are urgent) that opens a collapsible list in the existing calendar sidebar. No persistent banner. |
| Management | Dentists → **Leave** tab: pending approvals, emergencies to review, on leave today, upcoming, unresolved tasks, history; filters by dentist, type, status, date range. Request detail drawer with the impact panel and decision buttons. Owner dashboard approvals section gets a leave count. |
| Provider setup | Settings → Team & roles → member: Clinical profile (bookable, specialty, services) and Working hours (weekly grid + date overrides). |
| Leave settings | Settings → Leave: types, split time, notice, escalation, default assignee, scripts. |

All screens reuse the existing components (glass cards, pills, side panel, dialogs, search box) and the calendar layout.

## 14. Implementation sequence and acceptance criteria

**Phase A — Clinical provider profiles and capabilities**
Profiles + services tables and backfill; shared `bookableDentists` repository helper replacing the 4 queries; Team & roles clinical profile UI; invite flow creates profiles.
*Accept:* after migration every existing dentist is bookable and every existing test passes unchanged; an Owner/GM with a bookable profile can be booked through calendar, lead conversion and Mia; turning `bookable` off removes them from pickers but keeps their appointments; front desk/accounts/assistant users cannot be given a profile; replacement candidates are labelled verified/unverified correctly.

**Phase B — Individual working hours**
Hours + overrides tables, availability engine refactor to intervals, Team & roles schedule editor.
*Accept:* dentists without hours behave exactly as today (regression suite green); slots respect weekly hours, breaks, overrides and clinic closure; a booking outside working hours is rejected by the server for every booking path; the dentist lock still prevents double booking under concurrency.

**Phase C — Leave core (backend)**
Leave + task tables, cancel reason column, permissions/access window (+ `db:sync-access`), settings, lifecycle actions (draft→decision, change/cancel, on behalf, emergency, review), engine subtraction of approved leave, approval-time recalculation, task generation and self-resolution, notification events, scheduler escalation.
*Accept:* every transition audited with actor and reason; drafts never notify, block or create tasks; pending never blocks but is returned to staff as a warning; approved and emergency leave block every booking path, including direct server-action calls; approving with a stale impact count is refused; concurrent approvals/retries create exactly one open task per appointment; dentists and GM cannot self-approve; owner self-approval requires a reason and is audited distinctly; confidential reason absent from every response for users without `leave.confidential`; notifications deduplicated.

**Phase D — Leave screens and resolution workflow**
Request dialog, My leave, Dentists → Leave board, calendar overlays and chip, appointment panel task section, bulk actions, contact logs, scripts, Settings → Leave.
*Accept:* a dentist can submit a leave request in under a minute and sees its impact first; an approver sees current impact and decides from one screen; affected appointments stay visible on the calendar until resolved; manual contacts are clearly labelled as staff-logged; no appointment is moved or cancelled without a staff action; layout matches the existing design on desktop and mobile; lint and type checks clean.

**Phase E — End-to-end validation**
Full workflow run in the dev environment for: planned leave, change, cancellation, emergency, owner-dentist self-approval, partial overlap, unreachable patient, concurrent rescheduling, no qualified replacement. Remaining deferred items stay listed in §12.

Each phase is reviewed and merged separately; later phases don't start until the earlier one is verified.

## 15. Edge cases

| Scenario | Behaviour |
|---|---|
| Two same-specialty dentists off together | Allowed. Impact panel shows remaining providers with that specialty per day; coverage warning if none. |
| Leave over fully booked hours | Allowed; one task per appointment; approver sees the count first. |
| Booking while leave is pending | Staff booking allowed with a warning; Mia unaffected (B4). At approval it becomes a task. |
| Booking in approved leave | Refused by the engine on every path. |
| Dentist unavailable mid-day | Emergency block from now; remaining appointments become urgent tasks. |
| Primary approver away | Any other `leave.approve` holder; owner can grant it in Team & roles. Daily pending reminder. |
| Owner is a practising dentist | Provider profile; self-approval only with reason, audited. |
| Multiple branches | Not applicable (single clinic). |
| Leave over non-working days | Not counted, no conflicts. Holidays deferred. |
| Leave extended | Change request; new overlaps become new tasks. |
| Leave shortened/cancelled | Released time becomes bookable; unaffected open tasks resolve as `released`; already-moved patients stay where they are. |
| Replacement becomes unavailable | Their own leave/emergency creates tasks for those appointments. |
| Patient refuses replacement | Reschedule with the original dentist after the leave, or cancel with reason. |
| Patient unreachable | `unable_to_contact` with logged attempts; escalates; never auto-cancelled. |
| Partial overlap | Counts as affected. |
| Two staff on the same appointment | Engine lock + task version check; second save is refused with a reload. |
| No verified replacement | Only reschedule-with-same-dentist and cancel are suggested; unverified transfer needs explicit confirmation. |
| Treatment continuity | Handover notes and the patient's active treatment plan shown on the task; default suggestion is the same dentist. |
| Dentist's profile turned off with future leave/appointments | Leave stays; tasks remain until resolved; UI warns before turning off. |
| Working hours changed after leave approval | Leave interval unchanged; working-day counts update; appointments outside new hours are not touched by this feature. |

## 16. Risks, trade-offs and concerns

- **Scope grew by two foundational phases (A, B).** They are what make leave correct rather than approximate. Each is small and shippable alone, but total delivery is longer than leave alone.
- **Engine refactor (Phase B)** touches the most critical path in the CRM. Mitigation: no-schedule fallback to today's behaviour, and existing appointment tests run before and after.
- **Unverified replacements stay common** until clinics configure services per dentist. That's intentional (N3), but the value of "verified" depends on staff entering that data.
- **Seven leave permissions** add Team & roles toggles. They map one-to-one to your list. "Cancel approved" could reasonably fold into "Approve"; kept separate as requested.
- **Manual communication** depends on staff discipline; escalation and the toolbar chip keep unresolved work visible.
- **Single-role model remains.** Provider profiles solve the clinical case only; if the business later wants e.g. a GM who is also front desk, that's a separate design.
- **`openKey` uniqueness** relies on application code clearing it on resolution (MariaDB has no partial unique indexes). It's done in the same transaction as the status change and covered by tests.
- **Access sync**: the new window needs `npm run db:sync-access` in every environment.
- All migrations are additive. The backfill runs inside the migration so no environment ever has dentists without profiles.
