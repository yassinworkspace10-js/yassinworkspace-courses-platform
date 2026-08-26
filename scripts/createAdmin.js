// One-off script to bootstrap the first admin account.
// Usage:
//   node scripts/createAdmin.js "First" "Last" "admin@example.com" "password123"
//
// Public registration (/register) always creates plain USER accounts, so
// this is the way to get your first ADMIN into the database. Once you have
// one admin, they can be used to log into /admin.

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const dns = require("dns");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const userRoles = require("../utils/roles");

// Same fix as app.js: some networks can't resolve the mongodb+srv SRV
// record via the default DNS resolver, so force Google/Cloudflare DNS.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

async function main() {
  const [firstName, lastName, email, password] = process.argv.slice(2);

  if (!firstName || !lastName || !email || !password) {
    console.log(
      'Usage: node scripts/createAdmin.js "First" "Last" "email@example.com" "password"',
    );
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_DB_URI);

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = userRoles.ADMIN;
    await existing.save();
    console.log(`Existing user ${email} promoted to ADMIN.`);
  } else {
    await User.create({
      firstName,
      lastName,
      email,
      password,
      role: userRoles.ADMIN,
    });
    console.log(`Admin account created for ${email}.`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
