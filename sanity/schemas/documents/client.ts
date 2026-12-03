import { defineField, defineType } from "sanity"

export const client = defineType({
  name: "client",
  title: "Client",
  type: "document",
  preview: { select: { title: "title", media: "logo" } },
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (rule) => rule.required()
    }),
    defineField({
      name: "logo",
      title: "Logo",
      type: "image"
    }),
    defineField({
      name: "logoScale",
      title: "Logo scale",
      type: "number",
      description:
        "Optical size correction on the homepage logo wall. Leave empty for the automatic size; 0.9 is 10% smaller, 1.1 is 10% larger.",
      validation: (rule) => rule.min(0.5).max(1.5)
    }),
    defineField({
      name: "website",
      title: "Website",
      type: "url"
    })
  ]
})
