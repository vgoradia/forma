import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import {
  PLUS_CHECKOUT_LOGIN_PATH,
  claimPlusCheckoutAutoStart,
  nextRequestsPlusCheckout,
  resetPlusCheckoutAutoStartForTests,
  runPlusCheckoutResume,
  safeSameOriginPath,
  withoutUpgradeParam,
  type PlusCheckoutClaim,
} from "./plus-checkout";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("Forma Plus checkout resume", () => {
  it("sends a signed-out upgrade through login back to pricing", () => {
    assert.equal(PLUS_CHECKOUT_LOGIN_PATH, "/login?next=%2Fpricing%3Fupgrade%3D1");
    const hook = source("src/hooks/use-forma-plus-checkout.ts");
    assert.match(hook, /safeSameOriginPath\(PLUS_CHECKOUT_RETURN_PATH, "\/home"\)/);
    assert.equal(hook.includes("/login?next=/profile"), false);
    assert.equal(hook.includes("next=/profile"), false);
  });

  it("keeps next on a same-origin path and rejects protocol-relative targets", () => {
    assert.equal(safeSameOriginPath("/pricing?upgrade=1", "/home"), "/pricing?upgrade=1");
    assert.equal(safeSameOriginPath("/scan", "/home"), "/scan");
    assert.equal(safeSameOriginPath("//evil.example", "/home"), "/home");
    assert.equal(safeSameOriginPath("//evil.example/pricing?upgrade=1", "/home"), "/home");
    assert.equal(safeSameOriginPath("/\\evil.example", "/home"), "/home");
    assert.equal(safeSameOriginPath("https://evil.example", "/home"), "/home");
    assert.equal(safeSameOriginPath("pricing", "/home"), "/home");
    assert.equal(safeSameOriginPath(null, "/home"), "/home");
    assert.equal(safeSameOriginPath("", "/scan"), "/scan");

    assert.equal(nextRequestsPlusCheckout("/pricing?upgrade=1"), true);
    assert.equal(nextRequestsPlusCheckout("/pricing?plan=plus&upgrade=1#card"), true);
    assert.equal(nextRequestsPlusCheckout("/pricing"), false);
    assert.equal(nextRequestsPlusCheckout("/pricing?upgrade=0"), false);
    assert.equal(nextRequestsPlusCheckout("//evil.example?upgrade=1"), false);
    assert.equal(nextRequestsPlusCheckout("https://evil.example/?upgrade=1"), false);

    const login = source("src/app/login/login-content.tsx");
    assert.match(login, /safeSameOriginPath/);
    assert.match(login, /nextRequestsPlusCheckout/);
    assert.match(login, /Sign in with Google to continue to Forma Plus checkout/);
    assert.match(source("src/app/auth/callback/route.ts"), /safeSameOriginPath\(searchParams\.get\("next"\), "\/home", origin\)/);
    assert.match(source("src/components/auth-provider.tsx"), /safeSameOriginPath\(redirectTo, "\/home", origin\)/);
  });

  it("rejects open redirects, including control characters browsers ignore", () => {
    const origin = "https://www.shopwithforma.com";
    const fallback = "/home";
    assert.equal(safeSameOriginPath("/pricing?upgrade=1", fallback, origin), "/pricing?upgrade=1");

    const attacks = [
      "/%09/evil.com",
      "/%0A/evil.com",
      "/%0D/evil.com",
      decodeURIComponent("/%09/evil.com"),
      decodeURIComponent("/%0A/evil.com"),
      decodeURIComponent("/%0D/evil.com"),
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "javascript:alert(1)",
    ];
    for (const next of attacks) {
      assert.equal(safeSameOriginPath(next, fallback, origin), fallback, next);
    }

    for (const encoded of ["/%09/evil.com", "/%0A/evil.com", "/%0D/evil.com"]) {
      const fromQuery = new URL(`https://preview.example/login?next=${encoded}`).searchParams.get("next");
      assert.equal(safeSameOriginPath(fromQuery, fallback, origin), fallback, encoded);
    }

    assert.equal(safeSameOriginPath("/foo\\bar", fallback, origin), fallback);
    assert.equal(safeSameOriginPath("/foo\u007fbar", fallback, origin), fallback);
    assert.equal(nextRequestsPlusCheckout("/%09/evil.com?upgrade=1"), false);
    assert.equal(nextRequestsPlusCheckout(decodeURIComponent("/%09/evil.com") + "?upgrade=1"), false);
  });

  it("strips upgrade=1 without dropping other params", () => {
    assert.equal(withoutUpgradeParam("/pricing", "upgrade=1"), "/pricing");
    assert.equal(withoutUpgradeParam("/pricing", "?upgrade=1"), "/pricing");
    assert.equal(withoutUpgradeParam("/pricing", "upgrade=1&ref=producthunt"), "/pricing?ref=producthunt");
    assert.equal(withoutUpgradeParam("/pricing", "ref=producthunt&upgrade=1"), "/pricing?ref=producthunt");
  });

  it("starts checkout once for a signed-in free member and strips the param", async () => {
    const claim: PlusCheckoutClaim = { claimed: false };
    const strips: string[] = [];
    let checkouts = 0;
    let plusFetches = 0;

    const input = {
      pathname: "/pricing",
      upgrade: "1",
      search: "upgrade=1",
      authenticated: true,
      loading: false,
      isPlus: false,
      strip: (href: string) => strips.push(href),
      startCheckout: async () => {
        checkouts += 1;
      },
      redirect: () => {
        throw new Error("free checkout should use startCheckout");
      },
      fetchImpl: (async () => {
        plusFetches += 1;
        return new Response(JSON.stringify({ url: "https://checkout.stripe.com/c/pay_test" }), { status: 200 });
      }) as typeof fetch,
      claim,
    };

    await runPlusCheckoutResume(input);
    await runPlusCheckoutResume(input);

    assert.equal(checkouts, 1);
    assert.equal(plusFetches, 0);
    assert.deepEqual(strips, ["/pricing", "/pricing"]);
    assert.equal(claimPlusCheckoutAutoStart(claim), false);
  });

  it("starts the checkout route once for a Plus member so the portal can open", async () => {
    const claim: PlusCheckoutClaim = { claimed: false };
    const redirected: string[] = [];
    let fetches = 0;
    let freeStarts = 0;

    const input = {
      pathname: "/pricing",
      upgrade: "1",
      search: "upgrade=1&ref=ph",
      authenticated: true,
      loading: false,
      isPlus: true,
      strip: () => {},
      startCheckout: async () => {
        freeStarts += 1;
      },
      redirect: (url: string) => redirected.push(url),
      fetchImpl: (async () => {
        fetches += 1;
        return new Response(JSON.stringify({ url: "https://billing.stripe.com/session/test" }), { status: 200 });
      }) as typeof fetch,
      claim,
    };

    await runPlusCheckoutResume(input);
    await runPlusCheckoutResume(input);

    assert.equal(fetches, 1);
    assert.equal(freeStarts, 0);
    assert.deepEqual(redirected, ["https://billing.stripe.com/session/test"]);
  });

  it("does not start while signed out, loading, off the pricing page, or without the param", async () => {
    resetPlusCheckoutAutoStartForTests();
    let starts = 0;
    const base = {
      pathname: "/pricing",
      upgrade: "1" as string | null,
      search: "upgrade=1",
      authenticated: true,
      loading: false,
      isPlus: false,
      strip: () => {},
      startCheckout: async () => {
        starts += 1;
      },
      redirect: () => {},
      claim: { claimed: false },
    };

    await runPlusCheckoutResume({ ...base, authenticated: false });
    await runPlusCheckoutResume({ ...base, loading: true });
    await runPlusCheckoutResume({ ...base, pathname: "/" });
    await runPlusCheckoutResume({ ...base, upgrade: null, search: "" });
    assert.equal(starts, 0);

    const resume = source("src/components/pricing-upgrade-resume.tsx");
    assert.match(resume, /runPlusCheckoutResume/);
    assert.match(resume, /router\.replace/);
    assert.equal(source("src/components/pricing-plans.tsx").includes("/api/stripe/checkout"), false);
  });
});
