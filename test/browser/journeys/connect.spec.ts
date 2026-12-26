import { anyMailbox, expect, journey, open, shows, signIn } from "../support/test.ts";

journey("choose what an app may do each time it connects", ["sign-in", "open-mail", "connect", "account"], async ({ page, baseURL }) => {
  await open(page, "/sign-in?to=/account");
  await signIn(page, anyMailbox());
  const redirect_uri = baseURL + "/callback";
  await page.route(redirect_uri + "?**", (route) => route.fulfill({ body: "Back in the app" }));
  const registration = await page.request.post("/oauth/register", { data: { client_name: "Game Journal", redirect_uris: [redirect_uri] } });
  const { client_id } = await registration.json();
  const read = page.getByRole("checkbox", { name: /Read my list/ });
  const change = page.getByRole("checkbox", { name: /Save or change/ });
  const allow = page.getByRole("button", { name: "Allow access" });
  async function ask(scope: string) {
    const params = new URLSearchParams({
      client_id, redirect_uri, scope, resource: baseURL + "/mcp", response_type: "code", code_challenge_method: "S256", code_challenge: "a".repeat(43),
    });
    await open(page, "/oauth/authorize?" + params);
    await shows(page, "Connect this app?");
    await expect(allow).toBeEnabled();
  }
  async function answer(button: "Allow access" | "Cancel") {
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByText("Back in the app")).toBeVisible();
    await open(page, "/account");
  }

  await ask("list:read");
  await expect(read).toBeChecked();
  await expect(change).toHaveCount(0);
  await answer("Cancel");
  await expect(page.getByText("Game Journal")).toHaveCount(0);

  await ask("list:write");
  await expect(read).toHaveCount(0);
  await expect(change).toBeChecked();
  await change.uncheck();
  await expect(allow).toBeDisabled();
  await answer("Cancel");

  await ask("list:read list:write");
  await expect(read).toBeChecked();
  await expect(change).toBeChecked();
  await change.uncheck();
  await answer("Allow access");
  await expect(page.getByText(/· Read$/)).toBeVisible();

  await ask("list:read list:write");
  await expect(read).toBeChecked();
  await expect(change).toBeChecked();
  await read.uncheck();
  await answer("Allow access");
  await expect(page.getByText(/· Change$/)).toBeVisible();
});
