import { expect, test } from "@playwright/test";

const pages = ["/", "/auth", "/legal", "/app", "/app/documents", "/app/tasks", "/app/expenses", "/app/tax", "/app/tax/modelo-210", "/app/properties", "/app/properties?edit=new", "/app/settings", "/app/more", "/app/community", "/invite",
  "/admin", "/admin/units", "/admin/units/view?id=00000000-0000-4000-8000-130000000048", "/admin/fees", "/admin/reminders", "/admin/issues", "/admin/messages", "/admin/answers", "/admin/import", "/admin/news", "/admin/budget", "/admin/settings"];

test.describe.configure({ mode: "parallel" });
for (const locale of ["de", "es"]) for (const width of [320, null]) test(`Kein seitliches Scrollen (${locale}, ${width ?? "Gerätebreite"})`, async ({ page }, info) => {
  test.skip(width !== null && info.project.name !== "iphone", "Schmalste Breite nur am Handy");
  if (width) await page.setViewportSize({ width, height: 800 });
  await page.addInitScript((l) => { sessionStorage.setItem("micasa-mode", "demo"); localStorage.setItem("micasa-locale", l); }, locale);
  for (const p of pages) {
    await page.goto(p); await page.getByRole("heading").first().waitFor();
    const wide = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= vw) return [];
      return [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > vw + 1).slice(0, 4).map((e) => e.outerHTML.slice(0, 160));
    });
    expect.soft(wide, p).toEqual([]);
  }
});
