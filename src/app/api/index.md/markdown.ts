import { cacheLife } from "next/cache"
import { stegaClean } from "next-sanity"

import { fetchHomepage } from "@/app/(site)/(canvas)/(content)/(home)/sanity"
import { COMPANY_FACTS, formatFactList } from "@/lib/company-facts"
import { SITE_URL } from "@/lib/constants"
import { getMachineProfile } from "@/lib/machine-profile"
import {
  escapeLinkLabel,
  escapeLinkUrl,
  type MarkdownResult,
  NOT_FOUND_MARKDOWN
} from "@/service/markdown/document"
import { recentContentMarkdown } from "@/service/markdown/recent-content"
import { portableTextToMarkdown } from "@/service/sanity/portable-text-to-markdown"

export async function buildIndexMarkdown(): Promise<MarkdownResult> {
  "use cache"
  // Draft mode leaves stega on — strip it from crawler-facing output.
  const [data, recent] = await Promise.all([
    fetchHomepage(),
    recentContentMarkdown()
  ])
  const { homepage } = stegaClean(data)
  if (!homepage) {
    cacheLife("hours")
    return { markdown: NOT_FOUND_MARKDOWN, status: 404 }
  }

  const featuredWork = homepage.featuredProjects?.length
    ? homepage.featuredProjects
        .map((item) => {
          const label = item.title || item.project?.title || "Untitled"
          const slug = item.project?.slug?.current
          const link = slug
            ? `[${label}](${SITE_URL}/showcase/${slug}.md)`
            : label
          return item.excerpt ? `- ${link} — ${item.excerpt}` : `- ${link}`
        })
        .join("\n")
    : null

  const profile = getMachineProfile(homepage)
  const capabilities = profile.capabilities.length
    ? profile.capabilities
        .map((cap) => {
          // Match HTML's title-based filter param (slug isn't used for filtering).
          const lines = [
            `### [${cap.title}](${SITE_URL}/showcase?category=${encodeURIComponent(cap.title)})`
          ]
          if (cap.description) lines.push("", cap.description)
          if (cap.subcategories?.length) {
            lines.push("", ...cap.subcategories.map((s) => `- ${s.title}`))
          }
          return lines.join("\n")
        })
        .join("\n\n")
    : null

  const clients = profile.clients.length
    ? profile.clients
        .map((client) => {
          const label = escapeLinkLabel(client.title)
          return client.website
            ? `[${label}](${escapeLinkUrl(client.website)})`
            : label
        })
        .join(", ")
    : null

  const whatWeDoIntro =
    portableTextToMarkdown(homepage.capabilitiesIntro, {
      baseUrl: SITE_URL
    }) || null
  const hasWhatWeDo = Boolean(whatWeDoIntro || capabilities)
  const hasBody = Boolean(recent || featuredWork || hasWhatWeDo || clients)

  const parts: Array<string | null> = [
    "# basement.studio",
    "",
    portableTextToMarkdown(homepage.introTitle, { baseUrl: SITE_URL }) || null,
    "",
    portableTextToMarkdown(homepage.introSubtitle, { baseUrl: SITE_URL }) ||
      null,
    "",
    hasBody ? "---" : null,
    hasBody ? "" : null,
    recent || null,
    recent ? "" : null,
    featuredWork ? "## Selected Work" : null,
    featuredWork ? "" : null,
    featuredWork,
    featuredWork ? "" : null,
    hasWhatWeDo ? "## What We Do" : null,
    hasWhatWeDo ? "" : null,
    whatWeDoIntro,
    capabilities ? "" : null,
    capabilities,
    capabilities ? "" : null,
    clients ? "## Clients" : null,
    clients ? "" : null,
    clients,
    "",
    "## About basement.studio",
    "",
    COMPANY_FACTS.description,
    "",
    profile.founding,
    "",
    `The studio offers ${formatFactList(profile.services)}.`,
    "",
    `Clients include ${formatFactList(profile.notableClients)}.`,
    "",
    COMPANY_FACTS.awardsSummary,
    "",
    COMPANY_FACTS.geistAttribution,
    "",
    "## Contact",
    "",
    `- General & project inquiries: ${COMPANY_FACTS.contactEmail}`,
    `- New business / sales: ${COMPANY_FACTS.salesEmail}`,
    `- [Contact page](${SITE_URL}/contact.md)`,
    "",
    "## More",
    "",
    `- [Services](${SITE_URL}/services.md)`,
    `- [Showcase](${SITE_URL}/showcase.md)`,
    `- [Blog](${SITE_URL}/blog.md)`,
    `- [People](${SITE_URL}/people.md)`,
    `- [Lab](${SITE_URL}/lab.md)`,
    "- [Ventures](https://basement.ventures/)",
    `- [FAQ](${SITE_URL}/faq.md)`,
    "",
    "---",
    "",
    `[View all content](${SITE_URL}/sitemap.md)`
  ]

  const markdown = parts.filter((part) => part !== null).join("\n")
  return { markdown, status: 200 }
}
