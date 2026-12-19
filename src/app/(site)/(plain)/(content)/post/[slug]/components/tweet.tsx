import { cacheLife } from "next/cache"
import Image from "next/image"
import { EmbeddedTweet } from "react-tweet"
import { getTweet, type Tweet } from "react-tweet/api"

import rauchg from "./rauchg.jpg"

const RAUCHG_ID = "15540222"

// Tweets are immutable, so cache the syndication fetch — lets the post prerender
// instead of hitting the API at request time.
const getCachedTweet = async (id: string) => {
  "use cache"
  try {
    const tweet = await getTweet(id)
    cacheLife("max")
    return { tweet: tweet ?? null }
  } catch (error) {
    console.warn(
      `Failed to fetch tweet ${id}: ${error instanceof Error ? error.message : error}`
    )
    cacheLife("hours")
    return { failed: true as const }
  }
}

interface CustomTweetProps {
  id: string
}

const sanitizeEntities = <T extends { entities?: Tweet["entities"] }>(
  tweet: T
): T => ({
  ...tweet,
  entities: {
    ...tweet.entities,
    hashtags: tweet.entities?.hashtags ?? [],
    user_mentions: tweet.entities?.user_mentions ?? [],
    urls: tweet.entities?.urls ?? [],
    symbols: tweet.entities?.symbols ?? []
  }
})

const sanitizeTweet = (tweet: Tweet): Tweet => {
  const sanitized = sanitizeEntities(tweet)
  return sanitized.quoted_tweet
    ? { ...sanitized, quoted_tweet: sanitizeEntities(sanitized.quoted_tweet) }
    : sanitized
}

export const CustomTweet = async ({ id }: CustomTweetProps) => {
  const isValidTweetId = /^\d+$/.test(id)

  if (!isValidTweetId) return null

  const result = await getCachedTweet(id)

  if (result.failed) {
    return (
      <div className="dark mx-auto grid w-full max-w-[500px] place-items-center rounded-lg border border-brand-g2 bg-brand-k p-6 text-center">
        <p className="text-brand-w2">Couldn&apos;t load this post from X</p>
        <a
          href={`https://x.com/i/status/${id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 text-sm font-semibold text-brand-w1 underline"
        >
          View it on X
        </a>
      </div>
    )
  }

  const { tweet } = result

  if (!tweet) return null

  const isRauchTweet = tweet.user.id_str === RAUCHG_ID

  return (
    <div className="dark mx-auto grid w-full max-w-[500px] place-items-center">
      <EmbeddedTweet
        tweet={sanitizeTweet(tweet)}
        components={{
          AvatarImg: (props) => (
            <Image
              src={isRauchTweet ? rauchg : props.src}
              alt={props.alt}
              width={props.width}
              height={props.height}
            />
          )
        }}
      />
    </div>
  )
}
