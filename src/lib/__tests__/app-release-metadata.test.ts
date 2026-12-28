import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_RELEASE } from "../app-release";

const root = process.cwd();
const gradle = readFileSync(resolve(root, "android/app/build.gradle"), "utf8");
const workflow = readFileSync(
  resolve(root, ".github/workflows/android-release.yml"),
  "utf8",
);

describe("Android release metadata consistency", () => {
  it("matches the Android application id", () => {
    expect(gradle).toContain(`applicationId "${APP_RELEASE.packageId}"`);
    expect(workflow).toContain(`EXPECTED_PACKAGE: ${APP_RELEASE.packageId}`);
  });

  it("matches versionName and versionCode across source and workflow", () => {
    expect(gradle).toContain(`versionName "${APP_RELEASE.versionName}"`);
    expect(gradle).toMatch(
      new RegExp(`versionCode\\s+${APP_RELEASE.versionCode}\\b`),
    );
    expect(workflow).toContain(
      `EXPECTED_VERSION_NAME: "${APP_RELEASE.versionName}"`,
    );
    expect(workflow).toContain(
      `EXPECTED_VERSION_CODE: "${APP_RELEASE.versionCode}"`,
    );
  });
});
