import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// =========================
// CAMINHO BASE DOS TEMPLATES
// =========================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =========================
// CONFIGURAÇÃO DO GMAIL
// =========================

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// =========================
// ENVIO DO EMAIL Pendente
// =========================

export async function enviarEmailPendente(
    destinatario,
    assunto,
    nome,
    tipoCadastro
) {
    const caminhoTemplate = path.join(
        __dirname,
        `../templates/${tipoCadastro}/emailPendente.html`
    );

    if (!fs.existsSync(caminhoTemplate)) {
        throw new Error(
            `Template de email não encontrado: ${caminhoTemplate}`
        );
    }

    let html = fs.readFileSync(caminhoTemplate, 'utf-8');

    html = html.replace('{{nome}}', nome);
    html = html.replace('{{nome_responsavel}}', nome);

    const info = await transporter.sendMail({
        from: `"Bora Pedir Delivery" <${process.env.EMAIL_USER}>`,
        to: destinatario,
        subject: assunto,
        html: html
    });

    console.log('Email enviado:', info.messageId);
    return info;
}

// =========================
// ENVIO DO EMAIL Aprovado
// =========================

export async function enviarEmailAprovado(
    destinatario,
    assunto,
    nome,
    tipoCadastro
) {
    const caminhoTemplate = path.join(
        __dirname,
        `../templates/${tipoCadastro}/emailAprovado.html`
    );

    if (!fs.existsSync(caminhoTemplate)) {
        throw new Error(
            `Template de email não encontrado: ${caminhoTemplate}`
        );
    }

    let html = fs.readFileSync(caminhoTemplate, 'utf-8');

    html = html.replace('{{nome}}', nome);
    html = html.replace('{{nome_responsavel}}', nome);

    const info = await transporter.sendMail({
        from: `"Bora Pedir Delivery" <${process.env.EMAIL_USER}>`,
        to: destinatario,
        subject: assunto,
        html: html
    });

    console.log('Email enviado:', info.messageId);
    return info;
}

// =========================
// ENVIO DO EMAIL Suspenso / Rejeitado
// =========================

export async function enviarEmailSuspenso(
    destinatario,
    assunto,
    nome,
    motivo,
    tipoCadastro
) {
    const caminhoTemplate = path.join(
        __dirname,
        `../templates/${tipoCadastro}/emailSuspenso.html`
    );

    if (!fs.existsSync(caminhoTemplate)) {
        throw new Error(
            `Template de email não encontrado: ${caminhoTemplate}`
        );
    }

    let html = fs.readFileSync(caminhoTemplate, 'utf-8');

    html = html.replaceAll('{{nome}}', nome);
    html = html.replaceAll('{{nome_responsavel}}', nome);
    html = html.replaceAll('{{motivo}}', motivo);

    const info = await transporter.sendMail({
        from: `"Bora Pedir Delivery" <${process.env.EMAIL_USER}>`,
        to: destinatario,
        subject: assunto,
        html: html
    });

    console.log('Email de suspensão enviado:', info.messageId);
    return info;
}

// =========================
// ENVIO DO EMAIL Reativação
// =========================

export async function enviarEmailReativacao(
    destinatario,
    assunto,
    nome,
    motivo,
    tipoCadastro
) {
    const caminhoTemplate = path.join(
        __dirname,
        `../templates/${tipoCadastro}/emailReativacao.html`
    );

    if (!fs.existsSync(caminhoTemplate)) {
        throw new Error(
            `Template de email não encontrado: ${caminhoTemplate}`
        );
    }

    let html = fs.readFileSync(caminhoTemplate, 'utf-8');

    html = html.replaceAll('{{nome}}', nome);
    html = html.replaceAll('{{nome_responsavel}}', nome);
    html = html.replaceAll('{{motivo}}', motivo);

    const info = await transporter.sendMail({
        from: `"Bora Pedir Delivery" <${process.env.EMAIL_USER}>`,
        to: destinatario,
        subject: assunto,
        html: html
    });

    console.log('Email de reativação enviado:', info.messageId);
    return info;
}

/* RECUPERAÇÃO DE SENHA */

export async function enviarCodigoRecuperacao(
    destinatario,
    codigo
) {
    const caminhoTemplate = path.join(
        __dirname,
        '../templates/recuperacaoSenha/codigoRecuperacao.html'
    );

    if (!fs.existsSync(caminhoTemplate)) {
        throw new Error(
            `Template de recuperação não encontrado: ${caminhoTemplate}`
        );
    }

    let html = fs.readFileSync(caminhoTemplate, 'utf-8');

    html = html.replace('{{codigo}}', codigo);

    const info = await transporter.sendMail({
        from: `"Bora Pedir Delivery" <${process.env.EMAIL_USER}>`,
        to: destinatario,
        subject: 'Código de recuperação de senha',
        html: html
    });

    console.log('Email de recuperação enviado:', info.messageId);
    return info;
}