import { z } from 'zod';
import { CHANGELOG_CATEGORIES } from './parameters.js';

export const CreateChangelogSchema = z.object({
    category: z.enum(CHANGELOG_CATEGORIES).default('note'),
    title: z.string().min(1).max(255),
    description: z.string().max(5000).optional().nullable(),
    logged_at: z.string().datetime().optional(),
});

export const UpdateChangelogSchema = CreateChangelogSchema.partial();

export const ChangelogQuerySchema = z.object({
    category: z.enum(CHANGELOG_CATEGORIES).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
});
