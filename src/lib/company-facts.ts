import { SITE_URL } from "@/lib/constants"

/**
 * Stable facts for JSON-LD and the machine-readable pages. The service and
 * client lists are fallbacks when the homepage has no published entries.
 */
export const COMPANY_FACTS = {
  name: "basement.studio",
  alternateNames: [
    "Basement Studio",
    "basement studio",
    "basement",
    "BSMNT",
    "basementstudio"
  ],
  foundingDate: "2020",
  founders: ["Facundo Santana", "Jose Rago"],
  locationName: "Mar del Plata, Argentina",
  addressCity: "Mar del Plata",
  addressCountry: "AR",
  areaServed: "Worldwide",
  // Published across the site (footer, contact page, JSON-LD ContactPoints).
  contactEmail: "hello@basement.studio",
  salesEmail: "sales@basement.studio",
  description:
    "basement.studio is a digital design and engineering studio based in Mar del Plata, Argentina. The team designs brand identities, builds high-performance websites and interactive 3D experiences, and creates events and marketing campaigns for technology companies worldwide, primarily in the San Francisco Bay Area.",
  services: [
    "Websites & Features",
    "Visual Branding",
    "IRL Experience Design",
    "Marketing Execution"
  ],
  notableClients: [
    "SpaceXSI",
    "X",
    "Vercel",
    "Next.js",
    "Linear",
    "Cursor",
    "Scale",
    "World Labs",
    "Eleven Labs",
    "Mintlify",
    "Harvey",
    "Baseten"
  ],
  knowsAbout: [
    "Web design",
    "Brand identity",
    "3D interactive experiences",
    "Event and spatial design",
    "Next.js development",
    "GSAP animation",
    "WebGL",
    "AI startup branding",
    "Marketing execution",
    "Product engineering",
    "Typeface design"
  ],
  awardsSummary:
    "Recognition includes multiple Awwwards honors (Developer Awards and Sites of the Day), FWA Sites of the Day, and Webby Awards.",
  geistAttribution:
    "basement.studio is the team behind the Geist typeface, designed in partnership with Vercel and used across the Next.js ecosystem.",
  logoUrl: `${SITE_URL}/images/logobasement.png`
} as const

/** "a, b, and c" — prose-friendly list for entity copy. */
export function formatFactList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ""
  if (items.length === 2) return items.join(" and ")
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`
}
