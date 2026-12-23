"use client";

import { useEffect } from "react";

import { SIGNUP_SOURCE_KEY, signupSourceFromSearch } from "@/lib/signupSource";

/**
 * Remembers the utm tags of the link that brought this browser here, so
 * sign-up can save them on the account (AD-01). The latest tagged link wins.
 */
export function SignupSourceCapture() {
  useEffect(() => {
    const source = signupSourceFromSearch(window.location.search);
    if (!source) return;
    try {
      window.localStorage.setItem(SIGNUP_SOURCE_KEY, source);
    } catch {
      // Storage blocked: the account is made without a source.
    }
  }, []);

  return null;
}
