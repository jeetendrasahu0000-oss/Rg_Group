const db = require("../config/db");

// =================================
// CREATE USERS TABLE
// =================================
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    mobile TEXT UNIQUE,
    email TEXT UNIQUE,
    google_id TEXT UNIQUE,
    profile_photo TEXT,
    login_method TEXT DEFAULT 'mobile',
    is_admin INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// =================================
// DATABASE MIGRATION
// =================================

// Existing database mein missing columns add karna
const columns = db.prepare("PRAGMA table_info(users)").all();
const columnNames = columns.map((column) => column.name);

if (!columnNames.includes("profile_photo")) {
  db.exec("ALTER TABLE users ADD COLUMN profile_photo TEXT");
}

if (!columnNames.includes("login_method")) {
  db.exec(
    "ALTER TABLE users ADD COLUMN login_method TEXT DEFAULT 'mobile'"
  );
}

console.log("Users Table Created Successfully!");

// =================================
// CREATE USER
// =================================
const createUser = db.prepare(`
  INSERT INTO users (
    name,
    mobile,
    email,
    google_id,
    profile_photo,
    login_method
  )
  VALUES (?, ?, ?, ?, ?, ?)
`);

// =================================
// FIND USER BY MOBILE
// =================================
const findUserByMobile = db.prepare(`
  SELECT * FROM users WHERE mobile = ?
`);

// =================================
// FIND USER BY EMAIL
// =================================
const findUserByEmail = db.prepare(`
  SELECT * FROM users WHERE email = ?
`);

// =================================
// FIND USER BY ID
// =================================
const findUserById = db.prepare(`
  SELECT * FROM users WHERE id = ?
`);

// =================================
// FIND USER BY GOOGLE ID
// =================================
const findUserByGoogleId = db.prepare(`
  SELECT * FROM users WHERE google_id = ?
`);

// =================================
// UPDATE USER NAME
// =================================
const updateUserName = db.prepare(`
  UPDATE users
  SET name = ?,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = ?
`);

// =================================
// LINK GOOGLE ACCOUNT
// =================================
const linkGoogleAccount = db.prepare(`
  UPDATE users
  SET google_id = ?,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = ?
`);

// =================================
// UPDATE USER MOBILE
// =================================
const updateUserMobile = db.prepare(`
  UPDATE users
  SET mobile = ?,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = ?
`);

// =================================
// EXPORT DATABASE QUERIES
// =================================
module.exports = {
  createUser,
  findUserByMobile,
  findUserByEmail,
  findUserById,
  findUserByGoogleId,
  updateUserName,
  linkGoogleAccount,
  updateUserMobile,
};