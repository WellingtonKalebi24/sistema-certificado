# Sistema de Certificados

Aplicação web simples para cadastrar certificados, publicar uma página individual por participante e permitir impressão/salvamento em PDF pelo navegador.

## Como rodar

```bash
npm install
npm start
```

Depois abra:

- Página inicial: `http://localhost:3000`
- Administração: `http://localhost:3000/admin`

## Acesso administrativo padrão

- Usuário: `admin`
- Senha: `admin123`

Em produção, defina estas variáveis de ambiente:

```bash
ADMIN_USER=seu_usuario
ADMIN_PASSWORD=sua_senha
SESSION_SECRET=uma_chave_bem_grande
```

## O que o sistema faz

- Cadastro de participante, título do certificado, data e assinante
- Inclusão de vários conteúdos ministrados com duração individual
- Cálculo automático da carga horária total
- Geração de URL pública única por certificado
- Página HTML do certificado com botão para imprimir ou salvar em PDF
- Edição e exclusão de certificados emitidos

Os dados ficam salvos em `data/certificates.json`.
