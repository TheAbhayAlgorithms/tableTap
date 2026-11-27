import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

interface DemoToken {
  label: string;
  slug: string;
  token: string;
}

function getToken(slug: string): string {
  const tokensPath = path.resolve(process.cwd(), 'out/qr/demo-tokens.json');
  const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8')) as DemoToken[];
  const found = tokens.find((t) => t.slug === slug);
  if (!found) throw new Error(`Missing demo token for ${slug}`);
  return found.token;
}

test.describe('TableTap Section 9 End-to-End Flows', () => {
  test('Happy path + Delay + Live tracking (390px mobile customer + 1280px desktop KDS)', async ({
    browser,
  }) => {
    const t3Token = getToken('t3');

    const customerCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const kitchenCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });

    const customerPage = await customerCtx.newPage();
    const kitchenPage = await kitchenCtx.newPage();

    // 1. Kitchen signs in via PIN 1234
    await kitchenPage.goto('/kitchen/login');
    await kitchenPage.getByLabel('Staff PIN (4–6 digits)').fill('1234');
    await kitchenPage.getByRole('button', { name: 'Unlock Kitchen' }).click();
    await expect(kitchenPage).toHaveURL(/\/kitchen$/);
    await expect(kitchenPage.getByRole('heading', { name: 'New' })).toBeVisible();

    // 2. Customer scans Table T3 QR at 390px width
    await customerPage.goto(`/t/t3?k=${encodeURIComponent(t3Token)}`);
    await expect(customerPage.getByText('Table T3')).toBeVisible();
    await expect(customerPage.getByText('Brew & Bite Demo Cafe')).toBeVisible();
    await customerPage.screenshot({
      path: '/Users/abhayrajsingh/.gemini/antigravity/brain/f1b9f0be-845e-4f33-8c00-cf4857f225be/e2e_customer_menu_390px.png',
    });

    // Add Latte to cart
    const latteCard = customerPage.locator('article', { hasText: 'Latte' }).first();
    await latteCard.getByRole('button', { name: 'Add' }).click();
    await customerPage.getByRole('button', { name: 'Add' }).last().click();

    // Open cart and place order
    await customerPage.getByRole('button', { name: /View Cart/i }).click();
    await expect(customerPage.getByText("You'll pay the cashier after your meal.")).toBeVisible();
    await customerPage.getByRole('button', { name: 'Place Order' }).click();

    // Customer navigates to live order tracking
    await expect(customerPage).toHaveURL(/\/t\/t3\/order\/[0-9a-f-]+/);
    await expect(customerPage.getByText(/Waiting for kitchen/i)).toBeVisible();

    // 3. Kitchen sees T3 order in New column & Accepts with 15 min ETA
    await kitchenPage.reload();
    const newCard = kitchenPage.locator('article', { hasText: 'T3' }).first();
    await expect(newCard).toBeVisible();
    await newCard.getByRole('button', { name: 'ACCEPT' }).click();
    await kitchenPage.getByRole('button', { name: 'Confirm Accept' }).click();

    // Customer sees Accepted & ETA
    await expect(customerPage.getByText(/about \d+ min/i)).toBeVisible({ timeout: 12_000 });

    // 4. Kitchen applies +10m delay with reason Rush
    const inProgCard = kitchenPage.locator('article', { hasText: 'T3' }).first();
    await inProgCard.getByRole('button', { name: 'Delay' }).click();
    await kitchenPage.getByRole('button', { name: 'Send Delay' }).click();

    // Customer sees amber delay banner
    await expect(customerPage.getByText(/Running a few minutes late/i)).toBeVisible({
      timeout: 12_000,
    });
    await customerPage.screenshot({
      path: '/Users/abhayrajsingh/.gemini/antigravity/brain/f1b9f0be-845e-4f33-8c00-cf4857f225be/e2e_customer_tracking_delay_390px.png',
    });
    await kitchenPage.screenshot({
      path: '/Users/abhayrajsingh/.gemini/antigravity/brain/f1b9f0be-845e-4f33-8c00-cf4857f225be/e2e_kitchen_kds_1280px.png',
    });

    // 5. Kitchen transitions Preparing -> Ready -> Served
    await inProgCard.getByRole('button', { name: 'Start Preparing' }).click();
    await expect(customerPage.getByText(/Chef is preparing your order/i)).toBeVisible({
      timeout: 12_000,
    });

    await inProgCard.getByRole('button', { name: 'Mark Ready' }).click();
    await expect(customerPage.getByText(/ready and on its way to Table T3/i)).toBeVisible({
      timeout: 12_000,
    });

    const readyCard = kitchenPage.locator('article', { hasText: 'T3' }).first();
    await readyCard.getByRole('button', { name: 'Mark Served' }).click();
    await expect(customerPage.getByText(/Order served/i)).toBeVisible({ timeout: 12_000 });

    await customerCtx.close();
    await kitchenCtx.close();
  });

  test('Reject path: kitchen rejects with Out of stock and customer sees reason', async ({
    browser,
  }) => {
    const t4Token = getToken('t4');
    const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const kitchenCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const customerPage = await customerCtx.newPage();
    const kitchenPage = await kitchenCtx.newPage();

    await kitchenPage.goto('/kitchen/login');
    await kitchenPage.getByLabel('Staff PIN (4–6 digits)').fill('1234');
    await kitchenPage.getByRole('button', { name: 'Unlock Kitchen' }).click();
    await expect(kitchenPage).toHaveURL(/\/kitchen$/);

    await customerPage.goto(`/t/t4?k=${encodeURIComponent(t4Token)}`);
    const espressoCard = customerPage.locator('article', { hasText: 'Espresso' }).first();
    await espressoCard.getByRole('button', { name: 'Add' }).click();
    await customerPage.getByRole('button', { name: 'Add' }).last().click();
    await customerPage.getByRole('button', { name: /View Cart/i }).click();
    await customerPage.getByRole('button', { name: 'Place Order' }).click();
    await expect(customerPage).toHaveURL(/\/t\/t4\/order\/[0-9a-f-]+/);

    await kitchenPage.reload();
    const t4Card = kitchenPage.locator('article', { hasText: 'T4' }).first();
    await t4Card.getByRole('button', { name: 'REJECT' }).click();
    await kitchenPage.getByRole('button', { name: 'Confirm Reject' }).click();

    await expect(customerPage.getByText(/Order rejected: Out of stock/i)).toBeVisible({
      timeout: 12_000,
    });
    await expect(customerPage.getByRole('link', { name: /Edit Cart & Reorder/i })).toBeVisible();

    await customerCtx.close();
    await kitchenCtx.close();
  });

  test('Abuse path: tampered QR is blocked on UI', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/t/t5?k=tampered-invalid-token');
    await expect(page.getByText('QR Code Expired')).toBeVisible();
  });

  test('Two phones at one table see consistent table orders', async ({ browser }) => {
    const t6Token = getToken('t6');
    const phone1Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const phone2Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });

    const p1 = await phone1Ctx.newPage();
    const p2 = await phone2Ctx.newPage();

    await p1.goto(`/t/t6?k=${encodeURIComponent(t6Token)}`);
    await p2.goto(`/t/t6?k=${encodeURIComponent(t6Token)}`);

    // Phone 1 places an order
    await p1.locator('article', { hasText: 'Espresso' }).first().getByRole('button', { name: 'Add' }).click();
    await p1.getByRole('button', { name: 'Add' }).last().click();
    await p1.getByRole('button', { name: /View Cart/i }).click();
    await p1.getByRole('button', { name: 'Place Order' }).click();
    await expect(p1).toHaveURL(/\/t\/t6\/order\/[0-9a-f-]+/);

    // Phone 2 opens Orders tab and sees "Table order"
    await p2.getByRole('button', { name: /Orders/i }).click();
    await expect(p2.getByText('Table order')).toBeVisible({ timeout: 10_000 });

    await phone1Ctx.close();
    await phone2Ctx.close();
  });
});
