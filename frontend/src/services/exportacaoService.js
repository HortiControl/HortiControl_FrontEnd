import apiExport from "../provider/apiExport";

// O microsserviço não devolve o PDF na hora: ele aceita o pedido e vai
// processando. Por isso aqui a gente pergunta de tempos em tempos se já ficou
// pronto antes de baixar.
const INTERVALO = 1000;
const MAX_TENTATIVAS = 30;

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function baixar(conteudo, nome) {
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement("a");

  link.href = url;
  link.download = nome || "pedidos.pdf";
  link.click();

  URL.revokeObjectURL(url);
}

function extrairMensagemErro(error, fallback) {
  const data = error?.response?.data;
  if (data && typeof data === "object") {
    return data.mensagem || data.message || data.erro || fallback;
  }
  return error?.message || fallback;
}

export async function exportarPedidosPdf(filtro) {
  let solicitacao;

  try {
    const response = await apiExport.post("/exportacoes", filtro);
    solicitacao = response.data;
  } catch (error) {
    throw new Error(
      extrairMensagemErro(
        error,
        "Não foi possível iniciar a exportação do PDF."
      )
    );
  }

  if (!solicitacao?.id) {
    throw new Error(
      "Resposta inválida do serviço de exportação ao iniciar o PDF."
    );
  }

  let exportacao = solicitacao;

  for (let i = 0; i < MAX_TENTATIVAS; i++) {
    if (exportacao.status === "CONCLUIDA" || exportacao.status === "FALHOU") {
      break;
    }

    await esperar(INTERVALO);

    try {
      const { data } = await apiExport.get(`/exportacoes/${solicitacao.id}`);
      exportacao = data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(
          error,
          "Falha ao consultar o andamento da exportação do PDF."
        )
      );
    }
  }

  if (exportacao.status === "FALHOU") {
    throw new Error(exportacao.motivoDaFalha || "A exportação falhou.");
  }

  if (exportacao.status !== "CONCLUIDA") {
    throw new Error("A exportação está demorando mais que o esperado.");
  }

  let arquivo;
  try {
    const response = await apiExport.get(
      `/exportacoes/${solicitacao.id}/arquivo`,
      { responseType: "blob" },
    );
    arquivo = response.data;
  } catch (error) {
    throw new Error(
      extrairMensagemErro(error, "Não foi possível baixar o arquivo PDF.")
    );
  }

  if (!(arquivo instanceof Blob) || arquivo.size === 0) {
    throw new Error("O arquivo PDF retornado está vazio ou inválido.");
  }

  baixar(arquivo, exportacao.nomeDoArquivo);

  return exportacao;
}
