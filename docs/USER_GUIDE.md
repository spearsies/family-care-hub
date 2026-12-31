# Family Care Hub user guide

## Getting started

1. Open [Family Care Hub sign-in](https://family-care-hub.stan-spears.workers.dev/auth/sign-in) in a browser. You do not need a ChatGPT account.
2. Enter the exact email address invited by your household owner. Select **Send sign-in code**.
3. In your email, find the latest six-digit code. Enter the same email and code in the **Already have a code?** form; select **Verify code and sign in**.
4. You should see your household dashboard. If there is more than one available household, use the household selector to switch.
5. Sign out from the top bar when using a shared device.

An invitation email contains a link to the sign-in page, not a password or authentication token. You still request a code separately. Do not forward verification codes.

Google sign-in is visible but not yet verified end to end on production; use the email code for now. Outlook email addresses work through emailed codes; Microsoft and Apple account sign-in are planned, not enabled.

## What you can organize

| Section | Use |
| --- | --- |
| Dashboard | See outstanding confirmations, open tasks, upcoming dates and facility research |
| Caregiver schedule | Shift date, start/end time, daily or weekly repeat, backup coordinator and handoff |
| Weekly payments | Due date, optional amount, status, date paid and coordinator; no actual transfers |
| Appointments | Appointment or outing, date/time, ride, location and follow-up |
| Recurring tasks | Assign a task and its next due date; choose one-time, daily, weekly or monthly recurrence |
| Important contacts | Essential names/roles and contact details |
| Engagement ideas | Activities, best timing, what works and observations |
| Family decisions | Topics, status, next steps and review dates |
| Care facility research | Compare choices, visits, availability, costs and questions |

### Add or edit a record

Open the relevant menu, select **Add** for the record type, fill in the title and useful fields, then **Save entry**. Use search or status filters to find an existing record, **Edit** to update it and the trash icon to delete it if permitted. Viewers can open records without editing. Confirm deletions carefully.

When two people edit the same record, the app may report a conflict; review the newer version and reapply your intended change rather than overwriting someone else's work. Removing a record someone else has just changed is refused in the same way: review their version, then remove it again if you still want to. Use Refresh records to retrieve updates.

### Schedules and calendar exports

- Choose an explicit start date and start/end times. An end time before the start represents an overnight shift.
- Choose One time, Daily or Weekly; optionally enter a repeat-through date. Free-text scheduling notes do not create occurrences.
- The weekly view uses America/Phoenix. Overlapping shifts are flagged for review.
- Google Calendar links open a prefilled event editor. iCalendar downloads can be imported into Apple Calendar, Outlook or Google Calendar. They are snapshots, not live synchronization. Names are excluded by default and care notes are not exported.
- Editing repeat dates changes the series; individual skip-one exceptions are future work.

### Family access

Open **Family access** to see who belongs to the selected household and their roles. Owners/admins can manage eligible members. If you need a different role, contact the household owner. All current roles can read the household's care records; there are not yet per-document or per-record visibility controls. For exact permissions, see the [administrator guide](ADMIN_GUIDE.md).

### Sign-in trouble

- No code: confirm the exact invited address; check spam/junk, wait before requesting a new code, and ask the owner to verify your invitation.
- Invalid or expired code: use the newest six-digit code; never truncate an eight-digit code.
- Access denied: contact the owner. A verified address without an invitation does not grant access.
- Invitation status remains Pending until the verified identity joins the household.
- Report errors with the approximate time and generic message, not the one-time code or personal records.

## Privacy and safety

Use only the information needed for coordination. Do not store medical records, account/password/card details or identity documents. The service does not replace professional care, emergency services or billing/accounting systems. Document upload is planned and not currently available.
