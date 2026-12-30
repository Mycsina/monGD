import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { deflateSync } from "node:zlib"
import { categories, presets } from "../src/presets"
import { problemType } from "../src/types"
import { content, exercisePath, homeDescription, homeTitle, lastmod, site, topicPath, topics } from "../seo/content"
import { locales } from "../seo/locales"

const template = await Bun.file(join(import.meta.dir, "../templates/studio.html")).text()
const publicDir = join(import.meta.dir, "../public")
const familyEntries = Object.entries(topics) as [keyof typeof categories, typeof topics[keyof typeof topics]][]
const languageEntries = Object.entries(locales)
const presetsById = new Map(presets.map(preset => [preset.id, preset]))
const familyPresets = (kind: keyof typeof categories) => presets.filter(preset => problemType(preset.problem) === kind)

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]!)
const jsonLd = (graph: object[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": graph })
  .replaceAll("<", "\\u003c")
const link = (label: string, href: string, attributes = "") => `<a href="${escape(href)}"${attributes}>${escape(label)}</a>`
const languages = { en: "/exercises/", es: "/es/", pt: "/pt/", fr: "/fr/", de: "/de/", "x-default": "/exercises/" }
const alternateLinks = Object.entries(languages).map(([lang, path]) =>
  `<link rel="alternate" hreflang="${lang}" href="${site + path}">`).join("\n  ")
const languageNav = (label = "Language guides", current = "en") =>
  `<nav class="language-nav" aria-label="${escape(label)}">${Object.entries(languages)
    .filter(([lang]) => lang !== "x-default" && lang !== current)
    .map(([lang, path]) => link(lang.toUpperCase(), path, ` hreflang="${lang}"`)).join(" · ")}</nav>`

function validateContent() {
  if (presets.length !== 28 || presetsById.size !== presets.length || Object.keys(content).length !== presets.length) {
    throw new Error("Expected editorial content for exactly 28 unique presets")
  }
  if (familyEntries.length !== 10 || Object.keys(categories).length !== 10 || languageEntries.length !== 4) {
    throw new Error("Expected exactly 10 topics and four localized guides")
  }
  for (const [kind, topic] of familyEntries) {
    if (!Object.hasOwn(categories, kind) || !familyPresets(kind).length || !/^[a-z0-9-]+$/.test(topic.slug)) {
      throw new Error(`Invalid or empty topic: ${kind}`)
    }
    for (const [lang, locale] of languageEntries) {
      if (!locale.families[kind]) throw new Error(`Missing ${lang} heading for ${kind}`)
    }
  }
  for (const { id } of presets) {
    const exercise = content[id]
    if (!Object.hasOwn(content, id) || !/^[a-z0-9-]+$/.test(id)) throw new Error(`Missing or invalid exercise: ${id}`)
    if (exercise.description.length < 130 || exercise.description.length > 160) {
      throw new Error(`Description for ${id} is ${exercise.description.length} characters (expected 130–160)`)
    }
    if (exercise.related.length < 2 || exercise.related.length > 4
      || new Set(exercise.related).size !== exercise.related.length
      || exercise.related.some(related => related === id || !presetsById.has(related))) {
      throw new Error(`Invalid related exercises for ${id}`)
    }
  }
}

interface Page {
  path: string
  title: string
  description: string
  graph: object[]
  lastmod: string
}

const pages = new Map<string, { page: Page; html: string }>()
const titles = new Set<string>()
const descriptions = new Set<string>()
function addPage(page: Page, html: string) {
  const canonical = site + page.path
  if (pages.has(canonical) || titles.has(page.title) || descriptions.has(page.description)) {
    throw new Error(`Duplicate canonical, title or description: ${canonical}`)
  }
  if (/\{\{[^{}]+\}\}/.test(html)) throw new Error(`Unfilled template token on ${canonical}`)
  pages.set(canonical, { page, html })
  titles.add(page.title)
  descriptions.add(page.description)
}

const breadcrumb = (...items: [name: string, path: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: ([["monGD", "/"], ...items] as [string, string][]).map(([name, path], index) => ({
    "@type": "ListItem", position: index + 1, name, item: site + path,
  })),
})

const itemList = (items: readonly { id: string; name: string }[]) => ({
  "@type": "ItemList",
  itemListElement: items.map(({ id, name }, index) => ({
    "@type": "ListItem", position: index + 1, name, url: site + exercisePath(id),
  })),
})

const learningResource = (path: string, name: string, description: string, learningResourceType: string, inLanguage = "en") => ({
  "@type": "LearningResource", name, description, learningResourceType, inLanguage, url: site + path,
  dateModified: lastmod, isAccessibleForFree: true, isPartOf: { "@id": site + "/#studio" },
})

function studio(page: Page, id: string) {
  const preset = presetsById.get(id)!
  const kind = problemType(preset.problem)
  const category = categories[kind]
  const exercise = content[id]
  const guide = `<p>${escape(exercise.explanation)}</p>
          <h3>Related exercises</h3>
          <ul>${exercise.related.map(related => `<li>${link(presetsById.get(related)!.name, exercisePath(related))}</li>`).join("")}</ul>
          <p>${link(category.name, topicPath(topics[kind].slug))}</p>
          <p>${link(`Browse all ${presets.length} exercises`, "/exercises/")}</p>
          ${languageNav()}`
  const tokens: Record<string, string> = {
    TITLE: escape(page.title), DESCRIPTION: escape(page.description), CANONICAL: escape(site + page.path),
    OG_TITLE: escape(page.title), OG_DESCRIPTION: escape(page.description), JSON_LD: jsonLd(page.graph),
    PRESET_ID: escape(id), CATEGORY_NAME: escape(category.name), EXERCISE_NAME: escape(preset.name),
    EXERCISE_DESCRIPTION: escape(category.description), GUIDE_HTML: guide,
    NOSCRIPT_HTML: `<div class="stage-note"><p>The drafting canvas requires JavaScript. ${link("Browse the curriculum", "/exercises/")} to read the construction methods.</p></div>`,
  }
  addPage(page, template.replace(/\{\{([A-Z_]+)\}\}/g, (token, key: string) => tokens[key] ?? token))
}

function editorial(page: Page, options: {
  heading: string; main: string; lang?: string; navLabel?: string; studioLabel?: string; alternates?: boolean
}) {
  const { heading, main, lang = "en", navLabel, studioLabel = "Open studio", alternates } = options
  const url = escape(site + page.path)
  const title = escape(page.title)
  const description = escape(page.description)
  const image = site + "/og-card.png"
  const alt = "Monge projection drawing with plan and elevation aligned across a ground line"
  addPage(page, `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#FAF9F5">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  ${alternates ? alternateLinks : ""}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/styles.css">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="monGD">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${alt}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:image:alt" content="${alt}">
  <script type="application/ld+json">${jsonLd(page.graph)}</script>
</head>
<body class="editorial">
  <header class="editorial-header">
    <a class="wordmark" href="/" aria-label="monGD">mon<span>GD</span></a>
    ${link(studioLabel, "/")}
  </header>
  <main class="editorial-sheet">
    <h1>${escape(heading)}</h1>
    ${main}
  </main>
  <footer class="editorial-footer">${languageNav(navLabel, lang)}</footer>
</body>
</html>
`)
}

const exerciseList = (items: readonly { id: string; name: string }[], summaries = true) =>
  `<ul class="curriculum-list">${items.map(({ id, name }) =>
    `<li>${link(name, exercisePath(id), summaries ? "" : ' hreflang="en" lang="en"')}${summaries ? `<p>${escape(content[id].description)}</p>` : ""}</li>`).join("\n")}</ul>`

validateContent()
studio({
  path: "/", title: homeTitle, description: homeDescription, lastmod,
  graph: [
    { "@type": "WebApplication", "@id": site + "/#studio", name: "monGD", url: site + "/", description: homeDescription,
      applicationCategory: "EducationalApplication", operatingSystem: "Web browser", isAccessibleForFree: true,
      browserRequirements: "JavaScript and WebAssembly", offers: { "@type": "Offer", price: 0, priceCurrency: "USD" } },
    { "@type": "SoftwareSourceCode", name: "monGD", codeRepository: "https://github.com/Mycsina/monGD",
      programmingLanguage: ["Blood", "WebAssembly", "TypeScript"], targetProduct: { "@id": site + "/#studio" } },
  ],
}, "four-quadrant")

editorial({
  path: "/exercises/", title: "Descriptive Geometry Exercises in Monge Projection | monGD", lastmod,
  description: "Browse 28 interactive Monge projection exercises on line traces, plane intersections, true shape, conic sections, cast shadows and more.",
  graph: [itemList(familyEntries.flatMap(([kind]) => familyPresets(kind))), breadcrumb(["Exercises", "/exercises/"])],
}, {
  heading: "Monge Projection Exercises", alternates: true,
  main: `<p class="editorial-intro">Work through 28 descriptive geometry exercises in plan and elevation. Open an exercise to change its givens and unfold the sheet to see the same construction in space.</p>
    <div class="curriculum-grid">${familyEntries.map(([kind, topic]) => `<section class="curriculum-family">
      <h2>${link(categories[kind].name, topicPath(topic.slug))}</h2>
      ${exerciseList(familyPresets(kind))}
    </section>`).join("\n")}</div>`,
})

for (const { id, name } of presets) {
  const exercise = content[id]
  const path = exercisePath(id)
  studio({
    ...exercise, path,
    graph: [learningResource(path, name, exercise.explanation, "Interactive exercise"),
      breadcrumb(["Exercises", "/exercises/"], [name, path])],
  }, id)
}

for (const [kind, topic] of familyEntries) {
  const path = topicPath(topic.slug)
  const heading = categories[kind].name
  const exercises = familyPresets(kind)
  editorial({
    ...topic, path,
    graph: [learningResource(path, heading, topic.overview, "Topic guide"), itemList(exercises),
      breadcrumb(["Exercises", "/exercises/"], [heading, path])],
  }, {
    heading,
    main: `<p class="editorial-intro">${escape(topic.overview)}</p>
      <section class="curriculum-family"><h2>Interactive exercises</h2>${exerciseList(exercises)}</section>
      <nav class="related-topics" aria-label="Related topics"><h2>Related topics</h2><ul>${familyEntries
        .filter(([other]) => other !== kind)
        .map(([other, related]) => `<li>${link(categories[other].name, topicPath(related.slug))}</li>`).join("")}</ul>
        ${link("Browse all exercises", "/exercises/")}</nav>`,
  })
}

for (const [lang, locale] of languageEntries) {
  const path = `/${lang}/`
  editorial({
    ...locale, path, lastmod,
    graph: [learningResource(path, locale.heading, locale.description, "Curriculum guide", lang),
      itemList(familyEntries.flatMap(([kind]) => familyPresets(kind)))],
  }, {
    heading: locale.heading, lang, navLabel: locale.languages, studioLabel: locale.studio, alternates: true,
    main: `<div class="editorial-intro">${locale.intro.map(paragraph => `<p>${escape(paragraph)}</p>`).join("\n")}</div>
      <h2 class="curriculum-heading">${escape(locale.curriculum)}</h2>
      <div class="curriculum-grid">${familyEntries.map(([kind, topic]) => `<section class="curriculum-family">
        <h3>${escape(locale.families[kind])}</h3>
        ${exerciseList(familyPresets(kind), false)}
        ${link(locale.topic, topicPath(topic.slug), ' hreflang="en"')}
      </section>`).join("\n")}</div>`,
  })
}

if (pages.size !== 44) throw new Error(`Expected 44 canonical pages, got ${pages.size}`)
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Array.from(pages, ([url, { page }]) => `  <url><loc>${escape(url)}</loc><lastmod>${page.lastmod}</lastmod></url>`).join("\n")}
</urlset>
`
const crawlers = ["Googlebot", "Bingbot", "OAI-SearchBot", "Claude-SearchBot", "ClaudeBot", "PerplexityBot", "Applebot", "DuckDuckBot", "*"]
const robots = crawlers.map(crawler => `User-agent: ${crawler}\nAllow: /\n`).join("\n") + `\nSitemap: ${site}/sitemap.xml\n`
const llms = `# monGD

> Free interactive descriptive geometry curriculum and Monge projection drafting studio.

[Studio](${site}/) · [Curriculum](${site}/exercises/) · [Source code](https://github.com/Mycsina/monGD)

## URL conventions

- \`/exercises/<id>/\` opens the interactive exercise in its default state.
- \`/exercises/<id>/#exercise=…\` restores a customized exercise and view. Canonical URLs omit the share fragment.
- \`/topics/<slug>/\` explains the geometric method and links to the exercises.
- Localized curricula: ${languageEntries.map(([lang]) => `[${lang}](${site}/${lang}/)`).join(", ")}.

## Architecture

A geometry engine written in Blood and compiled to WebAssembly solves constructions and evaluates projection frames. TypeScript handles the controls and renders the plan, elevation and folded space views with Canvas. Static HTML provides the curriculum and exercise guidance before the engine runs.

${familyEntries.map(([kind, topic]) => `## ${categories[kind].name}

[Method: ${categories[kind].name}](${site + topicPath(topic.slug)}) — ${topic.description}

${familyPresets(kind).map(({ id, name }) => `- [${name}](${site + exercisePath(id)}) — ${content[id].description}`).join("\n")}`).join("\n\n")}
`

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="12" fill="#FAF9F5"/>
  <path d="M13 18 51 9V32H13Z" fill="#3455B8"/>
  <path d="M13 32H51L43 50 5 55Z" fill="#087F8C"/>
  <path d="M13 32H51" stroke="#202733" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M31 22V42" stroke="#FAF9F5" stroke-width="1.5" stroke-dasharray="2 2"/>
  <circle cx="31" cy="22" r="3.5" fill="#C45316" stroke="#FAF9F5" stroke-width="1.5"/>
</svg>
`
const manifest = {
  name: "monGD — Monge Projection Studio", short_name: "monGD", start_url: "/", scope: "/",
  display: "standalone", background_color: "#FAF9F5", theme_color: "#FAF9F5",
  icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
    { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
}

function png(width: number, height: number, pixel: (x: number, y: number) => number) {
  const stride = 1 + width * 3
  const pixels = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels.writeUIntBE(pixel(x + 0.5, y + 0.5), y * stride + 1 + x * 3, 3)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  function chunk(type: string, data = new Uint8Array()) {
    const result = Buffer.alloc(data.length + 12)
    result.writeUInt32BE(data.length, 0)
    result.write(type, 4, "ascii")
    result.set(data, 8)
    result.writeUInt32BE(Bun.hash.crc32(result.subarray(4, -4)), result.length - 4)
    return result
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(pixels)), chunk("IEND")])
}

const paper = 0xfaf9f5
const ink = 0x202733
const cobalt = 0x3455b8
const teal = 0x087f8c
const vermilion = 0xc45316

function icon(size: number) {
  return png(size, size, (px, py) => {
    const x = px * 64 / size
    const y = py * 64 / size
    const dot = Math.hypot(x - 31, y - 22)
    if (dot <= 4.25) return dot <= 2.75 ? vermilion : paper
    if (x >= 13 && x <= 51 && Math.abs(y - 32) <= 1.25) return ink
    if (Math.abs(x - 31) <= 0.75 && y > 22 && y < 42 && y % 4 < 2) return paper
    if (x >= 13 && x <= 51 && y <= 32 && y >= 18 - (x - 13) * 9 / 38) return cobalt
    if (y >= 32 && x >= 13 - (y - 32) * 8 / 23 && x <= 51 - (y - 32) * 8 / 18 && y <= 55 - (x - 5) * 5 / 38) return teal
    return paper
  })
}

function faviconIco() {
  const image = icon(32)
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header[6] = header[7] = 32
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(24, 12)
  header.writeUInt32LE(image.length, 14)
  header.writeUInt32LE(header.length, 18)
  return Buffer.concat([header, image])
}

type Point = readonly [number, number]
function distanceToSegment(x: number, y: number, [ax, ay]: Point, [bx, by]: Point) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

function socialCard() {
  const elevation = [[295, 243], [590, 109], [916, 220]] as const
  const plan = [[295, 462], [590, 407], [916, 516]] as const
  return png(1200, 630, (x, y) => {
    for (const points of [elevation, plan]) {
      for (let i = 0; i < points.length; i++) {
        const [px, py] = points[i]
        const radius = Math.hypot(x - px, y - py)
        if (radius < 9) return vermilion
        if (radius < 13) return paper
        if (distanceToSegment(x, y, points[i], points[(i + 1) % points.length]) < 2.5) {
          return points === elevation ? cobalt : teal
        }
      }
    }
    if (y > 312 && y < 317 && x > 105 && x < 1095) return ink
    for (let i = 0; i < elevation.length; i++) {
      if (Math.abs(x - elevation[i][0]) < 1 && y > elevation[i][1] && y < plan[i][1] && y % 13 < 7) return 0x929aa4
    }
    if (x > 65 && x < 1135 && y > 52 && y < 578 && (x % 28 < 1 || y % 28 < 1)) return 0xe9e5db
    return paper
  })
}

async function write(path: string, data: string | Uint8Array) {
  const target = join(publicDir, path)
  await mkdir(dirname(target), { recursive: true })
  await Bun.write(target, data)
}

const writes: Promise<void>[] = [
  ...Array.from(pages.values(), ({ page, html }) => write(page.path + "index.html", html)),
  write("robots.txt", robots), write("sitemap.xml", sitemap), write("llms.txt", llms),
  write("favicon.svg", favicon), write("site.webmanifest", JSON.stringify(manifest, null, 2) + "\n"),
  write("favicon.ico", faviconIco()), write("apple-touch-icon.png", icon(180)),
]
if (!existsSync(join(publicDir, "og-card.png"))) {
  writes.push(write("og-card.png", socialCard()))
}
await Promise.all(writes)
console.log(`Generated ${pages.size} canonical monGD pages and discovery assets`)
