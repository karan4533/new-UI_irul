# School ERP workflow: from admission to promotion

Who does what, in what order, and what the system enforces. Written from the code on 1 Dec 2026 (backend rules in `backend/app`, screens in `src`). Where a screen is not yet connected to the server, it is marked, so you know what you can rely on today.

**Status legend**

| Mark | Meaning |
|---|---|
| **Live** | Screen and server are connected. Data is saved in PostgreSQL and survives refresh. |
| **Server only** | The rule exists and works on the server, but no screen reaches it yet. |
| **Screen only** | The screen works, but saves in the browser (localStorage). Not shared between users. |

---

## 1. The whole journey on one page

```mermaid
flowchart TD
  A["1. Enquiry (AE-xxxx)<br/>Front Office / PRO"] --> B["2. Admission (ADM-xxxx)<br/>status: Active"]
  B --> C{"3. Registration fee<br/>cleared or waived?"}
  C -- "No" --> C1["Account Head collects fee<br/>or grants a waiver"] --> C
  C -- "Yes" --> D["4. Enroll<br/>Student + Guardian + Parent login"]
  D --> E["5. Placement pending<br/>no class section yet"]
  E --> F["6. Coordinator / Principal places<br/>student in class + section<br/>roll number is automatic"]
  F --> G["7. Principal allocates teachers<br/>class teacher + subject teachers"]
  G --> H["8. Class timetable<br/>Principal approves"]
  H --> I["9. Exam schedule<br/>Director approves"]
  I --> J["10. Teachers enter marks<br/>Coordinator, Principal, Director approve"]
  J --> K["11. Results published<br/>Parent is notified"]
  F --> L["Daily: attendance, leave, chat,<br/>fees, hostel, star ratings"]
  K --> M["12. Year end: promotion<br/>one grade up"]
  M --> F
```

Throughout, every important action is written to an audit trail (see section 14).

---

## 2. Who is who

| Role | Portal | Main job in this flow |
|---|---|---|
| Front Office (`prm`), PRO | `/front-office`, `/pro` | Enquiry, admission, enroll |
| Account Head, Finance Manager | `/account-head` | Fee structure, collect fees, receipts, waivers |
| Account / Finance Assistant | `/account-head` (limited) | Collect fees, receipts, defaulters. No approvals, no settings |
| Admin | `/admin` | Classes, sections, subjects, academic years, users |
| Coordinator | `/coordinator` | Places and promotes students in **their grade band only** |
| Principal | `/principal` | Teacher allocation, timetable approval, bands, marks review |
| Director, Managing Director | `/director` | Exam schedule approval, final mark approval |
| Teacher | `/teacher` | Attendance, extra classes, marks, exam schedule draft |
| Hostel Warden | `/hostel-warden` | Hosteller records and outings |
| HR | `/hr` | Last approver on every staff leave |
| Parent | `/parent` | Sees own children only; pays fees; messages staff |
| Student | `/student` | Own data (login only from Grade 6) |

---

## 3. Stage 1 to 4: Enquiry, admission, fee gate, enroll

**Who:** Front Office / PRO / Admin (create), Account Head (fee), then the same staff (enroll).

1. **Enquiry** is created (`AE-xxxx`, status *Active*).
2. **Convert to admission** (`ADM-xxxx`, status *Active*). The enquiry becomes *Success*. An admission can also be created directly.
3. **Enroll is blocked until the registration fee is settled.** The server accepts any one of:
   - the registration fee is zero,
   - a **fee waiver** granted by Account Head, Finance Manager, Super Admin or Managing Director,
   - a verified fee receipt in the receipt ledger.
4. **Enroll** then does all of this at once:
   - creates the **Student** (placement status *pending*, no section, no roll number),
   - creates the **Guardian**,
   - creates the **Parent login** (must change password at first sign-in),
   - creates a **Student login only for Grade 6 and above**.

**Parent login and sibling rule.** The parent email is entered on the admission form. If an active parent login with that email already exists, the new child is **linked to the same parent** (one parent, many children). If the email belongs to a non-parent account, enroll fails with an "email in use" error.

**How a parent sees only their own child:** each student carries the parent's user id. The parent portal lists only students linked to that parent, and `/parent/select-child` switches between children.

Status: **Live.**

---

## 4. Stage 5 to 6: Class and section placement

After enroll the student sits in a **pending placement** list.

- **Who places:** Coordinator (own grade band only), Principal, Director, Admin.
- **What the server does:** sets class and section, gives the next **roll number**, marks the student *placed*. It **checks section capacity** and refuses when the section is full.
- Classes and sections come from the class catalogue (Admin > Class Details). If a class is missing, the server creates it with sections A, B and C.
- There is **no approval step** on placement in the backend. The person who places it is final.

Status: **Live.** Coordinator (`/coordinator/student-placement`), Principal (`/principal/student-allocation-approval`), Director and Admin each open the placement and promotion screens. A teacher does not place students. There is still no approval step.

---

## 5. Coordinator bands: how "1 to 5" and "6 to 10" work

A coordinator is tied to a **grade band**, for example Grades 1 to 5 or Grades 6 to 10.

- The band is stored per coordinator (`grade_from` to `grade_to`, between 1 and 12).
- **Who sets or changes it:** Principal, Director, Admin, Super Admin, Managing Director, Joint Director.
- **Adjusting a band** (for example moving a coordinator from 1-5 to 1-6) means replacing that coordinator's band. A coordinator can read their own band.
- **What a band controls.** A coordinator with no band sees and can do nothing:
  - placing and promoting students,
  - class timetables, extra classes, unit tests, online classes, study materials, home work, sample questions, timetable change requests,
  - exams, results, report cards, lesson plans, attendance for those grades.
- Student visibility for a coordinator is their **band plus any classes they teach**. Academic records (timetables and so on) use the **band only**.
- **Pre-primary (Pre-KG, LKG, UKG) has no numbered grade.** A coordinator cannot place or promote those students. Principal, Director or Admin can. Promotion is one step: Pre-KG → LKG → UKG → Grade 1 (see section 13).

Status: **Live.** Principal, Director and Admin open Coordinator grade bands from the academic menu.

---

## 6. Stage 7: Teacher allocation

**Who:** Principal (also Super Admin, Managing Director). Nobody else can write it.

- One record per teacher: status, plus mappings of year, class, section, subject.
- The server **rejects duplicates** (409) and checks subjects against the subject list.
- The **class teacher** assignment is copied onto the section, so the section always shows the right class teacher.
- Teacher allocation controls what a teacher sees: students, attendance, marks, and which timetable cells they can own.
- No approval step. Principal's save is final.

Status: **Live** (`/principal/academic/teacher-allocation`).

---

## 7. Stage 8: Class timetable and extra classes

```mermaid
flowchart LR
  A["Principal / Admin / Coordinator<br/>creates timetable"] --> B["status: Pending"]
  B --> C{"Principal<br/>(or Super Admin / MD)"}
  C -- "Approve" --> D["Approved<br/>students and parents can see it"]
  C -- "Deny" --> E["Denied<br/>with reason"]
  F["Teacher / Coordinator<br/>asks a change"] --> G["Change request: Pending"]
  G --> C
```

- **Who can write:** Principal, Admin, Director, Super Admin, MD, and Coordinator (own band). Only **Principal, Super Admin and MD can approve**. Everyone else is forced to *Pending*.
- The server checks **overlaps** and that the teacher is **actually allocated** to that class and subject.
- **Students and parents only ever see *Approved* timetables.**
- **Delete** is limited to Principal, Admin and Director level roles.
- **Extra (extended) classes:** a teacher or coordinator creates one (status *Scheduled*), the owner teacher marks it **Received & Conducted** with session notes. Coordinators work only inside their band. No approval needed.

Status: **Live.** Principal, Admin, Teacher and Coordinator class timetable pages read and save the same server timetable. Students and parents still see Approved rows only. The Director class-timetable page is the same list (the Director does not approve class timetables).

---

## 8. Stage 9: Exam schedule

1. Teacher or Coordinator creates the exam (*draft*).
2. **Submit** creates an approval request.
3. The **Director** approves or denies.
4. Only **Director-approved** exams appear to students and parents of that class.
5. Exam **weightage** can be changed only before the exam start date.

Status: **Live.** A Teacher, Coordinator or Principal creates the draft and submits it. The Director approves or denies it on `/director/examination-approvals`. Students and parents see Director-approved exams for their class. Weightage still locks for the whole class once any exam for that class has a start date of today or earlier.

---

## 9. Stage 10 to 11: Mark entry, approval, results

```mermaid
flowchart LR
  T["Teacher enters marks<br/>draft"] --> S["Submit"]
  S --> C["Coordinator reviews"]
  C --> P["Principal reviews"]
  P --> D{"Director"}
  D -- "Approve" --> PUB["Published<br/>parents notified"]
  D -- "Deny" --> DEN["Denied<br/>teacher revises: version +1"]
  PUB --> COR["Correction request<br/>Principal then Director"]
```

- A marks batch can only be started for an **approved exam** and **placed students**.
- Chain: Coordinator, Principal, Director. **If a coordinator submits, their own step is skipped** and it goes to the Principal.
- **Denied batches are frozen.** The teacher creates a new version (v2, v3...).
- **After publishing, edits need a correction request** approved by Principal and then Director.
- Report card grades: A+ 90 and above, A 80, B+ 70, B 60, C 50, D 33, F below 33. Weightage is used if set.

Status: **Live.** Mark entry and the approval screens call the exams API when the user is signed in. Report card routes open the server report card (`ReportCardsPage`).

---

## 10. Fees: structure, payment, gateway, receipt, transport, hostel

```mermaid
sequenceDiagram
  participant P as Parent
  participant UI as Fees screen
  participant API as Server
  participant RZ as Razorpay
  participant AC as Accounts desk

  Note over AC,API: At the school counter
  AC->>API: collect payment (cash, cheque, card)
  API->>API: recalculate fine, spread across instalments
  API-->>AC: receipt REC-xxxx + ledger entry + books

  Note over P,RZ: Online (design on the server)
  P->>UI: Pay fees
  UI->>API: gateway intent
  API->>RZ: create order
  RZ-->>P: checkout
  RZ->>API: webhook (signed) or confirm
  API->>API: verify signature, post payment
  API-->>P: receipt REC-xxxx
```

- **Structure:** fee categories, structures, fine rules and instalments live in one finance ledger. Schedules: one-time, monthly (12), quarterly (4), half-yearly (2), term-wise (3), custom (3). Each instalment goes *Unpaid*, *Partially paid*, *Paid*.
- **Desk collection:** only Account Head, Finance Manager and the two assistant roles. The **server** recalculates late fines and issues the receipt, so the screen cannot fake a total.
- **Cheques:** *Received* or *PDC*, then *Cleared*, *Bounced* or *Cancelled*.
- **Online payment uses Razorpay.** The direct "pay my fees" call is **refused** by design; payment must go through gateway intent, then confirm or webhook. Signature is verified.
- **Receipts:** `REC-xxxx`, plus an entry in a receipt ledger that admission uses to prove the registration fee was paid.
- **Transport fee:** transport enrollment posts a transport instalment to finance.
- **Hostel fee:** **not on the backend finance ledger** today.
- Assistants are blocked from approvals, settings, vouchers, budget, waivers and projections.

Status: desk collection **Live**. Parent and student fee payment loads `/finance/my-fees` and pays through Razorpay (`gateway-intent`, then `gateway-confirm`). If the campus has no Razorpay key, checkout shows that error and does not pretend the fee was paid. Transport and hostel payment pages are still separate from this checkout.

---

## 11. Hostel, attendance, leave, chat, star of the month

### Hosteller
- Hostel assignments and hostel fee rows are saved in the server collections `hostel-assignments` and `hostel-payments` when the warden is signed in. That fee row is not posted onto the finance ledger. Parent outing approval is still a browser workflow. Status: assignments and payments **Live**; outings **Screen only.**

### Student attendance
- **Server:** two half-day sessions (FN and AN) per day. Statuses: Present, Absent, Late, Holiday, Half Day, Leave, OD. Source: manual or ESSL biometric sync.
- **Who sees what:** teacher and coordinator see their allocated classes (and substitute duty). Student and parent see only their own calendar, never the class list.
- Teacher, Coordinator and Admin class attendance load the roster and save FN/AN marks on the server. A student's own attendance page is unchanged. Status: class marking **Live**; staff self-attendance **Live**.

### Leave approval (staff only)
No student leave workflow exists on the server.

| Applicant | First approver | Last approver |
|---|---|---|
| Teacher, Coordinator | Principal | HR |
| Principal, Front Office, PRO | Director | HR |
| Director | Admin | HR |
| Gatekeeper | Gatekeeper Manager | HR |
| Driver | Transport Manager | HR |
| Admin | Super Admin | HR |

Statuses: *Pending*, *Approved*, *Rejected*. Types: Sick, Casual, Emergency, Personal, Medical, Week-Off, Permission (one day, up to 2 hours). Casual plus Personal is limited to 2 days a month. A filed request cannot be edited. Status: **Live.**

### Initial chat
- **Staff can start a chat with any active user,** one to one or group (up to 50 members).
- **Students and parents can message staff only,** never each other or other parents.
- Status: **Live** when the user is signed in. The inbox loads and sends through `/communication`. The browser-only banner stays only when there is no API session.

### Star of the Month
- A teacher or Principal gives **1 to 3 stars** per student per month (one rating per student per month).
- The School-level matrix scores **12 QMIS categories** with 1, 2, 3 or NA.
- Nominations go *Submitted*, *Reviewed*, *Announced*.
- Status: **Live**. Star rating entry and the class matrix save to `student-star-ratings`. The student and parent view shows that student's recorded rating.

---

## 12. Stage 12: Year-end promotion (grade to grade)

- **Who:** Coordinator (own band), Principal, Director, Admin, Super Admin, MD.
- **Rule:** only **one grade up** (Grade 5 to Grade 6, never a skip). The server sets the new class, section, academic year and a fresh roll number.
- **No approval step.**
- **Pre-primary:** the promote endpoint cannot work out a grade for Pre-KG, LKG and UKG, so it rejects them for **everyone**, including the Principal. A pre-primary to Grade 1 move needs a separate path.

Status: **Live** on the same placement routes (`…/promote`). Pre-primary promotion is one step only: Pre-KG → LKG → UKG → Grade 1, and only Principal, Director or Admin can do it. Numbered grades still move exactly one grade up. A student is promoted once per academic year.

---

## 13. Approval cheat-sheet

| What | Created by | Approved by | Notes |
|---|---|---|---|
| Admission enroll (fee gate) | Front Office / PRO | Account Head waiver, or receipt | Blocks enroll |
| Placement | Coordinator / Principal | None | Capacity and band enforced |
| Teacher allocation | Principal | None | Principal only |
| Class timetable | Principal, Admin, Coordinator | Principal | Students see Approved only |
| Extra class | Teacher, Coordinator | None | Owner marks conducted |
| Exam schedule | Teacher, Coordinator | Director | Students see approved only |
| Marks | Teacher | Coordinator, Principal, Director | Coordinator step skipped if coordinator submits |
| Mark correction | Teacher | Principal, Director | After publish |
| Staff leave | Staff | Department head, then HR | See table in section 11 |
| Promotion | Coordinator / Principal | None | One grade up |

---

## 14. History of data (audit trail)

- **Audit log:** admissions, placement, leave, attendance, exams, finance, approvals, communication, sign-in and more write an entry (who, what, when, before-and-after for edits). Readable by roles with audit permission.
- **Approval history:** every approval step is stored as an event, so you can see who approved or denied and when.
- **Finance:** the ledger also keeps its own audit log.
- **Deleted records** keep an audit snapshot (timetable and extra class deletes record the full row).

Status: **Live** for users with `audit.read`. The Audit Logs screen loads `GET /api/v1/audit-logs`. The automatic request-logging middleware stays off: it treats the user id as an integer, and this system uses UUIDs.

---

## 15. What is still limited

| # | Limit | What it means |
|---|---|---|
| 1 | Weightage locks for the whole class | Once any exam for a class has started, weightage for that class cannot change |
| 2 | Audit request middleware stays off | The screen reads the real audit table. The middleware that would log every request is not registered, because it expects an integer user id |
| 3 | Teachers do not place students | Placement is Coordinator, Principal, Director and Admin |
| 4 | Hostel fee is an operations record | It is stored with the hostel assignment, not as a finance-ledger invoice |
| 5 | Student attendance view and hostel outings | Class marking is on the server. The student's own attendance page and outing approval are still browser workflows |
| 6 | Online pay needs a Razorpay key | Without it, parent checkout reports the error and does not mark the fee paid |

---

## 16. Start-of-year order (recommended)

1. **Admin:** academic year, classes, sections, subjects.
2. **Admin or Super Admin:** staff users and roles.
3. **Principal:** coordinator grade bands (for example 1-5 and 6-10).
4. **Principal:** teacher allocation (class teacher and subjects).
5. **Principal / Coordinator:** class timetables, then Principal approves.
6. **Account Head:** fee structures and instalment schedule.
7. **Front Office:** enquiries, admissions, enroll (fee gate first).
8. **Coordinator or Principal:** place every new student into a section.
9. **Teacher or Coordinator:** exam schedule, then Director approves.
10. **Daily:** attendance, leave, chat, fees. **Monthly:** star ratings. **Exam time:** marks. **Year end:** promotion, then back to step 8 for the new year.
