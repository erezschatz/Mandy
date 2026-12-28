// The look of a repeated toast's count, in both themes — 4.15's last box
// (tasks/4.15-repeated-error-toasts.md): the error is raised twice the way a
// person raises it, and the count is measured where it is drawn.

import { test, expect } from "@playwright/test";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let scratch;
test.beforeAll(() => { scratch = mkdtempSync(join(tmpdir(), "mandy-toast-")); });
test.afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

for (const theme of ["light", "dark"]) {
  test(`the count on a repeated error is readable and sits with its message, ${theme}`, async ({ page }, info) => {
    const path = join(scratch, `gone-${info.project.name}-${theme}.md`);
    writeFileSync(path, "here\n");
    await page.addInitScript((theme) => localStorage.setItem("mandy-theme", theme), theme);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(() => editor.children.length > 0);
    await page.evaluate((path) => openFile(path), path);
    await expect(page.locator("#editor")).toContainText("here");
    renameSync(path, path + ".away.md");

    for (let i = 0; i < 2; i++) {
      await page.locator('[data-menu="fileMenu"]').click();
      await page.locator('[data-action="reload-file"]').click();
      await expect(page.locator(".notify-toast.notify-error")).toHaveCount(1);
      if (i === 1) await expect(page.locator(".notify-error .notify-count")).toHaveText("×2");
    }
    await page.waitForTimeout(500);

    const look = await page.locator(".notify-toast.notify-error").evaluate((toast) => {
      const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const luminance = (css) => {
        const [r, g, b] = css.match(/[\d.]+/g).map(Number);
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const count = toast.querySelector(".notify-count");
      const [a, b] = [luminance(getComputedStyle(count).color), luminance(getComputedStyle(toast).backgroundColor)];
      const box = (el) => el.getBoundingClientRect();
      return {
        theme: document.documentElement.getAttribute("data-theme"),
        opacity: getComputedStyle(toast).opacity,
        contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        size: parseFloat(getComputedStyle(count).fontSize),
        gap: box(count).top - box(toast.querySelector(".notify-message")).bottom,
        left: Math.abs(box(count).left - box(toast.querySelector(".notify-message")).left),
        inside: box(count).bottom <= box(toast).bottom && box(count).right <= box(toast.querySelector(".notify-close")).left,
      };
    });
    expect(look.theme).toBe(theme);
    expect(look.opacity).toBe("1");
    // WCAG AA for text of this size.
    expect(look.contrast).toBeGreaterThanOrEqual(4.5);
    expect(look.size).toBeGreaterThanOrEqual(12);
    expect(look.gap, "right under the message").toBeGreaterThanOrEqual(0);
    expect(look.gap).toBeLessThan(8);
    expect(look.left, "in line with it").toBeLessThan(2);
    expect(look.inside).toBe(true);
    await page.locator(".notify-toast.notify-error").screenshot({ path: info.outputPath(`toast-${theme}.png`) });
  });
}
