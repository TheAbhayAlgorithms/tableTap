import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const dbUrl = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:55322/postgres';
const testFile = path.resolve(process.cwd(), 'supabase/tests/rls_isolation.sql');

console.log('Running RLS isolation tests against', dbUrl);
const output = execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', testFile], {
  encoding: 'utf8',
});
console.log(output);
