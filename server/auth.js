import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { atomic } from "./db.js";
const derive = promisify(scrypt),
  lifetime = 7 * 86400;
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new Problem(status, message);
};
export function field(data, key, min, max) {
  const value = data[key];
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    fail(400, "Check the " + key + " field.");
  return value.trim();
}
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function publicUser(u) {
  return { id: u._id, name: u.name, role: u.role };
}
function cookie(token, age) {
  return (
    "sq_session=" +
    token +
    "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
    age +
    (process.env.VERCEL || process.env.NODE_ENV === "production"
      ? "; Secure"
      : "")
  );
}
function token(req) {
  return /(?:^|;\s*)sq_session=([a-f0-9]{64})(?:;|$)/.exec(
    req.headers.cookie || "",
  )?.[1];
}
export async function userFor(req, db) {
  const key = token(req);
  if (!key) return null;
  const session = await db
    .collection("sessions")
    .findOne({ _id: digest(key), expires: { $gt: new Date() } });
  return (
    session &&
    db
      .collection("users")
      .findOne({ _id: session.user }, { projection: { hash: 0, salt: 0 } })
  );
}
async function throttle(db, key, max) {
  const window = 15 * 60 * 1000,
    now = Date.now();
  const bucket = digest(key + ":" + Math.floor(now / window));
  const attempt = await db
    .collection("attempts")
    .findOneAndUpdate(
      { _id: bucket },
      {
        $inc: { count: 1 },
        $setOnInsert: { expires: new Date(now + 2 * window) },
      },
      { upsert: true, returnDocument: "after" },
    );
  if (attempt.count > max)
    fail(429, "Too many attempts. Try again in 15 minutes.");
}
export async function authenticate(req, res, db, client, data) {
  const email = field(data, "email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, "Enter a valid email address.");
  const signup = data.op === "signup";
  const password = data.password;
  if (
    typeof password !== "string" ||
    password.length < (signup ? 10 : 1) ||
    password.length > 128
  )
    fail(400, "Use a password of 10 to 128 characters.");
  const ip = process.env.VERCEL
    ? req.headers["x-vercel-forwarded-for"] || req.socket?.remoteAddress
    : req.socket?.remoteAddress;
  await throttle(db, "ip:" + ip, 70);
  await throttle(db, "email:" + email, 18);
  let user;
  if (signup) {
    const role = data.role;
    if (!["patient", "doctor", "reception"].includes(role))
      fail(400, "Choose an account role.");
    const name = field(data, "name", 2, 80);
    if (role !== "patient") {
      const expected = process.env[role.toUpperCase() + "_SIGNUP_CODE"];
      if (!expected)
        fail(
          403,
          "Staff registration needs a clinic invitation. Contact the clinic administrator.",
        );
      if (
        typeof data.invite !== "string" ||
        !timingSafeEqual(
          Buffer.from(digest(data.invite)),
          Buffer.from(digest(expected)),
        )
      )
        fail(403, "Incorrect staff invitation code.");
    }
    const salt = randomBytes(16).toString("hex");
    user = {
      _id: randomUUID(),
      name,
      email,
      role,
      salt,
      hash: (await derive(password, salt, 64)).toString("hex"),
      created: new Date(),
    };
    let room;
    if (role === "doctor") {
      const roomNumber = field(data, "room", 1, 12).toUpperCase();
      if (!/^[A-Z0-9-]+$/.test(roomNumber))
        fail(400, "Use letters, numbers or hyphens for the room.");
      const minutes = Number(data.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)
        fail(400, "Enter a consultation time from 1 to 180 minutes.");
      room = {
        _id: user._id,
        room: roomNumber,
        name,
        specialty: field(data, "specialty", 2, 80),
        minutes,
        last: 0,
        paused: false,
        version: 0,
      };
    }
    try {
      await atomic(client, async (session) => {
        await db.collection("users").insertOne(user, { session });
        if (room) await db.collection("rooms").insertOne(room, { session });
      });
    } catch (e) {
      if (e.code === 11000)
        fail(409, "That email or consultation room is already registered.");
      throw e;
    }
  } else {
    user = await db.collection("users").findOne({ email });
    const key = await derive(password, user?.salt || "smartqueue-login", 64);
    if (!user || !timingSafeEqual(key, Buffer.from(user.hash, "hex")))
      fail(401, "Email or password is incorrect.");
  }
  const raw = randomBytes(32).toString("hex");
  await db
    .collection("sessions")
    .insertOne({
      _id: digest(raw),
      user: user._id,
      expires: new Date(Date.now() + lifetime * 1000),
    });
  res.setHeader("Set-Cookie", cookie(raw, lifetime));
  return { user: publicUser(user) };
}
export async function logout(req, res, db) {
  const raw = token(req);
  if (raw) await db.collection("sessions").deleteOne({ _id: digest(raw) });
  res.setHeader("Set-Cookie", cookie("", 0));
  return { ok: true };
}
