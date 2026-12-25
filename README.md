<img width="1920" height="481" alt="REDAF (1)" src="https://github.com/user-attachments/assets/7756ebef-a84f-49f4-90dc-fe765b9dff1e" />

# 📚 REDAF — Repositório Digital Almiro de França

![Status](https://img.shields.io/badge/status-em%20produção-brightgreen)
![Deploy](https://img.shields.io/badge/deploy-Vercel-black?logo=vercel)
![Tech](https://img.shields.io/badge/stack-HTML%20%7C%20CSS%20%7C%20JS-blue)

O **REDAF** é um repositório digital acadêmico de acesso aberto desenvolvido para organizar, preservar e facilitar a consulta dos Trabalhos de Conclusão de Curso (TCC) da **Escola Estadual Almiro de França Silva**.

🔗 **Acesse a plataforma:** [redafalmiro.vercel.app](https://redafalmiro.vercel.app/)

---

## 🎯 O Problema

Anteriormente, os TCCs produzidos pelos estudantes ficavam restritos ao formato impresso na biblioteca física da escola. Isso gerava algumas barreiras:
- **Acesso limitado** apenas ao horário de funcionamento da biblioteca.
- **Dificuldade de pesquisa** por temas específicos ou palavras-chave.
- **Baixa visibilidade** de projetos relevantes que poderiam servir de referência para as próximas turmas.

## 💡 A Solução

Uma aplicação web leve, responsiva e de **custo zero de manutenção**, que digitaliza o acervo escolar permitindo que qualquer aluno ou professor encontre, leia o resumo e cite trabalhos anteriores em segundos.

---

## ✨ Funcionalidades

- **Busca em tempo real (Fuzzy Search):** Pesquisa instantânea por título, palavras-chave, autores ou orientadores usando Fuse.js.
- **Filtros dinâmicos:** Filtragem por ano de conclusão e professor orientador (preenchidos automaticamente a partir dos dados cadastrados).
- **Página de detalhes do TCC:** Exibição completa do título, autores, orientação, **resumo**, tags de palavras-chave clicáveis e link direto para o PDF.
- **Gerador de referência ABNT:** Cópia em 1 clique da citação formatada nas normas da ABNT com notificação visual (*toast*).
- **Links compartilháveis:** Suporte a parâmetros na URL (`?q=`, `?ano=`, `?orientador=`, `?tcc=`) para compartilhar buscas ou um trabalho específico.
- **Submissão curada:** Fluxo de envio via Google Forms restrito aos professores orientadores, garantindo integridade dos dados e proteção contra spam.

---

## 🏗️ Arquitetura (Serverless & Zero Cost)

O projeto evita o uso de servidores tradicionais ou bancos de dados pagos utilizando uma arquitetura simples e eficiente:

```text
[Professor Orientador] 
        │
        ▼
  (Google Forms) ──► (Google Sheets - publicado como CSV)
                              │
                              ▼
                  [Front-end: HTML / CSS / JS]
                  (PapaParse + Fuse.js na Vercel)
                              │
                              ▼
                   [Busca instantânea no navegador]
```

*Os arquivos PDF dos TCCs ficam armazenados no Google Drive com permissão apenas de leitura, e todo o processamento de busca ocorre na memória do navegador do usuário.*

---

## 🛠️ Tecnologias Utilizadas

- **HTML5 & CSS3** (Layout responsivo, Flexbox/Grid, Skeleton Loading e animações suaves)
- **JavaScript (ES6+)** (Manipulação de DOM, History API e consumo assíncrono via `fetch`)
- **[PapaParse](https://www.papaparse.com/):** Leitura e conversão dos dados da planilha (CSV) para objetos JavaScript.
- **[Fuse.js](https://www.fusejs.io/):** Motor de busca aproximada (*fuzzy search*) tolerante a pequenos erros de digitação.
- **Google Forms & Google Sheets:** Coleta curada e base de dados do acervo.
- **Vercel:** Hospedagem e deploy contínuo com HTTPS.

---

## 📂 Estrutura do Projeto

```text
├── index.html      # Estrutura da página (view de busca e view de detalhe)
├── style.css       # Estilização, responsividade e estados de carregamento
├── script.js       # Lógica de consumo do CSV, busca, filtros, detalhes e ABNT
└── Logo.png        # Identidade visual do REDAF
```

---

## 👨‍💻 Autor

Desenvolvido por **Jamyson Lucas** — Estudante e desenvolvedor web em formação.

*Projeto apresentado e aprovado pelo corpo docente da E.E. Almiro de França Silva como acervo digital oficial dos TCCs da instituição.*
