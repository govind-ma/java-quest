require('dotenv').config();
const db = require('./db');

// ─── DATABASE SCHEMA ──────────────────────────────────────────────────────────
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  sound_enabled BOOLEAN DEFAULT TRUE,
  animations_enabled BOOLEAN DEFAULT TRUE,
  theme VARCHAR(20) DEFAULT 'green',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_stats (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  total_xp INT DEFAULT 0,
  current_level INT DEFAULT 1,
  current_streak INT DEFAULT 0,
  longest_streak INT DEFAULT 0,
  problems_solved INT DEFAULT 0,
  github_commits INT DEFAULT 0,
  applications_sent INT DEFAULT 0,
  current_week INT DEFAULT 1,
  last_active_date DATE,
  setup_complete BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  date DATE NOT NULL,
  checked_in BOOLEAN DEFAULT FALSE,
  xp_earned INT DEFAULT 0,
  UNIQUE KEY unique_attendance (user_id, date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  week_number INT NOT NULL,
  phase_number INT NOT NULL,
  track_type ENUM('main','dsa','git','revision','project') NOT NULL,
  task_description TEXT NOT NULL,
  day_of_week INT DEFAULT NULL,
  xp_reward INT DEFAULT 25,
  order_index INT DEFAULT 0,
  INDEX idx_week (week_number)
);

CREATE TABLE IF NOT EXISTS user_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  task_id INT NOT NULL,
  completed BOOLEAN DEFAULT FALSE,
  completed_at TIMESTAMP NULL,
  UNIQUE KEY unique_user_task (user_id, task_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS achievements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  achievement_key VARCHAR(50) UNIQUE NOT NULL,
  title VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  xp_reward INT DEFAULT 0,
  icon VARCHAR(10) DEFAULT '🏆'
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  achievement_id INT NOT NULL,
  unlocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_achievement (user_id, achievement_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS code_uploads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  filename VARCHAR(255) NOT NULL,
  filepath VARCHAR(500) NOT NULL,
  week_number INT,
  file_size INT,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) DEFAULT 'Untitled Note',
  content LONGTEXT,
  week_number INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
`;

// ─── ACHIEVEMENTS ─────────────────────────────────────────────────────────────
const ACHIEVEMENTS = [
  { key: 'first_boot',        title: 'First Boot',          desc: 'Logged in for the first time. The mission has begun.',                          xp: 25,  icon: '🚀' },
  { key: 'seven_day_soldier', title: 'Seven Day Soldier',   desc: '7 days in a row. You are building a habit.',                                    xp: 75,  icon: '🔥' },
  { key: 'thirty_day_warrior',title: 'Thirty Day Warrior',  desc: '30 consecutive days. Elite developer mode activated.',                          xp: 200, icon: '⚔️' },
  { key: 'no_days_off',       title: 'No Days Off',         desc: '14 days straight. Your future self says thank you.',                            xp: 100, icon: '💪' },
  { key: 'first_commit',      title: 'First Commit',        desc: 'Pushed code to GitHub for the first time. Your journey is now on record.',      xp: 50,  icon: '📦' },
  { key: 'oop_master',        title: 'OOP Master',          desc: 'Completed all Phase 1 main track tasks. Core Java conquered.',                  xp: 150, icon: '☕' },
  { key: 'sql_sensei',        title: 'SQL Sensei',          desc: 'Mastered SQL basics and JDBC. Data is no longer a mystery.',                    xp: 100, icon: '🗄️' },
  { key: 'spring_initializr', title: 'Spring Initializr',   desc: 'Built your first Spring Boot project. The backend journey begins.',             xp: 100, icon: '🌱' },
  { key: 'project_one_live',  title: 'Project One Live',    desc: 'Deployed Student Management API on Render. Real code, real world.',             xp: 200, icon: '🌐' },
  { key: 'project_two_live',  title: 'Project Two Live',    desc: 'Expense Tracker with JWT Auth deployed. You built something real.',             xp: 200, icon: '🔐' },
  { key: 'internship_applied',title: 'Internship Applied',  desc: 'Sent your first internship application. The final mission has started.',        xp: 50,  icon: '📨' },
  { key: 'hundred_problems',  title: 'Hundred Problems',    desc: 'Solved 100 DSA problems. Pattern recognition is your superpower now.',          xp: 150, icon: '💯' },
  { key: 'two_fifty_problems',title: 'Two Fifty Problems',  desc: '250 DSA problems solved. You think in algorithms.',                             xp: 300, icon: '🧠' },
  { key: 'full_phase_clear',  title: 'Full Phase Clear',    desc: 'Completed every task in a phase. Perfection is a habit.',                       xp: 250, icon: '🎖️' },
  { key: 'comeback_kid',      title: 'Comeback Kid',        desc: 'Returned after 3+ days off and completed a full day. Resilience unlocked.',    xp: 75,  icon: '⚡' },
];

// ─── ALL 34 WEEKS OF TASKS ────────────────────────────────────────────────────
const TASKS = [
  // ═══════════════════════════════════════════════════════════
  // PHASE 1 — Core Java Foundations (Weeks 1–6)
  // ═══════════════════════════════════════════════════════════

  // WEEK 1: OOP Basics + Git Setup
  { week: 1, phase: 1, track: 'main', desc: 'Study Classes, Objects, and Constructors — write 3 sample classes from scratch', xp: 25, order: 1 },
  { week: 1, phase: 1, track: 'main', desc: 'Learn the `this` keyword, Encapsulation, and access modifiers (public/private/protected)', xp: 25, order: 2 },
  { week: 1, phase: 1, track: 'main', desc: 'Practice Inheritance — create Animal → Dog → GoldenRetriever class hierarchy', xp: 25, order: 3 },
  { week: 1, phase: 1, track: 'main', desc: 'Study Polymorphism — method overriding, upcasting, instanceof operator', xp: 25, order: 4 },
  { week: 1, phase: 1, track: 'dsa',  desc: 'Study Time and Space Complexity — Big O notation, O(1) O(n) O(n²) O(log n)', xp: 20, order: 5 },
  { week: 1, phase: 1, track: 'dsa',  desc: 'Solve 15 easy array problems on LeetCode (Two Sum, Max Profit, Contains Duplicate, etc.)', xp: 30, order: 6 },
  { week: 1, phase: 1, track: 'git',  desc: 'Install IntelliJ IDEA, JDK 17+, set up first Java project', xp: 15, order: 7 },
  { week: 1, phase: 1, track: 'git',  desc: 'Create GitHub account, create repo `java-practice`, push your first HelloWorld.java', xp: 20, order: 8 },

  // WEEK 2: OOP Deep Dive
  { week: 2, phase: 1, track: 'main', desc: 'Study Abstract classes — when to use abstract class vs concrete class', xp: 25, order: 1 },
  { week: 2, phase: 1, track: 'main', desc: 'Study Interfaces — implement Comparable, Runnable, and write your own interface', xp: 25, order: 2 },
  { week: 2, phase: 1, track: 'main', desc: 'Study Method overriding vs overloading, @Override annotation, covariant return', xp: 25, order: 3 },
  { week: 2, phase: 1, track: 'main', desc: 'Learn Static and Final keywords — static methods, final variables, static blocks', xp: 20, order: 4 },
  { week: 2, phase: 1, track: 'main', desc: 'Build Bank Account OOP mini project — Account, SavingsAccount, CheckingAccount classes', xp: 40, order: 5 },
  { week: 2, phase: 1, track: 'dsa',  desc: 'Study 2D arrays — traversal, rotation, transpose, matrix multiplication', xp: 20, order: 6 },
  { week: 2, phase: 1, track: 'dsa',  desc: 'Study Linear Search and Binary Search algorithms — code both from scratch', xp: 20, order: 7 },
  { week: 2, phase: 1, track: 'dsa',  desc: 'Solve 20 array problems on LeetCode (Product of Array, Move Zeroes, etc.)', xp: 30, order: 8 },
  { week: 2, phase: 1, track: 'git',  desc: 'Push Bank Account project to GitHub with proper README explaining features', xp: 15, order: 9 },

  // WEEK 3: Collections Framework
  { week: 3, phase: 1, track: 'main', desc: 'Study ArrayList and LinkedList (Java) — differences, use cases, internal workings', xp: 25, order: 1 },
  { week: 3, phase: 1, track: 'main', desc: 'Study HashMap and HashSet — hashing, collision handling, iteration', xp: 25, order: 2 },
  { week: 3, phase: 1, track: 'main', desc: 'Study Stack and Queue in Java — ArrayDeque, PriorityQueue, LinkedList as Queue', xp: 20, order: 3 },
  { week: 3, phase: 1, track: 'main', desc: 'Learn Iterator pattern — using for-each vs Iterator, fail-fast behavior', xp: 15, order: 4 },
  { week: 3, phase: 1, track: 'main', desc: 'Write 5 collection programs — word frequency counter, student grade sorter, etc.', xp: 35, order: 5 },
  { week: 3, phase: 1, track: 'dsa',  desc: 'Implement Bubble Sort, Selection Sort, and Insertion Sort from scratch in Java', xp: 25, order: 6 },
  { week: 3, phase: 1, track: 'dsa',  desc: 'Study and implement Merge Sort — understand divide and conquer', xp: 25, order: 7 },
  { week: 3, phase: 1, track: 'dsa',  desc: 'Study and implement Quick Sort — understand pivot selection and partitioning', xp: 25, order: 8 },
  { week: 3, phase: 1, track: 'git',  desc: 'Push all 5 collection programs to GitHub — organized in package structure', xp: 15, order: 9 },

  // WEEK 4: Exception Handling + Strings
  { week: 4, phase: 1, track: 'main', desc: 'Learn try-catch-finally blocks, exception hierarchy (Checked vs Unchecked)', xp: 25, order: 1 },
  { week: 4, phase: 1, track: 'main', desc: 'Create custom exceptions — extend Exception and RuntimeException', xp: 20, order: 2 },
  { week: 4, phase: 1, track: 'main', desc: 'Study all important String methods — split, replace, contains, indexOf, substring', xp: 20, order: 3 },
  { week: 4, phase: 1, track: 'main', desc: 'Learn StringBuilder vs String — when each is appropriate, performance differences', xp: 20, order: 4 },
  { week: 4, phase: 1, track: 'main', desc: 'Study File handling basics — FileReader, FileWriter, BufferedReader, try-with-resources', xp: 25, order: 5 },
  { week: 4, phase: 1, track: 'dsa',  desc: 'Study Binary Search and its variations — rotated array search, find first/last', xp: 20, order: 6 },
  { week: 4, phase: 1, track: 'dsa',  desc: 'Solve 15 string problems — palindrome check, anagram, longest without repeat', xp: 25, order: 7 },
  { week: 4, phase: 1, track: 'git',  desc: 'Push Exception handling and String programs to GitHub', xp: 15, order: 8 },

  // WEEK 5: Java 8 Features
  { week: 5, phase: 1, track: 'main', desc: 'Study Lambda expressions — syntax, functional interfaces, Predicate/Function/Consumer', xp: 30, order: 1 },
  { week: 5, phase: 1, track: 'main', desc: 'Master Streams API — filter(), map(), reduce(), collect(), sorted(), distinct()', xp: 35, order: 2 },
  { week: 5, phase: 1, track: 'main', desc: 'Study Optional class — avoid NullPointerException the modern way', xp: 20, order: 3 },
  { week: 5, phase: 1, track: 'main', desc: 'Write programs using Streams — transform list of employees, find students by GPA', xp: 30, order: 4 },
  { week: 5, phase: 1, track: 'dsa',  desc: 'Study Recursion fundamentals — factorial, fibonacci, power, sum of digits', xp: 20, order: 5 },
  { week: 5, phase: 1, track: 'dsa',  desc: 'Study backtracking intro — generate all subsets, permutations of a string', xp: 25, order: 6 },
  { week: 5, phase: 1, track: 'dsa',  desc: 'Solve 15 recursion problems on LeetCode (Subsets, Permutations, Combination Sum)', xp: 25, order: 7 },
  { week: 5, phase: 1, track: 'git',  desc: 'Push all Streams and Lambda programs to GitHub', xp: 15, order: 8 },

  // WEEK 6: Revision + Core Java Self Test
  { week: 6, phase: 1, track: 'revision', desc: 'Revise OOP — write Animal, Shape, Vehicle hierarchies from memory (no copy-paste)', xp: 30, order: 1 },
  { week: 6, phase: 1, track: 'revision', desc: 'Revise Collections — can you explain HashMap internals? Write from scratch.', xp: 30, order: 2 },
  { week: 6, phase: 1, track: 'revision', desc: 'Revise Exception Handling and Streams — rewrite programs from memory', xp: 30, order: 3 },
  { week: 6, phase: 1, track: 'dsa',  desc: 'Mixed DSA revision — solve 2 problems each from arrays, strings, binary search, recursion', xp: 30, order: 4 },
  { week: 6, phase: 1, track: 'main', desc: 'Build Library Management System using all Core Java — OOP, Collections, Exceptions, Streams', xp: 60, order: 5 },
  { week: 6, phase: 1, track: 'main', desc: 'Self-test: Explain OOP, Collections, and Streams to an imaginary interviewer out loud', xp: 20, order: 6 },

  // ═══════════════════════════════════════════════════════════
  // PHASE 2 — SQL + Git + Spring Foundations (Weeks 7–10)
  // ═══════════════════════════════════════════════════════════

  // WEEK 7: SQL Basics
  { week: 7, phase: 2, track: 'main', desc: 'Study SQL SELECT, WHERE, ORDER BY, LIMIT — practice on sample database', xp: 25, order: 1 },
  { week: 7, phase: 2, track: 'main', desc: 'Study INNER JOIN, LEFT JOIN, RIGHT JOIN with real examples', xp: 25, order: 2 },
  { week: 7, phase: 2, track: 'main', desc: 'Learn GROUP BY, HAVING clause, COUNT(), SUM(), AVG(), MAX(), MIN()', xp: 25, order: 3 },
  { week: 7, phase: 2, track: 'main', desc: 'Practice Subqueries — correlated subqueries and WHERE IN(SELECT...)', xp: 25, order: 4 },
  { week: 7, phase: 2, track: 'dsa',  desc: 'Study Singly Linked List — node structure, insert at head/tail/middle, delete', xp: 20, order: 5 },
  { week: 7, phase: 2, track: 'dsa',  desc: 'Study Doubly Linked List, cycle detection (Floyd\'s), merge two sorted lists', xp: 25, order: 6 },
  { week: 7, phase: 2, track: 'dsa',  desc: 'Solve 10 linked list problems on LeetCode (Reverse, Middle, Palindrome)', xp: 25, order: 7 },
  { week: 7, phase: 2, track: 'git',  desc: 'Write 10 SQL queries, save as .sql files, push to GitHub under sql/ folder', xp: 20, order: 8 },

  // WEEK 8: SQL Advanced + JDBC
  { week: 8, phase: 2, track: 'main', desc: 'Study Indexes — clustered vs non-clustered, when to add index, explain plan', xp: 25, order: 1 },
  { week: 8, phase: 2, track: 'main', desc: 'Study Normalization — 1NF, 2NF, 3NF with real examples', xp: 25, order: 2 },
  { week: 8, phase: 2, track: 'main', desc: 'Learn ACID properties and Transactions — BEGIN, COMMIT, ROLLBACK, SAVEPOINT', xp: 20, order: 3 },
  { week: 8, phase: 2, track: 'main', desc: 'Set up JDBC — add mysql-connector dependency, create Connection class', xp: 25, order: 4 },
  { week: 8, phase: 2, track: 'main', desc: 'Implement JDBC CRUD — PreparedStatement for Create, Read, Update, Delete', xp: 40, order: 5 },
  { week: 8, phase: 2, track: 'dsa',  desc: 'Implement Stack from scratch using array and linked list', xp: 20, order: 6 },
  { week: 8, phase: 2, track: 'dsa',  desc: 'Study Queue, Circular Queue, and Monotonic Stack — next greater element', xp: 25, order: 7 },
  { week: 8, phase: 2, track: 'git',  desc: 'Push JDBC CRUD program to GitHub — working MySQL connection demonstrated', xp: 20, order: 8 },

  // WEEK 9: Git Properly + GitHub Profile
  { week: 9, phase: 2, track: 'main', desc: 'Master Git workflow — init, add, commit, push, pull, fetch, status, log', xp: 20, order: 1 },
  { week: 9, phase: 2, track: 'main', desc: 'Learn Git branching — create feature branches, merge, handle merge conflicts', xp: 25, order: 2 },
  { week: 9, phase: 2, track: 'main', desc: 'Practice Pull Requests on GitHub — fork a repo, make changes, open a PR', xp: 20, order: 3 },
  { week: 9, phase: 2, track: 'main', desc: 'Set up professional GitHub profile README — skills, projects, contact links', xp: 25, order: 4 },
  { week: 9, phase: 2, track: 'main', desc: 'Set up LinkedIn — professional photo, headline, about section, skills listed', xp: 25, order: 5 },
  { week: 9, phase: 2, track: 'dsa',  desc: 'Study Binary Tree structure — nodes, left/right children, tree properties', xp: 20, order: 6 },
  { week: 9, phase: 2, track: 'dsa',  desc: 'Implement Inorder, Preorder, Postorder, and Level Order traversals', xp: 25, order: 7 },
  { week: 9, phase: 2, track: 'dsa',  desc: 'Solve 10 tree problems — height, diameter, symmetric, max depth', xp: 25, order: 8 },

  // WEEK 10: Spring Core Concepts
  { week: 10, phase: 2, track: 'main', desc: 'Study IoC (Inversion of Control) — what is it, why we need it', xp: 25, order: 1 },
  { week: 10, phase: 2, track: 'main', desc: 'Understand Spring Beans — bean definition, scope (singleton vs prototype)', xp: 25, order: 2 },
  { week: 10, phase: 2, track: 'main', desc: 'Study Dependency Injection — constructor injection vs setter injection — which is better?', xp: 25, order: 3 },
  { week: 10, phase: 2, track: 'main', desc: 'Learn @Component, @Autowired, @Bean, ApplicationContext, Spring Bean lifecycle', xp: 25, order: 4 },
  { week: 10, phase: 2, track: 'main', desc: 'Self-test: Explain Spring IoC and DI out loud without notes', xp: 20, order: 5 },
  { week: 10, phase: 2, track: 'dsa',  desc: 'Study BST — insert, search, delete operations with recursive implementation', xp: 20, order: 6 },
  { week: 10, phase: 2, track: 'dsa',  desc: 'Study Heaps and Priority Queue — min-heap, max-heap, heapify operation', xp: 25, order: 7 },
  { week: 10, phase: 2, track: 'dsa',  desc: 'Solve 10 BST and heap problems on LeetCode (Validate BST, Kth Largest)', xp: 25, order: 8 },

  // ═══════════════════════════════════════════════════════════
  // PHASE 3 — Spring Boot and JPA (Weeks 11–18)
  // ═══════════════════════════════════════════════════════════

  // WEEK 11: Spring Boot First Project
  { week: 11, phase: 3, track: 'main', desc: 'Set up Spring Boot project using Spring Initializr — choose Web, Lombok dependencies', xp: 20, order: 1 },
  { week: 11, phase: 3, track: 'main', desc: 'Create first @RestController with a @GetMapping endpoint returning JSON', xp: 25, order: 2 },
  { week: 11, phase: 3, track: 'main', desc: 'Learn @PostMapping with @RequestBody, @PathVariable, @RequestParam', xp: 25, order: 3 },
  { week: 11, phase: 3, track: 'main', desc: 'Build Hello World API with 4 endpoints — GET, POST, PUT, DELETE — test with Postman', xp: 35, order: 4 },
  { week: 11, phase: 3, track: 'dsa',  desc: 'Study Greedy algorithms — activity selection, fractional knapsack theory', xp: 20, order: 5 },
  { week: 11, phase: 3, track: 'dsa',  desc: 'Solve jump game type greedy problems (Jump Game I & II, Assign Cookies)', xp: 20, order: 6 },
  { week: 11, phase: 3, track: 'git',  desc: 'Push Spring Boot Hello World API to GitHub — must be runnable by anyone', xp: 15, order: 7 },

  // WEEK 12: Spring Boot Service Layer
  { week: 12, phase: 3, track: 'main', desc: 'Understand layered architecture — Controller handles HTTP, Service has logic, Repository handles data', xp: 25, order: 1 },
  { week: 12, phase: 3, track: 'main', desc: 'Create @Service class and inject it into @RestController via constructor injection', xp: 25, order: 2 },
  { week: 12, phase: 3, track: 'main', desc: 'Practice proper Dependency Injection — why field injection is bad, use constructor', xp: 20, order: 3 },
  { week: 12, phase: 3, track: 'main', desc: 'Build a Todo API with proper Controller → Service → Repository (in-memory list for now)', xp: 35, order: 4 },
  { week: 12, phase: 3, track: 'dsa',  desc: 'Solve Queue problems — BFS, rotting oranges, walls and gates', xp: 20, order: 5 },
  { week: 12, phase: 3, track: 'dsa',  desc: 'Study Monotonic Queue — sliding window maximum problem', xp: 20, order: 6 },
  { week: 12, phase: 3, track: 'git',  desc: 'Push layered architecture Todo API to GitHub', xp: 15, order: 7 },

  // WEEK 13: Spring Data JPA
  { week: 13, phase: 3, track: 'main', desc: 'Add Spring Data JPA and MySQL Driver to project — configure application.properties', xp: 25, order: 1 },
  { week: 13, phase: 3, track: 'main', desc: 'Create first @Entity class — @Id, @GeneratedValue, @Column annotations', xp: 25, order: 2 },
  { week: 13, phase: 3, track: 'main', desc: 'Create JpaRepository interface — get CRUD operations for free!', xp: 25, order: 3 },
  { week: 13, phase: 3, track: 'main', desc: 'Connect full Spring Boot app to MySQL via JPA — test all CRUD with Postman', xp: 35, order: 4 },
  { week: 13, phase: 3, track: 'dsa',  desc: 'Solve Stack/Queue mix — valid parentheses, min stack, implement queue using stacks', xp: 20, order: 5 },
  { week: 13, phase: 3, track: 'dsa',  desc: 'Solve monotonic stack problems — next greater element, daily temperatures', xp: 20, order: 6 },
  { week: 13, phase: 3, track: 'git',  desc: 'Push Spring Boot + Spring Data JPA + MySQL project to GitHub', xp: 15, order: 7 },

  // WEEK 14: JPA Entity Relationships
  { week: 14, phase: 3, track: 'main', desc: 'Study @OneToMany and @ManyToOne — Author has many Books example', xp: 25, order: 1 },
  { week: 14, phase: 3, track: 'main', desc: 'Study @ManyToMany — Student enrolled in many Courses example', xp: 25, order: 2 },
  { week: 14, phase: 3, track: 'main', desc: 'Learn CascadeType — ALL, PERSIST, MERGE, REMOVE — when each is appropriate', xp: 20, order: 3 },
  { week: 14, phase: 3, track: 'main', desc: 'Understand LAZY vs EAGER fetch — N+1 problem and how to solve it', xp: 25, order: 4 },
  { week: 14, phase: 3, track: 'main', desc: 'Build small app with entity relationships — Department has many Employees', xp: 35, order: 5 },
  { week: 14, phase: 3, track: 'dsa',  desc: 'Solve Binary Tree medium problems — LCA, balanced tree check, path sum', xp: 25, order: 6 },
  { week: 14, phase: 3, track: 'git',  desc: 'Push entity relationship examples to GitHub', xp: 15, order: 7 },

  // WEEK 15: Validation and Exception Handling
  { week: 15, phase: 3, track: 'main', desc: 'Add spring-boot-starter-validation — use @Valid on @RequestBody', xp: 20, order: 1 },
  { week: 15, phase: 3, track: 'main', desc: 'Apply @NotNull, @NotBlank, @Size, @Email, @Min, @Max, @Pattern to DTOs', xp: 25, order: 2 },
  { week: 15, phase: 3, track: 'main', desc: 'Implement global exception handler with @RestControllerAdvice + @ExceptionHandler', xp: 35, order: 3 },
  { week: 15, phase: 3, track: 'main', desc: 'Design custom error response — ApiError class with timestamp, status, message, path', xp: 25, order: 4 },
  { week: 15, phase: 3, track: 'dsa',  desc: 'Solve BST medium — kth smallest element, inorder successor, recover BST', xp: 25, order: 5 },
  { week: 15, phase: 3, track: 'git',  desc: 'Update your API with validation and exception handling — push to GitHub', xp: 15, order: 6 },

  // WEEK 16: DTOs and Clean Architecture
  { week: 16, phase: 3, track: 'main', desc: 'Understand DTOs — why we never expose @Entity directly in API responses', xp: 20, order: 1 },
  { week: 16, phase: 3, track: 'main', desc: 'Create Request DTOs and Response DTOs for all endpoints', xp: 25, order: 2 },
  { week: 16, phase: 3, track: 'main', desc: 'Implement manual DTO mapping in Service layer — entity → dto, dto → entity', xp: 25, order: 3 },
  { week: 16, phase: 3, track: 'main', desc: 'Try ModelMapper library — add dependency, configure, use in service', xp: 20, order: 4 },
  { week: 16, phase: 3, track: 'main', desc: 'Architecture review — is every layer doing only what it should?', xp: 20, order: 5 },
  { week: 16, phase: 3, track: 'dsa',  desc: 'Study Graphs — adjacency list, adjacency matrix, BFS and DFS traversals', xp: 25, order: 6 },
  { week: 16, phase: 3, track: 'git',  desc: 'Push DTO-based clean API to GitHub', xp: 15, order: 7 },

  // WEEK 17: Spring Security and JWT Intro
  { week: 17, phase: 3, track: 'main', desc: 'Study Spring Security — Security Filter Chain, Authentication, Authorization', xp: 25, order: 1 },
  { week: 17, phase: 3, track: 'main', desc: 'Understand JWT structure — header.payload.signature, what each part contains', xp: 25, order: 2 },
  { week: 17, phase: 3, track: 'main', desc: 'Add jjwt library — implement JWT token generation with secret key and expiry', xp: 30, order: 3 },
  { week: 17, phase: 3, track: 'main', desc: 'Build JWT filter — intercept requests, validate token, set SecurityContext', xp: 30, order: 4 },
  { week: 17, phase: 3, track: 'main', desc: 'Build login and register endpoints — login returns JWT, register creates user', xp: 35, order: 5 },
  { week: 17, phase: 3, track: 'dsa',  desc: 'Study Heaps advanced — kth largest element, merge k sorted lists', xp: 25, order: 6 },
  { week: 17, phase: 3, track: 'git',  desc: 'Push basic JWT authentication implementation to GitHub', xp: 15, order: 7 },

  // WEEK 18: Phase 3 Review — Build End-to-End CRUD API
  { week: 18, phase: 3, track: 'main', desc: 'Plan your complete API — choose domain (recipe, blog, library), draw entity diagram', xp: 20, order: 1 },
  { week: 18, phase: 3, track: 'main', desc: 'Build full layered structure — Entities, Repositories, Services, Controllers', xp: 50, order: 2 },
  { week: 18, phase: 3, track: 'main', desc: 'Add JPA entity relationships, validation with @Valid, DTO mapping', xp: 40, order: 3 },
  { week: 18, phase: 3, track: 'main', desc: 'Add global exception handling — @ControllerAdvice for all error types', xp: 25, order: 4 },
  { week: 18, phase: 3, track: 'main', desc: 'Test every single endpoint in Postman — happy path AND error cases', xp: 25, order: 5 },
  { week: 18, phase: 3, track: 'dsa',  desc: 'Greedy revision + DP intro — climbing stairs, house robber, min cost climbing', xp: 25, order: 6 },
  { week: 18, phase: 3, track: 'git',  desc: 'Push complete end-to-end CRUD API to GitHub with full README', xp: 20, order: 7 },

  // ═══════════════════════════════════════════════════════════
  // PHASE 4 — Portfolio Projects (Weeks 19–26)
  // ═══════════════════════════════════════════════════════════

  // WEEK 19: Project 1 Planning
  { week: 19, phase: 4, track: 'project', desc: 'Plan Student Management API domain — define all entities, attributes, and business rules', xp: 25, order: 1 },
  { week: 19, phase: 4, track: 'project', desc: 'Design MySQL database schema — Student, Course, Department, Enrollment tables with FKs', xp: 30, order: 2 },
  { week: 19, phase: 4, track: 'project', desc: 'Set up GitHub repo — proper README skeleton, .gitignore, project structure', xp: 15, order: 3 },
  { week: 19, phase: 4, track: 'project', desc: 'Create all JPA entities with proper annotations, relationships, and validation constraints', xp: 35, order: 4 },
  { week: 19, phase: 4, track: 'project', desc: 'Create all repositories and skeleton service/controller classes', xp: 20, order: 5 },
  { week: 19, phase: 4, track: 'dsa',     desc: 'Solve Sliding Window problems — max sum subarray, longest substring without repeat', xp: 25, order: 6 },

  // WEEK 20: Project 1 Building
  { week: 20, phase: 4, track: 'project', desc: 'Build complete CRUD for Student — create, read all, read by ID, update, delete', xp: 35, order: 1 },
  { week: 20, phase: 4, track: 'project', desc: 'Build CRUD for Course and Department entities', xp: 30, order: 2 },
  { week: 20, phase: 4, track: 'project', desc: 'Implement enrollment endpoint — enroll student in course, get student courses', xp: 30, order: 3 },
  { week: 20, phase: 4, track: 'project', desc: 'Add pagination and sorting to GET all endpoints — use Pageable', xp: 25, order: 4 },
  { week: 20, phase: 4, track: 'project', desc: 'Test everything with Postman — verify all relationships work correctly', xp: 20, order: 5 },
  { week: 20, phase: 4, track: 'dsa',     desc: 'Solve Two Pointer problems — container with most water, 3Sum, remove duplicates', xp: 25, order: 6 },

  // WEEK 21: Project 1 Polish + Tests
  { week: 21, phase: 4, track: 'project', desc: 'Add @Valid Bean Validation to all Request DTOs — proper error messages', xp: 25, order: 1 },
  { week: 21, phase: 4, track: 'project', desc: 'Implement complete global exception handler — ResourceNotFoundException, validation errors', xp: 25, order: 2 },
  { week: 21, phase: 4, track: 'project', desc: 'Write JUnit 5 unit tests for Service layer — mock repositories with Mockito', xp: 40, order: 3 },
  { week: 21, phase: 4, track: 'project', desc: 'Write integration tests for Controller layer — use @SpringBootTest + MockMvc', xp: 35, order: 4 },
  { week: 21, phase: 4, track: 'dsa',     desc: 'Solve Graph problems — number of islands, flood fill, connected components', xp: 25, order: 5 },

  // WEEK 22: Project 1 Deploy
  { week: 22, phase: 4, track: 'project', desc: 'Deploy Project 1 on Render.com — configure environment variables, connect cloud MySQL', xp: 50, order: 1 },
  { week: 22, phase: 4, track: 'project', desc: 'Write professional README — project overview, features, tech stack, API docs, screenshots', xp: 30, order: 2 },
  { week: 22, phase: 4, track: 'project', desc: 'Create Postman collection and export it — add to GitHub repo', xp: 15, order: 3 },
  { week: 22, phase: 4, track: 'project', desc: 'Post Project 1 on LinkedIn — write compelling post with live API link', xp: 25, order: 4 },
  { week: 22, phase: 4, track: 'dsa',     desc: 'Solve topological sort — course schedule I & II, alien dictionary', xp: 25, order: 5 },

  // WEEK 23: Project 2 Planning
  { week: 23, phase: 4, track: 'project', desc: 'Plan Expense Tracker schema — User, Expense, Category with auth in mind', xp: 25, order: 1 },
  { week: 23, phase: 4, track: 'project', desc: 'Set up Project 2 repo — Spring Security, JWT, JPA, MySQL dependencies', xp: 15, order: 2 },
  { week: 23, phase: 4, track: 'project', desc: 'Create User, Expense, Category entities with proper relationships', xp: 30, order: 3 },
  { week: 23, phase: 4, track: 'project', desc: 'Design security architecture — what endpoints are public vs protected', xp: 20, order: 4 },
  { week: 23, phase: 4, track: 'dsa',     desc: 'Study 1D Dynamic Programming — Fibonacci, climbing stairs, house robber', xp: 25, order: 5 },

  // WEEK 24: Project 2 Building
  { week: 24, phase: 4, track: 'project', desc: 'Build all expense CRUD endpoints with DTO mapping and validation', xp: 35, order: 1 },
  { week: 24, phase: 4, track: 'project', desc: 'Add Spring Security configuration — configure HttpSecurity, disable CSRF for API', xp: 30, order: 2 },
  { week: 24, phase: 4, track: 'project', desc: 'Implement JWT generation, JwtFilter, and UserDetailsService', xp: 35, order: 3 },
  { week: 24, phase: 4, track: 'project', desc: 'Build register and login endpoints — login returns JWT token in response', xp: 30, order: 4 },
  { week: 24, phase: 4, track: 'project', desc: 'Secure expense endpoints — user can only see and modify their own expenses', xp: 30, order: 5 },
  { week: 24, phase: 4, track: 'dsa',     desc: 'Study 2D DP — unique paths, minimum path sum, 0/1 knapsack pattern', xp: 25, order: 6 },

  // WEEK 25: Project 2 Deploy
  { week: 25, phase: 4, track: 'project', desc: 'Add expense filtering — by date range, category, amount range', xp: 30, order: 1 },
  { week: 25, phase: 4, track: 'project', desc: 'Add expense statistics endpoint — total spent, by category, monthly summary', xp: 25, order: 2 },
  { week: 25, phase: 4, track: 'project', desc: 'Thorough testing — all auth flows, edge cases, unauthorized access attempts', xp: 25, order: 3 },
  { week: 25, phase: 4, track: 'project', desc: 'Deploy Expense Tracker on Render.com — verify it works with live database', xp: 50, order: 4 },
  { week: 25, phase: 4, track: 'project', desc: 'Write professional README + Post Project 2 on LinkedIn with live link', xp: 25, order: 5 },
  { week: 25, phase: 4, track: 'dsa',     desc: 'DP problems — coin change, longest common subsequence, word break', xp: 25, order: 6 },

  // WEEK 26: Polish Phase
  { week: 26, phase: 4, track: 'project', desc: 'Polish Project 1 — better README, add Swagger/OpenAPI docs, clean up code', xp: 25, order: 1 },
  { week: 26, phase: 4, track: 'project', desc: 'Polish Project 2 — improve error messages, add request logging, fix any bugs', xp: 25, order: 2 },
  { week: 26, phase: 4, track: 'project', desc: 'Update Internshala profile — add projects, skills, education', xp: 20, order: 3 },
  { week: 26, phase: 4, track: 'project', desc: 'Update LinkedIn — add both deployed projects to Featured section', xp: 20, order: 4 },
  { week: 26, phase: 4, track: 'dsa',     desc: 'DSA revision of weakest topics — graph traversal, DP patterns, tree problems', xp: 25, order: 5 },

  // ═══════════════════════════════════════════════════════════
  // PHASE 5 — Interview Prep + Applications (Weeks 27–34)
  // ═══════════════════════════════════════════════════════════

  // WEEK 27: Resume
  { week: 27, phase: 5, track: 'main', desc: 'Build Java backend internship resume — 1 page, ATS-friendly format, action verbs', xp: 35, order: 1 },
  { week: 27, phase: 5, track: 'main', desc: 'Add Projects section — live link, tech stack, 3 bullet points each', xp: 20, order: 2 },
  { week: 27, phase: 5, track: 'main', desc: 'Add Skills section — Java, Spring Boot, SQL, JPA, Git, Postman, REST APIs', xp: 15, order: 3 },
  { week: 27, phase: 5, track: 'main', desc: 'Get resume reviewed — share with seniors, LinkedIn connections, or on Reddit r/cscareerquestions', xp: 20, order: 4 },
  { week: 27, phase: 5, track: 'main', desc: 'Tailor resume specifically for Java Backend / Spring Boot internship roles', xp: 20, order: 5 },

  // WEEK 28: Start Applying
  { week: 28, phase: 5, track: 'main', desc: 'Optimize LinkedIn — craft headline: "Java Backend Developer | Spring Boot | Building cool APIs"', xp: 25, order: 1 },
  { week: 28, phase: 5, track: 'main', desc: 'Apply to 10+ internships on Internshala — filter Java/backend roles', xp: 35, order: 2 },
  { week: 28, phase: 5, track: 'main', desc: 'Apply on LinkedIn Easy Apply + Wellfound — 5+ applications', xp: 25, order: 3 },
  { week: 28, phase: 5, track: 'main', desc: 'Research 5 target companies — find careers page, apply directly', xp: 25, order: 4 },
  { week: 28, phase: 5, track: 'main', desc: 'Log your application in a spreadsheet — company, role, date, status', xp: 10, order: 5 },

  // WEEK 29: Technical Interview Prep
  { week: 29, phase: 5, track: 'main', desc: 'Practice Core Java interview Qs — OOP pillars, HashMap internals, String pool', xp: 25, order: 1 },
  { week: 29, phase: 5, track: 'main', desc: 'Practice Spring Boot Qs — DI types, Bean scopes, @Transactional, REST best practices', xp: 25, order: 2 },
  { week: 29, phase: 5, track: 'main', desc: 'Practice SQL Qs — window functions, explain plan, query optimization', xp: 20, order: 3 },
  { week: 29, phase: 5, track: 'main', desc: 'Do 2 mock technical interviews — with a friend or on Pramp/Interviewing.io', xp: 35, order: 4 },
  { week: 29, phase: 5, track: 'dsa',  desc: 'Timed LeetCode practice — 5 medium problems, 30 minutes each', xp: 25, order: 5 },

  // WEEK 30: HR Prep + Apply
  { week: 30, phase: 5, track: 'main', desc: 'Prepare "Tell me about yourself" — 90-second pitch about your journey', xp: 20, order: 1 },
  { week: 30, phase: 5, track: 'main', desc: 'Prepare STAR stories — 3 examples from your projects for behavioral questions', xp: 25, order: 2 },
  { week: 30, phase: 5, track: 'main', desc: 'Practice "Why Java?", "Where do you see yourself?", "Weakness?" questions', xp: 15, order: 3 },
  { week: 30, phase: 5, track: 'main', desc: 'Apply 10 more internships — track in spreadsheet', xp: 35, order: 4 },
  { week: 30, phase: 5, track: 'main', desc: 'Follow up on Week 28 applications with a polite email if no response', xp: 15, order: 5 },

  // WEEK 31: Aptitude Prep
  { week: 31, phase: 5, track: 'main', desc: 'Practice quantitative reasoning — percentages, profit/loss, time-work problems', xp: 20, order: 1 },
  { week: 31, phase: 5, track: 'main', desc: 'Practice logical reasoning — number series, blood relations, direction problems', xp: 20, order: 2 },
  { week: 31, phase: 5, track: 'main', desc: 'Take 2 full mock aptitude tests on IndiaBix or PrepInsta', xp: 25, order: 3 },
  { week: 31, phase: 5, track: 'main', desc: 'Apply 10 more internships — focus on companies with online assessment rounds', xp: 35, order: 4 },

  // WEEK 32: Keep Applying + Revise
  { week: 32, phase: 5, track: 'main', desc: 'Apply 10 more internships — keep the momentum going', xp: 35, order: 1 },
  { week: 32, phase: 5, track: 'main', desc: 'Revise Spring Boot advanced — Spring Security filter chain, JWT deep dive', xp: 25, order: 2 },
  { week: 32, phase: 5, track: 'main', desc: 'Revise JPA — entity lifecycle, JPQL, named queries, N+1 solutions', xp: 25, order: 3 },
  { week: 32, phase: 5, track: 'main', desc: 'Do 2 more mock technical interviews', xp: 30, order: 4 },

  // WEEK 33: Final Full Revision
  { week: 33, phase: 5, track: 'revision', desc: 'Final Java revision — OOP, Generics, Collections, Exception Handling, Multithreading basics', xp: 35, order: 1 },
  { week: 33, phase: 5, track: 'revision', desc: 'Final SQL revision — write 10 complex JOIN and aggregate queries from memory', xp: 30, order: 2 },
  { week: 33, phase: 5, track: 'revision', desc: 'Final Spring Boot revision — build a mini CRUD API in 2 hours without Google', xp: 45, order: 3 },
  { week: 33, phase: 5, track: 'revision', desc: 'Project walk-through — can you explain every line in your projects confidently?', xp: 25, order: 4 },
  { week: 33, phase: 5, track: 'main',     desc: 'Apply 10 more internships — final push', xp: 35, order: 5 },

  // WEEK 34: Buffer + Keep Going
  { week: 34, phase: 5, track: 'revision', desc: 'Buffer week — identify your weakest topic and spend 2 hours deep-diving it', xp: 30, order: 1 },
  { week: 34, phase: 5, track: 'main',     desc: 'Keep applying — 10+ applications, no new content today, just applications', xp: 35, order: 2 },
  { week: 34, phase: 5, track: 'revision', desc: 'Practice explaining your projects to a non-technical person — clarity matters', xp: 20, order: 3 },
  { week: 34, phase: 5, track: 'revision', desc: 'YOU DID IT — Celebrate completing the 34-week Java Internship Roadmap! 🎉 Share your journey.', xp: 100, order: 4 },
];

// ─── SEED FUNCTION ─────────────────────────────────────────────────────────────
async function seed() {
  console.log('\n🌱 Starting Java Quest database seeding...\n');

  try {
    // Create schema tables
    console.log('📊 Creating database tables...');
    const statements = SCHEMA.split(';').map(s => s.trim()).filter(s => s.length > 10);
    for (const stmt of statements) {
      await db.query(stmt);
    }
    console.log('✅ Tables created successfully\n');

    // Seed achievements
    console.log('🏆 Seeding achievements...');
    for (const ach of ACHIEVEMENTS) {
      await db.query(
        'INSERT INTO achievements (achievement_key, title, description, xp_reward, icon) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description)',
        [ach.key, ach.title, ach.desc, ach.xp, ach.icon]
      );
    }
    console.log(`✅ ${ACHIEVEMENTS.length} achievements seeded\n`);

    // Seed tasks (clear existing first)
    console.log('📋 Clearing existing tasks...');
    await db.query('DELETE FROM tasks');
    await db.query('ALTER TABLE tasks AUTO_INCREMENT = 1');

    console.log('📋 Seeding tasks for all 34 weeks...');
    for (const task of TASKS) {
      await db.query(
        'INSERT INTO tasks (week_number, phase_number, track_type, task_description, xp_reward, order_index) VALUES (?, ?, ?, ?, ?, ?)',
        [task.week, task.phase, task.track, task.desc, task.xp, task.order]
      );
    }

    // Count by week for verification
    const [weekCounts] = await db.query('SELECT week_number, COUNT(*) as cnt FROM tasks GROUP BY week_number ORDER BY week_number');
    console.log(`✅ ${TASKS.length} tasks seeded across 34 weeks:\n`);
    let prevPhase = 0;
    for (const row of weekCounts) {
      const task = TASKS.find(t => t.week === row.week_number);
      const phase = task?.phase || '?';
      if (phase !== prevPhase) {
        console.log(`  ─── Phase ${phase} ───`);
        prevPhase = phase;
      }
      console.log(`  Week ${String(row.week_number).padStart(2, '0')}: ${row.cnt} tasks`);
    }

    console.log('\n✅ Seed complete! Database is ready.\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Next steps:');
    console.log('  1. cp .env.example .env');
    console.log('  2. Fill in your MySQL credentials in .env');
    console.log('  3. node server.js');
    console.log('  4. Open http://localhost:3000');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (err) {
    console.error('❌ Seed failed:', err.message);
    console.error('\nMake sure:');
    console.error('  • MySQL is running');
    console.error('  • Database "java_quest" exists: CREATE DATABASE java_quest;');
    console.error('  • Credentials in .env are correct');
    process.exit(1);
  }

  process.exit(0);
}

seed();
