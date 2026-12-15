
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const {
  rooms: initialRooms,
  grievances: initialGrievances
} = require("./data/mockStorage");

const dataDirectory = path.join(__dirname, "data");
fs.mkdirSync(dataDirectory, { recursive: true });

const db = new Database(path.join(dataDirectory, "hostel.db"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY,
    roomNumber TEXT NOT NULL COLLATE NOCASE UNIQUE,
    type TEXT NOT NULL,
    maxCapacity INTEGER NOT NULL CHECK (maxCapacity BETWEEN 1 AND 20),
    occupied INTEGER NOT NULL DEFAULT 0 CHECK (occupied >= 0)
  );

  CREATE TABLE IF NOT EXISTS residents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentName TEXT NOT NULL,
    studentId TEXT NOT NULL COLLATE NOCASE UNIQUE,
    roomNumber TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    FOREIGN KEY (roomNumber) REFERENCES rooms(roomNumber)
      ON UPDATE CASCADE ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS grievances (
    id INTEGER PRIMARY KEY,
    studentName TEXT NOT NULL,
    roomNumber TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('warden', 'student')),
    studentId TEXT UNIQUE,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

// Preserve the original demo rooms and grievance.
// Existing database records are never overwritten.
const seed = db.transaction(() => {
  if (db.prepare("SELECT COUNT(*) AS count FROM rooms").get().count === 0) {
    const insertRoom = db.prepare(`
      INSERT INTO rooms (id, roomNumber, type, maxCapacity, occupied)
      VALUES (@id, @roomNumber, @type, @maxCapacity, @occupied)
    `);

    for (const room of initialRooms) {
      insertRoom.run(room);
    }
  }

  if (
    db.prepare("SELECT COUNT(*) AS count FROM grievances").get().count === 0
  ) {
    const insertGrievance = db.prepare(`
      INSERT INTO grievances
        (id, studentName, roomNumber, category, description, status, createdAt)
      VALUES
        (@id, @studentName, @roomNumber, @category, @description, @status, @createdAt)
    `);

    for (const grievance of initialGrievances) {
      insertGrievance.run(grievance);
    }
  }
});

seed();

module.exports = db;
