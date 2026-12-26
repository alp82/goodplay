import { test } from "@playwright/test";

const fails = () => {
  throw new Error("On purpose");
};

// As every-page.spec.ts names them: the tag of the page stands between the two parts, and a phone has a group without a name.
test.describe("/feel/twists, with a planet", { tag: "@feel" }, () => {
  test("on a computer", fails);
  test.describe(() => {
    test("on a phone, with less motion", fails);
  });
});
test.describe("/feel?like=1&more=feel.tension", { tag: ["@feel", "@game"] }, () => {
  test("on a computer", fails);
});
// One has the name of the other in it.
test("somebody's game is found", { tag: "@game" }, fails);
test("on a phone somebody's game is found", { tag: "@game" }, fails);
test("somebody's game is found again", fails);
test('it says "$HOME", `date`, \\ and (all) [of] {this}!', fails);
