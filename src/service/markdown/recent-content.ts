import * as Sentry from "@sentry/nextjs"

import { fetchShowcaseListForMarkdown } from "@/app/(site)/(canvas)/(content)/showcase/sanity"
import { fetchAllPostsForIndex } from "@/app/(site)/(plain)/(content)/post/[slug]/sanity"
import { SITE_URL } from "@/lib/constants"

import { escapeLinkLabel, escapeLinkUrl } from "./document"

export async function fetchRecentContent() {
  const [posts, showcase] = await Promise.all([
    fetchAllPostsForIndex(),
    fetchShowcaseListForMarkdown()
  ])
  // Projects have a work year but no publication date. Order the machine
  // homepage by when each project was added, leaving the curated list intact.
  const projects = [...showcase].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  )
  return { posts, projects }
}

export async function recentContentMarkdown() {
  try {
    const { posts, projects } = await fetchRecentContent()
    const sections: string[] = []
    if (posts.length) {
      const links = posts.slice(0, 3).map((post) => {
        const date = post.date ? ` — ${post.date.split("T")[0]}` : ""
        return `- [${escapeLinkLabel(post.title)}](${SITE_URL}/post/${escapeLinkUrl(post.slug)}.md)${date}`
      })
      sections.push(`## Latest blog posts\n\n${links.join("\n")}`)
    }
    if (projects.length) {
      const links = projects.slice(0, 3).map((project) => {
        const year = project.year ? ` — ${project.year}` : ""
        return `- [${escapeLinkLabel(project.title)}](${SITE_URL}/showcase/${escapeLinkUrl(project.slug)}.md)${year}`
      })
      sections.push(`## Recent showcase projects\n\n${links.join("\n")}`)
    }
    return sections.join("\n\n")
  } catch (error) {
    Sentry.captureException(error)
    return ""
  }
}
