import { z } from 'zod';
import { AQUARIUM_TYPES } from './parameters.js';

export const CreateAquariumSchema = z.object({
    name: z.string().min(1).max(128),
    type: z.enum(AQUARIUM_TYPES).default('reef'),
    volume_liters: z.number().positive().max(100000).optional().nullable(),
    setup_date: z.string().date().optional().nullable(),
    description: z.string().max(2000).optional().nullable(),
});

export const UpdateAquariumSchema = CreateAquariumSchema.partial();
