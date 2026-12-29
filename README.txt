ClinicQ - updated files (staff page redesign, landing page, owner page: clinic network, new add-clinic form, delete clinic; register page live queue)

Step 1: Stop the dev server.
Step 2: Extract over D:\My projects\clinic-queue and choose "Replace the files in the destination".
Step 3: No SQL is needed for this update.
Step 4: Restart the server with npm run dev.
Step 5: Test, then push with:
  git add .
  git commit -m "UI refresh, delete clinic, live queue on register"
  git push

Note: the ZIP never contains server\.env.

Files included:
  client/src/components/QueueSnapshot.jsx
  client/src/pages/Admin.jsx
  client/src/pages/Home.jsx
  client/src/pages/Owner.jsx
  client/src/pages/Register.jsx
  client/src/pages/Token.jsx
  server/db.js
  server/index.js
