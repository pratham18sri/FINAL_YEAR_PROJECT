// These are presentation fixtures. Once inserted they follow the normal visit lifecycle.
const templates = [
  { room: "DEMO-101", name: "Dr. Mira Shah", specialty: "General Medicine", minutes: 10 },
  { room: "DEMO-202", name: "Dr. Aman Rao", specialty: "Dermatology", minutes: 12 },
];
const names = ["Kiran Patel", "Isha Mehta", "Rohan Shah", "Anaya Rao", "Dev Joshi"];
const sampleRoomsKey = "sample-rooms-v1";

async function populateRoom(db, session, room) {
  const now = Date.now();
  const statuses = ["completed", "serving", "waiting", "waiting", "held"];
  const visits = statuses.map((status, index) => {
    const number = index + 1;
    const visit = {
      _id: `sample:${room._id}:${number}`, doctor: room._id, code: room.room,
      number, patientName: `${names[index]} (sample)`, status, source: "walk-in",
      sample: true, rank: now - (6 - index) * 60000,
      created: new Date(now - (30 - index * 4) * 60000),
    };
    if (status === "completed") {
      visit.started = new Date(now - (room.minutes + 3) * 60000);
      visit.created = new Date(visit.started.getTime() - 5 * 60000);
      visit.ended = new Date(now - 3 * 60000);
    } else if (status === "serving") visit.started = new Date(now - 2 * 60000);
    return visit;
  });
  await db.collection("visits").insertMany(visits, { session });
  await db.collection("rooms").updateOne({ _id: room._id }, {
    $set: { last: visits.length, completed: 1, recentMinutes: [room.minutes], updated: new Date(now) },
    $inc: { version: 1 },
  }, { session });
  await db.collection("events").insertOne({
    code: room.room, token: 2, message: "Sample consultation started", time: new Date(now - 2 * 60000),
  }, { session });
}

export async function initializeSamples(db, session, user) {
  if (process.env.SEED_SAMPLE_DATA === "false") return;
  const settings = db.collection("clinicSettings");
  const marker = await settings.findOne({ _id: sampleRoomsKey }, { session });
  if (!marker?.ready) {
    // An existing marker serializes first-time initialization across application instances.
    await settings.updateOne({ _id: sampleRoomsKey }, { $set: { ready: true } }, { session });
    for (const template of templates) {
      if (await db.collection("rooms").findOne({ room: template.room }, { session })) continue;
      const room = { ...template, _id: "sample:" + template.room, sample: true, paused: false, version: 0, last: 0 };
      await db.collection("rooms").insertOne(room, { session });
      await populateRoom(db, session, room);
    }
  }
  if (user.role === "doctor") {
    const own = await db.collection("rooms").findOne({ _id: user._id, last: 0, version: 0 }, { session });
    if (own) await populateRoom(db, session, own);
  }
}

export async function prepareSampleMarker(db) {
  if (process.env.SEED_SAMPLE_DATA === "false") return;
  try {
    await db.collection("clinicSettings").updateOne(
      { _id: sampleRoomsKey }, { $setOnInsert: { ready: false } }, { upsert: true },
    );
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
}
