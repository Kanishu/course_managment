import "dotenv/config";
import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import { MongoClient } from "mongodb";

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  throw new Error("MONGODB_URI is required. Set it in course-management-backend/.env.");
}

const databaseName = process.env.MONGODB_DB || "course_management";
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const sourcePath = new URL("./db.json", import.meta.url);
const source = JSON.parse(await readFile(sourcePath, "utf8"));
const client = new MongoClient(mongoUri, { family: 4 });

try {
  await client.connect();
  const database = client.db(databaseName);
  const users = database.collection("users");
  const courses = database.collection("courses");
  const enrollments = database.collection("enrollments");

  await Promise.all([
    users.createIndex({ emailNormalized: 1 }, { unique: true }),
    users.createIndex({ usernameNormalized: 1 }),
    courses.createIndex({ id: 1 }, { unique: true }),
    enrollments.createIndex({ userId: 1, courseId: 1 }, { unique: true }),
    enrollments.createIndex({ userId: 1, enrolledAt: -1 }),
  ]);

  let importedUsers = 0;
  let skippedUsers = 0;
  for (const legacyUser of source.users || []) {
    const username = typeof legacyUser.username === "string" ? legacyUser.username.trim() : "";
    const email = typeof legacyUser.email === "string" ? legacyUser.email.trim() : "";
    const password = typeof legacyUser.password === "string" ? legacyUser.password : "";
    if (!legacyUser.id || !username || !email || !password) {
      skippedUsers += 1;
      continue;
    }

    const emailNormalized = email.toLowerCase();
    const user = {
      id: String(legacyUser.id),
      username,
      usernameNormalized: username.toLowerCase(),
      email,
      emailNormalized,
      passwordHash: await bcrypt.hash(password, 12),
      role: adminEmail && emailNormalized === adminEmail ? "admin" : "user",
      createdAt: new Date(),
    };
    const result = await users.updateOne(
      { id: user.id },
      { $setOnInsert: user },
      { upsert: true },
    );
    importedUsers += result.upsertedCount;
  }

  let importedCourses = 0;
  for (const legacyCourse of source.courses || []) {
    if (!legacyCourse.id) continue;
    const course = { ...legacyCourse, id: String(legacyCourse.id) };
    delete course._id;
    const result = await courses.updateOne(
      { id: course.id },
      { $setOnInsert: course },
      { upsert: true },
    );
    importedCourses += result.upsertedCount;
  }

  if (adminEmail) {
    await users.updateOne(
      { emailNormalized: adminEmail },
      { $set: { role: "admin" } },
    );
  }

  console.log(
    `Migration complete. Added ${importedUsers} users and ${importedCourses} courses; skipped ${skippedUsers} incomplete users. Existing records were left unchanged.`,
  );
} finally {
  await client.close();
}
