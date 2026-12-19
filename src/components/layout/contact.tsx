import { Link } from "../primitives/link"

export const Contact = () => (
  <div className="grid-layout pb-16 pt-12 lg:pb-32 lg:pt-16">
    <div className="relative col-span-full grid h-fit grid-cols-4 gap-2 !px-0 lg:col-span-10 lg:col-start-2 lg:grid-cols-10 2xl:col-start-3">
      <div className="with-diagonal-lines animate-diagonal-lines pointer-events-none !absolute inset-0" />

      <h2 className="relative col-span-2 mb-2 text-f-h3-mobile text-brand-g1 lg:text-f-h3">
        Contact
      </h2>

      <p className="relative col-span-full row-start-2 text-f-h1-mobile text-brand-w2 lg:col-span-8 lg:text-f-h1">
        Let&apos;s make an impact together.
      </p>

      <div className="relative col-span-full row-start-3 flex items-center text-f-h1-mobile text-brand-w1 max-lg:!text-[min(2.1875rem,calc((100vw_-_2rem)/11))] lg:col-span-5 lg:text-f-h1">
        <Link href="mailto:hello@basement.studio" target="_blank">
          <span className="actionable">hello@basement.studio</span>
        </Link>
      </div>
    </div>
  </div>
)
