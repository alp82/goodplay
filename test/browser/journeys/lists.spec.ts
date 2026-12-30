import { expect, journey, open } from "../support/test.ts";

journey("changing design preserves order, tiers and notes", ["lists"], async ({page})=>{
  await open(page,"/lists");
  await page.getByLabel("List title").fill("Weekends");
  const search=page.locator(".lp input[type=search]");
  await search.fill("keep");
  await page.locator(".hits button").first().click();
  await page.locator(".rows input[placeholder]").first().fill("On Saturday");
  await page.locator(".rows select").first().selectOption("0");
  const choose=page.getByLabel("Design",{exact:true});
  for(const [index,name] of ["rankboard","tiles","premiere","dial","binary"].entries()){
    await choose.selectOption(String(index));
    await expect(page.locator("."+name)).toBeVisible();
  }
  await page.locator(".rows button").last().click();
  await page.locator(".lp .undo").click();
  await page.reload();
  await page.getByRole("button",{name:"Plain list"}).click();
  await expect(page.locator(".lp .plain")).toContainText("S On Saturday");
});
