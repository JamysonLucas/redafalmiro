// ======================================================================
// CONFIGURAÇÃO
// ======================================================================

// URL da planilha publicada como CSV (Arquivo → Compartilhar → Publicar na Web)
const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSAi8A17qaGgm4EN4DUYGaVxiQAREOVjoWQ6v8_ish5-aL8_TnSF33Vq2mWIPBKV1VzUZzcXNx1QKFi/pub?output=csv';

// Dados fixos da escola (não mudam de um TCC para outro, por isso não
// aparecem como pergunta no formulário)
const ESCOLA = "Escola Estadual Almiro de França";
const CIDADE = "Caraúbas";
const UF = "RN";
const CURSO = "Agroecologia";

const MESES_ABREVIADOS = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

const SUFIXOS_PARENTESCO = [
    'FILHO', 'FILHA', 'NETO', 'NETA',
    'JÚNIOR', 'JUNIOR', 'JR', 'JR.',
    'SOBRINHO', 'SOBRINHA', 'SEGUNDO', 'TERCEIRO'
];

function formatarAutorABNT(nomeCompleto) {
    const partes = (nomeCompleto || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '';
    if (partes.length === 1) return partes[0].toUpperCase();

    const ultimo = partes[partes.length - 1];
    const ehSufixo = SUFIXOS_PARENTESCO.includes(ultimo.toUpperCase());

    if (ehSufixo && partes.length >= 3) {
        const sobrenome = `${partes[partes.length - 2]} ${ultimo}`.toUpperCase();
        const restante = partes.slice(0, -2).join(' ');
        return `${sobrenome}, ${restante}`;
    }

    const sobrenome = ultimo.toUpperCase();
    const restante = partes.slice(0, -1).join(' ');
    return `${sobrenome}, ${restante}`;
}

const MIN_CARACTERES_BUSCA = 2;

let TODOS_OS_TCCS = [];
let indiceFuse = null;
let idBuscaAtual = 0;
let TCC_DETALHE_ATUAL = null;

// ======================================================================
// CARREGAMENTO DOS DADOS (uma única vez, ao abrir a página)
// A partir daqui, toda busca é feita em memória — instantânea e sem
// nenhuma chamada de rede repetida, diferente do modelo antigo com a
// API do Drive.
// ======================================================================
document.addEventListener('DOMContentLoaded', async () => {
    configurarEventosDeBusca();
    configurarEventosDeFiltro();
    await carregarDados();
    preencherFiltros();

    const parametros = new URLSearchParams(window.location.search);
    const slugDaUrl = parametros.get('tcc');

    // Se a página foi aberta com o link direto de um TCC (ex: ?tcc=compostagem-no-solo),
    // já abre a página de detalhe dele, sem passar pela busca
    if (slugDaUrl) {
        const tcc = TODOS_OS_TCCS.find(t => t.slug === slugDaUrl);
        if (tcc) {
            TCC_DETALHE_ATUAL = tcc;
            renderizarDetalhe(tcc);
            mostrarViewDetalhe();
            return;
        }
    }

    // Se a página foi aberta com um link de busca compartilhado
    // (ex: ?q=solo&ano=2025&orientador=Prof.%20Ricardo), já preenche
    // o campo e os filtros e aplica a busca
    const termoDaUrl = parametros.get('q') || '';
    const anoDaUrl = parametros.get('ano') || '';
    const orientadorDaUrl = parametros.get('orientador') || '';

    const input = document.getElementById('inputPesquisa');
    if (input) input.value = termoDaUrl;
    document.getElementById('filtroAno').value = anoDaUrl;
    document.getElementById('filtroOrientador').value = orientadorDaUrl;

    aplicarBusca(termoDaUrl, { atualizarUrl: false });
});

// Sincroniza a tela com a URL quando o usuário usa os botões
// voltar/avançar do navegador
window.addEventListener('popstate', () => {
    if (!indiceFuse) return; // dados ainda carregando

    const slug = new URLSearchParams(window.location.search).get('tcc');
    const tcc = slug ? TODOS_OS_TCCS.find(t => t.slug === slug) : null;

    if (tcc) {
        TCC_DETALHE_ATUAL = tcc;
        renderizarDetalhe(tcc);
        mostrarViewDetalhe();
    } else {
        mostrarViewBusca();
        aplicarBusca(document.getElementById('inputPesquisa').value, { atualizarUrl: false });
    }
});

async function carregarDados() {
    const statusDiv = document.getElementById('status');

    if (typeof Papa === 'undefined' || typeof Fuse === 'undefined') {
        console.error("❌ PapaParse ou Fuse.js não carregaram. Verifique se os <script> do CDN estão corretos no index.html e se a internet/rede não está bloqueando cdnjs.cloudflare.com.");
        statusDiv.innerHTML = "❌ Erro ao carregar bibliotecas necessárias.";
        renderizarEstado(`
            <div class="empty-state empty-state-error">
                <div class="empty-state-icon">⚠️</div>
                <p>Não foi possível carregar os componentes do site.</p>
                <span>Verifique sua conexão com a internet e recarregue a página.</span>
            </div>
        `);
        return;
    }

    statusDiv.innerHTML = `<span class="spinner"></span> Carregando acervo...`;
    renderizarEstado(`
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
    `);

    try {
        const resposta = await fetch(CSV_URL);
        if (!resposta.ok) throw new Error(`Falha ao buscar a planilha (HTTP ${resposta.status})`);

        const textoCsv = await resposta.text();
        const analisado = Papa.parse(textoCsv, { header: true, skipEmptyLines: true });

        TODOS_OS_TCCS = analisado.data
            .map(linhaParaTCC)
            .filter(tcc => tcc.titulo); // descarta linhas em branco no fim da planilha

        atribuirSlugsUnicos(TODOS_OS_TCCS);

        indiceFuse = new Fuse(TODOS_OS_TCCS, {
            keys: [
                { name: 'titulo', weight: 0.5 },
                { name: 'palavrasChave', weight: 0.3 },
                { name: 'nomesAutores', weight: 0.15 },
                { name: 'orientador', weight: 0.05 },
            ],
            threshold: 0.35,
            ignoreLocation: true,
        });
    } catch (erro) {
        console.error("❌ Erro ao carregar a planilha:", erro);
        statusDiv.innerHTML = "❌ Não foi possível carregar o acervo agora.";
        renderizarEstado(`
            <div class="empty-state empty-state-error">
                <div class="empty-state-icon">⚠️</div>
                <p>Erro ao carregar os TCCs.</p>
                <span>Verifique sua conexão ou tente novamente em instantes.</span>
            </div>
        `);
    }
}

// Converte uma linha do CSV (objeto com as colunas do formulário) em um
// objeto TCC pronto para busca e exibição.
function linhaParaTCC(linha) {
    const autores = [1, 2, 3]
        .map(n => {
            // Tenta ler o novo campo único primeiro
            const completo = valorColuna(linha, `nome completo do autor ${n}`, `autor ${n}`);
            if (completo) return completo;

            // Compatibilidade com TCCs antigos (Nome e Sobrenome separados)
            const nome = valorColuna(linha, `nome do autor ${n}`);
            const sobrenome = valorColuna(linha, `sobrenome do autor ${n}`);
            return [nome, sobrenome].filter(Boolean).join(' ');
        })
        .filter(Boolean);

    return {
        titulo: valorColuna(linha, 'titulo do tcc', 'titulo'),
        autores,
        nomesAutores: autores.join(', '),
        orientador: valorColuna(linha, 'orientador'),
        ano: valorColuna(linha, 'ano de conclusao', 'ano'),
        palavrasChave: valorColuna(linha, 'palavras-chave', 'palavras chave'),
        link: valorColuna(linha, 'anexe', 'tcc aqui', 'link do arquivo', 'drive'),
        resumo: valorColuna(linha, 'resumo'),
        carimbo: valorColuna(linha, 'carimbo de data'),
    };
}

// Busca uma coluna pelo nome, ignorando acentos/maiúsculas e tolerando
// pequenas variações no texto do cabeçalho do formulário.
function valorColuna(linha, ...termosBusca) {
    const chaves = Object.keys(linha);
    for (const termo of termosBusca) {
        const chave = chaves.find(c => normalizarTexto(c).includes(normalizarTexto(termo)));
        if (chave && linha[chave]) return linha[chave].toString().trim();
    }
    return '';
}

function normalizarTexto(texto) {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// Gera um identificador curto e legível para a URL a partir do título
// (ex: "Compostagem no Solo" -> "compostagem-no-solo"), evitando
// colisões quando dois títulos geram o mesmo slug.
function gerarSlug(texto) {
    return normalizarTexto(texto || 'tcc').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'tcc';
}

function atribuirSlugsUnicos(listaDeTccs) {
    const usados = new Set();
    listaDeTccs.forEach(tcc => {
        const base = gerarSlug(tcc.titulo);
        let slug = base;
        let contador = 2;
        while (usados.has(slug)) {
            slug = `${base}-${contador}`;
            contador++;
        }
        usados.add(slug);
        tcc.slug = slug;
    });
}

// ======================================================================
// FILTROS DE ANO E ORIENTADOR
// Preenchidos automaticamente a partir dos próprios dados — se um TCC
// novo trouxer um ano ou orientador inédito, ele aparece sozinho aqui,
// sem precisar mexer no código.
// ======================================================================
function preencherFiltros() {
    const selectAno = document.getElementById('filtroAno');
    const selectOrientador = document.getElementById('filtroOrientador');

    const anos = [...new Set(TODOS_OS_TCCS.map(t => t.ano).filter(Boolean))].sort().reverse();
    const orientadores = [...new Set(TODOS_OS_TCCS.map(t => t.orientador).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

    anos.forEach(ano => {
        const opcao = document.createElement('option');
        opcao.value = ano;
        opcao.textContent = ano;
        selectAno.appendChild(opcao);
    });

    orientadores.forEach(orientador => {
        const opcao = document.createElement('option');
        opcao.value = orientador;
        opcao.textContent = orientador;
        selectOrientador.appendChild(opcao);
    });
}

function configurarEventosDeFiltro() {
    const selectAno = document.getElementById('filtroAno');
    const selectOrientador = document.getElementById('filtroOrientador');
    const btnLimpar = document.getElementById('btnLimparFiltros');

    selectAno.addEventListener('change', () => aplicarBusca(document.getElementById('inputPesquisa').value));
    selectOrientador.addEventListener('change', () => aplicarBusca(document.getElementById('inputPesquisa').value));

    btnLimpar.addEventListener('click', () => {
        selectAno.value = '';
        selectOrientador.value = '';
        aplicarBusca(document.getElementById('inputPesquisa').value);
    });
}

function atualizarVisibilidadeBtnLimpar() {
    const temFiltroAtivo = document.getElementById('filtroAno').value || document.getElementById('filtroOrientador').value;
    document.getElementById('btnLimparFiltros').hidden = !temFiltroAtivo;
}
// ======================================================================
// EVENTOS DE BUSCA (instantânea, sem debounce — os dados já estão
// carregados em memória, então não há custo em buscar a cada tecla)
// ======================================================================
function configurarEventosDeBusca() {
    const input = document.getElementById('inputPesquisa');
    if (!input) return;

    input.addEventListener('input', () => aplicarBusca(input.value));

    input.addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter') {
            evento.preventDefault();
            aplicarBusca(input.value);
        }
    });
}

function dispararBusca() {
    aplicarBusca(document.getElementById('inputPesquisa').value);
}

function aplicarBusca(termoPesquisa, opcoes = {}) {
    const { atualizarUrl = true } = opcoes;
    const termoLimpo = (termoPesquisa || '').trim();
    const ano = document.getElementById('filtroAno').value;
    const orientador = document.getElementById('filtroOrientador').value;
    const statusDiv = document.getElementById('status');
    const idDestaBusca = ++idBuscaAtual;

    atualizarVisibilidadeBtnLimpar();
    if (atualizarUrl) atualizarUrlBusca(termoLimpo, { ano, orientador });

    if (!indiceFuse) return; // dados ainda carregando

    if (termoLimpo.length > 0 && termoLimpo.length < MIN_CARACTERES_BUSCA) {
        statusDiv.innerHTML = `Continue digitando... (mínimo ${MIN_CARACTERES_BUSCA} caracteres)`;
        renderizarEstado('');
        return;
    }

    let resultados = termoLimpo
        ? indiceFuse.search(termoLimpo).map(r => r.item)
        : TODOS_OS_TCCS;

    if (ano) resultados = resultados.filter(tcc => tcc.ano === ano);
    if (orientador) resultados = resultados.filter(tcc => tcc.orientador === orientador);

    if (idDestaBusca !== idBuscaAtual) return; // busca mais recente já assumiu

    renderizarResultados(resultados, termoLimpo);
}

// ======================================================================
// LINK COMPARTILHÁVEL DA BUSCA
// ======================================================================
function atualizarUrlBusca(termo, filtros = {}) {
    const url = new URL(window.location.href);

    if (termo) url.searchParams.set('q', termo); else url.searchParams.delete('q');
    if (filtros.ano) url.searchParams.set('ano', filtros.ano); else url.searchParams.delete('ano');
    if (filtros.orientador) url.searchParams.set('orientador', filtros.orientador); else url.searchParams.delete('orientador');
    url.searchParams.delete('tcc'); // uma busca normal nunca deve manter um TCC específico aberto na URL

    window.history.replaceState({}, '', url);
}

// ======================================================================
// RENDERIZAÇÃO DOS RESULTADOS
// ======================================================================
function renderizarEstado(html) {
    document.getElementById('listaResultados').innerHTML = html;
}

function renderizarResultados(resultados, termo) {
    const statusDiv = document.getElementById('status');
    const listaDiv = document.getElementById('listaResultados');
    listaDiv.innerHTML = "";

    if (resultados.length === 0) {
        statusDiv.innerHTML = termo
            ? `⚠️ Nenhum resultado para <strong>"${escapeHTML(termo)}"</strong>`
            : `⚠️ O acervo ainda não tem nenhum TCC cadastrado.`;
        renderizarEstado(`
            <div class="empty-state">
                <div class="empty-state-icon">🔎</div>
                <p>Não encontramos nenhum TCC com esse termo.</p>
                <span>Tente palavras-chave mais gerais, como o tema do trabalho.</span>
            </div>
        `);
        return;
    }

    statusDiv.innerHTML = termo
        ? `
            ✅ ${resultados.length} resultado${resultados.length > 1 ? 's' : ''} para <strong>"${escapeHTML(termo)}"</strong>
          `
        : `📚 ${resultados.length} TCC${resultados.length > 1 ? 's' : ''} no acervo`;

    resultados.forEach((tcc, indice) => {
        const card = document.createElement('div');
        card.className = 'tcc-card tcc-card-clicavel';
        card.style.animationDelay = `${indice * 45}ms`;
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        card.innerHTML = `
            <div class="tcc-info">
                <div class="pdf-icon">${escapeHTML(tcc.ano || 'TCC')}</div>
                <div>
                    <div class="tcc-title">${escapeHTML(tcc.titulo)}</div>
                    <div class="tcc-meta">Autores: ${escapeHTML(tcc.nomesAutores)} <br> Orientação: ${escapeHTML(tcc.orientador)}</div>
                </div>
            </div>
            <div class="tcc-acoes">
                <a href="${escapeAtributo(tcc.link)}" target="_blank" rel="noopener" class="btn-access">Visualizar</a>
                <button type="button" class="btn-referencia" onclick="copiarReferencia(${indice}, ${termo ? `'${escapeAtributo(termo)}'` : 'null'})">📋 Referência</button>
            </div>
        `;

        // O card inteiro abre o detalhe, mas os botões/links de dentro dele
        // (Visualizar, Referência) continuam funcionando normalmente, sem
        // disparar a navegação pro detalhe junto.
        card.addEventListener('click', (evento) => {
            if (evento.target.closest('a, button')) return;
            abrirDetalhe(tcc.slug);
        });
        card.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                if (evento.target.closest('a, button')) return;
                evento.preventDefault();
                abrirDetalhe(tcc.slug);
            }
        });

        listaDiv.appendChild(card);
    });

    // Guarda a lista atualmente exibida para o botão de referência conseguir
    // encontrar o TCC certo pelo índice do card, sem precisar re-buscar.
    listaDiv._resultadosAtuais = resultados;
}

// ======================================================================
// REFERÊNCIA ABNT
// ======================================================================
function montarReferenciaABNT(tcc) {
    const autoresFormatados = tcc.autores
        .map(nomeCompleto => formatarAutorABNT(nomeCompleto))
        .join('; ');

    const hoje = new Date();
    const dataAcesso = `${String(hoje.getDate()).padStart(2, '0')} ${MESES_ABREVIADOS[hoje.getMonth()]} ${hoje.getFullYear()}`;
    const ano = tcc.ano || '[ano não informado]';

    return `${autoresFormatados}. ${tcc.titulo}. ${ano}. Trabalho de Conclusão de Curso (Curso Técnico em ${CURSO}) — ${ESCOLA}, ${CIDADE}, ${UF}, ${ano}. Disponível em: ${tcc.link || '[link não informado]'}. Acesso em: ${dataAcesso}.`;
}

function copiarReferencia(indice) {
    const listaDiv = document.getElementById('listaResultados');
    const tcc = listaDiv._resultadosAtuais && listaDiv._resultadosAtuais[indice];
    if (!tcc) return;
    executarCopiaDeReferencia(tcc);
}

function executarCopiaDeReferencia(tcc) {
    const texto = montarReferenciaABNT(tcc);

    if (navigator.clipboard) {
        navigator.clipboard.writeText(texto).catch(erro => console.error("Não foi possível copiar:", erro));
    }

    const toast = document.getElementById('toastReferencia');
    const toastTexto = document.getElementById('toastTexto');
    if (!toast || !toastTexto) return;

    toastTexto.textContent = texto;
    toast.classList.add('visivel');
    clearTimeout(toast._temporizador);
    toast._temporizador = setTimeout(() => toast.classList.remove('visivel'), 6000);
}

// ======================================================================
// PÁGINA DE DETALHE DO TCC
// ======================================================================
function mostrarViewBusca() {
    document.getElementById('viewDetalhe').hidden = true;
    document.getElementById('viewBusca').hidden = false;
}

function mostrarViewDetalhe() {
    document.getElementById('viewBusca').hidden = true;
    document.getElementById('viewDetalhe').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function abrirDetalhe(slug) {
    const tcc = TODOS_OS_TCCS.find(t => t.slug === slug);
    if (!tcc) return;

    TCC_DETALHE_ATUAL = tcc;
    renderizarDetalhe(tcc);
    mostrarViewDetalhe();

    const url = new URL(window.location.href);
    url.searchParams.set('tcc', slug);
    window.history.pushState({ tcc: slug }, '', url);
}

function fecharDetalhe(opcoes = {}) {
    const { atualizarHistorico = true } = opcoes;
    TCC_DETALHE_ATUAL = null;

    if (atualizarHistorico) {
        const url = new URL(window.location.href);
        url.searchParams.delete('tcc');
        window.history.pushState({}, '', url);
    }

    mostrarViewBusca();
}

function renderizarDetalhe(tcc) {
    const container = document.getElementById('conteudoDetalhe');

    const tags = separarPalavrasChave(tcc.palavrasChave);

    const tagsHtml = tags.length
        ? tags.map(tag => {
            const tagEscapada = escapeAtributo(tag);
            return `<button type="button" class="tag-palavra-chave" onclick="pesquisarPorTag('${tagEscapada}')">${escapeHTML(tag)}</button>`;
          }).join('')
        : '<span class="detalhe-info-linha">Nenhuma palavra-chave cadastrada.</span>';

    // Tratamento de texto para o resumo
    const textoResumo = tcc.resumo && tcc.resumo.trim() !== '' 
        ? escapeHTML(tcc.resumo) 
        : 'Nenhum resumo disponibilizado para este trabalho.';

    container.innerHTML = `
        <div class="detalhe-chip-ano">${escapeHTML(tcc.ano || 'Ano não informado')}</div>
        <h1 class="detalhe-titulo">${escapeHTML(tcc.titulo)}</h1>

        <div class="detalhe-info">
            <div class="detalhe-info-linha"><strong>Autor${tcc.autores.length > 1 ? 'es' : ''}:</strong> ${escapeHTML(tcc.nomesAutores)}</div>
            <div class="detalhe-info-linha"><strong>Orientação:</strong> ${escapeHTML(tcc.orientador)}</div>
        </div>

        <div class="detalhe-secao-titulo">Resumo</div>
        <div class="detalhe-resumo-caixa">
            <p>${textoResumo}</p>
        </div>

        <div class="detalhe-secao-titulo">Palavras-chave</div>
        <div class="detalhe-tags">${tagsHtml}</div>

        <div class="detalhe-acoes">
            <a href="${escapeAtributo(tcc.link)}" target="_blank" rel="noopener" class="btn-access">Visualizar TCC completo</a>
            <button type="button" class="btn-referencia" onclick="copiarReferenciaDetalhe()">📋 Copiar referência (ABNT)</button>
        </div>
    `;
}

// Aceita palavras-chave separadas por vírgula (formato legado) ou
// ponto e vírgula (formato ABNT usado no TCC).
function separarPalavrasChave(texto) {
    return (texto || '')
        .split(/[;,]/)
        .map(tag => tag.trim())
        .filter(Boolean);
}

// Clicar numa palavra-chave da página de detalhe volta pra busca já
// filtrada por aquele tema
function pesquisarPorTag(tag) {
    fecharDetalhe({ atualizarHistorico: false });
    document.getElementById('inputPesquisa').value = tag;
    document.getElementById('filtroAno').value = '';
    document.getElementById('filtroOrientador').value = '';
    aplicarBusca(tag);
}

function copiarReferenciaDetalhe() {
    if (!TCC_DETALHE_ATUAL) return;
    executarCopiaDeReferencia(TCC_DETALHE_ATUAL);
}

// ======================================================================
// UTILITÁRIOS
// ======================================================================
function escapeHTML(texto) {
    const div = document.createElement('div');
    div.innerText = texto || '';
    return div.innerHTML;
}

function escapeAtributo(texto) {
    return (texto || '')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
