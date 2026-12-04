import { database } from "../server/db.js";
import {
  authenticate,
  userFor,
  logout,
  Problem,
  fail,
} from "../server/auth.js";
import { act, snapshot, claimVisit } from "../server/clinic.js";
import { diagnose, guidance } from "../server/database-status.js";
export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  try {
    if (!["GET", "POST"].includes(req.method)) fail(405, "Unsupported method.");
    let data = {};
    if (req.method === "POST") {
      if (!req.headers["content-type"]?.startsWith("application/json"))
        fail(415, "JSON is required.");
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host)
        fail(403, "Invalid request origin.");
      if (req.body !== undefined)
        data = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      else {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 8192) fail(413, "Request too large.");
        }
        data = JSON.parse(raw);
      }
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        JSON.stringify(data).length > 8192
      )
        fail(400, "Invalid request.");
    }
    // Show sign-in even when the database is temporarily unreachable.
    if (req.method === "GET" && !req.headers.cookie?.includes("sq_session="))
      fail(401, "Please sign in.");
    const { db, client } = await database();
    let result;
    if (req.method === "POST" && ["signup", "login"].includes(data.op))
      result = await authenticate(req, res, db, client, data);
    else if (req.method === "POST" && data.op === "logout")
      result = await logout(req, res, db);
    else {
      const user = await userFor(req, db);
      if (!user) fail(401, "Please sign in.");
      if (req.method === "GET") result = await snapshot(db, client, user);
      else if (data.op === "claim")
        result = await claimVisit(db, client, user, data);
      else if (data.op === "action") result = await act(db, client, user, data);
      else fail(400, "Unknown operation.");
    }
    res.end(JSON.stringify(result));
  } catch (e) {
    if (e instanceof Problem || e instanceof SyntaxError) {
      res.statusCode = e instanceof Problem ? e.status : 400;
      res.end(JSON.stringify({ error: e instanceof Problem ? e.message : "Invalid JSON." }));
      return;
    }
    const code = diagnose(e);
    console.error("[SmartQueue]", code, guidance[code]);
    res.statusCode = code === "APP_ERROR" ? 500 : 503;
    res.end(JSON.stringify({ error: "Clinic service unavailable. Contact the clinic with reference " + code + ".", code }));
  }
}
