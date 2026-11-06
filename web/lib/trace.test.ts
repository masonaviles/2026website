import { describe, expect, it } from "vitest";
import { summarizeArgs } from "./trace";

describe("summarizeArgs", () => {
  it("renders short arguments in full", () => {
    expect(summarizeArgs({ query: "python experience", limit: 3 })).toBe(
      'query: "python experience" · limit: 3',
    );
  });

  it("skips nulls, which optional tool arguments arrive as", () => {
    expect(summarizeArgs({ stack: "fastapi", role: null, since: undefined })).toBe(
      'stack: "fastapi"',
    );
  });

  it("clips a pasted job description but keeps its real length", () => {
    const jd = "Applied AI Engineer. ".repeat(40);
    const line = summarizeArgs({ job_description: jd });
    expect(line).toContain("Applied AI Engineer.");
    expect(line).toContain(`(${jd.trim().length} chars)`);
    expect(line.length).toBeLessThan(120);
  });

  it("collapses newlines so one row stays one row", () => {
    expect(summarizeArgs({ query: "a\n\nb" })).toBe('query: "a b"');
  });

  it("says so when a tool was called with nothing", () => {
    expect(summarizeArgs({})).toBe("no arguments");
  });
});
