
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

import {
    cadastroCliente,
    atualizarFotoCliente
} from '../controllers/cadastroCliente.controller.js';

const router = Router();

// ================================================================
// CONFIGURAÇÃO DIRETA DO MULTER (SEM ARQUIVO SEPARADO)
// ================================================================

// Diretório de destino das fotos
const pastaUploads = path.join(
    process.cwd(),
    'uploads',
    'clientes'
);

// Garante que a pasta exista
if (!fs.existsSync(pastaUploads)) {
    fs.mkdirSync(pastaUploads, { recursive: true });
}

// ================================================================
// CONFIGURAÇÃO DO ARMAZENAMENTO
// ================================================================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, pastaUploads);
    },

    filename: (req, file, cb) => {
        const extensao = path.extname(file.originalname).toLowerCase();

        const nomeUnico = `cliente-${Date.now()}-${Math.round(Math.random() * 1E9)}${extensao}`;

        cb(null, nomeUnico);
    }
});

// ================================================================
// CONFIGURAÇÃO DO UPLOAD
// ================================================================

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {
        const tiposPermitidos = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (tiposPermitidos.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(
                new Error(
                    'Formato de imagem não permitido. Envie JPG, PNG ou WEBP.'
                )
            );
        }
    }
});

// ================================================================
// ROTAS DE CLIENTE
// ================================================================

// POST /api/clientes/cadastro
// Cadastrar novo cliente

router.post(
    '/cadastro',
    cadastroCliente
);

// ================================================================
// ATUALIZAR FOTO DO CLIENTE
// PATCH /api/clientes/:id/foto
// ================================================================

router.patch(
    '/:id/foto',
    upload.single('foto'),
    atualizarFotoCliente
);

export default router;
