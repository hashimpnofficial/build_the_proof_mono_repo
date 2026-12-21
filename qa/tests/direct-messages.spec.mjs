import { test, expect } from '@playwright/test';
import { login } from './helpers.mjs';

// Two demo builders no other test writes as: Sofia Alvarez (builder5) and Noah Chen (builder6).
const SOFIA = 'builder5@demo.test', NOAH = 'builder6@demo.test';
// Both tests change Noah's inbox and settings, so they run one after the other.
test.describe.configure({ mode: 'serial' });

test('a builder messages another builder: a request, accepted, then a reply', async ({ page }) => {
  test.setTimeout(180000);
  const hello = 'Hi Noah, I liked your proofs ' + Date.now(), reply = 'Thanks Sofia! ' + Date.now();

  await login(page, 5002, SOFIA);
  await page.goto('http://localhost:5002/user/builders/noah-chen');
  await page.getByRole('button', { name: 'Message', exact: true }).click();
  await expect(page).toHaveURL(/\/user\/messages\?conversation=/);
  await page.getByRole('textbox', { name: 'Message' }).fill(hello);
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('.chat-message.mine').filter({ hasText: hello })).toBeVisible();
  // One message waits for Noah; Sofia cannot send another until he accepts.
  await expect(page.getByRole('status').filter({ hasText: 'Waiting for Noah Chen to accept' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeDisabled();

  await login(page, 5002, NOAH);
  await page.goto('http://localhost:5002/user/messages');
  await expect(page.locator('.chat-conversation').filter({ hasText: 'Sofia Alvarez' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Requests/ }).click();
  await page.locator('.chat-conversation').filter({ hasText: 'Sofia Alvarez' }).first().click();
  await expect(page.locator('.chat-message').filter({ hasText: hello })).toBeVisible();
  await page.getByRole('region', { name: 'Message request' }).getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByRole('region', { name: 'Message request' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Message' }).fill(reply);
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('.chat-message.mine').filter({ hasText: reply })).toBeVisible();

  await login(page, 5002, SOFIA);
  await page.goto('http://localhost:5002/user/messages?source=builders');
  await page.locator('.chat-conversation').filter({ hasText: 'Noah Chen' }).first().click();
  await expect(page.locator('.chat-message').filter({ hasText: reply })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeEnabled();
});

test('turning off messages from builders hides Message', async ({ page }) => {
  test.setTimeout(120000);
  await login(page, 5002, NOAH);
  await page.goto('http://localhost:5002/user/settings?section=privacy');
  const allow = page.getByRole('switch', { name: 'Allow messages from builders' });
  await expect(allow).toBeChecked();
  await allow.click();
  await expect(allow).not.toBeChecked();
  await expect(page.getByText('Saved.').first()).toBeVisible();

  try {
    await login(page, 5002, SOFIA);
    await page.goto('http://localhost:5002/user/builders/noah-chen');
    await expect(page.getByRole('button', { name: /Follow|Following/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0);
  } finally {
    // Put it back, so a rerun on the same data starts from the default.
    await login(page, 5002, NOAH);
    await page.goto('http://localhost:5002/user/settings?section=privacy');
    const again = page.getByRole('switch', { name: 'Allow messages from builders' });
    if (!(await again.isChecked())) { await again.click(); await expect(again).toBeChecked(); }
  }
});
