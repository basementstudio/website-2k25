import { Fragment } from "react"

import { LinkedInIcon, XIcon } from "@/components/icons/icons"
import { Link } from "@/components/primitives/link"
import { formatDate } from "@/utils/format-date"
import { findXProfileUrl } from "@/utils/social-platform"

const socialLinks = [
  {
    Icon: LinkedInIcon,
    href: (slug: string, _: string) => {
      const url = `https://basement.studio/post/${slug}`
      return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`
    },
    label: "Share on LinkedIn"
  },
  {
    Icon: XIcon,
    href: (slug: string, title: string) => {
      const url = `https://basement.studio/post/${slug.toLowerCase().replace(/ /g, "-")}`
      const text = `Check out "${title}" from @basementstudio `
      return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`
    },
    label: "Share on X"
  }
]

interface BlogMetaProps {
  slug: string
  title: string
  date: string | null
  categories?: Array<{ title: string; slug: string }> | null
  authors?: BlogAuthor[] | null
}

interface BlogAuthor {
  title: string
  socialNetworks?: Array<{ platform: string; url: string }> | null
}

const AuthorName = ({ author }: { author: BlogAuthor }) => {
  const xProfileUrl = findXProfileUrl(author.socialNetworks)

  if (!xProfileUrl) return author.title

  return (
    <Link
      href={xProfileUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="underline-offset-2 hover:text-brand-w1 hover:underline"
    >
      {author.title}
    </Link>
  )
}

const Authors = ({ authors }: { authors?: BlogAuthor[] | null }) => {
  if (!authors?.length) return "basement.studio"

  return (
    <span>
      {authors.map((author, index) => (
        <Fragment key={author.title}>
          {index > 0 && ", "}
          <AuthorName author={author} />
        </Fragment>
      ))}
    </span>
  )
}

interface BlogMetaComponentProps {
  data: BlogMetaProps
  categories: boolean
}

export const BlogMeta = ({ data, categories }: BlogMetaComponentProps) => (
  <div className="relative flex w-full justify-center !px-0 text-f-p-mobile lg:text-f-p">
    <div className="flex w-full flex-col gap-3 lg:max-w-[846px]">
      {!categories && <hr className="mt-10 border-brand-w1/20" />}
      {categories && (
        <div className="flex gap-1">
          {data.categories?.map((category) => (
            <p
              key={category.title}
              className="h-max w-max bg-brand-g2 px-1 text-f-p-mobile text-brand-w2 lg:text-f-p"
            >
              {category.title}
            </p>
          ))}
        </div>
      )}
      <div className="flex justify-between">
        <p
          className="inline-flex items-center gap-x-2 text-brand-w2"
          suppressHydrationWarning
        >
          {typeof data.date === "string"
            ? formatDate(data.date, false, "UTC")
            : null}
          <span className="inline-block size-1 bg-brand-g1" />{" "}
          <Authors authors={data.authors} />
        </p>
        <div className="flex gap-2">
          {socialLinks.map((social, index) => (
            <Link
              key={index}
              href={social.href(data.slug, data.title)}
              className="transition-opacity hover:opacity-80"
              aria-label={social.label}
              target="_blank"
              rel="noopener noreferrer"
            >
              <social.Icon className="text-brand-w1" />
            </Link>
          ))}
        </div>
      </div>
      {categories && <hr className="border-brand-w1/20" />}
    </div>
  </div>
)
