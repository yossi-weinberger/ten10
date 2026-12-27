import { describe, expect, it } from "vitest";
import { INSPIRATION_LIBRARY, type InspirationRecord } from "./inspiration-library";

const REQUIRED_KEYS = ["id", "type", "title", "body", "source"] as const;
const OPTIONAL_EN_KEYS = ["title_en", "body_en", "source_en"] as const;

describe("INSPIRATION_LIBRARY", () => {
  it("exports a non-empty array of inspiration records", () => {
    expect(Array.isArray(INSPIRATION_LIBRARY)).toBe(true);
    expect(INSPIRATION_LIBRARY).toHaveLength(75);
  });

  it("gives every record the required string fields", () => {
    for (const record of INSPIRATION_LIBRARY) {
      for (const key of REQUIRED_KEYS) {
        expect(typeof record[key]).toBe("string");
        expect(record[key].length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps unique TN10 ids in ascending order", () => {
    const ids = INSPIRATION_LIBRARY.map((record) => record.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^TN10-\d{4}$/.test(id))).toBe(true);
    expect(ids).toEqual([...ids].sort());
  });

  it("includes English fields on every shipped record", () => {
    for (const record of INSPIRATION_LIBRARY) {
      for (const key of OPTIONAL_EN_KEYS) {
        const value = record[key];
        expect(typeof value).toBe("string");
        expect((value as string).length).toBeGreaterThan(0);
      }
    }
  });

  it("uses known inspiration types only", () => {
    const types = new Set(INSPIRATION_LIBRARY.map((record) => record.type));
    expect(types.size).toBeGreaterThan(1);
    for (const type of types) {
      expect(typeof type).toBe("string");
      expect(type.length).toBeGreaterThan(0);
    }
    expect(types.has("verse")).toBe(true);
  });

  it("matches the InspirationRecord shape for a known sample", () => {
    const sample = INSPIRATION_LIBRARY.find((record) => record.id === "TN10-0002");
    expect(sample).toMatchObject({
      id: "TN10-0002",
      type: "verse",
      title: "ובחנוני נא בזאת",
      source: "מלאכי ג, י",
      title_en: "Test Me now in this",
    } satisfies Partial<InspirationRecord>);
    expect(sample?.body.length).toBeGreaterThan(20);
    expect(sample?.body_en?.length).toBeGreaterThan(20);
  });

  it("does not expose prototype pollution keys on records", () => {
    for (const record of INSPIRATION_LIBRARY) {
      expect(Object.prototype.hasOwnProperty.call(record, "__proto__")).toBe(false);
      expect(Object.keys(record).sort()).toEqual(
        [...REQUIRED_KEYS, ...OPTIONAL_EN_KEYS].sort(),
      );
    }
  });
});
