import { z } from 'zod';
import { objectIdString } from './common.js';

export const wishlistProductParamsSchema = z.object({
  productId: objectIdString,
});
