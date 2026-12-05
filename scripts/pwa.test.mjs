import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const publicDir = new URL("../public/", import.meta.url);

test("the installed game opens at Camp and ships the advertised launcher icons", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.webmanifest", publicDir), "utf8"));
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");

  for (const size of ["192x192", "512x512"]) {
    assert.ok(manifest.icons.some(icon => icon.sizes === size && icon.purpose === "any"));
  }
  assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"));

  const appleIcon = { src: "/icons/apple-touch-icon.png", sizes: "180x180" };
  for (const { src, sizes } of [...manifest.icons, appleIcon]) {
    assert.match(src, /^\/icons\/[\w-]+\.png$/);
    const png = await readFile(new URL(src.slice(1), publicDir));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], src);
    assert.equal(png.toString("ascii", 12, 16), "IHDR", src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});
