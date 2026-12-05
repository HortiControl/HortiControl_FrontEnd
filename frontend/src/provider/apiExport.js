import axios from "axios";

const EXPORT_API_URL = import.meta.env.VITE_EXPORT_API_URL ?? "/export-api";

const apiExport = axios.create({
  baseURL: EXPORT_API_URL,
  withCredentials: true,
});

/*
 * O cookie CSRF do microsserviço é httpOnly, então o JavaScript não
 * consegue lê-lo. O valor vem por GET /csrf, que também informa qual
 * header usar — assim o nome não fica duplicado aqui.
 *
 * Não dá pra guardar o token em memória: o servidor troca o cookie depois
 * do POST, aí um token reaproveitado volta 403. Por isso buscamos sempre.
 */
async function obterCsrf() {
  const { data } = await apiExport.get("/csrf");

  if (!data?.token || typeof data.token !== "string") {
    throw new Error(
      "Não foi possível obter o token CSRF do serviço de exportação de PDF."
    );
  }

  return {
    token: data.token,
    headerName: data?.headerName ?? "X-XSRF-TOKEN-EXPORTACAO",
  };
}

function definirHeader(config, nome, valor) {
  if (typeof config.headers?.set === "function") {
    config.headers.set(nome, valor);
  } else {
    config.headers = {
      ...config.headers,
      [nome]: valor,
    };
  }
}

// Só o POST /exportacoes altera estado; os demais endpoints são GET.
apiExport.interceptors.request.use(async (config) => {
  const metodo = (config.method || "get").toLowerCase();

  if (metodo === "post") {
    const { token, headerName } = await obterCsrf();
    definirHeader(config, headerName, token);
  }

  return config;
});

// Se mesmo assim der 403, tenta mais uma vez com um token novo.
apiExport.interceptors.response.use(
  (response) => response,
  (error) => {
    const requisicao = error.config;

    if (error.response?.status === 403 && requisicao && !requisicao._repetida) {
      requisicao._repetida = true;
      return apiExport(requisicao);
    }

    return Promise.reject(error);
  }
);

export default apiExport;
