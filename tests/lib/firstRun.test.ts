import { describe, expect, it } from "vitest";

import { suggestEmailFix } from "@/lib/emailTypo";
import { greetingFor } from "@/lib/greeting";
import { hidesInstallPrompt } from "@/lib/installPrompt";

describe("greetingFor", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  it("welcomes a new account and welcomes back an older one", () => {
    expect(greetingFor("2026-12-23T11:55:00Z", now)).toBe("Welcome");
    expect(greetingFor("2026-12-22T11:59:00Z", now)).toBe("Welcome back");
  });
  it("falls back to Welcome back when the date is missing or unreadable", () => {
    expect(greetingFor(undefined, now)).toBe("Welcome back");
    expect(greetingFor("soon", now)).toBe("Welcome back");
  });
});

describe("hidesInstallPrompt", () => {
  it("stays off pages whose main button it would cover, and shows elsewhere", () => {
    for (const path of ["/onboarding", "/dashboard", "/workout", "/workout/abc-123"]) expect(hidesInstallPrompt(path), path).toBe(true);
    for (const path of ["/workouts", "/stats", "/settings"]) expect(hidesInstallPrompt(path), path).toBe(false);
  });
});

describe("suggestEmailFix", () => {
  it.each([
    ["sam@gmial.com", "sam@gmail.com"],
    ["sam@gmal.com", "sam@gmail.com"],
    ["sam@gmaill.com", "sam@gmail.com"],
    ["sam@gmail.con", "sam@gmail.com"],
    ["sam@gmail.co", "sam@gmail.com"],
    ["Sam.R+vb@GMAI.com", "Sam.R+vb@gmail.com"],
    ["sam@yaho.com", "sam@yahoo.com"],
    ["sam@hotmial.com", "sam@hotmail.com"],
    ["sam@outlok.com", "sam@outlook.com"],
    ["sam@iclod.com", "sam@icloud.com"],
    ["coach@lbvolleyballclub.con", "coach@lbvolleyballclub.com"]
  ])("%s -> %s", (typed, meant) => expect(suggestEmailFix(typed)).toBe(meant));

  it.each(["sam@gmail.com", "sam@ymail.com", "sam@mail.com", "sam@email.com", "sam@yahoo.ca", "sam@hotmail.co.uk",
    "sam@lbcc.edu", "sam@student.lbcc.edu", "sam@me.com", "sam@proton.me", "sam", "sam@", "", "a b@gmial.com"])(
    "leaves %s alone", (typed) => expect(suggestEmailFix(typed)).toBeNull());
});
