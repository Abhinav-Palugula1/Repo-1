const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const { google } = require("googleapis");
const Chapter = require("./models/Chapter");
const Test = require("./models/Test");
const Planner = require("./models/Planner");
const Setting = require("./models/Setting");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/jee-universe";

app.use(express.json());
app.use(express.static(path.join(__dirname)));

mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch((error) => {
    console.error("MongoDB connection error", error);
    process.exit(1);
  });

const plannerSlots = [
  "Morning (6am - 9am)",
  "Late Morning (9am - 12pm)",
  "Afternoon (12pm - 3pm)",
  "Evening (3pm - 6pm)",
  "Night (7pm - 10pm)",
];
const plannerDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function getOAuthClient() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    return null;
  }
  return new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI
  );
}

async function getStoredTokens() {
  const setting = await Setting.findOne({ key: "googleTokens" }).lean();
  return setting ? setting.value : null;
}

async function saveTokens(tokens) {
  await Setting.findOneAndUpdate(
    { key: "googleTokens" },
    { value: tokens },
    { upsert: true, new: true }
  );
}

async function getPlannerDoc() {
  let planner = await Planner.findOne();
  if (!planner) {
    planner = await Planner.create({ slots: {} });
  }
  return planner;
}

function resolveSlotFromHour(hour) {
  if (hour >= 6 && hour < 9) return plannerSlots[0];
  if (hour >= 9 && hour < 12) return plannerSlots[1];
  if (hour >= 12 && hour < 15) return plannerSlots[2];
  if (hour >= 15 && hour < 18) return plannerSlots[3];
  if (hour >= 19 && hour <= 22) return plannerSlots[4];
  return null;
}

function formatDay(date) {
  const dayIndex = date.getDay();
  const map = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return map[dayIndex];
}

async function syncPlannerFromGoogle() {
  const oauthClient = getOAuthClient();
  if (!oauthClient) {
    throw new Error("Google OAuth environment variables not configured.");
  }
  const tokens = await getStoredTokens();
  if (!tokens) {
    throw new Error("Google Calendar not connected.");
  }

  oauthClient.setCredentials(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauthClient });
  const calendarId = process.env.GOOGLE_CALENDAR_ID || "primary";

  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  const response = await calendar.events.list({
    calendarId,
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: true,
    orderBy: "startTime",
  });

  const chapters = await Chapter.find().lean();
  const planner = await getPlannerDoc();
  const slotMap = {};

  response.data.items.forEach((event) => {
    const startTime = event.start?.dateTime || event.start?.date;
    if (!startTime) return;
    const date = new Date(startTime);
    const day = formatDay(date);
    const slotLabel = resolveSlotFromHour(date.getHours());
    if (!plannerDays.includes(day) || !slotLabel) return;

    const slotId = `${day}-${slotLabel}`;
    const summary = event.summary || "Google Calendar event";
    const match = chapters.find(
      (chapter) => chapter.chapter.toLowerCase() === summary.toLowerCase()
    );
    const timeLabel = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    slotMap[slotId] = {
      chapterId: match ? match._id : undefined,
      notes: `${summary} · ${timeLabel}`,
    };
  });

  planner.slots = slotMap;
  await planner.save();
  return planner;
}

app.get("/api/bootstrap", async (req, res) => {
  try {
    const [chapters, tests, planner] = await Promise.all([
      Chapter.find().lean(),
      Test.find().lean(),
      getPlannerDoc(),
    ]);
    res.json({ chapters, tests, planner: planner.slots || {} });
  } catch (error) {
    res.status(500).json({ message: "Failed to load data." });
  }
});

app.get("/api/chapters", async (req, res) => {
  const chapters = await Chapter.find().lean();
  res.json(chapters);
});

app.post("/api/chapters", async (req, res) => {
  const chapter = await Chapter.create(req.body);
  res.status(201).json(chapter);
});

app.put("/api/chapters/:id", async (req, res) => {
  const chapter = await Chapter.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(chapter);
});

app.delete("/api/chapters/:id", async (req, res) => {
  await Chapter.findByIdAndDelete(req.params.id);
  res.status(204).end();
});

app.get("/api/tests", async (req, res) => {
  const tests = await Test.find().lean();
  res.json(tests);
});

app.post("/api/tests", async (req, res) => {
  const test = await Test.create(req.body);
  res.status(201).json(test);
});

app.put("/api/tests/:id", async (req, res) => {
  const test = await Test.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(test);
});

app.delete("/api/tests/:id", async (req, res) => {
  await Test.findByIdAndDelete(req.params.id);
  res.status(204).end();
});

app.get("/api/planner", async (req, res) => {
  const planner = await getPlannerDoc();
  res.json(planner.slots || {});
});

app.put("/api/planner", async (req, res) => {
  const planner = await getPlannerDoc();
  planner.slots = req.body;
  await planner.save();
  res.json(planner.slots || {});
});

app.get("/api/google/auth-url", async (req, res) => {
  const oauthClient = getOAuthClient();
  if (!oauthClient) {
    return res.status(400).json({ message: "Google OAuth environment variables missing." });
  }
  const url = oauthClient.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/calendar.readonly"],
    prompt: "consent",
  });
  res.json({ url });
});

app.get("/api/google/callback", async (req, res) => {
  const oauthClient = getOAuthClient();
  if (!oauthClient) {
    return res.status(400).send("Google OAuth environment variables missing.");
  }
  const { code } = req.query;
  if (!code) {
    return res.status(400).send("Missing code.");
  }
  try {
    const { tokens } = await oauthClient.getToken(code);
    await saveTokens(tokens);
    res.redirect("/");
  } catch (error) {
    res.status(500).send("Failed to connect Google Calendar.");
  }
});

app.get("/api/google/status", async (req, res) => {
  const tokens = await getStoredTokens();
  res.json({ connected: Boolean(tokens) });
});

app.post("/api/google/sync", async (req, res) => {
  try {
    const planner = await syncPlannerFromGoogle();
    res.json(planner.slots || {});
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
