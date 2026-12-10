<!-- 3g-project/
│
├── app/
│   │
│   ├── login/
│   │   └── page.jsx
│   │
│   ├── dashboard/
│   │   │
│   │   ├── layout.jsx
│   │   │
│   │   ├── teacher/
│   │   │   ├── page.jsx
│   │   │   ├── students/
│   │   │   │   └── page.jsx
│   │   │   ├── marks/
│   │   │   │   └── page.jsx
│   │   │   └── actions/
│   │   │       └── page.jsx
│   │   │
│   │   ├── student/
│   │   │   ├── page.jsx
│   │   │   ├── actions/
│   │   │   │   └── page.jsx
│   │   │   ├── submissions/
│   │   │   │   └── page.jsx
│   │   │   └── profile/
│   │   │       └── page.jsx
│   │   │
│   │   └── dean/
│   │       ├── page.jsx
│   │       ├── students/
│   │       │   └── page.jsx
│   │       ├── analytics/
│   │       │   └── page.jsx
│   │       ├── evidence/
│   │       │   └── page.jsx
│   │       └── reports/
│   │           └── page.jsx
│   │
│   ├── api/
│   │   ├── students/
│   │   │   └── route.js
│   │   ├── marks/
│   │   │   └── route.js
│   │   ├── actions/
│   │   │   └── route.js
│   │   ├── submissions/
│   │   │   └── route.js
│   │   └── analytics/
│   │       └── route.js
│   │
│   ├── layout.jsx
│   └── globals.css
│
├── components/
│   ├── ui/
│   ├── dashboard/
│   ├── teacher/
│   ├── student/
│   └── dean/
│
├── lib/
│   ├── db.js
│   ├── auth.js
│   ├── validations.js
│   ├── queries/
│   │   ├── students.js
│   │   ├── marks.js
│   │   ├── actions.js
│   │   └── analytics.js
│   └── utils.js
│
├── public/
│   ├── images/
│   └── icons/
│
├── .env
├── next.config.js
├── package.json
└── jsconfig.json -->

## Admin panel setup

1. Apply the database schema with `npm run db:setup`. This adds the admin role, account activation state, department-linked dean records, and academic-section catalog; existing sections and dean departments are backfilled where possible.
2. Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env`. The initial admin password must be at least 12 characters.
3. Run `npm run admin:bootstrap` to create the first admin, then sign in through `/login`.

The admin panel is available at `/dashboard/admin`. Its Excel template contains a `Users` sheet for student, teacher, and dean accounts and an `Assignments` sheet for student subject enrollments or teacher subject/section assignments. A workbook is imported atomically: a validation error prevents all rows from being saved.

Admins can add or remove assessment types in the catalog; a type cannot be removed while it is referenced by saved records. Teacher and dean assessment filters load the available types from this catalog. The catalog also configures the 3G Gallant cutoff as a top-rank threshold (initially 10); ties at the cutoff are included. Run `npm run db:setup` after updating the application to create and seed these settings.

User deactivation preserves academic history and immediately blocks future authenticated requests. Permanent deletion is separate and may cascade into student marks, submissions, or teacher-created activities; the panel requires confirmation and protects the last active admin. Dean dashboard data is restricted to the dean's department.

The admin panel's **Student promotion** tab can promote an individual student, a section, or an entire department semester. Admins select completely failed students from the roster to leave them in the current semester for that promotion. Select the destination academic year, and create matching next-semester sections with teacher course assignments first; promoted students keep their section label and receive those courses. Existing enrollments and assessment history are preserved.

## Email notifications

EmailJS sends one daily digest per teacher containing all unnotified student submissions (action, student name, roll number, semester, and section). The Vercel Cron Job runs daily at 11:30 UTC, which is 5:00 PM in Asia/Kolkata. Students are emailed when an action is assigned to them and when a teacher changes their submission status. Both student notifications use the same `EMAILJS_STUDENT_REVIEW_TEMPLATE_ID` template. The template can use `{{student_name}}`, `{{action_title}}`, `{{notification_title}}`, `{{notification_message}}`, `{{status}}`, `{{details_heading}}`, `{{details}}`, `{{course_code}}`, `{{semester}}`, `{{target_category}}`, `{{due_date}}`, and `{{teacher_name}}`.

1. Connect the Google sender account as an EmailJS service, then create a teacher-digest template and a student-review template.
2. Set each template's recipient to `{{to_email}}`. The digest template can render `{{teacher_name}}`, `{{submission_count}}`, and `{{submissions_html}}` (or `{{submissions_text}}`). The review template can render `{{student_name}}`, `{{action_title}}`, `{{status}}`, `{{feedback}}`, and `{{teacher_name}}`.
3. In EmailJS account security, select **Server-side** API access. Replace the EmailJS placeholders in `.env` with the service ID, public key, private key, template IDs, and sender account email. Store the private key and a strong `CRON_SECRET` as **Secret** environment variables in Vercel. Keep all keys server-side; do not use `NEXT_PUBLIC_` prefixes.
4. Run `npm run db:setup` to create the digest notification tracking table. Deploy to Vercel to activate the scheduled job.

The digest route only sends submissions not previously emailed; failed sends remain eligible for a later run. A local development server does not run Vercel Cron automatically.