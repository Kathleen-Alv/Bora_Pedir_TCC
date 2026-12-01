import { Router } from 'express';

import {
    buscarDadosDashboard,
    buscarComerciosPendentes,
    buscarEntregadoresPendentes,
    aprovacaoCadastroComercio,
    aprovacaoCadastroEntregadores,
    suspensaoCadastroComercio,
    suspensaoCadastroEntregadores,
    alterarStatusComercio,
    alterarStatusEntregador,
    buscarDadosComercios,
    buscarDadosEntregadores
} from '../controllers/adminRoutes.controller.js';

const router = Router();

router.get('/dashboard', buscarDadosDashboard);
router.get('/comercios', buscarComerciosPendentes);
router.get('/entregadores', buscarEntregadoresPendentes);

router.get('/comercios/cadastrados', buscarDadosComercios);
router.get('/entregadores/cadastrados', buscarDadosEntregadores);

router.patch('/comercios/:id/aprovar', aprovacaoCadastroComercio);
router.patch('/entregadores/:id/aprovar', aprovacaoCadastroEntregadores);

router.patch('/comercios/:id/suspender', suspensaoCadastroComercio);
router.patch('/entregadores/:id/suspender', suspensaoCadastroEntregadores);

router.patch('/comercios/:id/status', alterarStatusComercio);
router.patch('/entregadores/:id/status', alterarStatusEntregador);

export default router;