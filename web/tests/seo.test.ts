import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { presets, categories } from "../src/presets";
import { topics, exercisePath, topicPath } from "../seo/content";
import { locales } from "../seo/locales";
import { StudioState } from "../src/state";

const publicDir = join(import.meta.dir, "..", "public");

const expectedPaths = [
  "/",
  "/exercises/",
  ...presets.map((p) => exercisePath(p.id)),
  ...Object.values(topics).map((t) => topicPath(t.slug)),
  ...Object.keys(locales).map((lang) => `/${lang}/`),
];

describe("static SEO and discovery output", () => {
  test("all 44 canonical pages exist with valid metadata, JSON-LD, and internal links", () => {
    expect(expectedPaths.length).toBe(44);
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const canonicals = new Set<string>();

    for (const rel of expectedPaths) {
      const filePath = join(publicDir, rel, "index.html");
      expect(existsSync(filePath)).toBe(true);
      const html = readFileSync(filePath, "utf8");
      expect(html).not.toContain("{{");

      const titleMatch = html.match(/<title>([^<]+)<\/title>/);
      expect(titleMatch).not.toBeNull();
      titles.add(titleMatch![1]);

      const descMatch = html.match(/<meta name="description" content="([^"]+)">/);
      expect(descMatch).not.toBeNull();
      descriptions.add(descMatch![1]);

      const canonMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
      expect(canonMatch).not.toBeNull();
      expect(canonMatch![1]).toBe(`https://mongd.mycsina.xyz${rel}`);
      canonicals.add(canonMatch![1]);

      expect(html).toContain('property="og:image" content="https://mongd.mycsina.xyz/og-card.png"');

      const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/);
      expect(ldMatch).not.toBeNull();
      const parsed = JSON.parse(ldMatch![1]);
      expect(parsed["@context"]).toBe("https://schema.org");

      for (const m of html.matchAll(/href="(\/[^"#?]*)"/g)) {
        const href = m[1];
        const target = href.endsWith("/")
          ? join(publicDir, href, "index.html")
          : join(publicDir, href);
        expect(existsSync(target)).toBe(true);
      }
    }

    expect(titles.size).toBe(44);
    expect(descriptions.size).toBe(44);
    expect(canonicals.size).toBe(44);
  });

  test("sitemap.xml, robots.txt, and llms.txt match the 44 canonical routes", () => {
    const sitemap = readFileSync(join(publicDir, "sitemap.xml"), "utf8");
    const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
    expect(locs.length).toBe(44);
    expect(new Set(locs).size).toBe(44);
    for (const rel of expectedPaths) {
      expect(locs).toContain(`https://mongd.mycsina.xyz${rel}`);
    }

    const robots = readFileSync(join(publicDir, "robots.txt"), "utf8");
    expect(robots).toContain("User-agent: Googlebot");
    expect(robots).toContain("User-agent: OAI-SearchBot");
    expect(robots).toContain("User-agent: Claude-SearchBot");
    expect(robots).toContain("User-agent: PerplexityBot");
    expect(robots).toContain("Sitemap: https://mongd.mycsina.xyz/sitemap.xml");

    const llms = readFileSync(join(publicDir, "llms.txt"), "utf8");
    for (const p of presets) {
      expect(llms).toContain(`https://mongd.mycsina.xyz/exercises/${p.id}/`);
    }
    for (const cat of Object.values(categories)) {
      expect(llms).toContain(cat.name);
    }
  });

  test("binary icon and social preview assets have valid PNG/ICO headers", () => {
    const pngSig = [137, 80, 78, 71, 13, 10, 26, 10];
    for (const name of ["og-card.png", "apple-touch-icon.png"]) {
      const bytes = readFileSync(join(publicDir, name));
      expect(Array.from(bytes.subarray(0, 8))).toEqual(pngSig);
    }
    const ico = readFileSync(join(publicDir, "favicon.ico"));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(1);
  });

  test("StudioState.initialize loads a route preset without creating an undo entry", () => {
    const state = new StudioState((req) => ({
      Ok: {
        scene: {
          version: 1,
          problem: req.problem,
          extent: req.extent,
          visibility_mode: req.visibility_mode,
          vertices: [],
          primitives: [],
          handles: [],
          steps: [],
          measurements: [],
          warnings: [],
          status_summary: "",
          rabattement: null,
        },
      },
    }));
    state.initialize(null, "cone-hyperbola");
    expect(state.exercise.preset).toBe("cone-hyperbola");
    expect(state.kind).toBe("SurfaceSection");
    expect(state.canUndo).toBe(false);
    expect(state.canRedo).toBe(false);
  });
});
