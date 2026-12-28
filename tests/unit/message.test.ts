import assert from "node:assert/strict";
import { test } from "node:test";
import { findDetails, withhold } from "../../src/lib/index.ts";

const found = (text: string) => findDetails(text).map((d) => `${d.kind}:${text.slice(d.start, d.end)}`);

test("private details are found whole", () => {
  assert.deepEqual(found("Our budget is $1,200. I'm Ada Obi, reach me at ada.obi@example.com or +234 803 555 0142."),
    ["money:$1,200", "name:Ada Obi", "email:ada.obi@example.com", "phone:+234 803 555 0142"]);
  assert.deepEqual(found("Pay ₦450,000 or 300 euros, card 4111 1111 1111 1111"), ["money:₦450,000", "money:300 euros", "card:4111 1111 1111 1111"]);
  assert.deepEqual(found("Order AB-12345, 12 Marina Road"), ["code:AB-12345", "address:12 Marina Road"]);
  assert.deepEqual(found("use sk-proj-abcdefghijklmnop1234"), ["key:sk-proj-abcdefghijklmnop1234"]);
});

test("ordinary words are left alone", () => {
  assert.deepEqual(found("Can you cater dinner for 40 people on 13 March 2027 or 2027-03-14? I'm vegetarian."), []);
});

test("withheld words are gone from the text", () => {
  const text = "Budget $1,200, mail ada@x.com today";
  const out = withhold(text, findDetails(text));
  assert.equal(out, "Budget [withheld], mail [withheld] today");
  assert.equal(withhold("abcdef", [{ start: 1, end: 4, kind: "chosen" }, { start: 2, end: 5, kind: "chosen" }]), "a[withheld]f");
});
