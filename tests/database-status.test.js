import test from "node:test";
import assert from "node:assert/strict";
import { mongoSettings, diagnose } from "../server/database-status.js";
test("deployment settings accept Render URI aliases and reject unfinished templates", () => {
  assert.throws(() => mongoSettings({}), e => diagnose(e) === "DB_URI_MISSING");
  assert.throws(() => mongoSettings({MONGODB_URI:"mongodb+srv://user:YOUR_ATLAS_PASSWORD@host/"}), e => diagnose(e) === "DB_URI_INVALID");
  const uri="mongodb://localhost:27017";
  assert.deepEqual(mongoSettings({MONGODB_URI:" ", MONGO_URI:uri}),{uri,name:"smartqueue"});
});
test("database diagnostics distinguish authentication, network and application errors", () => {
  assert.equal(diagnose({code:18}),"DB_AUTH_FAILED");
  assert.equal(diagnose({name:"MongoServerSelectionError",cause:{code:"ENOTFOUND"}}),"DB_DNS_FAILED");
  assert.equal(diagnose({code:13}),"DB_ACCESS_DENIED");
  assert.equal(diagnose({name:"MongoNetworkError"}),"DB_UNREACHABLE");
  assert.equal(diagnose(Error("unexpected")),"APP_ERROR");
});
