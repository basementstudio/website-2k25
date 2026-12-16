import { defineField, defineType } from "sanity"

export const interactiveEmbeds = [
  { title: "CloudX water", value: "cloudx-water" },
  { title: "CloudX paint footer", value: "cloudx-paint" }
] as const

export type InteractiveEmbedName = (typeof interactiveEmbeds)[number]["value"]

export const interactiveEmbed = defineType({
  name: "interactiveEmbed",
  title: "Interactive Embed",
  type: "object",
  fields: [
    defineField({
      name: "embed",
      title: "Embed",
      type: "string",
      options: { list: [...interactiveEmbeds], layout: "radio" },
      validation: (rule) => rule.required()
    }),
    defineField({
      name: "caption",
      title: "Caption",
      type: "string"
    })
  ],
  preview: {
    select: { embed: "embed", caption: "caption" },
    prepare: ({ embed, caption }) => ({
      title:
        interactiveEmbeds.find((item) => item.value === embed)?.title ??
        "Interactive embed",
      subtitle: caption
    })
  }
})
