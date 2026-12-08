const Database = require('better-sqlite3');
const path = require('path');

function openDatabase(databasePath = path.join(__dirname, 'campus-lost-found.sqlite')) {
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('Lost', 'Found')),
      itemName TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      date TEXT NOT NULL,
      location TEXT NOT NULL,
      reporterContact TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')),
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reports_type_category_status
      ON reports(type, category, status);
    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      reportId TEXT NOT NULL REFERENCES reports(id),
      claimant TEXT NOT NULL,
      privateExplanation TEXT NOT NULL,
      evidenceReviewed INTEGER NOT NULL DEFAULT 0 CHECK (evidenceReviewed IN (0, 1)),
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      decidedAt TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_one_pending_per_report
      ON claims(reportId) WHERE status = 'PENDING';
  `);
  return db;
}

module.exports = { openDatabase };
