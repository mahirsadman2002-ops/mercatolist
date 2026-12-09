/**
 * Move profile photos stored inline as base64 `data:` URLs (left by an old
 * settings-page fallback) into S3 as small WebP files, and point avatarUrl at
 * them. One such photo made /api/advisors a 3 MB response.
 *
 * Usage:
 *   npx tsx scripts/migrate-data-avatars.ts            # DRY RUN — lists affected users
 *   npx tsx scripts/migrate-data-avatars.ts --confirm  # uploads + updates the rows
 *
 * With --confirm, every original data URL is first written to
 * ~/mercatolist-avatar-backup/<userId>.txt so the change can be undone.
 * Idempotent: only rows still holding a data: URL are touched.
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { mkdirSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { randomUUID } from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";

const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const CONFIRM = process.argv.includes("--confirm");
const BUCKET = process.env.AWS_S3_BUCKET!;
const REGION = process.env.AWS_REGION!;
const s3 = new S3Client({
  region: REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});
const BACKUP_DIR = join(homedir(), "mercatolist-avatar-backup");

async function main() {
  const users = await prisma.user.findMany({
    where: { avatarUrl: { startsWith: "data:" } },
    select: { id: true, role: true, avatarUrl: true },
  });
  console.log(`${users.length} user(s) with an inline data: avatar`);

  for (const u of users) {
    const dataUrl = u.avatarUrl!;
    const m = /^data:(image\/[a-zA-Z+.-]+);base64,([\s\S]+)$/.exec(dataUrl);
    console.log(
      `- ${u.id} (${u.role}) ${(dataUrl.length / 1024).toFixed(0)} KB, ${m ? m[1] : "unrecognised format"}`
    );
    if (!CONFIRM || !m) continue;

    mkdirSync(BACKUP_DIR, { recursive: true });
    writeFileSync(join(BACKUP_DIR, `${u.id}.txt`), dataUrl);

    // Same shape as the normal upload path's avatar variant: 200px WebP.
    const webp = await sharp(Buffer.from(m[2], "base64"))
      .rotate()
      .resize(200, 200, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
    const key = `avatars/${randomUUID()}.webp`;
    await s3.send(
      new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: webp, ContentType: "image/webp" })
    );
    const url = `https://${BUCKET}.s3.${REGION}.amazonaws.com/${key}`;

    // Only replace the value we backed up (skip if the user changed it meanwhile).
    const { count } = await prisma.user.updateMany({
      where: { id: u.id, avatarUrl: dataUrl },
      data: { avatarUrl: url },
    });
    console.log(`  → ${count ? url : "skipped (avatar changed meanwhile)"} (${(webp.length / 1024).toFixed(0)} KB)`);
  }

  if (!CONFIRM) console.log("\nDry run. Re-run with --confirm to migrate.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
