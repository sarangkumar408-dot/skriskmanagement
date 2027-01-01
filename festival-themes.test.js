const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "festival-themes.js"), "utf8");
const browser = {
  window: { SK_SUPABASE_CONFIG: { url: "https://example.supabase.co" } },
  document: { querySelector: () => null },
  Intl,
  Date,
  URL,
  console
};
vm.runInNewContext(source, browser);
const themes = browser.window.SK.FestivalThemes;

function festival(id, start, end, priority, enabled = true) {
  return {
    id,
    slug: "custom",
    name: id,
    active_from: start,
    active_until: end,
    duration_days: 7,
    priority,
    enabled,
    greeting: id,
    decoration: "sparks",
    animation: "none",
    theme_config: {}
  };
}

test("New Year starts and expires at the exact IST midnight boundaries", () => {
  assert.equal(themes.resolveActiveFestival(new Date("2026-12-31T18:29:59.999Z"), [], false), null);
  assert.equal(
    themes.resolveActiveFestival(new Date("2026-12-31T18:30:00.000Z"), [], false).greeting,
    "Happy New Year 2027"
  );
  assert.equal(
    themes.resolveActiveFestival(new Date("2027-01-07T06:30:00.000Z"), [], false).greeting,
    "Happy New Year 2027"
  );
  assert.equal(themes.resolveActiveFestival(new Date("2027-01-07T18:30:00.000Z"), [], false), null);
});

test("New Year uses a premium dark and gold preset", () => {
  var preset = themes.getPreset("new-year");
  assert.equal(preset.colors.headerBg, "#08182d");
  assert.equal(preset.colors.headerBorder, "#d8bd75");
  assert.equal(preset.colors.accent1, "#f7dfa3");
  assert.equal(preset.colors.greetingColor, "#f7dfa3");
});

test("festival greetings share a consistent banner layout while preserving their message", () => {
  const holi = themes.formatBannerGreeting({ slug: "holi", name: "Holi", greeting: "Happy Holi" });
  assert.equal(holi.kicker, "HAPPY");
  assert.equal(holi.title, "Holi");
  assert.equal(holi.label, "Happy Holi");

  const sankranti = themes.formatBannerGreeting({
    slug: "sankranti",
    name: "Sankranti / Pongal",
    greeting: "Happy Sankranti & Pongal"
  });
  assert.equal(sankranti.kicker, "HAPPY");
  assert.equal(sankranti.title, "Sankranti & Pongal");

  const newYear = themes.formatBannerGreeting({
    slug: "new-year",
    name: "New Year",
    greeting: "Happy New Year 2027",
    year: 2027
  });
  assert.equal(newYear.kicker, "HAPPY");
  assert.equal(newYear.title, "NEW YEAR");
  assert.equal(newYear.year, "2027");
});

test("the highest-priority overlapping festival wins without reactivating its predecessor", () => {
  const lower = festival("lower", "2027-02-01T00:00:00+05:30", "2027-02-08T00:00:00+05:30", 40);
  const higher = festival("higher", "2027-02-03T00:00:00+05:30", "2027-02-05T00:00:00+05:30", 80);
  const calendar = [lower, higher];

  assert.equal(
    themes.resolveActiveFestival(new Date("2027-02-02T12:00:00Z"), calendar, false).name,
    "lower"
  );
  assert.equal(
    themes.resolveActiveFestival(new Date("2027-02-03T12:00:00Z"), calendar, false).name,
    "higher"
  );
  assert.equal(themes.resolveActiveFestival(new Date("2027-02-06T12:00:00Z"), calendar, false), null);
});

test("disabled festivals and a paused calendar cannot activate", () => {
  const disabled = festival("disabled", "2027-02-01T00:00:00+05:30", "2027-02-08T00:00:00+05:30", 100, false);
  const now = new Date("2027-02-02T12:00:00Z");

  assert.equal(themes.resolveActiveFestival(now, [disabled], false), null);
  assert.equal(themes.resolveActiveFestival(new Date("2027-01-02T12:00:00Z"), [], true), null);
});

test("an administrator-disabled New Year calendar entry disables its built-in fallback", () => {
  const disabledNewYear = {
    ...festival("new-year", "2027-01-01T00:00:00+05:30", "2027-01-08T00:00:00+05:30", 60, false),
    slug: "new-year",
    year: 2027
  };
  assert.equal(
    themes.resolveActiveFestival(new Date("2027-01-02T12:00:00Z"), [disabledNewYear], false),
    null
  );
});
