import { Router } from 'express';
import * as genzController from '../../controllers/genz.controller';
import { validate } from '../../middleware/validate';
import { exportGenzSchema, genzIdParamSchema, listGenzSchema } from '../../validators/genz.validator';

const router = Router();

/**
 * @openapi
 * /api/admin/genz:
 *   get:
 *     tags: [Admin GenZ]
 *     summary: List GenZ registrations (filters - search, ticketId, category, college, status)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated registrations }
 */
router.get('/', validate(listGenzSchema), genzController.list);

/**
 * @openapi
 * /api/admin/genz/export:
 *   get:
 *     tags: [Admin GenZ]
 *     summary: Export GenZ registrations as CSV
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: CSV file }
 */
router.get('/export', validate(exportGenzSchema), genzController.exportCsv);

/**
 * @openapi
 * /api/admin/genz/{id}:
 *   get:
 *     tags: [Admin GenZ]
 *     summary: Get a GenZ registration
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Registration }
 *       404: { description: Not found }
 */
router.get('/:id', validate(genzIdParamSchema), genzController.getOne);

export default router;
