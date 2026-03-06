import { z } from 'zod';
import { VALID_PARAMETERS } from './parameters.js';

export const CreateMeasurementSchema = z.object({
    parameter: z.enum(VALID_PARAMETERS),
    value: z.number(),
    unit: z.string().max(16).optional(),
    measured_at: z.string().datetime().optional(),
    notes: z.string().max(500).optional().nullable(),
});

export const MeasurementBatchSchema = z.array(CreateMeasurementSchema).min(1).max(50);

export const MeasurementQuerySchema = z.object({
    parameter: z.enum(VALID_PARAMETERS).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
});
