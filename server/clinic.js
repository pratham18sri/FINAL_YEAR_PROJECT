import { randomUUID, randomBytes } from "node:crypto";
import { atomic } from "./db.js";
import { publicUser, field, fail, digest } from "./auth.js";
import { initializeSamples } from "./samples.js";
const active = ["waiting", "held", "serving"];
const messages = {
  join: "Patient checked in",
  walkin: "Walk-in registered",
  hold: "Token placed on hold",
  recall: "Token recalled",
  release: "Visit cancelled",
  advance: "Consultation updated",
  pause: "Intake paused",
  resume: "Intake reopened",
  profile: "Room details updated",
};
export async function act(db, client, user, data) {
  const type = data.type,
    code = field(data, "code", 1, 12);
  if (!Object.hasOwn(messages, type)) fail(400, "Choose a queue action.");
  if (type === "join" || type === "release") {
    if (user.role !== "patient") fail(403, "Patient access required.");
  } else if (
    user.role === "patient" ||
    (type === "walkin" && user.role !== "reception")
  )
    fail(403, "Staff access required.");
  const visits = db.collection("visits"),
    rooms = db.collection("rooms");
  try {
    return await atomic(client, async (session) => {
      const opt = { session };
      const room = await rooms.findOne({ room: code }, opt);
      if (!room) fail(404, "Room not found.");
      if (user.role === "doctor" && room._id !== user._id)
        fail(403, "Choose your own consultation room.");
      if (!Number.isInteger(data.version) || room.version !== data.version)
        fail(
          409,
          "This room has changed. Review the updated queue and try again.",
        );
      const now = new Date();
      let claimCode;
      const inc = { version: 1 },
        set = { updated: now };
      let visit,
        number = null,
        message = messages[type];
      if (type === "join" || type === "walkin") {
        if (room.paused) fail(409, "Intake is paused for this room.");
        const patientName =
          type === "join" ? user.name : field(data, "patientName", 2, 80);
        inc.last = 1;
        number = room.last + 1;
        visit = {
          _id: randomUUID(),
          doctor: room._id,
          code,
          number,
          patientName,
          created: now,
          rank: now.getTime(),
          source: type === "join" ? "online" : "walk-in",
          status: "waiting",
        };
        if (type === "walkin") {
          claimCode = randomBytes(10).toString("hex").toUpperCase();
          visit.claimHash = digest(claimCode);
        }
        if (type === "join") {
          visit.patient = user._id;
          visit.activePatient = user._id;
        }
        await visits.insertOne(visit, opt);
      } else if (type === "profile") {
        if (user.role !== "doctor" || room._id !== user._id)
          fail(403, "Only the assigned doctor can edit this room.");
        set.specialty = field(data, "specialty", 2, 80);
        set.minutes = Number(data.minutes);
        if (
          !Number.isInteger(set.minutes) ||
          set.minutes < 1 ||
          set.minutes > 180
        )
          fail(400, "Enter a consultation time from 1 to 180 minutes.");
      } else if (type === "pause" || type === "resume") {
        set.paused = type === "pause";
      } else if (type === "advance") {
        const current = await visits.findOne(
          { doctor: room._id, status: "serving" },
          opt,
        );
        if ((current?.number ?? null) !== data.number)
          fail(409, "The active consultation has changed.");
        if (current) {
          await visits.updateOne(
            { _id: current._id },
            {
              $set: { status: "completed", ended: now },
              $unset: { activePatient: "" },
            },
            opt,
          );
          inc.completed = 1;
          const elapsed = (now - current.started) / 60000;
          if (elapsed >= 1)
            set.recentMinutes = [
              Math.min(room.minutes * 2, elapsed),
              ...(room.recentMinutes || []),
            ].slice(0, 5);
        }
        const next = await visits.findOne(
          { doctor: room._id, status: "waiting" },
          { session, sort: { rank: 1, number: 1 } },
        );
        if (next) {
          number = next.number;
          message = "Called to room";
          await visits.updateOne(
            { _id: next._id },
            { $set: { status: "serving", started: now } },
            opt,
          );
        } else if (!current) fail(409, "There are no waiting patients.");
        else {
          number = current.number;
          message = "Consultation finished";
        }
      } else {
        if (!Number.isSafeInteger(data.number))
          fail(400, "Choose a valid token.");
        const filter = { doctor: room._id, number: data.number };
        if (type === "release") filter.patient = user._id;
        visit = await visits.findOne(filter, opt);
        if (!visit) fail(404, "Visit not found.");
        number = visit.number;
        if (type === "recall") {
          if (visit.status !== "held")
            fail(409, "Only a held token can be recalled.");
          const first = await visits.findOne(
            { doctor: room._id, status: "waiting" },
            { session, sort: { rank: 1, number: 1 } },
          );
          await visits.updateOne(
            filter,
            {
              $set: {
                status: "waiting",
                rank: (first?.rank ?? Date.now()) - 1,
              },
            },
            opt,
          );
        } else if (type === "hold") {
          if (visit.status !== "waiting")
            fail(409, "Only a waiting token can be held.");
          await visits.updateOne(filter, { $set: { status: "held" } }, opt);
        } else {
          if (!["waiting", "held"].includes(visit.status))
            fail(409, "This visit cannot be cancelled.");
          await visits.updateOne(
            filter,
            {
              $set: { status: "cancelled", ended: now },
              $unset: { activePatient: "" },
            },
            opt,
          );
        }
      }
      await rooms.updateOne({ _id: room._id }, { $inc: inc, $set: set }, opt);
      await db
        .collection("events")
        .insertOne(
          { code, token: number, message, time: now, actor: user._id },
          opt,
        );
      return { message, number, code, claimCode };
    });
  } catch (e) {
    if (e.code === 11000) fail(409, "You already have an active token.");
    throw e;
  }
}
export async function snapshot(db, client, user) {
  return atomic(client, async (session) => {
    await initializeSamples(db, session, user);
    const docs = await db
      .collection("rooms")
      .find({}, { session })
      .sort({ room: 1 })
      .toArray();
    const visits = await db
      .collection("visits")
      .find({ status: { $in: active } }, { session })
      .sort({ rank: 1, number: 1 })
      .toArray();
    const rooms = Object.create(null),
      doctors = [];
    let ticket = null;
    for (const d of docs) {
      const recent = d.recentMinutes || [];
      doctors.push({
        code: d.room,
        room: d.room,
        name: d.name,
        specialty: d.specialty,
        minutes: Math.round(
          (recent.reduce((a, b) => a + b, 0) +
            (5 - recent.length) * d.minutes) /
            5,
        ),
        defaultMinutes: d.minutes,
        sample: d.sample === true,
        mine: d._id === user._id,
      });
      rooms[d.room] = {
        paused: d.paused,
        version: d.version,
        completed: d.completed || 0,
        waiting: [],
        held: [],
        serving: null,
        people: {},
        started: null,
      };
    }
    for (const v of visits) {
      const r = rooms[v.code];
      if (v.status === "serving") {
        r.serving = v.number;
        r.started = v.started;
      } else r[v.status === "waiting" ? "waiting" : "held"].push(v.number);
      if (
        user.role === "reception" ||
        (user.role === "doctor" && v.doctor === user._id)
      )
        r.people[v.number] = { name: v.patientName, source: v.source };
      if (v.patient === user._id) ticket = { code: v.code, number: v.number };
    }
    const history =
      user.role === "patient"
        ? await db
            .collection("visits")
            .find(
              {
                patient: user._id,
                status: { $in: ["completed", "cancelled"] },
              },
              {
                session,
                projection: {
                  _id: 0,
                  code: 1,
                  number: 1,
                  status: 1,
                  ended: 1,
                  created: 1,
                },
              },
            )
            .sort({ ended: -1 })
            .limit(25)
            .toArray()
        : [];
    const events =
      user.role === "patient"
        ? []
        : await db
            .collection("events")
            .find(
              user.role === "doctor"
                ? { code: docs.find((d) => d._id === user._id)?.room || null }
                : {},
              { session, projection: { _id: 0, actor: 0 } },
            )
            .sort({ time: -1 })
            .limit(15)
            .toArray();
    return { user: publicUser(user), doctors, rooms, ticket, history, events };
  });
}

export async function claimVisit(db, client, user, data) {
  if (user.role !== "patient")
    fail(403, "Only patient accounts can link a visit.");
  const code = field(data, "claimCode", 20, 20).toUpperCase();
  if (!/^[A-F0-9]{20}$/.test(code)) fail(400, "Check the claim code.");
  try {
    return await atomic(client, async (session) => {
      const visit = await db
        .collection("visits")
        .findOneAndUpdate(
          {
            claimHash: digest(code),
            status: { $in: active },
            patient: { $exists: false },
          },
          {
            $set: { patient: user._id, activePatient: user._id },
            $unset: { claimHash: "" },
          },
          { session, returnDocument: "after" },
        );
      if (!visit)
        fail(404, "This walk-in code is unavailable. Check with reception.");
      return { code: visit.code, number: visit.number };
    });
  } catch (e) {
    if (e.code === 11000)
      fail(409, "Close your current visit before linking a walk-in.");
    throw e;
  }
}
