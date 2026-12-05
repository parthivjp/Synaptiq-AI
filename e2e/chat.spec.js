import { expect, test } from "@playwright/test";

test("signup, stream, persist, rate, customize, and log in again", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  const password = "E2E-example-pass-123";
  const prompt = "E2E deterministic response";

  await page.goto("/signup");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByRole("button", { name: "New conversation" }).click();
  await page.getByLabel("Write a message").fill(prompt);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(`You said: ${prompt}`, { exact: true })).toBeVisible();

  await page.reload();
  await page
    .getByRole("navigation", { name: "Conversations" })
    .getByRole("button", { name: prompt, exact: true })
    .click();
  await expect(page.getByText(`You said: ${prompt}`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rate response up" }).click();
  await expect(page.getByRole("button", { name: "Rate response up" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: "Personalization" }).click();
  await page.getByLabel("Theme").selectOption("light");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "New conversation" })).toBeVisible();
});

test("admin can open the analytics dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("e2e-admin@example.com");
  await page.getByLabel("Password").fill("Example-admin-pass-123");
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.getByRole("button", { name: "Admin analytics" }).click();
  await expect(page.getByRole("heading", { name: "Admin analytics" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Summary metrics" })).toBeVisible();
});
