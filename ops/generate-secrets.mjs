import { generateKeyPairSync, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envProdPath = path.join(root, ".env.prod");

console.log("Generating cryptographically secure secrets for AiWriter Production...");

// 1. RSA 2048 keypair
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "der" },
  privateKeyEncoding: { type: "pkcs8", format: "der" },
});

const jwtPrivateKeyB64 = privateKey.toString("base64");
const jwtPublicKeyB64 = publicKey.toString("base64");

// 2. Encryption key (32 bytes = 256 bits, hex string = 64 chars)
const encryptionKey = randomBytes(32).toString("hex");

// 3. DB & Redis passwords
const dbPassword = randomBytes(16).toString("hex");
const redisPassword = randomBytes(16).toString("hex");
const webhookSecret = randomBytes(24).toString("hex");

const envContent = `# AiWriter Production Environment Configuration
# Generated on: ${new Date().toISOString()}
# IMPORTANT: Keep this file secure and NEVER commit it to public git repositories!

AIWRITER_DB_NAME=aiwriter
AIWRITER_DB_USERNAME=aiwriter
AIWRITER_DB_PASSWORD=${dbPassword}

AIWRITER_REDIS_PASSWORD=${redisPassword}

# RSA JWT Key Pair (Base64 PKCS#8 / X.509)
AIWRITER_JWT_PRIVATE_KEY_B64=${jwtPrivateKeyB64}
AIWRITER_JWT_PUBLIC_KEY_B64=${jwtPublicKeyB64}

# AES-256 Storage Encryption Key (At least 32 characters)
AIWRITER_ENCRYPTION_KEY=${encryptionKey}

# Billing Webhook Secret (HMAC-SHA256)
AIWRITER_BILLING_WEBHOOK_SECRET=${webhookSecret}

# Admin Bootstrap
AIWRITER_BOOTSTRAP_ADMIN_EMAIL=admin@aiwriter.com

# Email Settings (Optional / Configure with real SMTP if email verification is enabled)
AIWRITER_REQUIRE_EMAIL_VERIFICATION=false
AIWRITER_MAIL_HOST=smtp.example.com
AIWRITER_MAIL_PORT=587
AIWRITER_MAIL_USERNAME=
AIWRITER_MAIL_PASSWORD=
AIWRITER_MAIL_FROM=noreply@aiwriter.com

# Rate Limit
AIWRITER_REQUESTS_PER_MINUTE=300
`;

fs.writeFileSync(envProdPath, envContent, "utf-8");
console.log(`\n Successfully generated production secrets to: ${envProdPath}`);
console.log(`  - JWT Private Key: ${jwtPrivateKeyB64.substring(0, 20)}... (Length: ${jwtPrivateKeyB64.length})`);
console.log(`  - JWT Public Key:  ${jwtPublicKeyB64.substring(0, 20)}... (Length: ${jwtPublicKeyB64.length})`);
console.log(`  - Encryption Key:  ${encryptionKey.substring(0, 10)}... (Length: ${encryptionKey.length})`);
