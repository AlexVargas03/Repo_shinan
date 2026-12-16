import test from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { qrImage, readDesign, passportPath } from "./passport.js";
const id = "73f9ff38-2761-4074-b2c1-313a912b221c";
test("La imagen QR codifica únicamente la URL del diseño", async () => {
  const origin = "https://shinan.onrender.com";
  const png = PNG.sync.read(
    Buffer.from((await qrImage(id, origin)).split(",")[1], "base64"),
  );
  assert.equal(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height).data,
    origin + "/?pasaporte=" + id,
  );
  assert.throws(() => passportPath("abc&redirect=true"));
});
test("El pasaporte descarta obras pendientes y audio privado", async (t) => {
  const endpoint = "https://example.invalid/designs";
  for (const status of ["pending", "rejected", "approved"]) {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json([
        { id, status, voice: "private", voice_permission: false },
      ]),
    );
    const d = await readDesign(id, endpoint, {});
    if (status === "approved") assert.equal(d.voice, null);
    else assert.equal(d, null);
    t.mock.restoreAll();
  }
});
test("El QR de licencia dirige a la verificación y no al pasaporte", async () => {
  const url = "https://shinan.onrender.com";
  const png = PNG.sync.read(
    Buffer.from((await qrImage(id, url, true)).split(",")[1], "base64"),
  );
  assert.equal(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height).data,
    url + "/?licencia=" + id,
  );
});
