import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { identificarReplica, ReplicaProvider, useReplica } from './ReplicaContext'
import api from '../provider/api'

vi.mock('../provider/api', () => ({
  default: {
    get: vi.fn(),
  },
}))

function criarStorageMock() {
  const dados = new Map()
  return {
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => dados.set(k, String(v)),
  }
}

function ConsumidorTeste() {
  const { replica, servidor, failover } = useReplica()
  return (
    <div>
      <span data-testid="replica">{replica}</span>
      <span data-testid="servidor">{servidor ?? 'nenhum'}</span>
      <span data-testid="failover">{String(failover)}</span>
    </div>
  )
}

describe('identificarReplica', () => {
  it('identifica porta :8080 como Réplica A (verde)', () => {
    const storage = criarStorageMock()
    expect(identificarReplica('10.0.2.99:8080', storage)).toEqual({
      replica: 'A',
      servidor: '10.0.2.99:8080',
      failover: false,
    })
  })

  it('identifica porta :8082 como Réplica B (azul)', () => {
    const storage = criarStorageMock()
    expect(identificarReplica('10.0.2.99:8082', storage)).toEqual({
      replica: 'B',
      servidor: '10.0.2.99:8082',
      failover: false,
    })
  })

  it('detecta failover quando Nginx tentou A e respondeu por B', () => {
    const storage = criarStorageMock()
    expect(identificarReplica('10.0.2.99:8080, 10.0.2.99:8082', storage)).toEqual({
      replica: 'B',
      servidor: '10.0.2.99:8082',
      failover: true,
    })
  })

  it('diferencia réplicas locais com mesmo :8080 e IPs distintos', () => {
    const storage = criarStorageMock()
    expect(identificarReplica('172.18.0.4:8080', storage).replica).toBe('A')
    expect(identificarReplica('172.18.0.5:8080', storage).replica).toBe('B')
    expect(identificarReplica('172.18.0.4:8080', storage).replica).toBe('A')
  })
})

describe('ReplicaProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete document.documentElement.dataset.replica
  })

  it('aplica data-replica="B" no HTML quando Nginx responde pela Réplica B (:8082)', async () => {
    api.get.mockResolvedValue({
      data: { token: 'ok' },
      headers: { 'x-upstream-server': '10.0.2.99:8082' },
    })

    render(
      <ReplicaProvider>
        <ConsumidorTeste />
      </ReplicaProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('replica').textContent).toBe('B')
    })

    expect(screen.getByTestId('servidor').textContent).toBe('10.0.2.99:8082')
    expect(screen.getByTestId('failover').textContent).toBe('false')
    expect(document.documentElement.dataset.replica).toBe('B')
  })
})
