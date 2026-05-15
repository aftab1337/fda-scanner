import { Router } from 'express';
import { productController } from '../controllers/product.controller.js';

const router = Router();

router.get('/search', (req, res, next) => productController.search(req, res, next));
router.get('/:upc', (req, res, next) => productController.getByUpc(req, res, next));

export default router;