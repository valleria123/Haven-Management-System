
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
const SETUP_KEY = process.env.SETUP_KEY;

if (!JWT_SECRET || JWT_SECRET.length < 32 || !SETUP_KEY) {
  throw new Error(
    "Configure JWT_SECRET (at least 32 characters) and SETUP_KEY in .env"
  );
}

const allowedStatuses = ["Open", "In Progress", "Resolved"];
const allowedCategories = [
  "Plumbing",
  "Electrical",
  "Housekeeping",
  "Wi-Fi Networks"
];

app.use(cors());
app.use(express.json());

const getRooms = db.prepare("SELECT * FROM rooms ORDER BY id");
const getRoomById = db.prepare("SELECT * FROM rooms WHERE id = ?");
const getRoomByNumber = db.prepare(
  "SELECT * FROM rooms WHERE roomNumber = ? COLLATE NOCASE"
);
const getResidents = db.prepare("SELECT * FROM residents ORDER BY id");
const getResidentById = db.prepare("SELECT * FROM residents WHERE id = ?");
const getGrievances = db.prepare("SELECT * FROM grievances ORDER BY id DESC");
const getGrievanceById = db.prepare("SELECT * FROM grievances WHERE id = ?");

function makeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, studentId: user.studentId || null },
    JWT_SECRET,
    { expiresIn: "2h" }
  );
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  if (!token) {
    return res.status(401).json({ error: "Please log in first." });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      error: "Your session expired. Please log in again."
    });
  }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: "You don't have permission to do this."
      });
    }
    next();
  };
}

const wardenOnly = [authenticate, allowRoles("warden")];
const studentOnly = [authenticate, allowRoles("student")];

// Create the first Warden account if one doesn't exist.
async function initializeWarden() {
  const existingWarden = db
    .prepare("SELECT id FROM users WHERE role = 'warden' LIMIT 1")
    .get();

  if (existingWarden) {
    console.log("Warden account already exists.");
    return;
  }

  const username = process.env.WARDEN_USERNAME;
  const password = process.env.WARDEN_PASSWORD;

  if (
    typeof username !== "string" ||
    username.trim().length < 3 ||
    typeof password !== "string" ||
    password.length < 12
  ) {
    console.log(
      "Warden account not created. Configure WARDEN_USERNAME and WARDEN_PASSWORD in .env."
    );
    return;
  }

  const existingUsername = db.prepare(
    "SELECT id FROM users WHERE username = ? COLLATE NOCASE"
  ).get(username.trim());

  if (existingUsername) {
    console.error("The configured Warden username is already in use.");
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  db.prepare(`
    INSERT INTO users (username, passwordHash, role)
    VALUES (?, ?, 'warden')
  `).run(username.trim(), passwordHash);

  console.log(`Initial Warden account created for "${username.trim()}".`);
}

// Health check.
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    message: "Hostel Management API is running"
  });
});

// One-time initial Warden setup.
app.post("/api/auth/setup", async (req, res, next) => {
  try {
    const existingWarden = db.prepare(
      "SELECT id FROM users WHERE role = 'warden' LIMIT 1"
    ).get();

    if (existingWarden) {
      return res.status(403).json({
        error: "Warden setup has already been completed."
      });
    }

    if (req.get("x-setup-key") !== SETUP_KEY) {
      return res.status(403).json({ error: "Invalid setup key." });
    }

    const { username, password } = req.body || {};

    if (
      typeof username !== "string" ||
      username.trim().length < 3 ||
      typeof password !== "string" ||
      password.length < 12
    ) {
      return res.status(400).json({
        error: "Choose a username (at least 3 characters) and password (at least 12 characters)."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = db.prepare(`
      INSERT INTO users (username, passwordHash, role)
      VALUES (?, ?, 'warden')
    `).run(username.trim(), passwordHash);

    return res.status(201).json({
      message: "Warden account created. You can now log in.",
      userId: result.lastInsertRowid
    });
  } catch (err) {
    if (String(err.code || "").startsWith("SQLITE_CONSTRAINT")) {
      return res.status(409).json({
        error: "That username is already in use."
      });
    }
    next(err);
  }
});

// Login for Warden and Student accounts.
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Enter your username and password."
      });
    }

    const user = db.prepare(
      "SELECT * FROM users WHERE username = ? COLLATE NOCASE"
    ).get(username.trim());

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({
        error: "Invalid username or password."
      });
    }

    return res.json({
      token: makeToken(user),
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        studentId: user.studentId
      }
    });
  } catch (err) {
    next(err);
  }
});

// Current signed-in user.
app.get("/api/auth/me", authenticate, (req, res) => {
  const user = db.prepare(
    "SELECT id, username, role, studentId FROM users WHERE id = ?"
  ).get(req.user.id);

  if (!user) {
    return res.status(401).json({ error: "Account not found." });
  }

  res.json(user);
});

// Warden creates a Student account.
app.post("/api/auth/students", ...wardenOnly, async (req, res, next) => {
  try {
    const { username, password, studentId } = req.body || {};

    if (
      typeof username !== "string" ||
      username.trim().length < 3 ||
      typeof password !== "string" ||
      password.length < 12 ||
      typeof studentId !== "string" ||
      !studentId.trim()
    ) {
      return res.status(400).json({
        error: "Enter a username, a password of at least 12 characters, and a registered student ID."
      });
    }

    const resident = db.prepare(
      "SELECT * FROM residents WHERE studentId = ? COLLATE NOCASE"
    ).get(studentId.trim());

    if (!resident) {
      return res.status(404).json({
        error: "Allocate this student as a resident before creating their account."
      });
    }

    const hash = await bcrypt.hash(password, 12);

    const result = db.prepare(`
      INSERT INTO users (username, passwordHash, role, studentId)
      VALUES (?, ?, 'student', ?)
    `).run(username.trim(), hash, resident.studentId);

    res.status(201).json({
      message: "Student account created.",
      id: result.lastInsertRowid,
      username: username.trim(),
      studentId: resident.studentId
    });
  } catch (err) {
    if (String(err.code || "").startsWith("SQLITE_CONSTRAINT")) {
      return res.status(409).json({
        error: "Username or student account already exists."
      });
    }
    next(err);
  }
});

// Room management.
app.get("/api/rooms", ...wardenOnly, (_req, res) => {
  res.json(getRooms.all());
});

app.post("/api/rooms", ...wardenOnly, (req, res) => {
  const { roomNumber, type, maxCapacity } = req.body || {};

  if (
    typeof roomNumber !== "string" ||
    !roomNumber.trim() ||
    typeof type !== "string" ||
    !type.trim() ||
    !Number.isInteger(Number(maxCapacity)) ||
    Number(maxCapacity) < 1 ||
    Number(maxCapacity) > 20
  ) {
    return res.status(400).json({
      error: "Enter a valid room number, type, and capacity (1–20)."
    });
  }

  if (getRoomByNumber.get(roomNumber.trim())) {
    return res.status(409).json({
      error: "This room number already exists."
    });
  }

  try {
    const result = db.prepare(`
      INSERT INTO rooms (roomNumber, type, maxCapacity, occupied)
      VALUES (?, ?, ?, 0)
    `).run(roomNumber.trim(), type.trim(), Number(maxCapacity));

    res.status(201).json(getRoomById.get(result.lastInsertRowid));
  } catch (err) {
    if (String(err.code || "").startsWith("SQLITE_CONSTRAINT")) {
      return res.status(409).json({ error: "Could not save this room." });
    }
    throw err;
  }
});

// Resident management.
app.get("/api/residents", ...wardenOnly, (_req, res) => {
  res.json(getResidents.all());
});

app.post("/api/residents", ...wardenOnly, (req, res) => {
  const { studentName, studentId, roomNumber } = req.body || {};

  if (![studentName, studentId, roomNumber].every(
    value => typeof value === "string" && value.trim()
  )) {
    return res.status(400).json({
      error: "Enter the student's name, ID, and room number."
    });
  }

  if (db.prepare(
    "SELECT id FROM residents WHERE studentId = ? COLLATE NOCASE"
  ).get(studentId.trim())) {
    return res.status(409).json({
      error: "This student ID is already registered."
    });
  }

  const room = getRoomByNumber.get(roomNumber.trim());

  if (!room) {
    return res.status(404).json({ error: "Room not found." });
  }

  if (room.occupied >= room.maxCapacity) {
    return res.status(409).json({ error: "This room is full." });
  }

  const allocate = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO residents (studentName, studentId, roomNumber, createdAt)
      VALUES (?, ?, ?, ?)
    `).run(
      studentName.trim(),
      studentId.trim(),
      room.roomNumber,
      new Date().toISOString()
    );

    db.prepare(
      "UPDATE rooms SET occupied = occupied + 1 WHERE id = ?"
    ).run(room.id);

    return getResidentById.get(result.lastInsertRowid);
  });

  try {
    const resident = allocate();
    res.status(201).json({
      resident,
      room: getRoomById.get(room.id)
    });
  } catch (err) {
    if (String(err.code || "").startsWith("SQLITE_CONSTRAINT")) {
      return res.status(409).json({
        error: "This student ID is already registered."
      });
    }
    throw err;
  }
});

// Check out a resident.
app.post("/api/residents/:id/check-out", ...wardenOnly, (req, res) => {
  const resident = getResidentById.get(Number(req.params.id));

  if (!resident) {
    return res.status(404).json({ error: "Resident not found." });
  }

  const room = getRoomByNumber.get(resident.roomNumber);

  if (!room || room.occupied <= 0) {
    return res.status(409).json({
      error: "Room occupancy could not be updated."
    });
  }

  db.transaction(() => {
    db.prepare("DELETE FROM residents WHERE id = ?").run(resident.id);
    db.prepare(
      "UPDATE rooms SET occupied = occupied - 1 WHERE id = ?"
    ).run(room.id);
  })();

  res.json({
    message: `${resident.studentName} has checked out successfully.`,
    resident,
    room: getRoomById.get(room.id)
  });
});

// Room check-in.
app.post("/api/rooms/:id/check-in", ...wardenOnly, (req, res) => {
  const room = getRoomById.get(Number(req.params.id));

  if (!room) {
    return res.status(404).json({ error: "Room not found." });
  }

  if (room.occupied >= room.maxCapacity) {
    return res.status(409).json({
      error: "This room is already full."
    });
  }

  db.prepare(
    "UPDATE rooms SET occupied = occupied + 1 WHERE id = ?"
  ).run(room.id);

  res.json(getRoomById.get(room.id));
});

// Room check-out.
app.post("/api/rooms/:id/check-out", ...wardenOnly, (req, res) => {
  const room = getRoomById.get(Number(req.params.id));

  if (!room) {
    return res.status(404).json({ error: "Room not found." });
  }

  if (room.occupied <= 0) {
    return res.status(409).json({
      error: "This room has no occupied beds."
    });
  }

  db.prepare(
    "UPDATE rooms SET occupied = occupied - 1 WHERE id = ?"
  ).run(room.id);

  res.json(getRoomById.get(room.id));
});

// Warden sees all grievances; Students see only their own.
app.get("/api/grievances", authenticate, (req, res) => {
  if (req.user.role === "warden") {
    return res.json(getGrievances.all());
  }

  const resident = db.prepare(
    "SELECT * FROM residents WHERE studentId = ? COLLATE NOCASE"
  ).get(req.user.studentId);

  if (!resident) return res.json([]);

  const ownTickets = db.prepare(`
    SELECT * FROM grievances
    WHERE studentName = ? COLLATE NOCASE AND roomNumber = ?
    ORDER BY id DESC
  `).all(resident.studentName, resident.roomNumber);

  res.json(ownTickets);
});

// Students submit grievances.
app.post("/api/grievances", ...studentOnly, (req, res) => {
  const { category, description } = req.body || {};

  if (
    typeof category !== "string" ||
    !allowedCategories.includes(category) ||
    typeof description !== "string" ||
    !description.trim()
  ) {
    return res.status(400).json({
      error: "Enter a valid category and description."
    });
  }

  const resident = db.prepare(
    "SELECT * FROM residents WHERE studentId = ? COLLATE NOCASE"
  ).get(req.user.studentId);

  if (!resident) {
    return res.status(403).json({
      error: "No active resident allocation was found."
    });
  }

  const result = db.prepare(`
    INSERT INTO grievances
      (studentName, roomNumber, category, description, status, createdAt)
    VALUES (?, ?, ?, ?, 'Open', ?)
  `).run(
    resident.studentName,
    resident.roomNumber,
    category,
    description.trim(),
    new Date().toISOString()
  );

  res.status(201).json(getGrievanceById.get(result.lastInsertRowid));
});

// Update grievance status.
app.patch("/api/grievances/:id", ...wardenOnly, (req, res) => {
  const ticket = getGrievanceById.get(Number(req.params.id));

  if (!ticket) {
    return res.status(404).json({ error: "Grievance not found." });
  }

  const { status } = req.body || {};

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      error: "Choose a valid ticket status."
    });
  }

  db.prepare(
    "UPDATE grievances SET status = ? WHERE id = ?"
  ).run(status, ticket.id);

  res.json(getGrievanceById.get(ticket.id));
});

// Error handler.
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Unexpected server error." });
});

// Start the server after initialization.
initializeWarden()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`HMS backend running at http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error("Failed to initialize Warden account:", err.message);
    process.exit(1);
  });
