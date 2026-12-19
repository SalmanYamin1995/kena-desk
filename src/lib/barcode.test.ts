import { describe, expect, it } from "vitest";
import { code128, ean13CheckDigit, makeEan13 } from "./barcode";
import { SEED_PRODUCTS } from "./seed";

describe("ean13", () => {
  it("computes the check digit", () => {
    expect(ean13CheckDigit("400638133393")).toBe(1);
    expect(makeEan13("400638133393")).toBe("4006381333931");
  });
});

describe("code128", () => {
  it("encodes start, data, checksum and stop as module widths", () => {
    // Set B "A": start(104), 33, checksum (104 + 33) % 103 = 34, stop
    expect(code128("A")).toBe("211214" + "111323" + "131123" + "2331112");
  });
  it("has a well-formed symbol table", () => {
    // Every symbol is 11 modules with an even number of bar modules, and no two are alike.
    const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32));
    const symbols = chars.map((c) => code128(c).slice(6, 12));
    expect(new Set(symbols).size).toBe(95);
    for (const symbol of symbols) {
      const w = [...symbol].map(Number);
      expect(w.reduce((a, b) => a + b)).toBe(11);
      expect((w[0] + w[2] + w[4]) % 2).toBe(0);
    }
  });
  it("rejects characters outside set B", () => {
    expect(() => code128("৳")).toThrow();
  });
});

describe("seed catalogue", () => {
  it("has 20+ products with unique, valid barcodes and SKUs", () => {
    expect(SEED_PRODUCTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(SEED_PRODUCTS.map((p) => p.barcode)).size).toBe(SEED_PRODUCTS.length);
    expect(new Set(SEED_PRODUCTS.map((p) => p.sku)).size).toBe(SEED_PRODUCTS.length);
    for (const p of SEED_PRODUCTS) expect(makeEan13(p.barcode.slice(0, 12))).toBe(p.barcode);
  });
});
