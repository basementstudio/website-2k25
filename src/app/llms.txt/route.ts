import * as Sentry from "@sentry/nextjs"
import { stegaClean } from "next-sanity"

import { fetchHomepage } from "@/app/(site)/(canvas)/(content)/(home)/sanity"
import { COMPANY_FACTS, formatFactList } from "@/lib/company-facts"
import { SITE_URL } from "@/lib/constants"
import { getMachineProfile } from "@/lib/machine-profile"
import { extractPlainText } from "@/lib/structured-data/extract-text"
import { escapeLinkLabel } from "@/service/markdown/document"
import { recentContentMarkdown } from "@/service/markdown/recent-content"
import { fetchOrganizationData } from "@/service/sanity/organization"

export async function GET() {
  const [data, { social }, recent] = await Promise.all([
    fetchHomepage().catch((error) => {
      Sentry.captureException(error)
      return null
    }),
    fetchOrganizationData(),
    recentContentMarkdown()
  ])
  const homepage = data ? stegaClean(data.homepage) : null
  const profile = getMachineProfile(homepage)
  const tagline = extractPlainText(homepage?.introTitle)
  const profiles = [
    ["X", social.twitter],
    ["Instagram", social.instagram],
    ["GitHub", social.github],
    ["LinkedIn", social.linkedIn]
  ].flatMap(([label, url]) => (url ? [`- [${label}](${url})`] : []))
  const projects = (homepage?.featuredProjects ?? []).flatMap((item) => {
    const slug = item.project?.slug?.current
    const title = item.title || item.project?.title
    return slug && title
      ? [`- [${escapeLinkLabel(title)}](${SITE_URL}/showcase/${slug}.md)`]
      : []
  })
  const highlights = [
    recent,
    projects.length ? `## Selected work\n\n${projects.join("\n")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n")

  const text = `# ${COMPANY_FACTS.name}

> ${COMPANY_FACTS.description} ${profile.founding} ${COMPANY_FACTS.geistAttribution}
${tagline ? `\n${tagline}` : ""}

The studio offers ${formatFactList(profile.services)}. Clients include ${formatFactList(profile.notableClients)}.

## Key pages

- [Home](${SITE_URL}/index.md) — Studio profile, featured work, capabilities and full client list.
- [Machine view](${SITE_URL}/ai/home) — Plain HTML with links to the rest of the machine site.
- [Services](${SITE_URL}/services.md) — Services, ventures and awards.
- [Showcase](${SITE_URL}/showcase.md) — Projects and case studies.
- [Blog](${SITE_URL}/blog.md) — Articles from the studio.
- [People](${SITE_URL}/people.md) — Team, values and open positions.
- [FAQ](${SITE_URL}/faq.md) — Services, clients, technologies and how to hire the studio.
- [Contact](${SITE_URL}/contact) — Project inquiry form.
- [Basement Ventures](https://basement.ventures/) — Early-stage venture studio.
${highlights ? `\n${highlights}\n` : ""}
## Lab and experiments

- [Lab](${SITE_URL}/lab.md) — Experiments and interactive demos.
- [Basketball](${SITE_URL}/basketball) — Interactive basketball mini-game.
- [Doom](${SITE_URL}/doom) — Playable in-browser Doom.

## Resources for agents

- [Content index](${SITE_URL}/sitemap.md) — Markdown links to all pages, articles, projects and open roles.
- [Agent guide](${SITE_URL}/agents.md) — How to navigate the site and reach the studio.
- [Contact details](${SITE_URL}/contact.md) — Email and social profiles.

## Contact

- General and project inquiries — ${COMPANY_FACTS.contactEmail}
- New business and sales — ${COMPANY_FACTS.salesEmail}
${profiles.join("\n")}
`

  return new Response(text, {
    headers: { "Content-Type": "text/plain; charset=utf-8" }
  })
}
