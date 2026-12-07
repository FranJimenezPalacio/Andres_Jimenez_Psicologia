import { defineCollection, z } from 'astro:content';

const recursos = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    status: z.enum(['draft', 'published']).default('draft'),
    topic: z.string()
  })
});

export const collections = { recursos };
