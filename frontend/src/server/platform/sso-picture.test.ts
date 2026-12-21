import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { parseConfig } from "./config";
import { pictureClaim } from "./sso-claims";
import { testConfig } from "./test-config";

// Owner 2026-12-11: the SSO picture is kept only as an https URL or a small inline image; every mail is sent as BAMBAM.

test("SSO picture claim: https URL or small data:image, anything else dropped", () => {
  assert.equal(pictureClaim("https://rmc-sso.cipcloud.net/u/1.png"), "https://rmc-sso.cipcloud.net/u/1.png");
  assert.equal(pictureClaim("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");
  for (const bad of ["", "http://x.test/a.png", "javascript:alert(1)", "https://user:pw@x.test/a.png", "data:text/html;base64,PHA+",
    "data:image/svg+xml;base64,PHN2Zz4=", `data:image/png;base64,${"A".repeat(200_001)}`, "not a url"]) assert.equal(pictureClaim(bad), null, bad);
});

test("mail sender name is always BAMBAM; env gives only the address", () => {
  const smtp = { ...testConfig, SMTP_HOST: "smtp.test", SMTP_PORT: "587" };
  const from = (env: Record<string, string>) => parseConfig({ ...smtp, ...env } as Record<string, string>).email?.from;
  assert.equal(from({ MAIL_FROM_ADDRESS: "system@x.test", MAIL_FROM_NAME: "CPAC Cipcloud" }), '"BAMBAM" <system@x.test>');
  assert.equal(from({ MAIL_FROM: "Other Name <bam@x.test>" }), '"BAMBAM" <bam@x.test>');
  assert.equal(from({ MAIL_FROM: "bam@x.test" }), '"BAMBAM" <bam@x.test>');
});
