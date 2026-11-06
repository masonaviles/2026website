import { describe, expect, it } from "vitest";
import { splitInline } from "./markdown";

describe("splitInline", () => {
  it("pulls bold out of a sentence", () => {
    expect(splitInline("shipped **mason.os** last year")).toEqual([
      { kind: "text", text: "shipped " },
      { kind: "bold", text: "mason.os" },
      { kind: "text", text: " last year" },
    ]);
  });

  it("does not read bold as two italics", () => {
    expect(splitInline("**AKQA**")).toEqual([{ kind: "bold", text: "AKQA" }]);
  });

  it("handles italics and inline code", () => {
    expect(splitInline("per *Stack snapshot*, see `list_projects`")).toEqual([
      { kind: "text", text: "per " },
      { kind: "italic", text: "Stack snapshot" },
      { kind: "text", text: ", see " },
      { kind: "code", text: "list_projects" },
    ]);
  });

  it("leaves a lone asterisk alone", () => {
    expect(splitInline("2 * 3 = 6")).toEqual([{ kind: "text", text: "2 * 3 = 6" }]);
  });

  it("returns nothing for an empty string", () => {
    expect(splitInline("")).toEqual([]);
  });
});
