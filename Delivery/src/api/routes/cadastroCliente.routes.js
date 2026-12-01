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
// DIRETÓRIO DAS FOTOS
// ================================================================

const pastaUploads = path.join(
    process.cwd(),
    'uploads',
    'clientes'
);

if (!fs.existsSync(pastaUploads)) {
    fs.mkdirSync(pastaUploads, { recursive: true });
}

// ================================================================
// RESOLVER EXTENSÃO SEGURA DA IMAGEM
// ================================================================

function resolverExtensaoImagem(file) {
    const extOriginal = path.extname(file.originalname || '').toLowerCase();

    const extensoesConhecidas = [
        '.jpg',
        '.jpeg',
        '.png',
        '.webp',
        '.gif',
        '.bmp',
        '.heic',
        '.heif',
        '.avif',
        '.jfif'
    ];

    if (extensoesConhecidas.includes(extOriginal)) {
        return extOriginal === '.jfif' ? '.jpg' : extOriginal;
    }

    const mapaMime = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/pjpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
        'image/gif': '.gif',
        'image/bmp': '.bmp',
        'image/heic': '.heic',
        'image/heif': '.heif',
        'image/avif': '.avif'
    };

    const mime = (file.mimetype || '').toLowerCase().trim();

    return mapaMime[mime] || '.jpg';
}

// ================================================================
// ARMAZENAMENTO
// ================================================================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, pastaUploads);
    },

    filename: (req, file, cb) => {
        const extensao = resolverExtensaoImagem(file);

        const nomeUnico =
            `cliente-${Date.now()}-${Math.round(Math.random() * 1E9)}${extensao}`;

        cb(null, nomeUnico);
    }
});

// ================================================================
// CONFIGURAÇÃO DO MULTER
// ================================================================

const upload = multer({
    storage,

    limits: {
        fileSize: 50 * 1024 * 1024, // 50 MB
        files: 1
    },

    fileFilter: (req, file, cb) => {
        const mime = (file.mimetype || '').toLowerCase().trim();
        const ext = path.extname(file.originalname || '').toLowerCase();

        const extensoesImagem = [
            '.jpg',
            '.jpeg',
            '.png',
            '.webp',
            '.gif',
            '.bmp',
            '.heic',
            '.heif',
            '.avif',
            '.jfif',
            '.svg',
            '.tiff',
            '.tif'
        ];

        const ehMimeImagem = mime.startsWith('image/');
        const ehOctetComExtensaoValida =
            (mime === '' || mime === 'application/octet-stream') &&
            extensoesImagem.includes(ext);

        if (!ehMimeImagem && !ehOctetComExtensaoValida) {
            return cb(
                new Error('Arquivo inválido. Envie uma imagem válida.')
            );
        }

        cb(null, true);
    }
});

// ================================================================
// CADASTRO
// ================================================================

router.post(
    '/cadastro',
    cadastroCliente
);

// ================================================================
// UPLOAD DA FOTO
// PATCH /api/clientes/:id/foto
// ================================================================

router.patch(
    '/:id/foto',

    (req, res, next) => {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'ID do cliente inválido.'
            });
        }

        next();
    },

    (req, res, next) => {
        upload.single('foto')(req, res, (error) => {
            if (error) {
                console.error('Erro no Multer ao enviar foto:', error);

                if (error instanceof multer.MulterError) {
                    if (error.code === 'LIMIT_FILE_SIZE') {
                        return res.status(413).json({
                            sucesso: false,
                            mensagem: 'A imagem deve ter no máximo 50 MB.'
                        });
                    }

                    return res.status(400).json({
                        sucesso: false,
                        mensagem: `Erro no envio da imagem: ${error.message}`
                    });
                }

                return res.status(400).json({
                    sucesso: false,
                    mensagem: error.message || 'Não foi possível receber a imagem.'
                });
            }

            next();
        });
    },

    atualizarFotoCliente
);

export default router;