/* Hipotermia – material de estudo. HTML/CSS/JS puro, sem build. */
(function () {
  "use strict";

  var CHAVE = "hipotermia.v1";
  var LETRAS = ["A", "B", "C", "D"];
  var ELOGIOS = ["Muito bem!", "Isso mesmo!", "Correto!", "Boa!", "Você acertou!"];
  var dados = null;
  var estado = carregar();
  var promptInstalacao = null;

  var $ = function (id) { return document.getElementById(id); };
  var telas = ["tela-inicio", "tela-pergunta", "tela-fim", "tela-creditos"];

  /* ---------- utilidades ---------- */
  function embaralhar(lista) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function perguntaPorId(id) {
    for (var i = 0; i < dados.perguntas.length; i++) if (dados.perguntas[i].id === id) return dados.perguntas[i];
    return null;
  }
  function todosIds() { return dados.perguntas.map(function (p) { return p.id; }); }

  /* ---------- estado salvo ---------- */
  function estadoNovo() {
    return { rodada: null, reforco: [], sessaoReforco: null };
  }
  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (!bruto) return estadoNovo();
      var e = JSON.parse(bruto);
      if (!e || typeof e !== "object") return estadoNovo();
      e.reforco = Array.isArray(e.reforco) ? e.reforco : [];
      return e;
    } catch (err) { return estadoNovo(); }
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (err) {}
  }
  function limparSessao(s) {
    // remove ids inválidos (por exemplo, se as perguntas mudarem)
    if (!s) return null;
    var validos = todosIds();
    s.fila = (s.fila || []).filter(function (id) { return validos.indexOf(id) >= 0; });
    s.concluidas = (s.concluidas || []).filter(function (id) { return validos.indexOf(id) >= 0; });
    return s;
  }

  /* ---------- rodadas ---------- */
  function novaRodada() {
    estado.rodada = { fila: embaralhar(todosIds()), concluidas: [], atual: null, respostas: 0, erros: 0 };
    salvar();
  }
  function novaSessaoReforco() {
    estado.sessaoReforco = { fila: embaralhar(estado.reforco), concluidas: [], atual: null, total: estado.reforco.length };
    salvar();
  }
  function sessao(modo) { return modo === "reforco" ? estado.sessaoReforco : estado.rodada; }

  function prepararAtual(s) {
    if (!s.fila.length) { s.atual = null; return; }
    var id = s.fila[0];
    if (!s.atual || s.atual.id !== id || s.atual.respondida) {
      if (!(s.atual && s.atual.id === id)) {
        s.atual = { id: id, ordem: embaralhar([0, 1, 2, 3]), respondida: false, escolha: null, tipo: null };
      }
    }
  }

  // Recoloca a pergunta na fila, de 3 a 5 posições depois (ou no fim, se sobrarem menos).
  function recolocar(s, id) {
    s.fila.shift();
    var distancia = 3 + Math.floor(Math.random() * 3); // 3, 4 ou 5
    var pos = Math.min(distancia, s.fila.length);
    s.fila.splice(pos, 0, id);
  }

  function adicionarReforco(id) {
    if (estado.reforco.indexOf(id) < 0) estado.reforco.push(id);
  }
  function tirarDoReforco(id) {
    var i = estado.reforco.indexOf(id);
    if (i >= 0) estado.reforco.splice(i, 1);
    // se estiver numa sessão de reforço guardada, tira também da fila dela
    var sr = estado.sessaoReforco;
    if (sr && estado.modoAtual !== "reforco") {
      var j = sr.fila.indexOf(id);
      if (j >= 0) sr.fila.splice(j, 1);
      if (sr.atual && sr.atual.id === id) sr.atual = null;
    }
  }

  /* ---------- navegação ---------- */
  function mostrar(id) {
    telas.forEach(function (t) { $(t).hidden = t !== id; });
    window.scrollTo(0, 0);
  }

  function atualizarInicio() {
    var r = estado.rodada;
    var feitas = r ? r.concluidas.length : 0;
    var rotulo = "Progresso da rodada";
    if (r && r.terminada) rotulo = "Última rodada concluída";
    else if (r && (feitas > 0 || r.respostas > 0)) rotulo = "Rodada em andamento";
    $("progresso-rotulo").textContent = rotulo;
    $("progresso-valor").textContent = feitas + " de 30";
    $("barra-preenchida").style.width = (feitas / 30 * 100) + "%";
    $("barra-progresso").setAttribute("aria-valuenow", String(feitas));

    var emAndamento = r && !r.terminada && (r.respostas > 0 || r.atual);
    $("btn-estudar").textContent = emAndamento ? "Continuar estudando" : "Estudar";

    var n = estado.reforco.length;
    $("reforco-contagem").textContent = String(n);
    $("btn-reforco").disabled = n === 0;
    $("reforco-nota").hidden = n !== 0;
    $("btn-reforco").setAttribute("aria-label", n === 0 ? "Reforço: nenhuma pergunta" : "Reforço: " + n + (n === 1 ? " pergunta" : " perguntas"));
  }

  function irInicio() {
    estado.modoAtual = null;
    salvar();
    atualizarInicio();
    mostrar("tela-inicio");
  }

  function iniciarEstudo() {
    if (!estado.rodada || estado.rodada.terminada) novaRodada();
    estado.modoAtual = "estudo";
    abrirPergunta();
  }

  function iniciarReforco() {
    if (!estado.reforco.length) return;
    var sr = limparSessao(estado.sessaoReforco);
    // garante que a sessão contenha exatamente as perguntas do reforço
    if (!sr || sr.terminada) novaSessaoReforco();
    else {
      estado.reforco.forEach(function (id) {
        if (sr.fila.indexOf(id) < 0 && sr.concluidas.indexOf(id) < 0) sr.fila.push(id);
      });
      sr.fila = sr.fila.filter(function (id) { return estado.reforco.indexOf(id) >= 0; });
      if (!sr.fila.length) novaSessaoReforco();
    }
    estado.modoAtual = "reforco";
    abrirPergunta();
  }

  /* ---------- pergunta ---------- */
  function abrirPergunta() {
    var modo = estado.modoAtual;
    var s = sessao(modo);
    if (!s) { irInicio(); return; }
    if (modo === "reforco") s.fila = s.fila.filter(function (id) { return estado.reforco.indexOf(id) >= 0; });
    if (!s.fila.length) { terminar(modo); return; }
    prepararAtual(s);
    salvar();
    renderizarPergunta();
    mostrar("tela-pergunta");
  }

  function renderizarPergunta() {
    var modo = estado.modoAtual;
    var s = sessao(modo);
    var a = s.atual;
    var p = perguntaPorId(a.id);

    $("modo-rotulo").textContent = modo === "reforco" ? "Reforço" : "Estudo";
    var total = modo === "reforco" ? (s.concluidas.length + s.fila.length) : 30;
    $("quiz-progresso").textContent = s.concluidas.length + " de " + total + " concluídas";
    $("quiz-barra").style.width = (s.concluidas.length / total * 100) + "%";

    $("pergunta-tema").textContent = p.tema || "";
    $("pergunta-texto").textContent = p.pergunta;
    var caixa = $("alternativas");
    caixa.innerHTML = "";
    a.ordem.forEach(function (idx, pos) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "alternativa";
      b.dataset.indice = String(idx);
      var l = document.createElement("span");
      l.className = "letra";
      l.textContent = LETRAS[pos];
      var t = document.createElement("span");
      t.textContent = p.alternativas[idx];
      b.appendChild(l); b.appendChild(t);
      b.addEventListener("click", function () { responder(idx); });
      caixa.appendChild(b);
    });
    $("btn-nao-sei").disabled = false;
    $("retorno").hidden = true;

    if (a.respondida) mostrarRetorno();
  }

  function responder(idx) {
    var s = sessao(estado.modoAtual);
    var a = s.atual;
    if (!a || a.respondida) return;
    var p = perguntaPorId(a.id);
    a.respondida = true;
    if (idx === null) { a.tipo = "naosei"; a.escolha = null; }
    else if (idx === p.correta) { a.tipo = "certa"; a.escolha = idx; }
    else { a.tipo = "errada"; a.escolha = idx; }

    if (estado.modoAtual === "estudo") estado.rodada.respostas = (estado.rodada.respostas || 0) + 1;

    if (a.tipo === "certa") {
      if (s.concluidas.indexOf(a.id) < 0) s.concluidas.push(a.id);
      // acertar tira a pergunta do Reforço, tanto no estudo quanto no próprio Reforço
      if (estado.modoAtual === "reforco") {
        var i = estado.reforco.indexOf(a.id);
        if (i >= 0) estado.reforco.splice(i, 1);
      } else {
        tirarDoReforco(a.id);
      }
    } else {
      adicionarReforco(a.id);
      if (estado.modoAtual === "estudo") estado.rodada.erros = (estado.rodada.erros || 0) + 1;
    }
    salvar();
    mostrarRetorno();
  }

  function mostrarRetorno() {
    var modo = estado.modoAtual;
    var s = sessao(modo);
    var a = s.atual;
    var p = perguntaPorId(a.id);
    var botoes = $("alternativas").querySelectorAll(".alternativa");
    botoes.forEach(function (b) {
      b.disabled = true;
      var idx = Number(b.dataset.indice);
      if (idx === p.correta) b.classList.add("certa");
      else if (a.tipo === "errada" && idx === a.escolha) b.classList.add("errada");
    });
    $("btn-nao-sei").disabled = true;

    var ret = $("retorno");
    ret.className = "retorno " + (a.tipo === "certa" ? "ok" : a.tipo === "errada" ? "erro" : "naosei");
    var letraCerta = LETRAS[a.ordem.indexOf(p.correta)];
    if (a.tipo === "certa") {
      $("retorno-titulo").textContent = ELOGIOS[a.id % ELOGIOS.length];
      $("retorno-resposta").textContent = "";
      if (modo === "reforco") $("retorno-extra").textContent = "Esta pergunta saiu do Reforço.";
      else $("retorno-extra").textContent = "";
    } else if (a.tipo === "errada") {
      $("retorno-titulo").textContent = "Não foi dessa vez.";
      $("retorno-resposta").textContent = "Resposta certa: " + letraCerta + ") " + p.alternativas[p.correta];
      $("retorno-extra").textContent = modo === "reforco"
        ? "Sem problema: esta pergunta volta a aparecer mais adiante."
        : "Esta pergunta foi para o Reforço e volta a aparecer mais adiante nesta rodada.";
    } else {
      $("retorno-titulo").textContent = "Vamos ver juntos.";
      $("retorno-resposta").textContent = "Resposta certa: " + letraCerta + ") " + p.alternativas[p.correta];
      $("retorno-extra").textContent = modo === "reforco"
        ? "Esta pergunta volta a aparecer mais adiante."
        : "Esta pergunta foi para o Reforço e volta a aparecer mais adiante nesta rodada.";
    }
    $("retorno-explicacao").textContent = p.explicacao;
    ret.hidden = false;
    $("btn-proxima").textContent = "Próxima";
    setTimeout(function () { ret.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, 50);
  }

  function proxima() {
    var modo = estado.modoAtual;
    var s = sessao(modo);
    var a = s.atual;
    if (!a || !a.respondida) return;
    if (a.tipo === "certa") s.fila.shift();
    else recolocar(s, a.id);
    s.atual = null;
    if (modo === "reforco") s.fila = s.fila.filter(function (id) { return estado.reforco.indexOf(id) >= 0; });
    salvar();
    if (!s.fila.length) { terminar(modo); return; }
    abrirPergunta();
  }

  function terminar(modo) {
    var s = sessao(modo);
    if (s) s.terminada = true;
    salvar();
    if (modo === "reforco") {
      $("fim-titulo").textContent = "Reforço concluído!";
      $("fim-texto").textContent = "Você revisou e acertou as perguntas do Reforço. Continue assim: revisar é uma ótima forma de aprender.";
      $("btn-estudar-de-novo").hidden = false;
      $("btn-estudar-de-novo").textContent = "Estudar as 30 perguntas";
      $("btn-fim-reforco").hidden = true;
      estado.sessaoReforco = null;
    } else {
      $("fim-titulo").textContent = "Rodada concluída!";
      var txt = "Parabéns! Você respondeu corretamente às 30 perguntas. Pode estudar de novo quando quiser, com as perguntas em outra ordem.";
      if (estado.reforco.length) {
        txt += " As perguntas que você errou ou marcou “Não tenho certeza” estão no Reforço, na tela inicial.";
      }
      $("fim-texto").textContent = txt;
      $("btn-estudar-de-novo").hidden = false;
      $("btn-estudar-de-novo").textContent = "Estudar de novo";
      $("btn-fim-reforco").hidden = estado.reforco.length === 0;
    }
    estado.fimModo = modo;
    salvar();
    mostrar("tela-fim");
  }

  /* ---------- créditos ---------- */
  function montarFontes() {
    var ul = $("lista-fontes");
    ul.innerHTML = "";
    (dados.fontes || []).forEach(function (f) {
      var li = document.createElement("li");
      li.textContent = f.ref + " ";
      if (f.url) {
        var a = document.createElement("a");
        a.href = f.url; a.target = "_blank"; a.rel = "noopener";
        a.textContent = "link";
        li.appendChild(a);
      }
      ul.appendChild(li);
    });
  }

  /* ---------- instalação ---------- */
  function estaInstalado() {
    try {
      return (window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || window.matchMedia("(display-mode: minimal-ui)").matches)) || window.navigator.standalone === true;
    } catch (e) { return false; }
  }
  function atualizarBotaoInstalar() {
    $("btn-instalar").hidden = estaInstalado();
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    promptInstalacao = e;
    atualizarBotaoInstalar();
  });
  window.addEventListener("appinstalled", function () {
    promptInstalacao = null;
    $("btn-instalar").hidden = true;
  });
  function abrirModal(id) { $(id).hidden = false; }
  function fecharModal(id) { $(id).hidden = true; }

  /* ---------- eventos ---------- */
  function ligarEventos() {
    $("btn-estudar").addEventListener("click", iniciarEstudo);
    $("btn-reforco").addEventListener("click", iniciarReforco);
    $("btn-voltar").addEventListener("click", irInicio);
    $("btn-nao-sei").addEventListener("click", function () { responder(null); });
    $("btn-proxima").addEventListener("click", proxima);

    $("btn-recomecar").addEventListener("click", function () { abrirModal("modal-recomecar"); });
    $("btn-recomecar-nao").addEventListener("click", function () { fecharModal("modal-recomecar"); });
    $("btn-recomecar-sim").addEventListener("click", function () {
      fecharModal("modal-recomecar");
      novaRodada();
      atualizarInicio();
    });

    $("btn-estudar-de-novo").addEventListener("click", function () {
      novaRodada();
      estado.modoAtual = "estudo";
      abrirPergunta();
    });
    $("btn-fim-reforco").addEventListener("click", iniciarReforco);
    $("btn-fim-inicio").addEventListener("click", irInicio);

    $("btn-creditos").addEventListener("click", function () { mostrar("tela-creditos"); });
    $("btn-creditos-voltar").addEventListener("click", irInicio);

    $("btn-instalar").addEventListener("click", function () {
      if (promptInstalacao) {
        var ev = promptInstalacao;
        promptInstalacao = null;
        ev.prompt();
        if (ev.userChoice) ev.userChoice.then(function (r) { if (r && r.outcome === "accepted") $("btn-instalar").hidden = true; });
      } else {
        abrirModal("modal-instalar");
      }
    });
    $("btn-instalar-fechar").addEventListener("click", function () { fecharModal("modal-instalar"); });
    ["modal-instalar", "modal-recomecar"].forEach(function (id) {
      $(id).addEventListener("click", function (e) { if (e.target === $(id)) fecharModal(id); });
    });
    try {
      var mq = window.matchMedia("(display-mode: standalone)");
      if (mq.addEventListener) mq.addEventListener("change", atualizarBotaoInstalar);
    } catch (e) {}
  }

  /* ---------- início ---------- */
  function iniciar() {
    estado.rodada = limparSessao(estado.rodada);
    estado.sessaoReforco = limparSessao(estado.sessaoReforco);
    estado.reforco = estado.reforco.filter(function (id) { return todosIds().indexOf(id) >= 0; });
    ligarEventos();
    montarFontes();
    atualizarBotaoInstalar();
    // retoma a sessão em que o aluno estava
    if (estado.modoAtual === "estudo" && estado.rodada && !estado.rodada.terminada) abrirPergunta();
    else if (estado.modoAtual === "reforco" && estado.sessaoReforco && !estado.sessaoReforco.terminada) abrirPergunta();
    else irInicio();

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      var registrar = function () { navigator.serviceWorker.register("sw.js").catch(function () {}); };
      if (document.readyState === "complete") registrar();
      else window.addEventListener("load", registrar);
    }
  }

  fetch("perguntas.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("perguntas"); return r.json(); })
    .then(function (d) { dados = d; iniciar(); })
    .catch(function () {
      document.body.innerHTML = "<p style='padding:24px;font-family:sans-serif'>Não foi possível carregar as perguntas. Verifique a conexão e tente de novo.</p>";
    });

  // exposto só para testes automatizados
  window.__hipotermia = { estado: function () { return estado; } };
})();
