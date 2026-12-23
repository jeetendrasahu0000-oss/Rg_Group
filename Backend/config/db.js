const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Database path from .env
const dbPath = path.resolve(
  process.cwd(),
  process.env.DATABASE_PATH || "./database/rg_biryani.db"
);

// Database folder
const dbFolder = path.dirname(dbPath);

if (!fs.existsSync(dbFolder)) {
  fs.mkdirSync(dbFolder, { recursive: true });
}

// Connect Database
const db = new Database(dbPath);

// Performance settings
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

console.log("RG Biryani King Database Connected!");
console.log("Database Location:", dbPath);

module.exports = db;