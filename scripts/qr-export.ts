import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';

interface DemoTokenEntry {
  label: string;
  slug: string;
  token: string;
}

async function main(): Promise<void> {
  const outDir = path.resolve(process.cwd(), 'out/qr');
  const tokensPath = path.join(outDir, 'demo-tokens.json');
  if (!fs.existsSync(tokensPath)) {
    console.error('Missing out/qr/demo-tokens.json. Run `pnpm seed` first.');
    process.exit(1);
  }

  const cliUrl = process.argv[2];
  const appUrl = (cliUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const entries = JSON.parse(fs.readFileSync(tokensPath, 'utf8')) as DemoTokenEntry[];

  const sheetCards: string[] = [];

  for (const entry of entries) {
    const url = `${appUrl}/t/${entry.slug}?k=${encodeURIComponent(entry.token)}`;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 2, width: 320 });
    const pngBuffer = await QRCode.toBuffer(url, { type: 'png', margin: 2, width: 480 });

    fs.writeFileSync(path.join(outDir, `${entry.slug}.svg`), svg, 'utf8');
    fs.writeFileSync(path.join(outDir, `${entry.slug}.png`), pngBuffer);

    sheetCards.push(`
      <div class="card">
        <div class="cafe">Brew &amp; Bite Demo Cafe</div>
        <div class="table">${entry.label}</div>
        <div class="qr">${svg}</div>
        <div class="cta">Scan to order</div>
      </div>
    `);
  }

  const a4Html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TableTap — Printable A4 QR Sheet</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: system-ui, sans-serif; background: #faf7f2; color: #1f1a17; margin: 0; padding: 16px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
    .card { background: #fff; border: 1px solid #e5ddd1; border-radius: 16px; padding: 18px; text-align: center; break-inside: avoid; }
    .cafe { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #5c5149; }
    .table { font-size: 28px; font-weight: 700; margin: 4px 0 8px; }
    .qr svg { width: 170px; height: 170px; }
    .cta { margin-top: 8px; font-size: 14px; font-weight: 600; color: #9a3412; }
  </style>
</head>
<body>
  <div class="grid">${sheetCards.join('\n')}</div>
</body>
</html>`;

  fs.writeFileSync(path.join(outDir, 'printable-a4.html'), a4Html, 'utf8');
  console.log(`Exported ${entries.length} table QR codes (SVG, PNG, and printable-a4.html) to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
