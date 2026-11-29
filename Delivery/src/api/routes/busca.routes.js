import express from 'express';
import { buscarGeral } from '../controllers/cliente_app/busca.controller.js';

const router = express.Router();

// GET /api/busca?q=termo
router.get('/', buscarGeral);

export default router;