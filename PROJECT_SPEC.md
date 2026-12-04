# EduQuizz — Product Specification (`PROJECT_SPEC.md`)

**Product**: EduQuizz  
**Owner**: EduSmart Systems  
**Tagline**: Play. Learn. Compete. Excel.  
**Target Curriculum**: Kenyan Competency-Based Curriculum (CBC) Grades 1–12  
**Target Production Domain**: `eduquizz.edusmart.co.ke`

## 1. Confirmed Business Decisions

- **Free Accounts**: Teacher accounts and Student accounts are free.
- **Dual Live Participation**: Supports both registered student accounts and PIN-based guest live quiz participation (guests cannot access private assignments, persistent student records, or confidential reports).
- **Teacher Student Cap**: Maximum **50 active students** per teacher, enforced both on the server and in Firestore security rules.
- **Live Session Cap**: Maximum **50 concurrent participants** per live quiz session, enforced authoritatively on the WebSocket server.
- **Dual Quiz Libraries**:
  - **Private Teacher Library**: Author, edit (with version preservation), duplicate, and reuse without consuming AI credits.
  - **Moderated Shared EduQuizz Library**: Teacher submissions enter `pending_review` and must be reviewed and approved by Authorised Content Reviewers or Platform Administrators before publication.
- **AI Question Generation Quotas**: Powered by server-side Gemini (`gemini-4-hydrogen`) with configurable monthly limits (default **20 AI-generated quiz drafts per teacher per month**, editable by administrators). Manual creation, duplication, and failed AI calls never consume credits.
- **Assessment & Engagement Suite**: Live multiplayer arena (individual & team modes), scheduled assignments/homework/revision with sealed answer keys, automatic & teacher-reviewed marking, printable/CSV analytics reports, and server-validated XP, streaks, levels, badges, and leaderboards.
- **EduSmart Systems Promotional Area**: Admin-managed promotional video player, sliding image carousel, banners, product cards, and enquiry links — strictly never interrupting active quizzes.

## 2. User Roles & Permission Matrix

| Capability | Platform Admin | Content Reviewer | Teacher | Registered Student | Guest (PIN) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Live Quiz PIN Participation | Yes | Yes | Yes | Yes | Yes |
| Host Live Quiz (up to 50 players) | Yes | No | Yes | No | No |
| Manage Classes & Roster (max 50 active) | All | No | Own | Join via Invite | No |
| Private Quiz Library & Editor | All | Own | Own | No | No |
| Submit Quiz to Shared Library | Yes | Yes | Yes | No | No |
| Moderate Shared Library Submissions | Yes | Yes | No | No | No |
| AI Question Generation (Quota-limited) | Yes | No | Yes | No | No |
| Manage & Import CBC Curriculum | Yes | Yes | Read | Read | No |
| Create & Grade Assignments | All | No | Own | Submit Own | No |
| View Student Reports & Export CSV | All | No | Own Classes | Own Only | No |
| Manage Roles, Quotas & Promo Media | Yes | No | No | No | No |
| View Audit Logs | Yes | Create Only | No | No | No |
