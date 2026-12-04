import { MongoClient } from "mongodb";
import { prepareSampleMarker } from "./samples.js";
let pending;
export async function database() {
  if (!pending)
    pending = connect().catch((error) => {
      pending = undefined;
      throw error;
    });
  return pending;
}
async function connect() {
  if (!process.env.MONGODB_URI) throw Error("Database not configured");
  const client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 8,
  });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || "smartqueue");
    await Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("rooms").createIndex({ room: 1 }, { unique: true }),
      db
        .collection("sessions")
        .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("attempts")
        .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("visits")
        .createIndex({ doctor: 1, number: 1 }, { unique: true }),
      db
        .collection("visits")
        .createIndex({ activePatient: 1 }, { unique: true, sparse: true }),
      db.collection("visits").createIndex({ patient: 1, created: -1 }),
      db.collection("visits").createIndex({ doctor: 1, status: 1 }),
      db.collection("events").createIndex({ time: -1 }),
    ]);
    await prepareSampleMarker(db);
    return { db, client };
  } catch (error) {
    await client.close();
    throw error;
  }
}
export async function atomic(client, fn) {
  const session = client.startSession();
  try {
    return await session.withTransaction(() => fn(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } finally {
    await session.endSession();
  }
}
