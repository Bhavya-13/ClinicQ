ClinicQ - Staff page mobile fix + Google Maps link
====================================================

1. Run supabase/migrations/202612290002_maps_url.sql in the Supabase SQL editor FIRST.
   It is safe for the live site (it only adds an empty column).
   If the next-day ZIP's SQL (202612290001_advance_booking.sql) hasn't been run yet,
   run that one first. This ZIP includes the next-day changes in every file it touches,
   so apply the next-day ZIP first or together with this one.

2. Stop the server. Extract this ZIP over D:\My projects\clinic-queue and choose
   "Replace the files in the destination".

3. Restart with: npm run dev

4. How to add the link: Owner -> Edit (on a clinic) -> Google Maps link.
   Get it from Google Maps: open the clinic -> Share -> Copy link
   (looks like https://maps.app.goo.gl/...). Leave it empty to remove the link.

5. Test (on the TEST clinic):
   - Staff page on a phone (or Chrome DevTools at 360px and 390px wide): no sideways
     scrolling. Pause / Display / Lock are 3 equal buttons. Call next is full width.
     Check in + Skip sit side by side. Walk-in: name on its own row, then count + Add.
     Online tokens: +5 / +10 on one row, the box + Set limit below. QR is smaller.
     On a laptop the page looks the same as before.
   - Owner -> Edit -> paste a Google Maps link -> Save. The card shows "Map link added".
     "Check link" opens it. Paste something else (e.g. https://example.com): you get
     "Please paste a Google Maps link ...". Clear the box and save: "No map link".
   - Add a clinic: fill in the link and the live preview shows a "Directions" pill.
   - Homepage (listed clinic): "Directions" button under the place line opens Google Maps
     in a new tab. "Get my token" is still the main button.
   - Register page: "Get directions" link under the clinic name.
   - Token page: "Directions to the clinic" button while waiting, called or booked ahead.
   - A clinic with no link shows none of these.

6. Push:
   git add .
   git commit -m "Staff page mobile fix, Google Maps link"
   git push
   Then check that Render (server) and Vercel (client) deploy the new commit.

7. Files in this ZIP:
   - client/src/pages/Admin.jsx
   - client/src/pages/Home.jsx
   - client/src/pages/Owner.jsx
   - client/src/pages/Register.jsx
   - client/src/pages/Token.jsx
   - server/db.js
   - server/index.js
   - supabase/migrations/202612290002_maps_url.sql

(No .env or secrets are included. clinic.jsx is unchanged: it already passes every /info field, including mapsUrl.)
