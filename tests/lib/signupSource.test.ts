import { describe, expect, it } from "vitest";

import { parseSignupSource, signupSourceFromSearch } from "@/lib/signupSource";

describe("signupSourceFromSearch (AD-01)", () => {
  it("reads source and campaign", () => {
    expect(signupSourceFromSearch("?utm_source=TikTok&utm_campaign=Launch Week")).toBe("tiktok/launch-week");
    expect(signupSourceFromSearch("?utm_source=instagram")).toBe("instagram");
  });

  it("ignores everything else on the link", () => {
    expect(signupSourceFromSearch("?ref=AVA7K2&fbclid=abc&ttclid=def")).toBeNull();
    expect(signupSourceFromSearch("?utm_source=tiktok&fbclid=abc&utm_content=x")).toBe("tiktok");
    expect(signupSourceFromSearch("")).toBeNull();
  });

  it("drops tags with other characters or that are too long", () => {
    expect(signupSourceFromSearch("?utm_source=<script>")).toBeNull();
    expect(signupSourceFromSearch(`?utm_source=${"a".repeat(41)}`)).toBeNull();
    expect(signupSourceFromSearch("?utm_source=tiktok&utm_campaign=a/b")).toBe("tiktok");
  });
});

describe("parseSignupSource", () => {
  it("keeps what signupSourceFromSearch makes and rejects anything else", () => {
    expect(parseSignupSource("tiktok/launch-week")).toBe("tiktok/launch-week");
    expect(parseSignupSource("tiktok")).toBe("tiktok");
    for (const bad of [null, undefined, "", "a/b/c", "tiktok/", "/launch", "hello there!"]) {
      expect(parseSignupSource(bad), String(bad)).toBeNull();
    }
  });
});
