import { test, expect } from '@playwright/test';
import { login, ready, assets, screenshots } from './helpers.mjs';
import { resolve } from 'node:path';

test('hourly rate is gone from builder settings, company Find Talent and the API', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/settings?section=profile');
  await ready(page);
  await expect(page.getByLabel('Username')).toBeVisible();
  await expect(page.getByLabel('Availability')).toBeVisible(); // the rest of "Hiring details" is untouched
  await expect(page.locator('body')).not.toContainText(/hourly rate/i);
  await expect(page.locator('input[type=number]')).toHaveCount(0);
  await page.screenshot({ path: resolve(screenshots, 'settings-profile-no-rate.png') });

  // The API no longer accepts the field.
  const status = await page.evaluate(async () => {
    const refreshed = await (await fetch('http://localhost:4000/api/v1/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
    const response = await fetch('http://localhost:4000/api/v1/builder-profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${refreshed.data.accessToken}` }, body: JSON.stringify({ hourlyRate: 500 }) });
    return response.status;
  });
  expect(status).toBe(422);

  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await page.goto('http://localhost:5005/company/talent');
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/hourly|\/hr/i);
});

// A large, noisy photo: far beyond the 2 MB avatar limit as a raw file.
async function bigJpeg(page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 3600; canvas.height = 2400;
    const ctx = canvas.getContext('2d'); const img = ctx.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = Math.random() * 255; img.data[i + 1] = Math.random() * 255; img.data[i + 2] = Math.random() * 255; img.data[i + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.95));
    const bytes = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(base64, 'base64');
}

test('profile photo: pick a large photo, see it right away, header updates without reload, remove it', async ({ page }) => {
  test.setTimeout(180000);
  await login(page, 5002, 'builder30@demo.test');
  await page.goto('http://localhost:5002/user/settings');
  await ready(page);
  const header = page.getByRole('button', { name: 'Account menu' }).first();

  // Start from a known state: no photo.
  const remove = page.getByRole('button', { name: 'Remove', exact: true });
  if (await remove.isVisible()) { await remove.click(); await expect(page.getByRole('status')).toContainText('Photo removed'); }
  await expect(page.getByRole('button', { name: 'Upload photo' })).toBeVisible();
  await expect(header.locator('img')).toHaveCount(0);

  const photo = await bigJpeg(page);
  expect(photo.length).toBeGreaterThan(2 * 1024 * 1024); // too big to upload as-is

  // What actually goes over the wire to storage must be small enough to be accepted.
  const uploads = [];
  page.on('request', request => { if (['PUT', 'POST'].includes(request.method()) && /__local-storage|amazonaws|s3/.test(request.url())) uploads.push(request.postDataBuffer()?.length ?? 0); });

  await page.getByLabel('Upload profile photo').setInputFiles({ name: 'holiday.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.getByRole('status')).toContainText('Photo updated', { timeout: 60000 });
  expect(uploads.length).toBeGreaterThan(0);
  expect(Math.max(...uploads)).toBeLessThan(2 * 1024 * 1024);

  // Shown in the card and in the header, with no reload.
  const shown = page.locator('.avatar-uploader .avatar img');
  await expect(shown).toBeVisible();
  const size = await shown.evaluate(img => new Promise(done => { if (img.complete) done([img.naturalWidth, img.naturalHeight]); else img.onload = () => done([img.naturalWidth, img.naturalHeight]); }));
  expect(size[0]).toBe(size[1]); // cropped square
  expect(size[0]).toBeLessThanOrEqual(512);
  await expect(header.locator('img')).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'settings-avatar-updated.png') });

  // It is really saved.
  await page.reload();
  await ready(page);
  await expect(page.locator('.avatar-uploader .avatar img')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();

  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Photo removed');
  await expect(page.locator('.avatar-uploader .avatar img')).toHaveCount(0);
  await expect(header.locator('img')).toHaveCount(0);
});

test('profile photo: a file that is not an image is refused with a clear message and nothing changes', async ({ page }) => {
  await login(page, 5002, 'builder30@demo.test');
  await page.goto('http://localhost:5002/user/settings');
  await ready(page);
  await page.getByLabel('Upload profile photo').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 not an image') });
  await expect(page.locator('.settings-error')).toContainText('PNG, JPEG or WebP');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('profile photo: dropping an image on the avatar uploads it', async ({ page }) => {
  test.setTimeout(120000);
  await login(page, 5002, 'builder30@demo.test');
  await page.goto('http://localhost:5002/user/settings');
  await ready(page);
  const png = (await import('node:fs')).readFileSync(assets[0]);
  const data = await page.evaluateHandle(bytes => { const transfer = new DataTransfer(); transfer.items.add(new File([new Uint8Array(bytes)], 'dropped.png', { type: 'image/png' })); return transfer; }, [...png]);
  await page.locator('.avatar-uploader-drop').dispatchEvent('drop', { dataTransfer: data });
  await expect(page.getByRole('status')).toContainText('Photo updated', { timeout: 60000 });
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Photo removed');
});
