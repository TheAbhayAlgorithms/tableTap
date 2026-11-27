import { execFileSync } from 'node:child_process';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to reset database in NODE_ENV=production.');
  process.exit(1);
}

console.log('Resetting local Supabase database...');
execFileSync('pnpm', ['exec', 'supabase', 'db', 'reset'], { stdio: 'inherit' });
console.log('Re-running seed...');
execFileSync('pnpm', ['seed'], { stdio: 'inherit' });
