import assert from "node:assert/strict"
import { test } from "node:test"

import type { HomepageData } from "@/app/(site)/(canvas)/(content)/(home)/sanity"

import { COMPANY_FACTS } from "./company-facts"
import { getMachineProfile } from "./machine-profile"

const homepage: HomepageData["homepage"] = {
  introTitle: null,
  introSubtitle: null,
  capabilitiesIntro: null,
  featuredProjects: null,
  clients: null,
  capabilities: null
}

test("the machine summary follows the published grid and service order", () => {
  const clients = Array.from({ length: 14 }, (_, i) => ({
    _id: String(i),
    title: `Client ${i}`,
    logo: {
      asset: {
        url: "https://example.com/logo.svg",
        metadata: { dimensions: { width: 10, height: 10 }, lqip: "" }
      }
    },
    logoScale: null,
    website: null
  }))
  const profile = getMachineProfile({
    ...homepage,
    clients: [{ ...clients[0], logo: { asset: null } }, ...clients.slice(1)],
    capabilities: ["Second", "  ", "First"].map((title) => ({
      _id: title,
      slug: { current: title },
      title,
      description: null,
      subcategories: null
    }))
  })

  assert.deepEqual(profile.services, ["Second", "First"])
  assert.deepEqual(profile.clients, clients.slice(1))
  assert.deepEqual(
    profile.notableClients,
    clients.slice(1, 13).map((client) => client.title)
  )
})

test("missing homepage content keeps the profile readable without inventing links", () => {
  for (const data of [null, homepage]) {
    const profile = getMachineProfile(data)
    assert.deepEqual(profile.services, COMPANY_FACTS.services)
    assert.deepEqual(profile.notableClients, COMPANY_FACTS.notableClients)
    assert.deepEqual(profile.clients, [])
    assert.deepEqual(profile.capabilities, [])
  }
})
