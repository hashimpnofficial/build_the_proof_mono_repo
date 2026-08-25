import { copyFileSync, existsSync } from "node:fs";

const example = ".env.example";
const local = ".env.local";

if (!existsSync(example)) {
  console.warn("No .env.example found.");
} else if (existsSync(local)) {
  console.log(".env.local already exists, skipping.");
} else {
  copyFileSync(example, local);
  console.log(`Created ${local}`);
}
