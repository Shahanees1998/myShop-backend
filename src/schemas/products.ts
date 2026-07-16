import { z } from 'zod';
import { objectIdString } from './common.js';

const optionalInteger = z.preprocess(
  (value) => (value === '' || value === undefined ? undefined : Number(value)),
  z.number().int().nonnegative().optional(),
);

export const productQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    category: z.string().trim().min(1).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    minPrice: optionalInteger,
    maxPrice: optionalInteger,
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { message: 'minPrice cannot exceed maxPrice', path: ['minPrice'] },
  );

export const objectIdSchema = z.object({
  id: objectIdString,
});

export const productRatingSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
});
