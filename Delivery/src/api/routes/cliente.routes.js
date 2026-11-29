
import { Router } from 'express';

import {
    atualizarCliente
} from '../controllers/cliente_app/cliente.controller.js';

const router = Router();

// ================================================================
// ATUALIZAR DADOS DO CLIENTE
// PUT /api/clientes/:id
// ================================================================

router.put('/:id', atualizarCliente);

export default router;
