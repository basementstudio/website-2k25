import type { HomepageData } from "@/app/(site)/(canvas)/(content)/(home)/sanity"
import { COMPANY_FACTS, formatFactList } from "@/lib/company-facts"

export function getMachineProfile(homepage: HomepageData["homepage"] | null) {
  const capabilities = (homepage?.capabilities ?? []).filter((category) =>
    category?.title?.trim()
  )
  // Follow the logo grid's order and skip unresolved Sanity references.
  const clients = (homepage?.clients ?? []).filter(
    (client) => client?.title?.trim() && client.logo?.asset
  )
  const services = capabilities.length
    ? capabilities.map((category) => category.title)
    : COMPANY_FACTS.services
  const notableClients = clients.length
    ? clients.slice(0, 12).map((client) => client.title)
    : COMPANY_FACTS.notableClients

  return {
    capabilities,
    clients,
    services,
    notableClients,
    founding: `${formatFactList(COMPANY_FACTS.founders)} founded ${COMPANY_FACTS.name} in ${COMPANY_FACTS.foundingDate}.`
  }
}
