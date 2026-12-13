/**
 * Build-time static snapshot of the public /landing page.
 *
 * The app is a client-rendered SPA, so crawlers that do not run JavaScript only get the empty
 * index.html shell. At the end of a web build this module turns public/locales/{he,en}/landing.json
 * (the same copy the React page renders) into dist/landing/index.html: the normal index.html plus
 * page-specific head tags, schema.org JSON-LD, and plain semantic HTML inside #root.
 *
 * The static markup sits under the fixed pre-loader overlay and is discarded when React's
 * createRoot renders into #root, so users never see it and hydration is not involved.
 *
 * Only facts that already appear in the landing copy are used. Testimonials, stats counters and
 * the rabbi endorsement placeholders are deliberately left out.
 */

export const SITE_URL = "https://ten10-app.com";
export const LANDING_PATH = "/landing";
export const INSTITUTE_URL = "https://veahavta-kamocha.org/";
const SUPPORT_EMAIL = "support@ten10-app.com";
const LOGO_URL = `${SITE_URL}/icon-512.png`;
/** 1200x630 share preview (public/og-image.png), used by "/" and /landing. */
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;
/** The untouched SPA shell that every route except "/" and /landing falls back to (see planStaticPages). */
export const APP_SHELL_FILE = "app-shell.html";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type LandingLocale = { [key: string]: Json };

interface LandingContent {
  title: string;
  description: string;
  hero: { tagline: string; subtitle: string };
  features: {
    title: string;
    subtitle: string;
    items: { key: string; title: string; description: string }[];
  };
  platforms: {
    title: string;
    subtitle: string;
    transferNote: string;
    web: { title: string; subtitle: string; features: string[] };
    desktop: { title: string; subtitle: string; features: string[] };
  };
  about: {
    title: string;
    partnershipTitle: string;
    partnershipDescription: string;
    instituteName: string;
  };
  faq: { title: string; items: { question: string; answer: string }[] };
  downloadComingSoon: string;
}

function node(root: Json | undefined, path: string): Json {
  let current: Json | undefined = root;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object") {
      throw new Error(`landing snapshot: missing "${path}" in landing.json`);
    }
    current = Array.isArray(current)
      ? current[Number(part)]
      : (current as { [key: string]: Json })[part];
  }
  if (current === undefined) {
    throw new Error(`landing snapshot: missing "${path}" in landing.json`);
  }
  return current;
}

function str(locale: LandingLocale, path: string): string {
  const value = node(locale, path);
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`landing snapshot: "${path}" is not a non-empty string`);
  }
  return value;
}

function strList(locale: LandingLocale, path: string): string[] {
  const value = node(locale, path);
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new Error(`landing snapshot: "${path}" is not a string list`);
  }
  return value as string[];
}

function objectKeys(locale: LandingLocale, path: string): string[] {
  const value = node(locale, path);
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`landing snapshot: "${path}" is not an object`);
  }
  return Object.keys(value);
}

/** The subset of the landing copy that the JSON-LD graph uses. */
export interface LandingJsonLdSource {
  description: string;
  faq: { items: { question: string; answer: string }[] };
}

export function readLandingJsonLdSource(locale: LandingLocale): LandingJsonLdSource {
  const faqItems = node(locale, "faq.items");
  if (!Array.isArray(faqItems)) {
    throw new Error('landing snapshot: "faq.items" is not a list');
  }
  return {
    description: str(locale, "meta.description"),
    faq: {
      items: faqItems.map((_, index) => ({
        question: str(locale, `faq.items.${index}.question`),
        answer: str(locale, `faq.items.${index}.answer`),
      })),
    },
  };
}

/** Keys under features.items, in the order the landing page lists them. */
export function landingFeatureKeys(locale: LandingLocale): string[] {
  return objectKeys(locale, "features.items");
}

export function readLandingContent(locale: LandingLocale): LandingContent {
  const faqCount = (node(locale, "faq.items") as Json[]).length;
  return {
    title: str(locale, "meta.title"),
    description: str(locale, "meta.description"),
    hero: {
      tagline: str(locale, "hero.tagline"),
      subtitle: str(locale, "hero.subtitle"),
    },
    features: {
      title: str(locale, "features.title"),
      subtitle: str(locale, "features.subtitle"),
      items: landingFeatureKeys(locale).map((key) => ({
        key,
        title: str(locale, `features.items.${key}.title`),
        description: str(locale, `features.items.${key}.description`),
      })),
    },
    platforms: {
      title: str(locale, "platforms.title"),
      subtitle: str(locale, "platforms.subtitle"),
      transferNote: str(locale, "platforms.transferNote"),
      web: {
        title: str(locale, "platforms.web.title"),
        subtitle: str(locale, "platforms.web.subtitle"),
        features: strList(locale, "platforms.web.features"),
      },
      desktop: {
        title: str(locale, "platforms.desktop.title"),
        subtitle: str(locale, "platforms.desktop.subtitle"),
        features: strList(locale, "platforms.desktop.features"),
      },
    },
    about: {
      title: str(locale, "about.title"),
      partnershipTitle: str(locale, "about.partnership.title"),
      partnershipDescription: str(locale, "about.partnership.description"),
      instituteName: str(locale, "about.partnership.institute"),
    },
    faq: {
      title: str(locale, "faq.title"),
      items: Array.from({ length: faqCount }, (_, index) => ({
        question: str(locale, `faq.items.${index}.question`),
        answer: str(locale, `faq.items.${index}.answer`),
      })),
    },
    downloadComingSoon: str(locale, "download.comingSoon"),
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderList(items: string[]): string {
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function renderLanguageBlock(
  lang: "he" | "en",
  dir: "rtl" | "ltr",
  content: LandingContent
): string {
  const { hero, features, platforms, about, faq } = content;
  // One h1 per page: the Hebrew title. The English title is a plain paragraph.
  const titleTag = lang === "he" ? "h1" : "p";
  return [
    `<div lang="${lang}" dir="${dir}">`,
    `<${titleTag}>${escapeHtml(content.title)}</${titleTag}>`,
    `<p>${escapeHtml(hero.tagline)}</p>`,
    `<p>${escapeHtml(hero.subtitle)}</p>`,
    `<section><h2>${escapeHtml(features.title)}</h2><p>${escapeHtml(features.subtitle)}</p><ul>`,
    ...features.items.map(
      (item) =>
        `<li><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></li>`
    ),
    `</ul></section>`,
    `<section><h2>${escapeHtml(platforms.title)}</h2><p>${escapeHtml(platforms.subtitle)}</p>`,
    `<h3>${escapeHtml(platforms.desktop.title)}</h3><p>${escapeHtml(platforms.desktop.subtitle)}</p>${renderList(platforms.desktop.features)}`,
    `<h3>${escapeHtml(platforms.web.title)}</h3><p>${escapeHtml(platforms.web.subtitle)}</p>${renderList(platforms.web.features)}`,
    `<p>${escapeHtml(platforms.transferNote)}</p><p>${escapeHtml(content.downloadComingSoon)}</p></section>`,
    `<section><h2>${escapeHtml(about.title)}</h2><h3>${escapeHtml(about.partnershipTitle)}</h3><p>${escapeHtml(about.partnershipDescription)}</p>`,
    `<p><a href="${INSTITUTE_URL}">${escapeHtml(about.instituteName)}</a></p></section>`,
    `<section><h2>${escapeHtml(faq.title)}</h2>`,
    ...faq.items.map(
      (item) =>
        `<h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p>`
    ),
    `<p><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p></section>`,
    `</div>`,
  ].join("\n");
}

export function renderLandingBody(
  he: LandingContent,
  en: LandingContent
): string {
  return `<main data-static-snapshot="landing">\n${renderLanguageBlock("he", "rtl", he)}\n${renderLanguageBlock("en", "ltr", en)}\n</main>`;
}

function faqPageNode(
  pageUrl: string,
  lang: "he" | "en",
  faq: LandingJsonLdSource["faq"]
): Json {
  return {
    "@type": "FAQPage",
    "@id": `${pageUrl}#faq-${lang}`,
    url: pageUrl,
    inLanguage: lang,
    mainEntity: faq.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

/** schema.org graph: Organization, SoftwareApplication and one FAQPage per language (he, en). */
export function buildLandingJsonLd(
  he: LandingJsonLdSource,
  en: LandingJsonLdSource
): Json {
  const pageUrl = `${SITE_URL}${LANDING_PATH}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Ten10",
        url: SITE_URL,
        logo: LOGO_URL,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: SUPPORT_EMAIL,
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#software`,
        name: "Ten10",
        url: pageUrl,
        description: he.description,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Windows, Web",
        isAccessibleForFree: true,
        inLanguage: ["he", "en"],
        image: LOGO_URL,
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      faqPageNode(pageUrl, "he", he.faq),
      faqPageNode(pageUrl, "en", en.faq),
    ],
  };
}

/** JSON for an inline <script>: "<" is escaped so the content can never close the tag. */
export function serializeJsonLd(data: Json): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function replaceOnce(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) {
    throw new Error(`landing snapshot: index.html no longer matches ${pattern}`);
  }
  return html.replace(pattern, () => replacement);
}

function metaTag(attr: "name" | "property", key: string, content: string): string {
  return `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
}

/** Turns the built index.html shell into the /landing snapshot page. */
export function renderLandingHtml(
  indexHtml: string,
  heLocale: LandingLocale,
  enLocale: LandingLocale
): string {
  const he = readLandingContent(heLocale);
  const en = readLandingContent(enLocale);
  const pageUrl = `${SITE_URL}${LANDING_PATH}`;

  let html = indexHtml;
  html = replaceOnce(html, /<html lang="en">/, '<html lang="he" dir="rtl">');
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(he.title)}</title>`);
  html = replaceOnce(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    metaTag("name", "description", he.description)
  );
  html = replaceOnce(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    metaTag("property", "og:title", he.title)
  );
  html = replaceOnce(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    metaTag("property", "og:description", he.description)
  );
  html = replaceOnce(
    html,
    /<meta property="og:image" content="[^"]*" \/>/,
    [
      metaTag("property", "og:image", OG_IMAGE_URL),
      '<meta property="og:image:type" content="image/png" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
    ].join("\n    ")
  );
  html = replaceOnce(
    html,
    /<meta property="og:url" content="[^"]*" \/>/,
    metaTag("property", "og:url", pageUrl)
  );
  html = replaceOnce(
    html,
    /<meta\s+property="twitter:title"\s+content="[^"]*"\s*\/>/,
    metaTag("property", "twitter:title", he.title)
  );
  html = replaceOnce(
    html,
    /<meta\s+property="twitter:description"\s+content="[^"]*"\s*\/>/,
    metaTag("property", "twitter:description", he.description)
  );
  html = replaceOnce(
    html,
    /<meta property="twitter:image" content="[^"]*" \/>/,
    metaTag("property", "twitter:image", OG_IMAGE_URL)
  );
  html = replaceOnce(
    html,
    /<\/head>/,
    `<link rel="canonical" href="${pageUrl}" />\n    <script type="application/ld+json">${serializeJsonLd(buildLandingJsonLd(he, en))}</script>\n  </head>`
  );
  html = replaceOnce(
    html,
    /<div id="root"><\/div>/,
    `<div id="root">\n${renderLandingBody(he, en)}\n</div>`
  );
  return html;
}

/**
 * The static HTML files of a web build, keyed by path inside dist/.
 *
 * Vercel serves a file before it applies rewrites, so "/" can only differ from the other app
 * routes if it is its own file. "/" and /landing get the landing snapshot (the same bytes for
 * every visitor, canonical /landing); every other route falls back to the untouched SPA shell,
 * which vercel.json rewrites to APP_SHELL_FILE.
 */
export function planStaticPages(
  indexHtml: string,
  heLocale: LandingLocale,
  enLocale: LandingLocale
): Record<string, string> {
  const snapshot = renderLandingHtml(indexHtml, heLocale, enLocale);
  return {
    "index.html": snapshot,
    [`${LANDING_PATH.slice(1)}/index.html`]: snapshot,
    [APP_SHELL_FILE]: indexHtml,
  };
}
