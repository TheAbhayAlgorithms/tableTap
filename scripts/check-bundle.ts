import fs from 'node:fs';
import path from 'node:path';

const staticDir = path.resolve(process.cwd(), 'apps/web/.next/static');
if (!fs.existsSync(staticDir)) {
  console.error('Missing apps/web/.next/static. Run `pnpm build` first.');
  process.exit(1);
}

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
  { label: 'SESSION_HMAC_SECRET', regex: /SESSION_HMAC_SECRET/ },
  { label: 'dev-only-session-hmac-secret', regex: /dev-only-session-hmac-secret/ },
  { label: 'SUPABASE_SERVICE_ROLE_KEY', regex: /SUPABASE_SERVICE_ROLE_KEY/ },
];

if (serviceKey && serviceKey.length > 16) {
  forbiddenPatterns.push({
    label: 'Literal service role key value',
    regex: new RegExp(serviceKey.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
  });
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const files = walk(staticDir);
let violations = 0;

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pat of forbiddenPatterns) {
    if (pat.regex.test(content)) {
      console.error(`SECURITY VIOLATION (${pat.label}) found in client bundle: ${file}`);
      violations += 1;
    }
  }
}

if (violations > 0) {
  process.exit(1);
}

console.log(`Bundle scan passed across ${files.length} client JS chunks: zero secrets leaked.`);
