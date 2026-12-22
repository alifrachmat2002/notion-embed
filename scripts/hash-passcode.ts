import { randomBytes } from "node:crypto";
import { hashPasscode } from "../lib/auth/session";

const passcode = process.argv[2];

if (!passcode) {
    console.error("Usage: npm run hash:passcode -- <your-passcode>");
    process.exit(1);
}

const hash = hashPasscode(passcode);
const sessionSecret = randomBytes(32).toString("hex");

console.log(`APP_PASSCODE_HASH=${hash}`);
console.log(`SESSION_SECRET=${sessionSecret}`);
