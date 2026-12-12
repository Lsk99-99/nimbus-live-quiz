# Start here (no Docker needed)

Needs: Java 21, Maven, Node 22, PostgreSQL 14+.

1. Create the database once:  `psql -U postgres -f setup-database.sql`
   (No local PostgreSQL? Make a free one at neon.tech and edit DB_URL / DB_USER / DB_PASSWORD at the top of start-backend.bat or .sh.)
2. Terminal 1: double-click / run `start-backend.bat` (Windows) or `./start-backend.sh` (Mac/Linux).
3. Terminal 2: `start-frontend.bat` or `./start-frontend.sh`.
4. Open http://localhost:5173/admin/login

**Admin login**
- Email: admin@nimbus.local
- Password: Nb-48617d78569f

These are development values only. Before deploying to AWS, set your own strong JWT_SECRET and ADMIN_PASSWORD
(see deploy/AWS.md) and do not publish this folder with the values above.

Tests: `run-tests.bat` (uses the livequiz_test database).
More detail: README.md
