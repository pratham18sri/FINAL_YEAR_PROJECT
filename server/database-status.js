// Emit only fixed diagnostic codes. Driver messages can contain connection details.
export class DatabaseConfigError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function mongoSettings(env) {
  const uri = [env.MONGODB_URI, env.MONGO_URI, env.MONGODB_URL]
    .find(value => value?.trim())?.trim();
  if (!uri) throw new DatabaseConfigError("DB_URI_MISSING");
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri) || /[<>]|YOUR_ATLAS_PASSWORD/.test(uri))
    throw new DatabaseConfigError("DB_URI_INVALID");
  return { uri, name: env.MONGODB_DB?.trim() || "smartqueue" };
}

export function diagnose(error) {
  if (error instanceof DatabaseConfigError) return error.code;
  const errors = [error, error?.cause, ...Array.from(error?.reason?.servers?.values?.() || [], server => server.error)].filter(Boolean);
  for (const e of errors) {
    if ([18, 8000].includes(e.code) && (e.code === 18 || /auth/i.test(e.message))) return "DB_AUTH_FAILED";
    if (e.code === 13) return "DB_ACCESS_DENIED";
    if (e.code === 20 && /transaction/i.test(e.message)) return "DB_TRANSACTIONS_UNAVAILABLE";
    if (e.name === "MongoParseError" || e.code === "ERR_INVALID_URL") return "DB_URI_INVALID";
    if (e.syscall?.startsWith("query") || ["ENOTFOUND","ENODATA","EAI_AGAIN"].includes(e.code)) return "DB_DNS_FAILED";
  }
  if (errors.some(e => /Mongo(ServerSelection|Network)/.test(e.name) || ["ECONNREFUSED","ETIMEDOUT","ECONNRESET"].includes(e.code))) return "DB_UNREACHABLE";
  if (error?.name?.startsWith("Mongo")) return "DB_OPERATION_FAILED";
  return "APP_ERROR";
}
export const guidance = {
  DB_URI_MISSING: "Set MONGODB_URI on the running web service.",
  DB_URI_INVALID: "Use the Atlas driver URI with actual credentials and encoded password characters.",
  DB_AUTH_FAILED: "Check the Atlas database username, password and authentication database.",
  DB_ACCESS_DENIED: "Grant the application database user readWrite on the configured MONGODB_DB.",
  DB_DNS_FAILED: "Check the Atlas cluster hostname and DNS resolution from the service.",
  DB_UNREACHABLE: "Check cluster availability and the service outbound IP ranges in Atlas Network Access.",
  DB_TRANSACTIONS_UNAVAILABLE: "Use MongoDB Atlas or a replica set that supports transactions.",
  DB_OPERATION_FAILED: "Check the database configuration and existing collection indexes.",
  APP_ERROR: "Investigate the server request handler.",
};
