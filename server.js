require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── LEVELS ────────────────────────────────────────────────────────────────
const LEVELS = [
  { level: 1,  minXP: 0,     maxXP: 200,   title: 'ROOKIE DEV' },
  { level: 2,  minXP: 200,   maxXP: 500,   title: 'CODE INITIATE' },
  { level: 3,  minXP: 500,   maxXP: 1000,  title: 'JUNIOR CODER' },
  { level: 4,  minXP: 1000,  maxXP: 1800,  title: 'BUG HUNTER' },
  { level: 5,  minXP: 1800,  maxXP: 3000,  title: 'STACK BUILDER' },
  { level: 6,  minXP: 3000,  maxXP: 4500,  title: 'API WARRIOR' },
  { level: 7,  minXP: 4500,  maxXP: 6500,  title: 'BACKEND KNIGHT' },
  { level: 8,  minXP: 6500,  maxXP: 9000,  title: 'SPRING SAMURAI' },
  { level: 9,  minXP: 9000,  maxXP: 12000, title: 'CODE ARCHITECT' },
  { level: 10, minXP: 12000, maxXP: 999999, title: 'INTERNSHIP READY' },
];

function getLevelData(xp) {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].minXP) return LEVELS[i];
  }
  return LEVELS[0];
}

const DAILY_QUOTES = [
  "Your future self is watching. Don't let him down.",
  "Every expert was once a beginner. Keep going.",
  "The code you write today is the portfolio that gets you hired tomorrow.",
  "Pain is temporary. A Java internship is forever.",
  "Consistency beats talent when talent doesn't show up.",
  "You are one commit away from a breakthrough.",
  "The grind is the reward.",
  "Elite devs are made in the hours no one sees.",
  "Stack overflow can wait. Your dreams cannot.",
  "Another day, another 50 XP closer to your goal.",
  "The best time to start was yesterday. The second best time is now.",
  "Ship code like your internship depends on it. Because it does.",
  "Your GitHub profile is your resume. Make every commit count.",
  "Hard days build strong developers.",
  "One problem solved today, one step closer to hired.",
];

// ─── MIDDLEWARE ─────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'java-quest-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

// ─── FILE UPLOAD ─────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const weekDir = path.join(__dirname, 'uploads', `week-${req.body.weekNumber || 'misc'}`);
    fs.mkdirSync(weekDir, { recursive: true });
    cb(null, weekDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, unique + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.originalname.endsWith('.java') || file.originalname.endsWith('.sql') || file.originalname.endsWith('.txt') || file.originalname.endsWith('.md')) {
      cb(null, true);
    } else {
      cb(new Error('Only .java, .sql, .txt, .md files allowed'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 }
});

// ─── AUTH MIDDLEWARE ─────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  next();
}

// ─── GAMIFICATION HELPERS ────────────────────────────────────────────────────
async function awardXP(userId, xpAmount) {
  try {
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    if (!stats) return null;

    const oldLevel = getLevelData(stats.total_xp);
    const newXP = stats.total_xp + xpAmount;
    const newLevelData = getLevelData(newXP);
    const leveledUp = newLevelData.level > oldLevel.level;

    await db.query(
      'UPDATE user_stats SET total_xp = ?, current_level = ? WHERE user_id = ?',
      [newXP, newLevelData.level, userId]
    );

    const unlocked = await checkAndUnlockAchievements(userId);

    return {
      xpGained: xpAmount,
      newXP,
      currentLevel: newLevelData.level,
      levelTitle: newLevelData.title,
      leveledUp,
      nextLevelXP: newLevelData.maxXP,
      currentLevelMinXP: newLevelData.minXP,
      achievementsUnlocked: unlocked
    };
  } catch (err) {
    console.error('awardXP error:', err);
    return null;
  }
}

async function checkAndUnlockAchievements(userId) {
  try {
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    const [existing] = await db.query('SELECT achievement_id FROM user_achievements WHERE user_id = ?', [userId]);
    const [achievements] = await db.query('SELECT * FROM achievements');
    const [completedTasks] = await db.query(
      `SELECT t.week_number, t.phase_number, t.track_type 
       FROM user_tasks ut JOIN tasks t ON ut.task_id = t.id 
       WHERE ut.user_id = ? AND ut.completed = 1`, [userId]
    );
    const [attended] = await db.query(
      'SELECT * FROM attendance WHERE user_id = ? AND checked_in = 1', [userId]
    );

    const existingIds = new Set(existing.map(a => a.achievement_id));
    const newlyUnlocked = [];

    for (const ach of achievements) {
      if (existingIds.has(ach.id)) continue;

      let unlock = false;
      const key = ach.achievement_key;

      if (key === 'first_boot') unlock = true;
      else if (key === 'seven_day_soldier') unlock = stats.current_streak >= 7;
      else if (key === 'thirty_day_warrior') unlock = stats.current_streak >= 30;
      else if (key === 'no_days_off') unlock = stats.current_streak >= 14;
      else if (key === 'first_commit') unlock = stats.github_commits >= 1;
      else if (key === 'hundred_problems') unlock = stats.problems_solved >= 100;
      else if (key === 'two_fifty_problems') unlock = stats.problems_solved >= 250;
      else if (key === 'internship_applied') unlock = stats.applications_sent >= 1;
      else if (key === 'oop_master') {
        const mainPhase1 = completedTasks.filter(t => t.phase_number === 1 && t.track_type === 'main');
        unlock = mainPhase1.length >= 18;
      }
      else if (key === 'sql_sensei') {
        const sqlTasks = completedTasks.filter(t => (t.week_number === 7 || t.week_number === 8) && t.track_type === 'main');
        unlock = sqlTasks.length >= 8;
      }
      else if (key === 'spring_initializr') {
        const springTasks = completedTasks.filter(t => t.week_number === 11 && t.track_type === 'main');
        unlock = springTasks.length >= 3;
      }
      else if (key === 'project_one_live') {
        const w22 = completedTasks.filter(t => t.week_number === 22 && t.track_type === 'project');
        unlock = w22.length >= 2;
      }
      else if (key === 'project_two_live') {
        const w25 = completedTasks.filter(t => t.week_number === 25 && t.track_type === 'project');
        unlock = w25.length >= 2;
      }
      else if (key === 'full_phase_clear') {
        const phases = [1, 2, 3, 4, 5];
        for (const p of phases) {
          const [phaseTotal] = await db.query('SELECT COUNT(*) as cnt FROM tasks WHERE phase_number = ?', [p]);
          const phaseDone = completedTasks.filter(t => t.phase_number === p).length;
          if (phaseDone >= phaseTotal[0].cnt && phaseTotal[0].cnt > 0) { unlock = true; break; }
        }
      }
      else if (key === 'comeback_kid') {
        // Check for attendance gap of 3+ days then return
        if (attended.length >= 2) {
          const dates = attended.map(a => new Date(a.date)).sort((a, b) => a - b);
          for (let i = 1; i < dates.length; i++) {
            const gap = (dates[i] - dates[i - 1]) / (1000 * 60 * 60 * 24);
            if (gap >= 3) { unlock = true; break; }
          }
        }
      }

      if (unlock) {
        try {
          await db.query(
            'INSERT IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)',
            [userId, ach.id]
          );
          // Award XP without recursion
          if (ach.xp_reward > 0) {
            await db.query(
              'UPDATE user_stats SET total_xp = total_xp + ? WHERE user_id = ?',
              [ach.xp_reward, userId]
            );
          }
          newlyUnlocked.push(ach);
        } catch (e) { /* ignore duplicate */ }
      }
    }

    return newlyUnlocked;
  } catch (err) {
    console.error('checkAchievements error:', err);
    return [];
  }
}

async function updateStreak(userId) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
  if (!stats) return;

  let newStreak = stats.current_streak;
  if (stats.last_active_date === yesterday) {
    newStreak = stats.current_streak + 1;
  } else if (stats.last_active_date !== today) {
    newStreak = 1;
  }

  const longestStreak = Math.max(newStreak, stats.longest_streak || 0);

  await db.query(
    'UPDATE user_stats SET current_streak = ?, longest_streak = ?, last_active_date = ? WHERE user_id = ?',
    [newStreak, longestStreak, today, userId]
  );

  return newStreak;
}

// ─── AUTH ROUTES ─────────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password, displayName } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
    if (username.length < 3) return res.status(400).json({ error: 'Username must be at least 3 characters' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const [existing] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
    if (existing.length > 0) return res.status(400).json({ error: 'Username already taken' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)',
      [username, hash, displayName || username]
    );

    const userId = result.insertId;
    const today = new Date().toISOString().slice(0, 10);

    await db.query(
      'INSERT INTO user_stats (user_id, total_xp, current_level, current_streak, longest_streak, problems_solved, github_commits, applications_sent, last_active_date, setup_complete) VALUES (?, 0, 1, 0, 0, 0, 0, 0, ?, 0)',
      [userId, today]
    );
    await db.query('INSERT INTO user_settings (user_id) VALUES (?)', [userId]);

    req.session.userId = userId;
    req.session.username = username;

    // Unlock First Boot achievement
    const [[firstBootAch]] = await db.query("SELECT id FROM achievements WHERE achievement_key = 'first_boot'");
    if (firstBootAch) {
      await db.query('INSERT IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)', [userId, firstBootAch.id]);
      await db.query('UPDATE user_stats SET total_xp = total_xp + 25 WHERE user_id = ?', [userId]);
    }

    res.json({ success: true, userId, username, setupComplete: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed. Check server logs.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    const [[user]] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) return res.status(401).json({ error: 'Invalid username or password' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Invalid username or password' });

    req.session.userId = user.id;
    req.session.username = user.username;

    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [user.id]);

    res.json({
      success: true,
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      setupComplete: stats?.setup_complete || false
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed. Check server logs.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  try {
    const [[user]] = await db.query('SELECT id, username, display_name FROM users WHERE id = ?', [req.session.userId]);
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [req.session.userId]);
    const [[settings]] = await db.query('SELECT * FROM user_settings WHERE user_id = ?', [req.session.userId]);
    if (!user) { req.session.destroy(); return res.json({ user: null }); }

    const levelData = getLevelData(stats?.total_xp || 0);
    res.json({ user, stats, settings, levelData });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── SETUP ───────────────────────────────────────────────────────────────────
app.post('/api/setup/complete', requireAuth, async (req, res) => {
  try {
    const { displayName, startWeek, currentWeek } = req.body;
    await db.query('UPDATE users SET display_name = ? WHERE id = ?', [displayName, req.session.userId]);
    await db.query(
      'UPDATE user_stats SET setup_complete = 1, current_week = ? WHERE user_id = ?',
      [currentWeek || 1, req.session.userId]
    );
    const xpResult = await awardXP(req.session.userId, 25);
    res.json({ success: true, xpResult });
  } catch (err) {
    res.status(500).json({ error: 'Setup failed' });
  }
});

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
app.get('/api/dashboard', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const [[user]] = await db.query('SELECT * FROM users WHERE id = ?', [userId]);
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    const levelData = getLevelData(stats?.total_xp || 0);

    // Today's tasks (current week)
    const currentWeek = stats?.current_week || 1;
    const [tasks] = await db.query(
      `SELECT t.*, COALESCE(ut.completed, 0) as completed, ut.completed_at
       FROM tasks t
       LEFT JOIN user_tasks ut ON ut.task_id = t.id AND ut.user_id = ?
       WHERE t.week_number = ?
       ORDER BY t.track_type, t.order_index`,
      [userId, currentWeek]
    );

    // Recent achievements
    const [recentAch] = await db.query(
      `SELECT a.*, ua.unlocked_at FROM user_achievements ua
       JOIN achievements a ON a.id = ua.achievement_id
       WHERE ua.user_id = ?
       ORDER BY ua.unlocked_at DESC LIMIT 3`,
      [userId]
    );

    // Attendance check today
    const today = new Date().toISOString().slice(0, 10);
    const [[todayAttendance]] = await db.query(
      'SELECT * FROM attendance WHERE user_id = ? AND date = ?', [userId, today]
    );

    // Overall progress
    const [[totalTasks]] = await db.query('SELECT COUNT(*) as cnt FROM tasks');
    const [[doneTasks]] = await db.query(
      'SELECT COUNT(*) as cnt FROM user_tasks WHERE user_id = ? AND completed = 1', [userId]
    );

    // Phase progress
    const [phaseProgress] = await db.query(
      `SELECT t.phase_number, COUNT(t.id) as total, 
       SUM(CASE WHEN ut.completed = 1 THEN 1 ELSE 0 END) as completed
       FROM tasks t
       LEFT JOIN user_tasks ut ON ut.task_id = t.id AND ut.user_id = ?
       GROUP BY t.phase_number ORDER BY t.phase_number`,
      [userId]
    );

    const quote = DAILY_QUOTES[new Date().getDate() % DAILY_QUOTES.length];
    const weekNumber = Math.ceil((new Date() - new Date(new Date().getFullYear(), 0, 1)) / (7 * 24 * 60 * 60 * 1000));

    // Streak warning
    const streakWarning = stats?.current_streak === 0 && stats?.longest_streak > 0;
    const [[lastAttendance]] = await db.query(
      'SELECT date FROM attendance WHERE user_id = ? AND checked_in = 1 ORDER BY date DESC LIMIT 1',
      [userId]
    );
    let daysMissed = 0;
    if (lastAttendance) {
      daysMissed = Math.floor((Date.now() - new Date(lastAttendance.date)) / 86400000);
    }

    res.json({
      user, stats, levelData, tasks, recentAch,
      todayCheckedIn: todayAttendance?.checked_in || false,
      totalTasks: totalTasks.cnt,
      doneTasks: doneTasks.cnt,
      phaseProgress, quote, weekNumber,
      currentWeek, streakWarning, daysMissed
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Dashboard load failed' });
  }
});

// ─── ATTENDANCE ───────────────────────────────────────────────────────────────
app.post('/api/attendance/checkin', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const today = new Date().toISOString().slice(0, 10);

    const [[existing]] = await db.query(
      'SELECT * FROM attendance WHERE user_id = ? AND date = ?', [userId, today]
    );
    if (existing?.checked_in) return res.status(400).json({ error: 'Already checked in today!' });

    const newStreak = await updateStreak(userId);
    const xpResult = await awardXP(userId, 10);

    await db.query(
      'INSERT INTO attendance (user_id, date, checked_in, xp_earned) VALUES (?, ?, 1, 10) ON DUPLICATE KEY UPDATE checked_in = 1, xp_earned = 10',
      [userId, today]
    );

    res.json({ success: true, streak: newStreak, xpResult, message: 'SYSTEM BOOT SUCCESSFUL — You are online.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Check-in failed' });
  }
});

app.get('/api/attendance/calendar', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    const [attendance] = await db.query(
      'SELECT date, checked_in, xp_earned FROM attendance WHERE user_id = ? ORDER BY date',
      [userId]
    );

    const today = new Date().toISOString().slice(0, 10);
    const [[lastCheck]] = await db.query(
      'SELECT date FROM attendance WHERE user_id = ? AND checked_in = 1 ORDER BY date DESC LIMIT 1',
      [userId]
    );

    res.json({
      attendance,
      currentStreak: stats?.current_streak || 0,
      longestStreak: stats?.longest_streak || 0,
      today,
      lastCheckin: lastCheck?.date || null,
      totalDays: attendance.filter(a => a.checked_in).length
    });
  } catch (err) {
    res.status(500).json({ error: 'Calendar load failed' });
  }
});

// ─── TASKS ────────────────────────────────────────────────────────────────────
app.get('/api/tasks/:weekNumber', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const week = parseInt(req.params.weekNumber);
    if (isNaN(week) || week < 1 || week > 34) return res.status(400).json({ error: 'Invalid week' });

    const [tasks] = await db.query(
      `SELECT t.*, COALESCE(ut.completed, 0) as completed, ut.completed_at
       FROM tasks t
       LEFT JOIN user_tasks ut ON ut.task_id = t.id AND ut.user_id = ?
       WHERE t.week_number = ?
       ORDER BY t.track_type, t.order_index`,
      [userId, week]
    );

    const completedCount = tasks.filter(t => t.completed).length;
    const allDone = tasks.length > 0 && completedCount === tasks.length;

    res.json({ tasks, week, completedCount, total: tasks.length, allDone });
  } catch (err) {
    res.status(500).json({ error: 'Tasks load failed' });
  }
});

app.post('/api/tasks/:taskId/complete', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const taskId = parseInt(req.params.taskId);

    const [[task]] = await db.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const [[existing]] = await db.query(
      'SELECT * FROM user_tasks WHERE user_id = ? AND task_id = ?', [userId, taskId]
    );
    if (existing?.completed) return res.status(400).json({ error: 'Task already completed' });

    await db.query(
      'INSERT INTO user_tasks (user_id, task_id, completed, completed_at) VALUES (?, ?, 1, NOW()) ON DUPLICATE KEY UPDATE completed = 1, completed_at = NOW()',
      [userId, taskId]
    );

    await updateStreak(userId);
    const xpResult = await awardXP(userId, task.xp_reward || 25);

    // Check if whole week done → bonus XP
    const [weekTasks] = await db.query('SELECT id FROM tasks WHERE week_number = ?', [task.week_number]);
    const [doneWeekTasks] = await db.query(
      'SELECT id FROM user_tasks WHERE user_id = ? AND task_id IN (?) AND completed = 1',
      [userId, weekTasks.map(t => t.id)]
    );

    let weekBonus = null;
    if (doneWeekTasks.length === weekTasks.length) {
      weekBonus = await awardXP(userId, 100);
      weekBonus.isWeekBonus = true;
    }

    res.json({
      success: true,
      taskId,
      xpResult,
      weekBonus,
      message: `Mission objective completed: ${task.task_description.slice(0, 50)}...`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Task completion failed' });
  }
});

app.post('/api/tasks/:taskId/uncomplete', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const taskId = parseInt(req.params.taskId);
    await db.query(
      'UPDATE user_tasks SET completed = 0, completed_at = NULL WHERE user_id = ? AND task_id = ?',
      [userId, taskId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to uncomplete task' });
  }
});

app.put('/api/user/week', requireAuth, async (req, res) => {
  try {
    const { week } = req.body;
    if (!week || week < 1 || week > 34) return res.status(400).json({ error: 'Invalid week number' });
    await db.query('UPDATE user_stats SET current_week = ? WHERE user_id = ?', [week, req.session.userId]);
    res.json({ success: true, week });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update week' });
  }
});

// ─── ACHIEVEMENTS ─────────────────────────────────────────────────────────────
app.get('/api/achievements', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const [achievements] = await db.query('SELECT * FROM achievements ORDER BY id');
    const [userAch] = await db.query(
      'SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = ?', [userId]
    );
    const unlocked = new Map(userAch.map(a => [a.achievement_id, a.unlocked_at]));

    const result = achievements.map(a => ({
      ...a,
      unlocked: unlocked.has(a.id),
      unlocked_at: unlocked.get(a.id) || null
    }));

    res.json({ achievements: result });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load achievements' });
  }
});

// ─── STATS ────────────────────────────────────────────────────────────────────
app.get('/api/stats', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const [[stats]] = await db.query('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    const levelData = getLevelData(stats?.total_xp || 0);

    const [attendance] = await db.query('SELECT * FROM attendance WHERE user_id = ? ORDER BY date', [userId]);
    const [weeklyTasks] = await db.query(
      `SELECT t.week_number, COUNT(ut.id) as completed
       FROM user_tasks ut JOIN tasks t ON ut.task_id = t.id
       WHERE ut.user_id = ? AND ut.completed = 1
       GROUP BY t.week_number ORDER BY t.week_number`,
      [userId]
    );
    const [dsaByTrack] = await db.query(
      `SELECT t.track_type, COUNT(ut.id) as completed
       FROM user_tasks ut JOIN tasks t ON ut.task_id = t.id
       WHERE ut.user_id = ? AND ut.completed = 1
       GROUP BY t.track_type`,
      [userId]
    );
    const [phaseProgress] = await db.query(
      `SELECT t.phase_number, COUNT(t.id) as total,
       SUM(CASE WHEN ut.completed = 1 THEN 1 ELSE 0 END) as completed
       FROM tasks t LEFT JOIN user_tasks ut ON ut.task_id = t.id AND ut.user_id = ?
       GROUP BY t.phase_number ORDER BY t.phase_number`,
      [userId]
    );
    const [[totalTasksRow]] = await db.query('SELECT COUNT(*) as cnt FROM tasks');
    const [[doneTasksRow]] = await db.query(
      'SELECT COUNT(*) as cnt FROM user_tasks WHERE user_id = ? AND completed = 1', [userId]
    );

    const readinessPct = Math.round((doneTasksRow.cnt / totalTasksRow.cnt) * 100) || 0;

    res.json({
      stats, levelData, attendance, weeklyTasks, dsaByTrack, phaseProgress,
      totalTasks: totalTasksRow.cnt,
      doneTasks: doneTasksRow.cnt,
      readinessPct
    });
  } catch (err) {
    res.status(500).json({ error: 'Stats load failed' });
  }
});

app.post('/api/stats/leetcode', requireAuth, async (req, res) => {
  try {
    const { count } = req.body;
    if (!count || count < 1) return res.status(400).json({ error: 'Count must be at least 1' });
    const xpPerProblem = 10;
    await db.query(
      'UPDATE user_stats SET problems_solved = problems_solved + ? WHERE user_id = ?',
      [count, req.session.userId]
    );
    const xpResult = await awardXP(req.session.userId, count * xpPerProblem);
    res.json({ success: true, count, xpResult });
  } catch (err) {
    res.status(500).json({ error: 'Failed to log problems' });
  }
});

app.post('/api/stats/github', requireAuth, async (req, res) => {
  try {
    const { count } = req.body;
    const num = Math.max(1, parseInt(count) || 1);
    await db.query(
      'UPDATE user_stats SET github_commits = github_commits + ? WHERE user_id = ?',
      [num, req.session.userId]
    );
    const xpResult = await awardXP(req.session.userId, num * 15);
    await checkAndUnlockAchievements(req.session.userId); // first_commit check
    res.json({ success: true, count: num, xpResult });
  } catch (err) {
    res.status(500).json({ error: 'Failed to log commits' });
  }
});

app.post('/api/stats/application', requireAuth, async (req, res) => {
  try {
    await db.query(
      'UPDATE user_stats SET applications_sent = applications_sent + 1 WHERE user_id = ?',
      [req.session.userId]
    );
    const xpResult = await awardXP(req.session.userId, 20);
    res.json({ success: true, xpResult });
  } catch (err) {
    res.status(500).json({ error: 'Failed to log application' });
  }
});

// ─── CODE UPLOADS ─────────────────────────────────────────────────────────────
app.post('/api/upload', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });
    const weekNumber = parseInt(req.body.weekNumber) || null;
    const [result] = await db.query(
      'INSERT INTO code_uploads (user_id, filename, filepath, week_number, file_size) VALUES (?, ?, ?, ?, ?)',
      [req.session.userId, req.file.originalname, req.file.path, weekNumber, req.file.size]
    );
    const xpResult = await awardXP(req.session.userId, 15);
    res.json({
      success: true,
      file: { id: result.insertId, filename: req.file.originalname, weekNumber, size: req.file.size },
      xpResult
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Upload failed: ' + err.message });
  }
});

app.get('/api/uploads', requireAuth, async (req, res) => {
  try {
    const [files] = await db.query(
      'SELECT * FROM code_uploads WHERE user_id = ? ORDER BY uploaded_at DESC',
      [req.session.userId]
    );
    res.json({ files });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load uploads' });
  }
});

app.get('/api/uploads/:id/content', requireAuth, async (req, res) => {
  try {
    const [[file]] = await db.query(
      'SELECT * FROM code_uploads WHERE id = ? AND user_id = ?',
      [req.params.id, req.session.userId]
    );
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (!fs.existsSync(file.filepath)) return res.status(404).json({ error: 'File missing from disk' });
    const content = fs.readFileSync(file.filepath, 'utf8');
    res.json({ content, filename: file.filename });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read file' });
  }
});

app.get('/api/uploads/:id/download', requireAuth, async (req, res) => {
  try {
    const [[file]] = await db.query(
      'SELECT * FROM code_uploads WHERE id = ? AND user_id = ?',
      [req.params.id, req.session.userId]
    );
    if (!file) return res.status(404).json({ error: 'File not found' });
    res.download(file.filepath, file.filename);
  } catch (err) {
    res.status(500).json({ error: 'Download failed' });
  }
});

app.delete('/api/uploads/:id', requireAuth, async (req, res) => {
  try {
    const [[file]] = await db.query(
      'SELECT * FROM code_uploads WHERE id = ? AND user_id = ?',
      [req.params.id, req.session.userId]
    );
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (fs.existsSync(file.filepath)) fs.unlinkSync(file.filepath);
    await db.query('DELETE FROM code_uploads WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Delete failed' });
  }
});

// ─── NOTES ────────────────────────────────────────────────────────────────────
app.get('/api/notes', requireAuth, async (req, res) => {
  try {
    const { search, week } = req.query;
    let query = 'SELECT * FROM notes WHERE user_id = ?';
    const params = [req.session.userId];
    if (search) { query += ' AND (content LIKE ? OR title LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    if (week) { query += ' AND week_number = ?'; params.push(parseInt(week)); }
    query += ' ORDER BY updated_at DESC';
    const [notes] = await db.query(query, params);
    res.json({ notes });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load notes' });
  }
});

app.post('/api/notes', requireAuth, async (req, res) => {
  try {
    const { title, content, weekNumber } = req.body;
    const [result] = await db.query(
      'INSERT INTO notes (user_id, title, content, week_number) VALUES (?, ?, ?, ?)',
      [req.session.userId, title || 'Untitled Note', content || '', weekNumber || null]
    );
    const [[note]] = await db.query('SELECT * FROM notes WHERE id = ?', [result.insertId]);
    res.json({ success: true, note });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create note' });
  }
});

app.put('/api/notes/:id', requireAuth, async (req, res) => {
  try {
    const { title, content, weekNumber } = req.body;
    await db.query(
      'UPDATE notes SET title = ?, content = ?, week_number = ?, updated_at = NOW() WHERE id = ? AND user_id = ?',
      [title, content, weekNumber || null, req.params.id, req.session.userId]
    );
    const [[note]] = await db.query('SELECT * FROM notes WHERE id = ?', [req.params.id]);
    res.json({ success: true, note });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update note' });
  }
});

app.delete('/api/notes/:id', requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM notes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete note' });
  }
});

// ─── SETTINGS ─────────────────────────────────────────────────────────────────
app.get('/api/settings', requireAuth, async (req, res) => {
  try {
    const [[settings]] = await db.query('SELECT * FROM user_settings WHERE user_id = ?', [req.session.userId]);
    const [[user]] = await db.query('SELECT username, display_name FROM users WHERE id = ?', [req.session.userId]);
    res.json({ settings, user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.put('/api/settings', requireAuth, async (req, res) => {
  try {
    const { soundEnabled, animationsEnabled, displayName } = req.body;
    await db.query(
      'UPDATE user_settings SET sound_enabled = ?, animations_enabled = ? WHERE user_id = ?',
      [soundEnabled !== false, animationsEnabled !== false, req.session.userId]
    );
    if (displayName) {
      await db.query('UPDATE users SET display_name = ? WHERE id = ?', [displayName, req.session.userId]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

app.post('/api/settings/change-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'New password must be at least 6 chars' });
    const [[user]] = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.session.userId]);
    const match = await bcrypt.compare(currentPassword, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.session.userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Password change failed' });
  }
});

app.post('/api/settings/reset', requireAuth, async (req, res) => {
  try {
    const { confirm } = req.body;
    if (confirm !== 'RESET') return res.status(400).json({ error: 'Type RESET to confirm' });
    const userId = req.session.userId;
    const today = new Date().toISOString().slice(0, 10);
    await db.query('DELETE FROM user_tasks WHERE user_id = ?', [userId]);
    await db.query('DELETE FROM user_achievements WHERE user_id = ?', [userId]);
    await db.query('DELETE FROM attendance WHERE user_id = ?', [userId]);
    await db.query(
      'UPDATE user_stats SET total_xp = 0, current_level = 1, current_streak = 0, longest_streak = 0, problems_solved = 0, github_commits = 0, applications_sent = 0, current_week = 1, last_active_date = ?, setup_complete = 0 WHERE user_id = ?',
      [today, userId]
    );
    res.json({ success: true, message: 'Progress reset. The mission begins anew.' });
  } catch (err) {
    res.status(500).json({ error: 'Reset failed' });
  }
});

// ─── SPA FALLBACK ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── START ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════╗
  ║         JAVA QUEST SERVER             ║
  ║   Running on http://localhost:${PORT}   ║
  ║   Your mission begins now.            ║
  ╚═══════════════════════════════════════╝
  `);
});
