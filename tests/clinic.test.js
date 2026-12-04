import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import handler from "../api/clinic.js";
import { database } from "../server/db.js";
import { field, publicUser } from "../server/auth.js";

test("manual fields and public account projection", () => {
  assert.equal(field({ name: " Ada " }, "name", 2, 20), "Ada");
  assert.throws(() => field({ name: [] }, "name", 2, 20));
  assert.deepEqual(
    publicUser({ _id: "1", role: "doctor", name: "A", hash: "test" }),
    { id: "1", role: "doctor", name: "A" },
  );
});
test("unauthenticated requests and unsupported submissions fail before DB access", async (t) => {
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const url = "http://127.0.0.1:" + server.address().port;
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, { method: "POST", body: "x" })).status, 415);
  assert.equal(
    (
      await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://elsewhere.invalid",
        },
        body: "{}",
      })
    ).status,
    403,
  );
});
test(
  "three independent accounts share real queue state and enforce role boundaries",
  { skip: !process.env.TEST_MONGODB_URI },
  async (t) => {
    // Always use a unique test database; never touch the configured application DB.
    process.env.SEED_SAMPLE_DATA = "false";
    process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
    process.env.MONGODB_DB = "sq_test_" + randomUUID().replaceAll("-", "");
    process.env.DOCTOR_SIGNUP_CODE = randomUUID();
    process.env.RECEPTION_SIGNUP_CODE = randomUUID();
    const { db, client } = await database();
    const server = createServer(handler);
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    t.after(async () => {
      await new Promise((r) => server.close(r));
      await db.dropDatabase();
      await client.close();
    });
    const url = "http://127.0.0.1:" + server.address().port;
    async function request(cookie, body, status = 200) {
      const res = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: { cookie: cookie || "", "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const payload = await res.json();
      assert.equal(res.status, status, JSON.stringify(payload));
      return {
        ...payload,
        cookie: res.headers.get("set-cookie")?.split(";")[0],
      };
    }
    const password = randomUUID(),
      patientBody = {
        op: "signup",
        role: "patient",
        email: "patient@example.invalid",
        name: "Integration Patient",
        password,
      };
    const patient = (await request(null, patientBody)).cookie;
    assert.deepEqual((await request(patient)).doctors, []);
    await request(null, patientBody, 409);
    const doctorBody = {
      ...patientBody,
      role: "doctor",
      email: "doctor@example.invalid",
      room: "R1",
      specialty: "Medicine",
      minutes: 10,
    };
    await request(null, doctorBody, 403);
    const doc = (
      await request(null, {
        ...doctorBody,
        invite: process.env.DOCTOR_SIGNUP_CODE,
      })
    ).cookie;
    const rec = (
      await request(null, {
        ...patientBody,
        role: "reception",
        email: "reception@example.invalid",
        invite: process.env.RECEPTION_SIGNUP_CODE,
      })
    ).cookie;
    const other = (
      await request(null, {
        ...doctorBody,
        invite: process.env.DOCTOR_SIGNUP_CODE,
        room: "R2",
        email: "other@example.invalid",
      })
    ).cookie;
    async function act(cookie, type, extra = {}, status = 200) {
      const room = (await request(cookie)).rooms.R1;
      return request(
        cookie,
        {
          op: "action",
          code: "R1",
          type,
          version: room.version,
          number: null,
          ...extra,
        },
        status,
      );
    }
    await act(patient, "pause", {}, 403);
    await act(other, "advance", {}, 403);
    await act(doc, "profile", { minutes: 9, specialty: "Primary care" });
    const w = await act(rec, "walkin", { patientName: "Private walk-in name" });
    const patientSnapshot = await request(patient);
    assert.equal(
      JSON.stringify(patientSnapshot).includes("Private walk-in name"),
      false,
    );
    assert.equal(
      (await request(rec)).rooms.R1.people[1].name,
      "Private walk-in name",
    );
    await request(patient, { op: "claim", claimCode: w.claimCode });
    await request(patient, { op: "claim", claimCode: w.claimCode }, 404);
    await act(patient, "join", {}, 409);
    await act(rec, "hold", { number: 1 });
    assert.deepEqual((await request(doc)).rooms.R1.held, [1]);
    await act(doc, "recall", { number: 1 });
    await act(doc, "advance");
    assert.equal((await request(patient)).rooms.R1.serving, 1);
    await act(doc, "advance", { number: 1 });
    assert.equal((await request(patient)).history[0].status, "completed");
    await act(doc, "pause");
    await act(patient, "join", {}, 409);
    await act(doc, "resume");
    await act(patient, "join");
    await act(patient, "release", { number: 2 });
    assert.equal((await request(patient)).history[0].status, "cancelled");
    const version = (await request(rec)).rooms.R1.version;
    const body = {
      op: "action",
      type: "walkin",
      code: "R1",
      version,
      patientName: "Concurrent test",
    };
    const writes = await Promise.all(
      [1, 2].map(() =>
        fetch(url, {
          method: "POST",
          headers: { cookie: rec, "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      ),
    );
    assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
    await request(patient, { op: "logout" });
    await request(patient, null, 401);
    await request(
      null,
      { op: "login", email: patientBody.email, password: "wrong password" },
      401,
    );
    const logged = await request(null, {
      op: "login",
      email: patientBody.email,
      password,
    });
    assert.equal((await request(logged.cookie)).history.length, 2);
  },
);
