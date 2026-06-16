/* ═══════════════════════════════════════════════════════════════
   JAVA QUEST — Full SPA Frontend Logic
   app.js — All views, routing, API, gamification, sounds
   ═══════════════════════════════════════════════════════════════ */

'use strict';

// ─── STATE ───────────────────────────────────────────────────────
const State = {
  user: null,
  stats: null,
  settings: { sound_enabled: true, animations_enabled: true },
  levelData: null,
  currentView: null,
  charts: {},
  editingNoteId: null,
  sidebarOpen: false,
};

// ─── LEVEL DATA ───────────────────────────────────────────────────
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

// ─── API LAYER ───────────────────────────────────────────────────
const API = {
  async request(method, url, body) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({ error: 'Invalid server response' }));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  },
  get:    (url)        => API.request('GET', url),
  post:   (url, body)  => API.request('POST', url, body),
  put:    (url, body)  => API.request('PUT', url, body),
  delete: (url)        => API.request('DELETE', url),

  async upload(url, formData) {
    const res = await fetch(url, { method: 'POST', body: formData, credentials: 'same-origin' });
    const data = await res.json().catch(() => ({ error: 'Upload error' }));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data;
  }
};

// ─── SOUND SYSTEM ────────────────────────────────────────────────
const Sound = {
  ctx: null,
  init() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
    }
  },
  play(type) {
    if (!State.settings.sound_enabled) return;
    this.init();
    if (!this.ctx) return;
    const ac = this.ctx;

    const patterns = {
      complete: [[523, 0, 0.1, 0.15], [659, 0.1, 0.1, 0.12], [784, 0.2, 0.15, 0.1]],
      levelup:  [[330, 0, 0.08], [440, 0.08, 0.08], [523, 0.16, 0.08], [659, 0.24, 0.08], [784, 0.32, 0.3]],
      checkin:  [[220, 0, 0.06], [330, 0.07, 0.1]],
      achieve:  [[523, 0, 0.1], [784, 0.1, 0.1], [1047, 0.2, 0.3]],
      error:    [[200, 0, 0.1], [150, 0.1, 0.15]],
      click:    [[800, 0, 0.03, 0.05]],
    };

    const notes = patterns[type] || patterns.click;
    notes.forEach(([freq, delay, dur, vol = 0.08]) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.type = type === 'error' ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      const t = ac.currentTime + delay;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.02);
      gain.gain.linearRampToValueAtTime(0, t + dur);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }
};

// ─── TOAST NOTIFICATIONS ─────────────────────────────────────────
function toast(msg, type = 'success', duration = 3000) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icons = { success: '✓', error: '✗', warn: '⚠', info: 'ℹ' };
  el.innerHTML = `<span>${icons[type] || '•'}</span><span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 350);
  }, duration);
}

// ─── GAMIFICATION EFFECTS ─────────────────────────────────────────
function handleGameResponse(data) {
  if (!data) return;
  if (data.xpResult) handleXPResult(data.xpResult);
  if (data.weekBonus) {
    setTimeout(() => handleXPResult(data.weekBonus, true), 1200);
  }
}

function handleXPResult(xpResult, isBonus = false) {
  if (!xpResult) return;

  // Update nav XP bar
  updateNavStats(xpResult);

  if (isBonus) {
    toast(`⚡ WEEK COMPLETE BONUS! +${xpResult.xpGained} XP`, 'success', 4000);
  } else if (xpResult.xpGained > 0) {
    toast(`+${xpResult.xpGained} XP`, 'success', 2000);
  }

  if (xpResult.leveledUp && State.settings.animations_enabled) {
    Sound.play('levelup');
    showLevelUp(xpResult.currentLevel, xpResult.levelTitle, xpResult.xpGained);
  }

  if (xpResult.achievementsUnlocked?.length) {
    xpResult.achievementsUnlocked.forEach((ach, i) => {
      setTimeout(() => showAchievement(ach), (i + 1) * 1500);
    });
  }
}

function updateNavStats(xpResult) {
  if (!xpResult) return;
  const xp = xpResult.newXP || (State.stats?.total_xp || 0);
  const ld = getLevelData(xp);
  const pct = ((xp - ld.minXP) / (ld.maxXP - ld.minXP) * 100).toFixed(1);

  const xpBar = document.getElementById('nav-xp-bar');
  if (xpBar) xpBar.style.width = pct + '%';
  const xpCur = document.getElementById('nav-xp-current');
  const xpMax = document.getElementById('nav-xp-max');
  if (xpCur) xpCur.textContent = xp.toLocaleString();
  if (xpMax) xpMax.textContent = ld.maxXP === 999999 ? '∞' : ld.maxXP.toLocaleString();

  const navLevel = document.getElementById('nav-level');
  if (navLevel) navLevel.textContent = `Lv.${ld.level}`;
  const navTitle = document.getElementById('nav-title');
  if (navTitle) navTitle.textContent = ld.title;

  // Update state
  if (State.stats) State.stats.total_xp = xp;
}

function showLevelUp(level, title, xp) {
  const overlay = document.getElementById('levelup-overlay');
  document.getElementById('levelup-number').textContent = level;
  document.getElementById('levelup-xp').textContent = `+${xp} XP`;

  // Typewriter effect for title
  const titleEl = document.getElementById('levelup-title');
  titleEl.textContent = '';
  let i = 0;
  const interval = setInterval(() => {
    titleEl.textContent += title[i] || '';
    i++;
    if (i >= title.length) clearInterval(interval);
  }, 60);

  overlay.classList.remove('hidden');
  overlay.classList.add('active');
  createParticles();
}

function createParticles() {
  const container = document.getElementById('levelup-particles');
  container.innerHTML = '';
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    const size = Math.random() * 6 + 2;
    p.style.cssText = `
      position:absolute; width:${size}px; height:${size}px;
      background: hsl(${140 + Math.random()*60}, 100%, 60%);
      border-radius: 50%;
      left: ${Math.random()*100}%; top: ${Math.random()*100}%;
      animation: particleFloat ${2+Math.random()*3}s ease-in-out infinite;
      opacity: ${0.4 + Math.random()*0.6};
      box-shadow: 0 0 6px currentColor;
    `;
    container.appendChild(p);
  }
  // Add particle keyframes if not already added
  if (!document.getElementById('particle-style')) {
    const style = document.createElement('style');
    style.id = 'particle-style';
    style.textContent = `@keyframes particleFloat { 0%,100%{transform:translateY(0) scale(1)} 50%{transform:translateY(-20px) scale(1.2)} }`;
    document.head.appendChild(style);
  }
}

function showAchievement(ach) {
  Sound.play('achieve');
  document.getElementById('ach-icon').textContent = ach.icon || '🏆';
  document.getElementById('ach-title').textContent = ach.title;
  document.getElementById('ach-desc').textContent = ach.description;
  document.getElementById('ach-xp').textContent = `+${ach.xp_reward} XP`;
  const notif = document.getElementById('achievement-notif');
  notif.classList.add('show');
  setTimeout(() => notif.classList.remove('show'), 5000);
}

// ─── ROUTING ─────────────────────────────────────────────────────
// VIEWS map is populated after Views object definition (see bottom of file)
let VIEWS = {};

function route(hash) {
  const view = (hash || location.hash || '#dashboard').replace('#', '');
  if (!State.user) { App.showView('login'); return; }
  navigate(view);
}

async function navigate(viewName) {
  // Destroy old charts
  Object.values(State.charts).forEach(c => { try { c.destroy(); } catch(e){} });
  State.charts = {};

  State.currentView = viewName;
  const content = document.getElementById('main-content');
  content.innerHTML = '<div class="loading-screen"><div class="loading-spinner"></div><div class="loading-text">LOADING...</div></div>';

  // Update nav active state
  document.querySelectorAll('.nav-link').forEach(a => {
    a.classList.toggle('active', a.dataset.view === viewName);
  });

  try {
    const renderFn = VIEWS[viewName];
    if (renderFn) await renderFn(content);
    else content.innerHTML = '<div class="loading-screen"><div class="loading-text">VIEW NOT FOUND</div></div>';
  } catch(err) {
    console.error('View render error:', err);
    content.innerHTML = `<div class="loading-screen"><div class="error-box">SYSTEM ERROR: ${err.message}</div></div>`;
  }

  // Close sidebar on mobile
  if (window.innerWidth <= 768) App.toggleSidebar(false);
}

// ─── VIEWS NAMESPACE ────────────────────────────────────────────
const Views = {};

// ── DASHBOARD ──────────────────────────────────────────────────
Views.renderDashboard = async (el) => {
  const data = await API.get('/api/dashboard');
  const { user, stats, levelData, tasks, recentAch, todayCheckedIn, totalTasks, doneTasks, phaseProgress, quote, weekNumber, currentWeek, daysMissed } = data;

  const pct = ((stats.total_xp - levelData.minXP) / (levelData.maxXP - levelData.minXP) * 100).toFixed(1);
  const overallPct = totalTasks > 0 ? Math.round(doneTasks / totalTasks * 100) : 0;
  const todayDate = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const groupedTasks = {};
  tasks.forEach(t => {
    if (!groupedTasks[t.track_type]) groupedTasks[t.track_type] = [];
    groupedTasks[t.track_type].push(t);
  });

  const missionItems = tasks.slice(0, 8).map(t => `
    <div class="mission-item ${t.completed ? 'done' : ''}" onclick="App.toggleTask(${t.id}, ${t.completed}, 'dashboard', ${currentWeek})" data-task="${t.id}">
      <div class="mission-checkbox">${t.completed ? '✓' : ''}</div>
      <div class="mission-text ${t.completed ? 'done' : ''}">${escHtml(t.task_description)}</div>
      <span class="mission-track track-${t.track_type}">${t.track_type.toUpperCase()}</span>
      <span class="mission-xp">+${t.xp_reward}XP</span>
    </div>
  `).join('');

  const phaseItems = phaseProgress.map(p => {
    const phasePct = p.total > 0 ? Math.round(p.completed / p.total * 100) : 0;
    const phaseNames = { 1: 'Core Java', 2: 'SQL + Spring Core', 3: 'Spring Boot + JPA', 4: 'Portfolio Projects', 5: 'Interview Prep' };
    return `
      <div class="phase-item">
        <div class="phase-name"><span>PHASE ${p.phase_number} — ${phaseNames[p.phase_number] || ''}</span><span>${p.completed}/${p.total} (${phasePct}%)</span></div>
        <div class="progress-track"><div class="progress-fill progress-green" style="width:${phasePct}%"></div></div>
      </div>
    `;
  }).join('');

  const achItems = recentAch.length ? recentAch.map(a => `
    <div class="ach-mini">
      <div class="ach-mini-icon">${a.icon || '🏆'}</div>
      <div><div class="ach-mini-title">${escHtml(a.title)}</div><div class="ach-mini-date">${fmtDate(a.unlocked_at)}</div></div>
    </div>
  `).join('') : '<p class="text-muted" style="font-size:0.82rem;padding:8px 0">No achievements yet. Complete tasks to earn them!</p>';

  const warningBanner = daysMissed >= 2 ? `
    <div class="warning-box" style="margin-bottom:16px">
      ⚠ WARNING: Mission at risk. You've been offline for ${daysMissed} days. Get back on track, operative.
    </div>
  ` : '';

  el.innerHTML = `
    ${warningBanner}
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">SYS</span>HQ DASHBOARD</div>
        <div class="view-sub">${todayDate} &nbsp;·&nbsp; Week ${currentWeek} of 34 &nbsp;·&nbsp; Year Week #${weekNumber}</div>
      </div>
      <div style="text-align:right">
        <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--neon-amber)">INTERNSHIP READINESS</div>
        <div style="font-family:var(--font-mono);font-size:1.8rem;color:var(--neon-green)">${overallPct}%</div>
      </div>
    </div>

    <div class="stats-grid stagger-in">
      <div class="stat-card">
        <div class="stat-icon">⚡</div>
        <div class="stat-value">${stats.total_xp.toLocaleString()}</div>
        <div class="stat-label">TOTAL XP</div>
      </div>
      <div class="stat-card purple">
        <div class="stat-icon">🎮</div>
        <div class="stat-value">${stats.current_level}</div>
        <div class="stat-label">LEVEL · ${levelData.title}</div>
      </div>
      <div class="stat-card amber">
        <div class="stat-icon">🔥</div>
        <div class="stat-value">${stats.current_streak}</div>
        <div class="stat-label">DAY STREAK</div>
      </div>
      <div class="stat-card cyan">
        <div class="stat-icon">💻</div>
        <div class="stat-value">${stats.problems_solved}</div>
        <div class="stat-label">DSA PROBLEMS</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">📦</div>
        <div class="stat-value">${stats.github_commits}</div>
        <div class="stat-label">GITHUB COMMITS</div>
      </div>
      <div class="stat-card purple">
        <div class="stat-icon">✓</div>
        <div class="stat-value">${doneTasks}</div>
        <div class="stat-label">TASKS DONE</div>
      </div>
    </div>

    <div class="dashboard-grid">
      <div class="dash-main">
        <!-- Check-in -->
        <div class="card">
          <div class="card-header"><div class="card-title">DAILY SYSTEM BOOT</div></div>
          <div class="checkin-section">
            <button class="btn-checkin ${todayCheckedIn ? 'checked-in' : ''}" 
              id="checkin-btn" 
              onclick="${todayCheckedIn ? '' : 'App.checkIn()'}"
              ${todayCheckedIn ? 'disabled' : ''}>
              <span>${todayCheckedIn ? '✓ SYSTEM ONLINE — CHECK-IN COMPLETE' : '⚡ BOOT SYSTEM'}</span>
            </button>
            <div class="checkin-status">${todayCheckedIn ? `Online since today · Streak: ${stats.current_streak} days 🔥` : 'Check in to earn +10 XP and keep your streak alive.'}</div>
          </div>
        </div>

        <!-- Mission Briefing -->
        <div class="mission-briefing">
          <div class="mission-header">
            <span>⬡ WEEK ${currentWeek} MISSION BRIEFING</span>
            <a href="#tasks" onclick="App.navigate('tasks')" style="color:var(--neon-green);text-decoration:none;font-size:0.68rem">VIEW ALL →</a>
          </div>
          <div class="mission-list">
            ${missionItems || '<p style="padding:12px;color:var(--text-muted);font-size:0.85rem">No tasks for this week. Try adjusting your current week in settings.</p>'}
          </div>
        </div>

        <!-- Overall Progress -->
        <div class="card">
          <div class="card-header"><div class="card-title">ROADMAP PROGRESS</div></div>
          <div class="phase-list">${phaseItems}</div>
          <div style="margin-top:16px">
            <div class="progress-bar-label"><span>OVERALL COMPLETION</span><span>${doneTasks} / ${totalTasks} tasks (${overallPct}%)</span></div>
            <div class="progress-track" style="height:12px"><div class="progress-fill progress-green" style="width:${overallPct}%"></div></div>
          </div>
        </div>
      </div>

      <div class="dash-side">
        <!-- Quote -->
        <div class="quote-card">"${escHtml(quote)}"</div>

        <!-- XP Progress -->
        <div class="card card-neon">
          <div class="card-header"><div class="card-title">XP PROGRESS</div><span style="font-family:var(--font-mono);font-size:0.7rem;color:var(--neon-amber)">Lv.${levelData.level}</span></div>
          <div style="text-align:center;margin-bottom:12px">
            <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--neon-green)">${levelData.title}</div>
            <div style="font-family:var(--font-mono);font-size:1.6rem;color:var(--text)">${stats.total_xp.toLocaleString()} XP</div>
          </div>
          <div class="xp-bar-track" style="height:10px">
            <div class="xp-bar-fill" style="width:${pct}%"></div>
          </div>
          <div class="xp-bar-label" style="margin-top:6px">
            <span>${(stats.total_xp - levelData.minXP).toLocaleString()} / ${(levelData.maxXP - levelData.minXP).toLocaleString()} to next level</span>
          </div>
        </div>

        <!-- Recent Achievements -->
        <div class="card card-purple">
          <div class="card-header">
            <div class="card-title" style="color:var(--neon-purple)">RECENT ACHIEVEMENTS</div>
            <a href="#" onclick="App.navigate('stats')" style="color:var(--neon-purple);font-size:0.68rem;text-decoration:none">ALL →</a>
          </div>
          <div class="ach-mini-list">${achItems}</div>
        </div>

        <!-- Quick actions -->
        <div class="card">
          <div class="card-header"><div class="card-title">QUICK ACTIONS</div></div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;gap:8px;align-items:center">
              <input type="number" id="lc-count" class="form-input" placeholder="Problems solved" min="1" max="50" style="flex:1" />
              <button class="btn-primary btn-sm" onclick="App.logLeetCode()">+LC</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <input type="number" id="gh-count" class="form-input" placeholder="Commits pushed" min="1" max="20" style="flex:1" />
              <button class="btn-primary btn-sm" onclick="App.logGitHub()">+GH</button>
            </div>
            <button class="btn-secondary" onclick="App.logApplication()">📨 Log Application Sent</button>
          </div>
        </div>
      </div>
    </div>
  `;
};

// ── ATTENDANCE ─────────────────────────────────────────────────
Views.renderAttendance = async (el) => {
  const data = await API.get('/api/attendance/calendar');
  const { attendance, currentStreak, longestStreak, today, totalDays } = data;

  const dateMap = {};
  attendance.forEach(a => { dateMap[a.date] = a; });

  // Generate past 180 days calendar (26 weeks)
  const days = [];
  for (let i = 180; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    days.push({
      date: dateStr,
      present: dateMap[dateStr]?.checked_in || false,
      isToday: dateStr === today,
      isFuture: dateStr > today
    });
  }

  const calCells = days.map(d => `
    <div class="cal-day ${d.isToday ? 'today' : ''} ${d.present ? 'present' : ''} ${!d.present && !d.isToday && !d.isFuture ? 'absent' : ''} ${d.isFuture ? 'future' : ''}" 
         title="${d.date}${d.present ? ' ✓' : ''}"></div>
  `).join('');

  const todayChecked = dateMap[today]?.checked_in || false;

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">ATD</span>ATTENDANCE LOG</div>
        <div class="view-sub">Track your daily missions. Consistency is your superpower.</div>
      </div>
    </div>

    <div class="stats-grid stagger-in" style="grid-template-columns:repeat(4,1fr)">
      <div class="stat-card amber">
        <div class="stat-icon">🔥</div>
        <div class="stat-value">${currentStreak}</div>
        <div class="stat-label">CURRENT STREAK</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">⚡</div>
        <div class="stat-value">${longestStreak}</div>
        <div class="stat-label">LONGEST STREAK</div>
      </div>
      <div class="stat-card cyan">
        <div class="stat-icon">📅</div>
        <div class="stat-value">${totalDays}</div>
        <div class="stat-label">DAYS ATTENDED</div>
      </div>
      <div class="stat-card purple">
        <div class="stat-icon">💯</div>
        <div class="stat-value">${days.filter(d=>!d.isFuture && d.present).length > 0 ? Math.round(days.filter(d=>!d.isFuture && d.present).length / days.filter(d=>!d.isFuture).length * 100) : 0}%</div>
        <div class="stat-label">ATTENDANCE RATE</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:24px">
      <div class="card card-neon">
        <div class="card-header"><div class="card-title">DAILY CHECK-IN</div></div>
        <div class="checkin-section">
          <button class="btn-checkin ${todayChecked ? 'checked-in' : ''}" 
            id="checkin-btn"
            onclick="${todayChecked ? '' : 'App.checkIn()'}"
            ${todayChecked ? 'disabled' : ''}>
            <span>${todayChecked ? '✓ ONLINE TODAY' : '⚡ BOOT SYSTEM'}</span>
          </button>
          <div class="checkin-status">
            ${todayChecked ? `Today: ${new Date().toLocaleDateString()} — Check-in complete. +10 XP earned.` : 'Check in to start today\'s mission.'}
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">STREAK MILESTONES</div></div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${[7,14,30].map(days => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
              <span style="font-family:var(--font-mono);font-size:0.78rem">${days} DAYS</span>
              <span style="font-family:var(--font-mono);font-size:0.75rem;color:${currentStreak >= days ? 'var(--neon-green)' : 'var(--text-dim)'}">${currentStreak >= days ? '✓ UNLOCKED' : `${currentStreak}/${days}`}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">ACTIVITY HISTORY — LAST 180 DAYS</div>
        <div style="display:flex;gap:12px;font-family:var(--font-mono);font-size:0.65rem;color:var(--text-muted)">
          <span style="color:var(--neon-green)">■</span> Present &nbsp;
          <span style="color:rgba(255,61,90,0.5)">■</span> Missed &nbsp;
          <span style="color:var(--neon-amber)">□</span> Today
        </div>
      </div>
      <div class="calendar-grid" style="grid-template-columns:repeat(7,1fr)">
        ${['SUN','MON','TUE','WED','THU','FRI','SAT'].map(d=>`<div class="calendar-day-label">${d}</div>`).join('')}
        ${calCells}
      </div>
    </div>
  `;
};

// ── TASKS / MISSION BOARD ──────────────────────────────────────
Views.renderTasks = async (el) => {
  const currentWeek = State.stats?.current_week || 1;
  await renderTasksForWeek(el, currentWeek);
};

async function renderTasksForWeek(el, week) {
  const data = await API.get(`/api/tasks/${week}`);
  const { tasks, completedCount, total, allDone } = data;

  const trackOrder = ['main', 'dsa', 'git', 'project', 'revision'];
  const trackLabels = { main: 'MAIN TRACK', dsa: 'DSA TRACK', git: 'GIT / GITHUB', project: 'PROJECT WORK', revision: 'REVISION' };
  const grouped = {};
  tasks.forEach(t => {
    if (!grouped[t.track_type]) grouped[t.track_type] = [];
    grouped[t.track_type].push(t);
  });

  const phaseForWeek = week <= 6 ? 1 : week <= 10 ? 2 : week <= 18 ? 3 : week <= 26 ? 4 : 5;
  const phaseNames = { 1: 'Core Java Foundations', 2: 'SQL + Spring Core', 3: 'Spring Boot + JPA', 4: 'Portfolio Projects', 5: 'Interview Prep' };

  const weekTabs = [];
  for (let w = 1; w <= 34; w++) {
    weekTabs.push(`<button class="week-badge ${w === week ? 'active' : ''}" onclick="App.loadWeek(${w})">${w}</button>`);
  }

  const taskSections = trackOrder.filter(t => grouped[t]).map(track => {
    const trackTasks = grouped[track];
    const doneCount = trackTasks.filter(t => t.completed).length;
    return `
      <div class="track-section">
        <div class="track-header">
          <span class="mission-track track-${track}">${trackLabels[track]}</span>
          <span class="track-count">${doneCount}/${trackTasks.length} complete</span>
        </div>
        ${trackTasks.map(t => `
          <div class="task-item ${t.completed ? 'completed' : ''}" onclick="App.toggleTask(${t.id}, ${t.completed ? 1 : 0}, 'tasks', ${week})" id="task-${t.id}">
            <div class="task-checkbox">${t.completed ? '✓' : ''}</div>
            <div class="task-body">
              <div class="task-desc">${escHtml(t.task_description)}</div>
              <div class="task-meta">
                <span class="task-xp">+${t.xp_reward} XP</span>
                ${t.completed_at ? `<span class="task-done-date">Done: ${fmtDate(t.completed_at)}</span>` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">MSN</span>MISSION BOARD</div>
        <div class="view-sub">Phase ${phaseForWeek}: ${phaseNames[phaseForWeek]} — Week ${week} of 34</div>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted)">${completedCount}/${total} COMPLETE</div>
        <button class="btn-secondary btn-sm" onclick="App.changeWeek()">CHANGE WEEK</button>
      </div>
    </div>

    <div style="margin-bottom:20px">
      <div style="font-family:var(--font-mono);font-size:0.65rem;color:var(--text-muted);margin-bottom:8px;letter-spacing:0.1em">JUMP TO WEEK:</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${weekTabs.join('')}</div>
    </div>

    ${allDone ? `
      <div class="week-bonus-banner">
        <div class="banner-title">🎉 WEEK ${week} COMPLETE!</div>
        <div class="banner-sub">All missions accomplished. +100 XP bonus earned. You are unstoppable.</div>
      </div>
    ` : ''}

    <div class="tasks-container">${taskSections || '<p class="text-muted" style="padding:20px;font-size:0.85rem">No tasks found for this week.</p>'}</div>
  `;
}

// ── CODE VAULT ─────────────────────────────────────────────────
Views.renderUpload = async (el) => {
  await refreshUploadView(el);
};

async function refreshUploadView(el) {
  const data = await API.get('/api/uploads');
  const { files } = data;

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">VLT</span>CODE VAULT</div>
        <div class="view-sub">Upload and manage your Java files. Every file earns +15 XP.</div>
      </div>
    </div>

    <div class="upload-zone" id="upload-zone" onclick="document.getElementById('file-input').click()" 
         ondragover="App.handleDragOver(event)" ondragleave="App.handleDragLeave(event)" ondrop="App.handleDrop(event)">
      <div class="upload-icon">↑</div>
      <div class="upload-text">DROP .java .sql .md FILES HERE OR CLICK TO BROWSE</div>
      <div class="upload-hint">Max file size: 5MB per file</div>
    </div>
    <input type="file" id="file-input" style="display:none" accept=".java,.sql,.txt,.md" onchange="App.handleFileSelect(event)" />

    <div class="upload-form-row">
      <div class="form-group">
        <label class="form-label">ASSIGN TO WEEK</label>
        <select class="form-select" id="upload-week">
          ${Array.from({length:34},(_,i)=>`<option value="${i+1}">Week ${i+1}</option>`).join('')}
        </select>
      </div>
      <button class="btn-primary" onclick="document.getElementById('file-input').click()">⚡ SELECT FILE</button>
    </div>

    <div class="card" style="margin-top:8px">
      <div class="card-header">
        <div class="card-title">UPLOADED FILES (${files.length})</div>
      </div>
      <div class="file-list" id="file-list">
        ${files.length ? files.map(f => `
          <div class="file-item" id="file-${f.id}">
            <div class="file-icon">${f.filename.endsWith('.java') ? '☕' : f.filename.endsWith('.sql') ? '🗄️' : '📄'}</div>
            <div class="file-info">
              <div class="file-name">${escHtml(f.filename)}</div>
              <div class="file-meta">Week ${f.week_number || '?'} · ${fmtBytes(f.file_size)} · ${fmtDate(f.uploaded_at)}</div>
            </div>
            <div class="file-actions">
              <button class="btn-icon" onclick="App.previewFile(${f.id}, '${escHtml(f.filename)}')" title="Preview">👁</button>
              <a href="/api/uploads/${f.id}/download" class="btn-icon" title="Download" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">↓</a>
              <button class="btn-icon" onclick="App.deleteFile(${f.id})" title="Delete" style="color:var(--neon-red)">✕</button>
            </div>
          </div>
        `).join('') : '<p style="padding:16px;color:var(--text-muted);font-size:0.85rem">No files uploaded yet. Upload your first Java program to earn XP!</p>'}
      </div>
    </div>

    <!-- Code preview modal (hidden) -->
    <div class="code-preview-modal hidden" id="code-modal" onclick="App.closePreview()">
      <div class="code-preview-panel" onclick="event.stopPropagation()">
        <div class="code-preview-header">
          <span id="preview-filename">file.java</span>
          <button class="btn-icon" onclick="App.closePreview()">✕</button>
        </div>
        <div class="code-preview-body" id="preview-body"></div>
      </div>
    </div>
  `;
}

// ── STATS ──────────────────────────────────────────────────────
Views.renderStats = async (el) => {
  const data = await API.get('/api/stats');
  const { stats, levelData, attendance, weeklyTasks, dsaByTrack, phaseProgress, totalTasks, doneTasks, readinessPct } = data;
  const achData = await API.get('/api/achievements');
  const unlocked = achData.achievements.filter(a => a.unlocked).length;

  const pct = ((stats.total_xp - levelData.minXP) / (levelData.maxXP - levelData.minXP) * 100).toFixed(1);

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">INT</span>INTEL & STATS</div>
        <div class="view-sub">Full mission analytics and performance metrics.</div>
      </div>
    </div>

    <div class="stats-grid stagger-in">
      <div class="stat-card"><div class="stat-icon">⚡</div><div class="stat-value">${stats.total_xp.toLocaleString()}</div><div class="stat-label">TOTAL XP</div></div>
      <div class="stat-card purple"><div class="stat-icon">🎮</div><div class="stat-value">Lv.${stats.current_level}</div><div class="stat-label">${levelData.title}</div></div>
      <div class="stat-card amber"><div class="stat-icon">🔥</div><div class="stat-value">${stats.longest_streak}</div><div class="stat-label">LONGEST STREAK</div></div>
      <div class="stat-card cyan"><div class="stat-icon">💻</div><div class="stat-value">${stats.problems_solved}</div><div class="stat-label">DSA PROBLEMS</div></div>
      <div class="stat-card"><div class="stat-icon">📦</div><div class="stat-value">${stats.github_commits}</div><div class="stat-label">GITHUB COMMITS</div></div>
      <div class="stat-card purple"><div class="stat-icon">🏆</div><div class="stat-value">${unlocked}</div><div class="stat-label">ACHIEVEMENTS</div></div>
    </div>

    <div class="stats-layout">
      <div class="stats-full chart-wrap">
        <div class="chart-title">// TASKS COMPLETED PER WEEK</div>
        <canvas id="weekly-chart" height="80"></canvas>
      </div>

      <div class="chart-wrap">
        <div class="chart-title">// TASK TRACK BREAKDOWN</div>
        <canvas id="track-chart" height="200"></canvas>
      </div>

      <div class="chart-wrap">
        <div class="readiness-meter">
          <div class="readiness-pct">${readinessPct}%</div>
          <div class="readiness-label">INTERNSHIP READINESS</div>
          <div style="margin-top:16px">
            <div class="xp-bar-track" style="height:12px">
              <div class="xp-bar-fill" style="width:${readinessPct}%"></div>
            </div>
          </div>
          <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--text-muted);margin-top:8px">${doneTasks} / ${totalTasks} tasks complete</div>
        </div>
      </div>

      <div class="stats-full chart-wrap">
        <div class="chart-title">// PHASE COMPLETION</div>
        <div style="display:flex;flex-direction:column;gap:12px">
          ${phaseProgress.map(p => {
            const phasePct = p.total > 0 ? Math.round(p.completed / p.total * 100) : 0;
            const names = { 1: 'Core Java', 2: 'SQL + Spring Core', 3: 'Spring Boot + JPA', 4: 'Portfolio Projects', 5: 'Interview Prep' };
            return `
              <div>
                <div class="progress-bar-label"><span>PHASE ${p.phase_number} — ${names[p.phase_number]}</span><span style="color:var(--neon-green)">${p.completed}/${p.total} (${phasePct}%)</span></div>
                <div class="progress-track" style="height:10px"><div class="progress-fill progress-green" style="width:${phasePct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Achievements -->
    <div class="card" style="margin-top:20px">
      <div class="card-header"><div class="card-title" style="color:var(--neon-purple)">ACHIEVEMENT BOARD</div><span style="font-family:var(--font-mono);font-size:0.7rem;color:var(--text-muted)">${unlocked} / ${achData.achievements.length} UNLOCKED</span></div>
      <div class="achievements-grid">
        ${achData.achievements.map(a => `
          <div class="ach-card ${a.unlocked ? 'unlocked' : 'locked'}">
            <div class="ach-card-icon">${a.icon || '🏆'}</div>
            <div class="ach-card-body">
              <div class="ach-card-title">${escHtml(a.title)}</div>
              <div class="ach-card-desc">${escHtml(a.description)}</div>
              <div class="ach-card-xp">+${a.xp_reward} XP</div>
              ${a.unlocked ? `<div class="ach-card-date">Unlocked: ${fmtDate(a.unlocked_at)}</div>` : ''}
            </div>
            ${!a.unlocked ? '<div class="ach-locked-overlay">🔒</div>' : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;

  // Render charts after DOM is ready
  setTimeout(() => renderStatsCharts(weeklyTasks, dsaByTrack), 100);
};

function renderStatsCharts(weeklyTasks, dsaByTrack) {
  const chartDefaults = {
    color: '#e2e2f0',
    font: { family: "'Share Tech Mono', monospace", size: 11 }
  };
  Chart.defaults.color = chartDefaults.color;
  Chart.defaults.font = chartDefaults.font;

  // Weekly bar chart
  const weeklyEl = document.getElementById('weekly-chart');
  if (weeklyEl) {
    const weekMap = {};
    weeklyTasks.forEach(w => { weekMap[w.week_number] = w.completed; });
    const labels = Array.from({length:34},(_,i)=>`W${i+1}`);
    const values = labels.map((_,i) => weekMap[i+1] || 0);

    State.charts.weekly = new Chart(weeklyEl, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: 'rgba(0,255,159,0.25)',
          borderColor: 'rgba(0,255,159,0.8)',
          borderWidth: 1,
          borderRadius: 3,
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.raw} tasks done` } } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { maxTicksLimit: 17 } },
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, beginAtZero: true, ticks: { stepSize: 1 } }
        }
      }
    });
  }

  // Track doughnut chart
  const trackEl = document.getElementById('track-chart');
  if (trackEl) {
    const trackMap = {};
    dsaByTrack.forEach(t => { trackMap[t.track_type] = t.completed; });
    State.charts.track = new Chart(trackEl, {
      type: 'doughnut',
      data: {
        labels: ['Main', 'DSA', 'Git', 'Project', 'Revision'],
        datasets: [{
          data: ['main','dsa','git','project','revision'].map(t => trackMap[t] || 0),
          backgroundColor: ['rgba(0,212,255,0.7)','rgba(191,95,255,0.7)','rgba(255,159,0,0.7)','rgba(0,255,159,0.7)','rgba(255,61,90,0.7)'],
          borderColor: 'rgba(19,19,31,0.8)',
          borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { position: 'bottom' } },
        cutout: '60%'
      }
    });
  }
}

// ── NOTES ──────────────────────────────────────────────────────
Views.renderNotes = async (el) => {
  const data = await API.get('/api/notes');
  const notes = data.notes || [];

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">NTS</span>FIELD NOTES</div>
        <div class="view-sub">Markdown-supported daily notes. Search, create, and organise your learning.</div>
      </div>
      <button class="btn-primary btn-sm" onclick="App.newNote()">+ NEW NOTE</button>
    </div>

    <div style="margin-bottom:16px">
      <input type="text" class="form-input" placeholder="SEARCH NOTES..." oninput="App.searchNotes(this.value)" style="max-width:400px" />
    </div>

    <div class="notes-layout" id="notes-layout">
      <div class="notes-sidebar" id="notes-sidebar">
        ${notes.length ? notes.map(n => `
          <div class="note-card-mini ${State.editingNoteId === n.id ? 'active' : ''}" onclick="App.openNote(${n.id})" id="note-mini-${n.id}">
            <div class="note-mini-title">${escHtml(n.title || 'Untitled')}</div>
            <div class="note-mini-meta">Week ${n.week_number || '?'} · ${fmtDate(n.updated_at)}</div>
          </div>
        `).join('') : '<p style="font-size:0.82rem;color:var(--text-muted);padding:8px">No notes yet. Create your first note!</p>'}
      </div>
      <div class="notes-editor" id="notes-editor">
        <div style="display:flex;flex:1;align-items:center;justify-content:center;color:var(--text-muted);font-family:var(--font-mono);font-size:0.85rem">
          SELECT A NOTE OR CREATE A NEW ONE
        </div>
      </div>
    </div>
  `;
};

// ── SETTINGS ───────────────────────────────────────────────────
Views.renderSettings = async (el) => {
  const data = await API.get('/api/settings');
  const { settings, user } = data;

  el.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title"><span class="title-prefix">CFG</span>SETTINGS</div>
        <div class="view-sub">System configuration and preferences.</div>
      </div>
    </div>

    <div class="settings-grid">
      <!-- Preferences -->
      <div class="card">
        <div class="card-header"><div class="card-title">PREFERENCES</div></div>
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">Sound Effects</div>
            <div class="setting-desc">Play sounds on XP gain, level up, achievements</div>
          </div>
          <label class="toggle-wrap">
            <input type="checkbox" id="toggle-sound" ${settings.sound_enabled ? 'checked' : ''} onchange="App.saveSettings()" />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">Animations</div>
            <div class="setting-desc">Level-up overlays, achievement slides, XP effects</div>
          </div>
          <label class="toggle-wrap">
            <input type="checkbox" id="toggle-anim" ${settings.animations_enabled ? 'checked' : ''} onchange="App.saveSettings()" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <!-- Profile -->
      <div class="card">
        <div class="card-header"><div class="card-title">PROFILE</div></div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="form-group">
            <label class="form-label">DISPLAY NAME</label>
            <input type="text" class="form-input" id="settings-name" value="${escHtml(user.display_name || user.username)}" />
          </div>
          <button class="btn-primary btn-sm" onclick="App.saveProfile()">SAVE PROFILE</button>
        </div>
      </div>

      <!-- Current Week -->
      <div class="card">
        <div class="card-header"><div class="card-title">MISSION WEEK</div></div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="form-group">
            <label class="form-label">CURRENT WEEK (1–34)</label>
            <input type="number" class="form-input" id="settings-week" value="${State.stats?.current_week || 1}" min="1" max="34" />
          </div>
          <button class="btn-primary btn-sm" onclick="App.saveWeek()">UPDATE WEEK</button>
        </div>
      </div>

      <!-- Password -->
      <div class="card">
        <div class="card-header"><div class="card-title">CHANGE PASSWORD</div></div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="form-group">
            <label class="form-label">CURRENT PASSWORD</label>
            <input type="password" class="form-input" id="pw-current" placeholder="Current password" />
          </div>
          <div class="form-group">
            <label class="form-label">NEW PASSWORD</label>
            <input type="password" class="form-input" id="pw-new" placeholder="New password (min 6 chars)" />
          </div>
          <button class="btn-secondary btn-sm" onclick="App.changePassword()">CHANGE PASSWORD</button>
        </div>
      </div>

      <!-- Quick Stats -->
      <div class="card">
        <div class="card-header"><div class="card-title">ACCOUNT INFO</div></div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div class="setting-row">
            <span style="color:var(--text-muted);font-size:0.82rem">USERNAME</span>
            <span style="font-family:var(--font-mono);font-size:0.82rem">${escHtml(user.username)}</span>
          </div>
          <div class="setting-row">
            <span style="color:var(--text-muted);font-size:0.82rem">TOTAL XP</span>
            <span style="font-family:var(--font-mono);color:var(--neon-green)">${State.stats?.total_xp?.toLocaleString() || 0}</span>
          </div>
          <div class="setting-row">
            <span style="color:var(--text-muted);font-size:0.82rem">LEVEL</span>
            <span style="font-family:var(--font-mono);color:var(--neon-amber)">${State.levelData?.title || 'ROOKIE DEV'}</span>
          </div>
        </div>
      </div>

      <!-- Danger Zone -->
      <div class="card" style="border-color:rgba(255,61,90,0.3)">
        <div class="card-header"><div class="card-title" style="color:var(--neon-red)">DANGER ZONE</div></div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <p style="font-size:0.82rem;color:var(--text-muted)">This will delete ALL your progress, XP, tasks, and achievements. This cannot be undone.</p>
          <div class="form-group">
            <label class="form-label" style="color:var(--neon-red)">TYPE "RESET" TO CONFIRM</label>
            <input type="text" class="form-input" id="reset-confirm" placeholder="RESET" style="border-color:rgba(255,61,90,0.3)" />
          </div>
          <button class="btn-danger" onclick="App.resetProgress()">⚠ WIPE ALL PROGRESS</button>
        </div>
      </div>
    </div>
  `;
};

// ─── APP CONTROLLER ───────────────────────────────────────────────
const App = {
  async init() {
    try {
      const data = await API.get('/api/auth/me');
      if (data.user) {
        State.user = data.user;
        State.stats = data.stats;
        State.settings = data.settings || State.settings;
        State.levelData = data.levelData || getLevelData(data.stats?.total_xp || 0);
        this.showApp();
        this.updateNavSidebar();

        if (data.stats && !data.stats.setup_complete) {
          this.showSetupWizard();
        } else {
          route(location.hash);
        }
      } else {
        this.showView('login');
      }
    } catch(e) {
      this.showView('login');
    }

    // Hash routing
    window.addEventListener('hashchange', () => {
      const hash = location.hash.replace('#', '');
      if (hash && VIEWS[hash]) navigate(hash);
    });
  },

  showApp() {
    document.getElementById('auth-container').classList.add('hidden');
    document.getElementById('setup-wizard').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
  },

  showAuth() {
    document.getElementById('auth-container').classList.remove('hidden');
    document.getElementById('app-container').classList.add('hidden');
    document.getElementById('setup-wizard').classList.add('hidden');
  },

  showView(view) {
    this.showAuth();
    document.getElementById('login-view').classList.toggle('hidden', view !== 'login');
    document.getElementById('register-view').classList.toggle('hidden', view !== 'register');
  },

  navigate(viewName) {
    location.hash = viewName;
    navigate(viewName);
  },

  showSetupWizard() {
    document.getElementById('app-container').classList.remove('hidden');
    document.getElementById('setup-wizard').classList.remove('hidden');
    document.getElementById('auth-container').classList.add('hidden');
    document.getElementById('wizard-name').value = State.user?.display_name || '';
  },

  async completeSetup() {
    const name = document.getElementById('wizard-name').value.trim();
    const week = parseInt(document.getElementById('wizard-week').value);
    if (!name) { toast('Please enter your name', 'error'); return; }

    try {
      const data = await API.post('/api/setup/complete', { displayName: name, currentWeek: week });
      if (State.stats) { State.stats.setup_complete = true; State.stats.current_week = week; }
      document.getElementById('setup-wizard').classList.add('hidden');
      this.updateNavSidebar();
      handleGameResponse(data);
      navigate('dashboard');
      toast('Mission initialized! Welcome to Java Quest.', 'success');
    } catch(e) {
      toast(e.message, 'error');
    }
  },

  updateNavSidebar() {
    const stats = State.stats;
    const user = State.user;
    if (!stats || !user) return;

    const ld = getLevelData(stats.total_xp || 0);
    State.levelData = ld;
    const pct = ((stats.total_xp - ld.minXP) / (ld.maxXP - ld.minXP) * 100).toFixed(1);

    const nameEl = document.getElementById('nav-name');
    if (nameEl) nameEl.textContent = user.display_name || user.username;
    const titleEl = document.getElementById('nav-title');
    if (titleEl) titleEl.textContent = ld.title;
    const levelEl = document.getElementById('nav-level');
    if (levelEl) levelEl.textContent = `Lv.${ld.level}`;

    const xpBar = document.getElementById('nav-xp-bar');
    if (xpBar) xpBar.style.width = pct + '%';
    const xpCur = document.getElementById('nav-xp-current');
    if (xpCur) xpCur.textContent = (stats.total_xp || 0).toLocaleString();
    const xpMax = document.getElementById('nav-xp-max');
    if (xpMax) xpMax.textContent = ld.maxXP === 999999 ? '∞' : ld.maxXP.toLocaleString();

    const streakEl = document.getElementById('nav-streak');
    if (streakEl) streakEl.textContent = stats.current_streak || 0;

    // Avatar initials
    const avatar = document.getElementById('nav-avatar');
    if (avatar) avatar.textContent = (user.display_name || user.username || 'U').slice(0,2).toUpperCase();
  },

  // AUTH
  async handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    errEl.classList.add('hidden');
    btn.querySelector('.btn-text').classList.add('hidden');
    btn.querySelector('.btn-loader').classList.remove('hidden');
    btn.disabled = true;

    try {
      const data = await API.post('/api/auth/login', {
        username: document.getElementById('login-username').value.trim(),
        password: document.getElementById('login-password').value,
      });
      State.user = { id: data.userId, username: data.username, display_name: data.displayName };
      const meData = await API.get('/api/auth/me');
      State.stats = meData.stats;
      State.settings = meData.settings || State.settings;
      this.showApp();
      this.updateNavSidebar();
      Sound.play('checkin');
      if (!data.setupComplete) {
        this.showSetupWizard();
      } else {
        navigate('dashboard');
      }
    } catch(e) {
      errEl.textContent = e.message;
      errEl.classList.remove('hidden');
      Sound.play('error');
    } finally {
      btn.querySelector('.btn-text').classList.remove('hidden');
      btn.querySelector('.btn-loader').classList.add('hidden');
      btn.disabled = false;
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    const btn = document.getElementById('register-btn');
    const errEl = document.getElementById('register-error');
    errEl.classList.add('hidden');
    btn.disabled = true;

    try {
      const data = await API.post('/api/auth/register', {
        username: document.getElementById('reg-username').value.trim(),
        password: document.getElementById('reg-password').value,
        displayName: document.getElementById('reg-display').value.trim(),
      });
      State.user = { id: data.userId, username: data.username };
      const meData = await API.get('/api/auth/me');
      State.stats = meData.stats;
      State.settings = meData.settings || State.settings;
      this.showApp();
      this.updateNavSidebar();
      this.showSetupWizard();
      toast('Account created! Welcome to Java Quest, operative.', 'success');
    } catch(e) {
      errEl.textContent = e.message;
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  },

  async logout() {
    await API.post('/api/auth/logout').catch(()=>{});
    State.user = null; State.stats = null;
    this.showView('login');
    toast('Disconnected from mission control.', 'info');
  },

  // ATTENDANCE
  async checkIn() {
    const btn = document.getElementById('checkin-btn');
    if (btn) btn.disabled = true;
    try {
      const data = await API.post('/api/attendance/checkin', {});
      const streakEl = document.getElementById('nav-streak');
      if (streakEl) streakEl.textContent = data.streak || 0;
      if (State.stats) State.stats.current_streak = data.streak || 0;
      if (btn) {
        btn.textContent = '✓ SYSTEM ONLINE — CHECK-IN COMPLETE';
        btn.classList.add('checked-in');
      }
      Sound.play('checkin');
      handleGameResponse(data);
      toast(data.message || 'Checked in! +10 XP', 'success');
    } catch(e) {
      toast(e.message, 'error');
      if (btn) btn.disabled = false;
    }
  },

  // TASKS
  async toggleTask(taskId, isCompleted, view, week) {
    Sound.play('click');
    const itemEl = document.getElementById(`task-${taskId}`);

    if (isCompleted) {
      // Uncomplete
      try {
        await API.post(`/api/tasks/${taskId}/uncomplete`, {});
        if (view === 'tasks') await renderTasksForWeek(document.getElementById('main-content'), week);
        else if (view === 'dashboard') Views.renderDashboard(document.getElementById('main-content'));
      } catch(e) { toast(e.message, 'error'); }
      return;
    }

    // Complete task
    if (itemEl) {
      itemEl.style.opacity = '0.5';
      itemEl.style.pointerEvents = 'none';
    }
    try {
      const data = await API.post(`/api/tasks/${taskId}/complete`, {});
      Sound.play('complete');
      handleGameResponse(data);
      if (State.stats) State.stats.total_xp = data.xpResult?.newXP || State.stats.total_xp;
      this.updateNavSidebar();

      if (view === 'tasks') await renderTasksForWeek(document.getElementById('main-content'), week);
      else if (view === 'dashboard') await Views.renderDashboard(document.getElementById('main-content'));
    } catch(e) {
      toast(e.message, 'warn');
      if (itemEl) { itemEl.style.opacity = ''; itemEl.style.pointerEvents = ''; }
    }
  },

  async loadWeek(week) {
    if (State.stats) State.stats.current_week = week;
    await renderTasksForWeek(document.getElementById('main-content'), week);
  },

  changeWeek() {
    const week = parseInt(prompt('Enter week number (1-34):', State.stats?.current_week || 1));
    if (week >= 1 && week <= 34) this.loadWeek(week);
  },

  // QUICK ACTIONS
  async logLeetCode() {
    const count = parseInt(document.getElementById('lc-count')?.value);
    if (!count || count < 1) { toast('Enter number of problems solved', 'warn'); return; }
    try {
      const data = await API.post('/api/stats/leetcode', { count });
      if (State.stats) State.stats.problems_solved += count;
      handleGameResponse(data);
      document.getElementById('lc-count').value = '';
      toast(`+${count} LeetCode problems logged! +${data.xpResult?.xpGained} XP`, 'success');
    } catch(e) { toast(e.message, 'error'); }
  },

  async logGitHub() {
    const count = parseInt(document.getElementById('gh-count')?.value) || 1;
    try {
      const data = await API.post('/api/stats/github', { count });
      if (State.stats) State.stats.github_commits += count;
      handleGameResponse(data);
      document.getElementById('gh-count').value = '';
      toast(`+${count} commit(s) logged! +${data.xpResult?.xpGained} XP`, 'success');
    } catch(e) { toast(e.message, 'error'); }
  },

  async logApplication() {
    try {
      const data = await API.post('/api/stats/application', {});
      handleGameResponse(data);
      toast('Application logged! +20 XP. Keep applying! 📨', 'success');
    } catch(e) { toast(e.message, 'error'); }
  },

  // FILE UPLOAD
  handleDragOver(e) { e.preventDefault(); document.getElementById('upload-zone').classList.add('dragover'); },
  handleDragLeave(e) { document.getElementById('upload-zone').classList.remove('dragover'); },
  async handleDrop(e) {
    e.preventDefault();
    document.getElementById('upload-zone').classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) await this.uploadFile(file);
  },
  async handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) await this.uploadFile(file);
    e.target.value = '';
  },
  async uploadFile(file) {
    const week = document.getElementById('upload-week')?.value || 1;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('weekNumber', week);
    try {
      const data = await API.upload('/api/upload', formData);
      handleGameResponse(data);
      toast(`${file.name} uploaded! +15 XP`, 'success');
      await refreshUploadView(document.getElementById('main-content'));
    } catch(e) { toast(e.message, 'error'); }
  },
  async previewFile(id, filename) {
    try {
      const data = await API.get(`/api/uploads/${id}/content`);
      document.getElementById('preview-filename').textContent = filename;
      const ext = filename.split('.').pop();
      const langMap = { java: 'java', sql: 'sql', md: 'markdown', txt: 'plaintext' };
      document.getElementById('preview-body').innerHTML = `<pre><code class="language-${langMap[ext] || 'plaintext'}">${escHtml(data.content)}</code></pre>`;
      hljs.highlightAll();
      document.getElementById('code-modal').classList.remove('hidden');
    } catch(e) { toast(e.message, 'error'); }
  },
  closePreview() { document.getElementById('code-modal')?.classList.add('hidden'); },
  async deleteFile(id) {
    if (!confirm('Delete this file from the vault?')) return;
    try {
      await API.delete(`/api/uploads/${id}`);
      toast('File deleted', 'info');
      await refreshUploadView(document.getElementById('main-content'));
    } catch(e) { toast(e.message, 'error'); }
  },

  // NOTES
  async newNote() {
    try {
      const data = await API.post('/api/notes', { title: 'New Note', content: '# New Note\n\nStart writing here...', weekNumber: State.stats?.current_week });
      State.editingNoteId = data.note.id;
      await Views.renderNotes(document.getElementById('main-content'));
      this.openNote(data.note.id);
    } catch(e) { toast(e.message, 'error'); }
  },

  openNote(id) {
    State.editingNoteId = id;
    document.querySelectorAll('.note-card-mini').forEach(el => {
      el.classList.toggle('active', parseInt(el.id.replace('note-mini-','')) === id);
    });
    // Fetch and render editor
    API.get('/api/notes').then(data => {
      const note = data.notes.find(n => n.id === id);
      if (!note) return;
      const editor = document.getElementById('notes-editor');
      editor.innerHTML = `
        <div class="notes-editor-header">
          <input type="text" class="notes-title-input" id="note-title" value="${escHtml(note.title || '')}" placeholder="Note title..." />
          <select class="form-select" id="note-week" style="width:130px">
            <option value="">No week</option>
            ${Array.from({length:34},(_,i)=>`<option value="${i+1}" ${note.week_number==i+1?'selected':''}>Week ${i+1}</option>`).join('')}
          </select>
          <button class="btn-primary btn-sm" onclick="App.saveNote(${note.id})">SAVE</button>
          <button class="btn-icon" onclick="App.deleteNote(${note.id})" style="color:var(--neon-red)">✕</button>
        </div>
        <div class="notes-editor-body">
          <div class="notes-edit-pane">
            <textarea class="notes-textarea" id="note-content" oninput="App.updatePreview()">${escHtml(note.content || '')}</textarea>
          </div>
          <div class="notes-preview-pane md-preview" id="note-preview">
            ${marked.parse(note.content || '')}
          </div>
        </div>
      `;
    });
  },

  updatePreview() {
    const content = document.getElementById('note-content')?.value || '';
    const preview = document.getElementById('note-preview');
    if (preview) preview.innerHTML = marked.parse(content);
  },

  async saveNote(id) {
    const title = document.getElementById('note-title')?.value || 'Untitled';
    const content = document.getElementById('note-content')?.value || '';
    const week = document.getElementById('note-week')?.value || null;
    try {
      await API.put(`/api/notes/${id}`, { title, content, weekNumber: week || null });
      toast('Note saved', 'success');
      await Views.renderNotes(document.getElementById('main-content'));
      this.openNote(id);
    } catch(e) { toast(e.message, 'error'); }
  },

  async deleteNote(id) {
    if (!confirm('Delete this note?')) return;
    try {
      await API.delete(`/api/notes/${id}`);
      State.editingNoteId = null;
      toast('Note deleted', 'info');
      await Views.renderNotes(document.getElementById('main-content'));
    } catch(e) { toast(e.message, 'error'); }
  },

  async searchNotes(query) {
    clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(async () => {
      try {
        const data = await API.get(`/api/notes?search=${encodeURIComponent(query)}`);
        const sidebar = document.getElementById('notes-sidebar');
        if (!sidebar) return;
        sidebar.innerHTML = data.notes.map(n => `
          <div class="note-card-mini" onclick="App.openNote(${n.id})" id="note-mini-${n.id}">
            <div class="note-mini-title">${escHtml(n.title || 'Untitled')}</div>
            <div class="note-mini-meta">Week ${n.week_number || '?'} · ${fmtDate(n.updated_at)}</div>
          </div>
        `).join('') || '<p style="color:var(--text-muted);font-size:0.82rem;padding:8px">No notes found.</p>';
      } catch(e) {}
    }, 300);
  },

  // SETTINGS
  async saveSettings() {
    const sound = document.getElementById('toggle-sound')?.checked ?? true;
    const anim  = document.getElementById('toggle-anim')?.checked ?? true;
    State.settings.sound_enabled = sound;
    State.settings.animations_enabled = anim;
    try {
      await API.put('/api/settings', { soundEnabled: sound, animationsEnabled: anim });
    } catch(e) {}
  },

  async saveProfile() {
    const name = document.getElementById('settings-name')?.value.trim();
    if (!name) { toast('Name cannot be empty', 'error'); return; }
    try {
      await API.put('/api/settings', { displayName: name, soundEnabled: State.settings.sound_enabled, animationsEnabled: State.settings.animations_enabled });
      if (State.user) State.user.display_name = name;
      this.updateNavSidebar();
      toast('Profile updated', 'success');
    } catch(e) { toast(e.message, 'error'); }
  },

  async saveWeek() {
    const week = parseInt(document.getElementById('settings-week')?.value);
    if (!week || week < 1 || week > 34) { toast('Week must be 1–34', 'error'); return; }
    try {
      await API.put('/api/user/week', { week });
      if (State.stats) State.stats.current_week = week;
      toast(`Current week set to Week ${week}`, 'success');
    } catch(e) { toast(e.message, 'error'); }
  },

  async changePassword() {
    const current = document.getElementById('pw-current')?.value;
    const newPw    = document.getElementById('pw-new')?.value;
    if (!current || !newPw) { toast('Both fields required', 'error'); return; }
    try {
      await API.post('/api/settings/change-password', { currentPassword: current, newPassword: newPw });
      toast('Password changed successfully', 'success');
      document.getElementById('pw-current').value = '';
      document.getElementById('pw-new').value = '';
    } catch(e) { toast(e.message, 'error'); }
  },

  async resetProgress() {
    const confirm_val = document.getElementById('reset-confirm')?.value;
    if (confirm_val !== 'RESET') { toast('Type RESET to confirm', 'error'); return; }
    try {
      await API.post('/api/settings/reset', { confirm: 'RESET' });
      const meData = await API.get('/api/auth/me');
      State.stats = meData.stats;
      this.updateNavSidebar();
      toast('Progress reset. The mission begins anew.', 'warn');
      navigate('dashboard');
    } catch(e) { toast(e.message, 'error'); }
  },

  // LEVEL UP
  closeLevelUp() {
    document.getElementById('levelup-overlay').classList.add('hidden');
    document.getElementById('levelup-overlay').classList.remove('active');
  },

  // MOBILE SIDEBAR
  toggleSidebar(force) {
    const sidebar = document.getElementById('sidebar');
    State.sidebarOpen = force !== undefined ? force : !State.sidebarOpen;
    sidebar.classList.toggle('open', State.sidebarOpen);
  },
};

// ─── HELPERS ──────────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function fmtDate(str) {
  if (!str) return '';
  try { return new Date(str).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }); }
  catch(e) { return str; }
}
function fmtBytes(bytes) {
  if (!bytes) return '0B';
  if (bytes < 1024) return bytes + 'B';
  if (bytes < 1048576) return (bytes/1024).toFixed(1) + 'KB';
  return (bytes/1048576).toFixed(1) + 'MB';
}

// ─── BOOT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Populate VIEWS map now that all functions exist
  VIEWS.dashboard  = Views.renderDashboard;
  VIEWS.attendance = Views.renderAttendance;
  VIEWS.tasks      = Views.renderTasks;
  VIEWS.upload     = Views.renderUpload;
  VIEWS.stats      = Views.renderStats;
  VIEWS.notes      = Views.renderNotes;
  VIEWS.settings   = Views.renderSettings;

  // Form submissions
  document.getElementById('login-form').addEventListener('submit', (e) => App.handleLogin(e));
  document.getElementById('register-form').addEventListener('submit', (e) => App.handleRegister(e));

  // Initialize
  App.init();
});
