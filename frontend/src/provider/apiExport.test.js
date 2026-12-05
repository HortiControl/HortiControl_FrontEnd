import { describe, it, expect, beforeEach } from 'vitest'
import apiExport from './apiExport'

let chamadas

function instalarAdapter(handler) {
  apiExport.defaults.adapter = async (config) => {
    chamadas.push({
      method: (config.method || 'get').toLowerCase(),
      url: config.url,
      headers: config.headers,
    })
    const { status = 200, data = {} } = handler(config)
    const resposta = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) {
      const erro = new Error(`HTTP ${status}`)
      erro.config = config
      erro.response = resposta
      throw erro
    }
    return resposta
  }
}

const csrfOk = {
  status: 200,
  data: { token: 'tok-export-1', headerName: 'X-XSRF-TOKEN-EXPORTACAO' },
}

beforeEach(() => {
  chamadas = []
})

describe('apiExport (interceptor CSRF e retry)', () => {
  it('GET não solicita /csrf', async () => {
    instalarAdapter(() => ({ data: { status: 'CONCLUIDA' } }))
    await apiExport.get('/exportacoes/123')
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe('/exportacoes/123')
  })

  it('POST busca /csrf e envia token no header configurado', async () => {
    instalarAdapter((c) => (c.url === '/csrf' ? csrfOk : { data: { id: 'abc' } }))
    await apiExport.post('/exportacoes', { escopo: 'ATIVOS' })

    expect(chamadas.map((c) => c.url)).toEqual(['/csrf', '/exportacoes'])
    expect(chamadas[1].headers.get('X-XSRF-TOKEN-EXPORTACAO')).toBe('tok-export-1')
  })

  it('falha com mensagem clara se /csrf retornar HTML ou resposta sem token', async () => {
    instalarAdapter(() => ({ data: '<!doctype html><html></html>' }))
    await expect(apiExport.post('/exportacoes', {})).rejects.toThrow(
      'Não foi possível obter o token CSRF do serviço de exportação de PDF.'
    )
  })

  it('em caso de 403 tenta novamente uma unica vez com novo token CSRF', async () => {
    let tentativasPost = 0
    instalarAdapter((c) => {
      if (c.url === '/csrf') return csrfOk
      tentativasPost += 1
      if (tentativasPost === 1) return { status: 403 }
      return { data: { id: 'ok-apos-retry' } }
    })

    const { data } = await apiExport.post('/exportacoes', { escopo: 'ATIVOS' })
    expect(data.id).toBe('ok-apos-retry')
    expect(chamadas.filter((c) => c.url === '/csrf')).toHaveLength(2)
    expect(tentativasPost).toBe(2)
  })
})
