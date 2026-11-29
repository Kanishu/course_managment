import "dotenv/config";
import bcrypt from "bcryptjs";
import cors from "cors";
import express from "express";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";

const port = Number(process.env.PORT || 5000);
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "course_management";
const jwtSecret = process.env.JWT_SECRET;
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

if (!mongoUri) {
  throw new Error("MONGODB_URI is required. Set it in course-management-backend/.env.");
}
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
}

// Atlas TLS fails over IPv6 on this network; IPv4 connectivity was verified.
const client = new MongoClient(mongoUri, { family: 4 });
await client.connect();
const database = client.db(databaseName);
const users = database.collection("users");
const courses = database.collection("courses");
const enrollments = database.collection("enrollments");
const activityLogs = database.collection("activity_logs");
const courseSessions = database.collection("course_sessions");
const appSessions = database.collection("app_sessions");
const enrollmentEvents = database.collection("enrollment_events");

await Promise.all([
  users.createIndex({ emailNormalized: 1 }, { unique: true }),
  users.createIndex({ usernameNormalized: 1 }),
  courses.createIndex({ id: 1 }, { unique: true }),
  enrollments.createIndex({ userId: 1, courseId: 1 }, { unique: true }),
  enrollments.createIndex({ userId: 1, status: 1, enrolledAt: -1 }),
  activityLogs.createIndex({ userId: 1, occurredAt: -1 }),
  activityLogs.createIndex({ action: 1, occurredAt: -1 }),
  courseSessions.createIndex({ userId: 1, endedAt: 1, lastSeenAt: -1 }),
  courseSessions.createIndex({ courseId: 1, startedAt: -1 }),
  appSessions.createIndex({ id: 1 }, { unique: true }),
  appSessions.createIndex(
    { migrationSourceActivityId: 1 },
    { unique: true, sparse: true },
  ),
  appSessions.createIndex({ userId: 1, startedAt: -1 }),
  appSessions.createIndex({ status: 1, lastSeenAt: 1 }),
  enrollmentEvents.createIndex({ id: 1 }, { unique: true }),
  enrollmentEvents.createIndex({ userId: 1, occurredAt: -1 }),
  enrollmentEvents.createIndex({ courseId: 1, occurredAt: -1 }),
  enrollmentEvents.createIndex({ sourceActivityId: 1 }, { unique: true, sparse: true }),
]);

const app = express();
const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  process.env.FRONTEND_URL,
].filter(Boolean));

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by CORS."));
  },
}));
app.use(express.text({ type: "text/plain", limit: "4kb" }));
app.use(express.json({ limit: "1mb" }));

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const publicUser = (user) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.role,
});

const logActivity = (user, action, details = {}) => activityLogs.insertOne({
  userId: user.id,
  username: user.username,
  email: user.email,
  action,
  occurredAt: new Date(),
  ...details,
});

const createEnrollmentEvent = (user, enrollment, eventType, occurredAt = new Date()) =>
  enrollmentEvents.insertOne({
    id: randomUUID(),
    userId: user.id,
    username: user.username,
    email: user.email,
    courseId: enrollment.courseId,
    courseTitle: enrollment.courseSnapshot?.c_title || enrollment.courseTitle,
    eventType,
    occurredAt,
    status: eventType,
  });

const closeAppSession = async (sessionId, user, exitReason, endedAt = new Date()) => {
  if (!sessionId) return null;
  const session = await appSessions.findOne({
    id: sessionId,
    userId: user.id,
    status: "active",
  }, { projection: { _id: 0 } });
  if (!session) return null;

  const effectiveEnd = exitReason === "heartbeat_timeout"
    ? new Date(session.lastSeenAt)
    : endedAt;
  const durationSeconds = Math.max(
    0,
    Math.floor((effectiveEnd.getTime() - new Date(session.startedAt).getTime()) / 1000),
  );
  const filter = { id: sessionId, userId: user.id, status: "active" };
  if (exitReason === "heartbeat_timeout") filter.lastSeenAt = session.lastSeenAt;
  const result = await appSessions.updateOne(
    filter,
    {
      $set: {
        endedAt: effectiveEnd,
        durationSeconds,
        status: "closed",
        exitReason,
      },
    },
  );
  if (!result.modifiedCount) return null;

  await logActivity(user, "app_exit", {
    appSessionId: sessionId,
    durationSeconds,
    exitReason,
  });
  return { ...session, endedAt: effectiveEnd, durationSeconds, status: "closed", exitReason };
};

const closeStaleAppSessions = async () => {
  const staleBefore = new Date(Date.now() - 90_000);
  const staleSessions = await appSessions.find({
    status: "active",
    lastSeenAt: { $lt: staleBefore },
  }).toArray();
  for (const session of staleSessions) {
    const user = await users.findOne({ id: session.userId });
    if (user) {
      await closeAppSession(session.id, user, "heartbeat_timeout");
    }
  }
};

const backfillEnrollmentRecords = async () => {
  const enrollmentsCursor = enrollments.find({});
  for await (const enrollment of enrollmentsCursor) {
    const user = await users.findOne({ id: enrollment.userId });
    const fields = {};
    if (user?.username && enrollment.username !== user.username) {
      fields.username = user.username;
    }
    if (user?.email && enrollment.email !== user.email) {
      fields.email = user.email;
    }
    if (!enrollment.updatedAt) {
      fields.updatedAt = enrollment.cancelledAt || enrollment.enrolledAt || null;
    }
    if (Object.keys(fields).length) {
      await enrollments.updateOne({ _id: enrollment._id }, { $set: fields });
    }
  }

  const priorEvents = await activityLogs.find({
    action: { $in: ["enrollment_created", "enrollment_cancelled"] },
  }).toArray();
  for (const log of priorEvents) {
    if (!log.courseId || !log.userId) continue;
    const eventType = log.action === "enrollment_created" ? "enrolled" : "cancelled";
    await enrollmentEvents.updateOne(
      { sourceActivityId: String(log._id) },
      {
        $setOnInsert: {
          id: randomUUID(),
          sourceActivityId: String(log._id),
          userId: log.userId,
          username: log.username || "",
          email: log.email || "",
          courseId: log.courseId,
          courseTitle: log.courseTitle || "",
          eventType,
          status: eventType,
          occurredAt: log.occurredAt || new Date(),
        },
      },
      { upsert: true },
    );
  }

  const currentEnrollments = await enrollments.find({}).toArray();
  for (const enrollment of currentEnrollments) {
    const identity = await users.findOne({ id: enrollment.userId });
    if (!identity) continue;
    const existingTypes = await enrollmentEvents.distinct("eventType", {
      userId: enrollment.userId,
      courseId: enrollment.courseId,
    });
    const title = enrollment.courseSnapshot?.c_title || enrollment.courseTitle || "";
    if (!existingTypes.includes("enrolled") && enrollment.enrolledAt) {
      await enrollmentEvents.insertOne({
        id: randomUUID(),
        userId: identity.id,
        username: identity.username,
        email: identity.email,
        courseId: enrollment.courseId,
        courseTitle: title,
        eventType: "enrolled",
        status: "enrolled",
        occurredAt: enrollment.enrolledAt,
        migrationNote: "Backfilled from the current enrollment record.",
      });
    }
    if (
      enrollment.status === "cancelled" &&
      !existingTypes.includes("cancelled") &&
      enrollment.cancelledAt
    ) {
      await enrollmentEvents.insertOne({
        id: randomUUID(),
        userId: identity.id,
        username: identity.username,
        email: identity.email,
        courseId: enrollment.courseId,
        courseTitle: title,
        eventType: "cancelled",
        status: "cancelled",
        occurredAt: enrollment.cancelledAt,
        migrationNote: "Backfilled from the current enrollment record.",
      });
    }
  }
};

const getBeaconToken = (req) => {
  if (typeof req.body !== "string") return null;
  try {
    const body = JSON.parse(req.body);
    return typeof body.token === "string" ? body.token : null;
  } catch {
    return null;
  }
};

const closeCourseSession = async (sessionId, user, exitReason) => {
  const session = await courseSessions.findOne({
    id: sessionId,
    userId: user.id,
    endedAt: null,
  }, { projection: { _id: 0 } });
  if (!session) return null;

  const endedAt = exitReason === "heartbeat_timeout"
    ? new Date(session.lastSeenAt)
    : new Date();
  const durationSeconds = Math.max(
    0,
    Math.floor((endedAt.getTime() - new Date(session.startedAt).getTime()) / 1000),
  );
  const filter = { id: sessionId, userId: user.id, endedAt: null };
  if (exitReason === "heartbeat_timeout") filter.lastSeenAt = session.lastSeenAt;
  const result = await courseSessions.updateOne(
    filter,
    {
      $set: {
        endedAt,
        lastSeenAt: endedAt,
        durationSeconds,
        status: "closed",
        exitReason,
      },
    },
  );
  if (!result.modifiedCount) return null;

  await logActivity(user, "course_exit", {
    courseId: session.courseId,
    courseTitle: session.courseTitle,
    courseSessionId: session.id,
    durationSeconds,
    exitReason,
  });
  return { ...session, endedAt, durationSeconds, status: "closed", exitReason };
};

const closeStaleCourseSessions = async (user) => {
  const staleBefore = new Date(Date.now() - 90_000);
  const staleSessions = await courseSessions.find({
    userId: user.id,
    endedAt: null,
    lastSeenAt: { $lt: staleBefore },
  }).toArray();
  for (const session of staleSessions) {
    await closeCourseSession(session.id, user, "heartbeat_timeout");
  }
};

const authenticateBeacon = async (req, res, next) => {
  const token = getBeaconToken(req);
  if (!token) {
    res.status(401).json({ message: "A valid session token is required." });
    return;
  }
  try {
    const payload = jwt.verify(token, jwtSecret);
    const user = await users.findOne({ id: payload.sub });
    if (!user) {
      res.status(401).json({ message: "Your session is no longer valid." });
      return;
    }
    req.user = user;
    req.sessionId = payload.sessionId;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ message: "Please sign in again." });
      return;
    }
    next(error);
  }
};

const authenticate = asyncRoute(async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) {
    res.status(401).json({ message: "Please sign in to continue." });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    const user = await users.findOne({ id: payload.sub });
    if (!user) {
      res.status(401).json({ message: "Your session is no longer valid." });
      return;
    }
    req.user = user;
    req.sessionId = payload.sessionId;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ message: "Please sign in again." });
      return;
    }
    throw error;
  }
});

const requireAdmin = (req, res, next) => {
  if (req.user.role !== "admin") {
    res.status(403).json({ message: "Administrator access is required." });
    return;
  }
  next();
};

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", database: databaseName });
});

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
  const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!username || !email || password.length < 6) {
    res.status(400).json({ message: "Enter a username, valid email, and password of at least 6 characters." });
    return;
  }

  const emailNormalized = email.toLowerCase();
  const usernameNormalized = username.toLowerCase();
  const existing = await users.findOne({
    $or: [{ emailNormalized }, { usernameNormalized }],
  });
  if (existing) {
    res.status(409).json({
      message: existing.emailNormalized === emailNormalized
        ? "An account with this email already exists."
        : "This username is already taken.",
    });
    return;
  }

  const user = {
    id: randomUUID(),
    username,
    usernameNormalized,
    email,
    emailNormalized,
    passwordHash: await bcrypt.hash(password, 12),
    role: adminEmail && emailNormalized === adminEmail ? "admin" : "user",
    createdAt: new Date(),
  };

  try {
    await users.insertOne(user);
  } catch (error) {
    if (error.code === 11000) {
      res.status(409).json({ message: "An account with this email already exists." });
      return;
    }
    throw error;
  }

  res.status(201).json({ user: publicUser(user) });
}));

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const identifier = typeof req.body.identifier === "string" ? req.body.identifier.trim() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!identifier || !password) {
    res.status(400).json({ message: "Enter your email or username and password." });
    return;
  }

  const normalized = identifier.toLowerCase();
  const candidates = await users.find({
    $or: [
      { emailNormalized: normalized },
      { usernameNormalized: normalized },
    ],
  }).toArray();
  const matches = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      valid: await bcrypt.compare(password, candidate.passwordHash),
    })),
  );
  const match = matches.find(({ valid }) => valid)?.candidate;

  if (!match) {
    res.status(401).json({ message: "Invalid email/username or password." });
    return;
  }

  await closeStaleAppSessions();
  const startedAt = new Date();
  const sessionId = randomUUID();
  await appSessions.insertOne({
    id: sessionId,
    userId: match.id,
    username: match.username,
    email: match.email,
    startedAt,
    lastSeenAt: startedAt,
    endedAt: null,
    durationSeconds: null,
    status: "active",
  });
  const token = jwt.sign(
    { sessionId },
    jwtSecret,
    { subject: match.id, expiresIn: "7d" },
  );
  await logActivity(match, "app_enter", { appSessionId: sessionId });
  res.json({ token, sessionId, user: publicUser(match) });
}));

app.post("/api/auth/logout", authenticate, asyncRoute(async (req, res) => {
  const activeSessions = await courseSessions.find({
    userId: req.user.id,
    endedAt: null,
  }).toArray();
  for (const session of activeSessions) {
    await closeCourseSession(session.id, req.user, "app_logout");
  }
  const appSession = await closeAppSession(req.sessionId, req.user, "logout");
  res.json({ loggedOut: true, session: appSession });
}));

app.post("/api/auth/logout-beacon", authenticateBeacon, asyncRoute(async (req, res) => {
  if (req.sessionId) {
    const activeSessions = await courseSessions.find({
      userId: req.user.id,
      endedAt: null,
    }).toArray();
    for (const session of activeSessions) {
      await closeCourseSession(session.id, req.user, "app_exit");
    }
    await closeAppSession(req.sessionId, req.user, "pagehide");
  }
  res.status(204).end();
}));

app.patch("/api/auth/session/heartbeat", authenticate, asyncRoute(async (req, res) => {
  const lastSeenAt = new Date();
  const result = req.sessionId
    ? await appSessions.updateOne(
      { id: req.sessionId, userId: req.user.id, status: "active" },
      { $set: { lastSeenAt } },
    )
    : { matchedCount: 0 };
  if (result.matchedCount) {
    res.status(204).end();
    return;
  }

  const sessionId = randomUUID();
  await appSessions.insertOne({
    id: sessionId,
    userId: req.user.id,
    username: req.user.username,
    email: req.user.email,
    startedAt: lastSeenAt,
    lastSeenAt,
    endedAt: null,
    durationSeconds: null,
    status: "active",
    entryReason: "session_recovered",
    previousSessionId: req.sessionId || null,
  });
  const token = jwt.sign(
    { sessionId },
    jwtSecret,
    { subject: req.user.id, expiresIn: "7d" },
  );
  await logActivity(req.user, "app_enter", {
    appSessionId: sessionId,
    entryReason: "session_recovered",
  });
  res.json({ token, sessionId });
}));

app.get("/api/courses", asyncRoute(async (_req, res) => {
  res.json(await courses.find({}, { projection: { _id: 0 } }).toArray());
}));

app.get("/api/courses/:id", asyncRoute(async (req, res) => {
  const course = await courses.findOne({ id: req.params.id }, { projection: { _id: 0 } });
  if (!course) {
    res.status(404).json({ message: "Course not found." });
    return;
  }
  res.json(course);
}));

app.post("/api/courses", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  const course = { ...req.body, id: req.body.id || randomUUID() };
  delete course._id;
  await courses.insertOne(course);
  res.status(201).json(course);
}));

app.put("/api/courses/:id", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  const course = { ...req.body, id: req.params.id };
  delete course._id;
  const result = await courses.replaceOne({ id: req.params.id }, course);
  if (!result.matchedCount) {
    res.status(404).json({ message: "Course not found." });
    return;
  }
  res.json(course);
}));

app.delete("/api/courses/:id", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  const result = await courses.deleteOne({ id: req.params.id });
  if (!result.deletedCount) {
    res.status(404).json({ message: "Course not found." });
    return;
  }
  res.json({ id: req.params.id });
}));

app.get("/api/enrollments", authenticate, asyncRoute(async (req, res) => {
  await enrollments.updateMany(
    { userId: req.user.id },
    { $set: { username: req.user.username, email: req.user.email } },
  );
  const records = await enrollments.find(
    { userId: req.user.id },
    { projection: { _id: 0 }, sort: { enrolledAt: -1 } },
  ).toArray();
  res.json(records);
}));

app.delete("/api/enrollments/:courseId", authenticate, asyncRoute(async (req, res) => {
  const cancelledAt = new Date();
  const result = await enrollments.updateOne({
    userId: req.user.id,
    courseId: req.params.courseId,
    status: "enrolled",
  }, {
    $set: {
      status: "cancelled",
      cancelledAt,
      updatedAt: cancelledAt,
      email: req.user.email,
      username: req.user.username,
    },
  });
  if (!result.matchedCount) {
    res.status(404).json({ message: "Enrollment not found." });
    return;
  }
  const enrollment = await enrollments.findOne(
    { userId: req.user.id, courseId: req.params.courseId },
    { projection: { _id: 0 } },
  );
  await createEnrollmentEvent(req.user, enrollment, "cancelled", cancelledAt);
  await logActivity(req.user, "enrollment_cancelled", {
    courseId: req.params.courseId,
    courseTitle: enrollment.courseSnapshot?.c_title,
  });
  res.json(enrollment);
}));

app.post("/api/enrollments", authenticate, asyncRoute(async (req, res) => {
  const courseId = typeof req.body.courseId === "string" ? req.body.courseId : "";
  const course = await courses.findOne({ id: courseId }, { projection: { _id: 0 } });
  if (!course) {
    res.status(404).json({ message: "Course not found." });
    return;
  }

  const enrolledAt = new Date();
  const record = {
    userId: req.user.id,
    username: req.user.username,
    email: req.user.email,
    courseId: course.id,
    courseSnapshot: course,
    status: "enrolled",
    enrolledAt,
    updatedAt: enrolledAt,
    cancelledAt: null,
  };
  const existing = await enrollments.findOne(
    { userId: req.user.id, courseId: course.id },
    { projection: { _id: 0 } },
  );
  if (existing?.status === "enrolled") {
    res.json(existing);
    return;
  }

  let transitioned = false;
  let created = false;
  if (existing) {
    const result = await enrollments.updateOne(
      { userId: req.user.id, courseId: course.id, status: existing.status },
      { $set: record },
    );
    transitioned = result.modifiedCount === 1;
  } else {
    try {
      await enrollments.insertOne(record);
      transitioned = true;
      created = true;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  const saved = await enrollments.findOne(
    { userId: req.user.id, courseId: course.id },
    { projection: { _id: 0 } },
  );
  if (transitioned) {
    await createEnrollmentEvent(req.user, saved, "enrolled", enrolledAt);
    await logActivity(req.user, "enrollment_created", {
      courseId: course.id,
      courseTitle: course.c_title,
    });
  }
  res.status(created ? 201 : 200).json(saved);
}));

app.get("/api/activity", authenticate, asyncRoute(async (req, res) => {
  await closeStaleAppSessions();
  await closeStaleCourseSessions(req.user);
  const filter = { userId: req.user.id };
  if (typeof req.query.courseId === "string" && req.query.courseId) {
    filter.courseId = req.query.courseId;
  }
  const logs = await activityLogs.find(
    filter,
    { projection: { _id: 0 }, sort: { occurredAt: -1 }, limit: 50 },
  ).toArray();
  res.json(logs);
}));

app.get("/api/admin/access-sessions", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  await closeStaleAppSessions();
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const skip = Math.max(Number.parseInt(req.query.skip, 10) || 0, 0);
  const records = await appSessions.find(
    {},
    { projection: { _id: 0 }, sort: { startedAt: -1 }, skip, limit },
  ).toArray();
  res.json(records);
}));

app.get("/api/admin/enrollments", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const skip = Math.max(Number.parseInt(req.query.skip, 10) || 0, 0);
  const filter = {};
  if (req.query.status === "enrolled" || req.query.status === "cancelled") {
    filter.status = req.query.status;
  }
  const records = await enrollments.find(
    filter,
    { projection: { _id: 0 }, sort: { updatedAt: -1 }, skip, limit },
  ).toArray();
  res.json(records);
}));

app.get("/api/admin/enrollment-events", authenticate, requireAdmin, asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const skip = Math.max(Number.parseInt(req.query.skip, 10) || 0, 0);
  const records = await enrollmentEvents.find(
    {},
    { projection: { _id: 0 }, sort: { occurredAt: -1 }, skip, limit },
  ).toArray();
  res.json(records);
}));

app.post("/api/courses/:id/sessions", authenticate, asyncRoute(async (req, res) => {
  const course = await courses.findOne({ id: req.params.id });
  if (!course) {
    res.status(404).json({ message: "Course not found." });
    return;
  }

  const enrollment = await enrollments.findOne({
    userId: req.user.id,
    courseId: course.id,
    status: "enrolled",
  });
  if (!enrollment) {
    res.status(403).json({ message: "Enroll in this course before starting a session." });
    return;
  }

  await closeStaleCourseSessions(req.user);
  const startedAt = new Date();
  const session = {
    id: randomUUID(),
    userId: req.user.id,
    username: req.user.username,
    email: req.user.email,
    courseId: course.id,
    courseTitle: course.c_title,
    status: "active",
    startedAt,
    lastSeenAt: startedAt,
    endedAt: null,
    durationSeconds: null,
  };
  await courseSessions.insertOne(session);

  await logActivity(req.user, "course_enter", {
    courseId: course.id,
    courseTitle: course.c_title,
    courseSessionId: session.id,
  });
  res.status(201).json(session);
}));

app.patch("/api/course-sessions/:sessionId/heartbeat", authenticate, asyncRoute(async (req, res) => {
  const result = await courseSessions.updateOne(
    { id: req.params.sessionId, userId: req.user.id, endedAt: null },
    { $set: { lastSeenAt: new Date() } },
  );
  if (!result.matchedCount) {
    res.status(404).json({ message: "Active course session not found." });
    return;
  }
  res.status(204).end();
}));

app.post("/api/course-sessions/:sessionId/exit", authenticate, asyncRoute(async (req, res) => {
  const session = await closeCourseSession(req.params.sessionId, req.user, "navigation");
  if (!session) {
    res.status(404).json({ message: "Active course session not found." });
    return;
  }
  res.json(session);
}));

app.post("/api/course-sessions/:sessionId/exit-beacon", authenticateBeacon, asyncRoute(async (req, res) => {
  await closeCourseSession(req.params.sessionId, req.user, "pagehide");
  res.status(204).end();
}));

await backfillEnrollmentRecords();

app.use((error, _req, res, _next) => {
  if (error.code === 11000) {
    res.status(409).json({ message: "A record with the same unique value already exists." });
    return;
  }
  console.error("API request failed:", error.message);
  res.status(500).json({ message: "The server could not complete the request." });
});

const server = app.listen(port, () => {
  console.log(`Course API listening on port ${port} (database: ${databaseName}).`);
});

const shutdown = async () => {
  server.close();
  await client.close();
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
