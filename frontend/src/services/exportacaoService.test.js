import { describe, it, expect, beforeEach, vi } from 'vitest'
import apiExport from '../provider/apiExport'
import { exportarPedidosPdf } from './exportacaoService'

vi.mock('../provider/apiExport', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}))

describe('exportacaoService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-pdf')
    globalThis.URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  it('executa POST, aguarda CONCLUIDA e faz download do PDF', async () => {
    const pdfBlob = new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' })
    apiExport.post.mockResolvedValue({
      data: { id: 'exp-1', status: 'CONCLUIDA', nomeDoArquivo: 'pedidos.pdf' },
    })
    apiExport.get.mockResolvedValue({ data: pdfBlob })

    const resultado = await exportarPedidosPdf({ escopo: 'ATIVOS', pedidoIds: [1] })

    expect(resultado.id).toBe('exp-1')
    expect(apiExport.post).toHaveBeenCalledWith('/exportacoes', {
      escopo: 'ATIVOS',
      pedidoIds: [1],
    })
    expect(apiExport.get).toHaveBeenCalledWith('/exportacoes/exp-1/arquivo', {
      responseType: 'blob',
    })
    expect(URL.createObjectURL).toHaveBeenCalledWith(pdfBlob)
  })

  it('falha com mensagem clara quando resposta do POST não traz id', async () => {
    apiExport.post.mockResolvedValue({ data: '<html></html>' })

    await expect(exportarPedidosPdf({ escopo: 'ATIVOS' })).rejects.toThrow(
      'Resposta inválida do serviço de exportação ao iniciar o PDF.'
    )
  })

  it('propaga motivoDaFalha quando exportação termina com FALHOU', async () => {
    apiExport.post.mockResolvedValue({
      data: { id: 'exp-2', status: 'FALHOU', motivoDaFalha: 'Chave interna inválida' },
    })

    await expect(exportarPedidosPdf({ escopo: 'ATIVOS' })).rejects.toThrow(
      'Chave interna inválida'
    )
  })

  it('extrai mensagem amigável de erro HTTP do backend/microsserviço', async () => {
    apiExport.post.mockRejectedValue({
      response: { status: 500, data: { mensagem: 'Erro ao consultar pedidos internos' } },
    })

    await expect(exportarPedidosPdf({ escopo: 'ATIVOS' })).rejects.toThrow(
      'Erro ao consultar pedidos internos'
    )
  })
})
