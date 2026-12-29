ClinicQ - Next-day booking (+ deleting the demo clinic)
=====================================================

1. Run the SQL in Supabase FIRST (it's safe for the live site)
   Supabase -> SQL editor -> paste supabase/migrations/202612290001_advance_booking.sql -> Run.
   It only adds columns with defaults and can be run more than once.

2. Extract this ZIP over D:\My projects\clinic-queue and choose "Replace the files in the destination".

3. Restart with:  npm run dev

4. How to turn it on
   /owner -> your clinic -> Edit -> "Next-day booking" (under the sessions)
   - Tick "Let patients book for the next day" (needs at least one session).
   - "Opens the day before at" (default 6:00 PM, IST).
   - Optional per session: Busy-day settings -> "Advance tokens limit"
     (must not be more than the online token limit if both are set).

5. Test steps (use the TEST clinic)
   a. Feature OFF: register as usual - nothing should look or work differently.
   b. Turn it on and set "Opens the day before at" to a time a few minutes ago.
      The register page shows "When do you want to come?" with Today (if open) and
      "Tomorrow - <session>" cards (N booked, your token ~#X, spots left if capped).
   c. Pick Tomorrow and register. The token page shows "Booked for Tomorrow - <session>",
      the token number, when the live position starts, and a Cancel link. No "I'm here",
      no position, no arrival-time card.
   d. Staff page shows "Booked ahead - Tomorrow <session>: N tokens (M people)".
   e. Set an Advance tokens limit of 2, book 2 people, check the card shows Full and
      a third booking is refused. Cancel one and check the spot comes back.
   f. Pause registrations: booking ahead is refused too.
   g. When that session's normal booking opens, the token page switches to the live view
      by itself, numbers carry on (no reset), and staff see a "Booked ahead" tag on those rows.
   h. With today's booking closed, the register page still offers the Tomorrow cards and shows
      the closed reason as a small note. If advance is on but not open yet, the closed card
      shows "Booking for the next day opens ...".

6. Push:
   git add .
   git commit -m "Next-day booking"
   git push
   Then check Render deploys the new commit (Manual Deploy -> Deploy latest commit if not).

Deleting the demo clinic
------------------------
Run the SQL above first (it removes the old database defaults that pointed at the demo clinic).
Then Owner -> Demo Clinic -> Edit -> Danger zone -> type "demo" -> Delete forever.
Old /admin, /display and /token links will stop working (they show "Clinic not found");
the old /register link already goes to the homepage.

7. Files in this ZIP
   server/schedule.js
   server/db.js
   server/index.js
   client/src/pages/Register.jsx
   client/src/pages/Token.jsx
   client/src/pages/Admin.jsx
   client/src/pages/Owner.jsx
   supabase/migrations/202612290001_advance_booking.sql
