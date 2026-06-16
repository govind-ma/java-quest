# ⚡ JAVA QUEST — Internship OS

> *A gamified Java learning tracker. Level up your skills. Earn your internship.*

Cyberpunk RPG-style web application for tracking your 34-week Java backend internship prep journey. Built with Node.js + Express + MySQL + Vanilla JS.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js v18+** → [nodejs.org](https://nodejs.org)
- **MySQL 8+** running locally → [mysql.com](https://dev.mysql.com/downloads/)

### 1. Create the MySQL Database
Open MySQL Workbench or your terminal and run:
```sql
CREATE DATABASE java_quest;
```

### 2. Configure Environment
```bash
cd java-quest
copy .env.example .env
```
Open `.env` and fill in your MySQL credentials:
```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_actual_password
DB_NAME=java_quest
SESSION_SECRET=any-long-random-string-here
PORT=3000
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Seed the Database
This creates all tables and inserts all 34 weeks of tasks + 15 achievements:
```bash
node seed.js
```

### 5. Start the Server
```bash
node server.js
```

### 6. Open the App
Visit: **http://localhost:3000**

Register your account, complete the setup wizard, and start your mission! 🎯

---

## 🎮 Features

### Gamification
| Feature | Details |
|---------|---------|
| **XP System** | Earn XP for every action — tasks, check-ins, commits, problems |
| **10 Levels** | Rookie Dev → Internship Ready |
| **15 Achievements** | Unlock for streaks, milestones, project deploys |
| **Level-Up Overlay** | Full-screen animated level-up with typewriter title reveal |
| **Achievement Cards** | Slide-in notification with glow effect |
| **Sound Effects** | Web Audio API — toggle on/off in settings |

### XP Rewards
| Action | XP |
|--------|----|
| Daily check-in | +10 |
| Complete main track task | +25 |
| Complete DSA task | +20 |
| Push to GitHub (logged) | +15 |
| Complete full day (all tasks) | +50 bonus |
| Complete full week | +100 bonus |
| LeetCode problem solved | +10 each |
| Upload a code file | +15 |
| Send an internship application | +20 |

### Level System
| Level | XP Range | Title |
|-------|----------|-------|
| 1 | 0–200 | ROOKIE DEV |
| 2 | 200–500 | CODE INITIATE |
| 3 | 500–1000 | JUNIOR CODER |
| 4 | 1000–1800 | BUG HUNTER |
| 5 | 1800–3000 | STACK BUILDER |
| 6 | 3000–4500 | API WARRIOR |
| 7 | 4500–6500 | BACKEND KNIGHT |
| 8 | 6500–9000 | SPRING SAMURAI |
| 9 | 9000–12000 | CODE ARCHITECT |
| 10 | 12000+ | INTERNSHIP READY |

---

## 📋 Roadmap (34 Weeks)

| Phase | Weeks | Topics |
|-------|-------|--------|
| 1 | 1–6 | Core Java (OOP, Collections, Streams, Java 8) |
| 2 | 7–10 | SQL, JDBC, Git, Spring Core |
| 3 | 11–18 | Spring Boot, JPA, Security, JWT |
| 4 | 19–26 | Portfolio Projects (2 deployed APIs) |
| 5 | 27–34 | Resume, Applications, Interview Prep |

---

## 🗄️ Database Schema

```
users              — Authentication
user_settings      — Sound/animation preferences  
user_stats         — XP, level, streaks, commits, problems
attendance         — Daily check-in calendar
tasks              — All 34 weeks of roadmap tasks (~200 rows)
user_tasks         — Completion tracking per user
achievements       — 15 achievement definitions
user_achievements  — Unlocked achievements per user
code_uploads       — Uploaded .java/.sql files
notes              — Markdown daily notes
```

---

## 🔗 API Endpoints

```
POST /api/auth/register          — Register
POST /api/auth/login             — Login
POST /api/auth/logout            — Logout
GET  /api/auth/me                — Get session user

GET  /api/dashboard              — Full dashboard data
POST /api/attendance/checkin     — Daily check-in (+10 XP)
GET  /api/attendance/calendar    — 180-day calendar data

GET  /api/tasks/:week            — Tasks for a week
POST /api/tasks/:id/complete     — Complete task (+XP)
POST /api/tasks/:id/uncomplete   — Undo completion
PUT  /api/user/week              — Set current week

GET  /api/achievements           — All achievements + unlock status
GET  /api/stats                  — Full stats page data
POST /api/stats/leetcode         — Log problems solved (+10 XP each)
POST /api/stats/github           — Log commits (+15 XP each)
POST /api/stats/application      — Log internship application (+20 XP)

POST /api/upload                 — Upload .java/.sql file (+15 XP)
GET  /api/uploads                — List uploaded files
GET  /api/uploads/:id/content    — Get file content
GET  /api/uploads/:id/download   — Download file
DELETE /api/uploads/:id          — Delete file

GET  /api/notes                  — Get notes (supports ?search=&week=)
POST /api/notes                  — Create note
PUT  /api/notes/:id              — Update note
DELETE /api/notes/:id            — Delete note

GET  /api/settings               — Get preferences
PUT  /api/settings               — Update preferences
POST /api/settings/change-password
POST /api/settings/reset         — Reset all progress (requires "RESET" confirm)
POST /api/setup/complete         — Complete first-time setup wizard
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3 (Vanilla), JavaScript (Vanilla SPA) |
| Backend | Node.js, Express.js |
| Database | MySQL 8 + mysql2 |
| Auth | express-session + bcryptjs |
| File Upload | multer |
| Charts | Chart.js (CDN) |
| Markdown | marked.js (CDN) |
| Code Highlighting | highlight.js (CDN) |
| Fonts | Google Fonts (Share Tech Mono + Inter) |

---

## 🎨 Design

- **Theme**: Cyberpunk dark — neon green `#00ff9f` + neon purple `#bf5fff` + cyan `#00d4ff`
- **Background**: Near-black `#0a0a0f` with CSS circuit grid pattern + scanline animation
- **Fonts**: Share Tech Mono (monospace terminal) + Inter (body)
- **Effects**: Neon box-shadows, glowing borders, typewriter animation, particle effects

---

## 📁 File Structure

```
java-quest/
├── server.js          Express server + all 30+ API routes
├── db.js              MySQL2 connection pool
├── seed.js            DB schema + all 34 weeks of task data
├── package.json
├── .env               (create from .env.example)
├── public/
│   ├── index.html     SPA shell
│   ├── style.css      Full cyberpunk design system
│   └── app.js         All frontend logic + SPA routing
└── uploads/           Uploaded Java/SQL files (auto-created)
```

---

## 💡 Tips

- **Check in daily** to maintain your streak — missing 2 days shows a warning
- **Log your LeetCode** problems from the dashboard quick actions panel
- **Log GitHub commits** to earn XP and unlock the First Commit achievement
- **Set your current week** in Settings → Mission Week if you're already mid-roadmap
- **Upload your Java files** to the Code Vault to keep them organized and earn XP

---

*Built for the grind. Every line of code, every commit, every problem solved — it all counts.*

**Your future self is watching. Don't let him down. ⚡**
