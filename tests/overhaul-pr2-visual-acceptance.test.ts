import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const REDESIGNED_SCREENS = [
  "src/pages/Index.tsx",
  "src/pages/Today.tsx",
  "src/pages/AICompanion.tsx",
  "src/pages/Auth.tsx",
  "src/pages/rooms/BookRoom.tsx",
  "src/pages/rooms/PracticeRoom.tsx",
  "src/pages/rooms/ProgressRoom.tsx",
  "src/components/navigation/PrimaryNav.tsx",
] as const;

describe("Overhaul PR 2 — Warm Dawn Sanctuary visual and mobile UI", () => {
  it("1. Design tokens use the warm charcoal, cream, and terracotta sanctuary palette", () => {
    const css = read("src/index.css");
    const tailwind = read("tailwind.config.ts");
    const html = read("index.html");

    expect(css).toContain("#141210");
    expect(css).toContain("#1d1a17");
    expect(css).toContain("#25211d");
    expect(css).toContain("#f6f1ea");
    expect(css).toContain("#b8afa4");
    expect(css).toContain("#d97742");
    expect(css).toContain("Fraunces");
    expect(css).toContain("line-height: 1.6");
    expect(css).toContain("font-size: 16px");

    expect(tailwind).toContain("canvas: '#141210'");
    expect(tailwind).toContain("Fraunces");
    expect(tailwind).toContain("Source Sans 3");
    expect(html).toContain("Fraunces");
    expect(html).toContain("Source+Sans+3");
  });

  it("2. Core screens leave the old gray-950 / neon-orange template behind", () => {
    for (const file of REDESIGNED_SCREENS) {
      const source = read(file);
      expect(source, file).not.toContain("gray-950");
      expect(source, file).not.toContain("slate-950");
      expect(source, file).not.toContain("bg-orange-500");
      expect(source, file).toMatch(/bg-canvas|#141210|#1D1A17/);
    }
  });

  it("3. Landing, Today, Companion, and nav keep existing labels, test ids, and tap targets", () => {
    const landing = read("src/pages/Index.tsx");
    const today = read("src/pages/Today.tsx");
    const companion = read("src/pages/AICompanion.tsx");
    const nav = read("src/components/navigation/PrimaryNav.tsx");

    expect(landing).toContain("Talk to Phoenix");
    expect(landing).toContain('data-testid="landing-try-phoenix"');
    expect(landing).toContain("No account needed. Check in on how your head feels.");
    expect(landing).toContain("Content is not medical advice");

    expect(today).toContain("Your one step");
    expect(today).toContain("Talk to Phoenix");
    expect(today).toContain("min-h-[56px]");
    expect(today.indexOf("Your one step")).toBeLessThan(today.indexOf("Talk to Phoenix"));

    expect(companion).toContain('data-testid="companion-composer"');
    expect(companion).toContain("5.75rem");
    expect(companion).toContain('data-testid="more-from-phoenix-menu"');
    expect(companion).toContain("Past chats");
    expect(companion).toContain("New chat");

    expect(nav).toContain('data-testid="primary-nav"');
    expect((nav.match(/to: "/g) || []).length).toBe(5);
    expect(nav).toContain("safe-area-pb");
  });
});
