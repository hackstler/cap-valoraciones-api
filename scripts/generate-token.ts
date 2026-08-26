import { createHash, randomBytes } from "node:crypto";

const token = `cap_${randomBytes(32).toString("base64url")}`;
const hash = createHash("sha256").update(token).digest("hex");

console.log("Token para configurar en una extension (se muestra una sola vez):");
console.log(token);
console.log("\nHash para CAP_API_TOKEN_HASHES en el backend:");
console.log(hash);
