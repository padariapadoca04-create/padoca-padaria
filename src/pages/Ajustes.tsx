import { useEffect, useRef, useState } from 'react'
import JsBarcode from 'jsbarcode'
import { sb, erroMsg } from '../lib/supabase'
import { R, kg, lerEtiqueta, codigoComanda, nomeComanda } from '../lib/util'
import { useApp } from '../store'
import { Modal } from '../components/ui'
import { CategoriasBox } from '../components/Categorias'

export default function Ajustes() {
  const { cfg, produtos, comandas, salvarCfg, recarregar, toast } = useApp()
  const [emp, setEmp] = useState({ razao_social: '', nome_fantasia: '', cnpj: '' })
  const [teste, setTeste] = useState('')
  const [imprimir, setImprimir] = useState<number[] | null>(null)
  const [novas, setNovas] = useState({ tipo: 'cartao', de: '', ate: '' })
  const [email, setEmail] = useState('')

  useEffect(() => {
    if (cfg) setEmp({ razao_social: cfg.razao_social || '', nome_fantasia: cfg.nome_fantasia || '', cnpj: cfg.cnpj || '' })
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email || ''))
  }, [cfg])
  if (!cfg) return null

  const cartoes = comandas.filter((c) => c.tipo === 'cartao' && c.ativo)
  const mesas = comandas.filter((c) => c.tipo === 'mesa' && c.ativo)

  async function criarComandas() {
    const de = parseInt(novas.de), ate = parseInt(novas.ate || novas.de)
    if (!de || ate < de || ate - de > 300) return toast('Confira os números', true)
    const base = novas.tipo === 'mesa' ? 900 : 0
    if (novas.tipo === 'mesa' && ate > 99) return toast('Mesas vão de 1 a 99', true)
    if (novas.tipo === 'cartao' && ate > 900) return toast('Comandas vão de 1 a 900', true)
    const rows = []
    for (let n = de; n <= ate; n++) rows.push({ numero: base + n, tipo: novas.tipo, nome: novas.tipo === 'mesa' ? `Mesa ${n}` : `Comanda ${n}`, ativo: true })
    const { error } = await sb.from('comandas').upsert(rows)
    if (error) return toast(erroMsg(error), true)
    toast(`${rows.length} criadas`); setNovas({ ...novas, de: '', ate: '' }); recarregar()
  }

  // testador de etiqueta: mostra como cada configuração leria o código
  const testes = /^2\d{12}$/.test(teste.trim())
    ? [4, 5, 6].flatMap((d) => (['preco', 'peso'] as const).map((tp) => ({ d, tp, r: lerEtiqueta(teste.trim(), { balanca_digitos: d, balanca_tipo: tp }, produtos) })))
    : []

  return (
    <div className="page">
      <h2>Ajustes</h2>
      <p className="lead">Balança, comandas, empresa e nota fiscal.</p>
      <div className="cfg">
        <div className="box">
          <h4>⚖️ Etiqueta da balança</h4>
          <div className="fld"><label>Dígitos do código do produto</label>
            <select value={cfg.balanca_digitos} onChange={(e) => salvarCfg({ balanca_digitos: +e.target.value })}>
              <option value={4}>4</option><option value={5}>5</option><option value={6}>6</option></select></div>
          <div className="fld"><label>O código de barras carrega</label>
            <select value={cfg.balanca_tipo} onChange={(e) => salvarCfg({ balanca_tipo: e.target.value as any })}>
              <option value="preco">Preço total (peso calculado)</option><option value="peso">Peso (preço calculado)</option></select></div>
          <div className="fld"><label>Testar uma etiqueta (bipe aqui)</label>
            <input value={teste} onChange={(e) => setTeste(e.target.value)} placeholder="2000070010350" inputMode="numeric" /></div>
          {teste && !testes.length && <p className="note">Etiqueta de balança tem 13 números e começa com 2.</p>}
          {testes.length > 0 && (
            <div className="tlist">
              {testes.map(({ d, tp, r }) => (
                <button key={d + tp} className={'topt' + (cfg.balanca_digitos === d && cfg.balanca_tipo === tp ? ' on' : '')}
                  onClick={() => salvarCfg({ balanca_digitos: d, balanca_tipo: tp })}>
                  <b>{d} dígitos · {tp === 'preco' ? 'preço' : 'peso'}</b>
                  <span>{r?.produto ? `${r.produto.nome} · ${kg(r.quantidade!)} · ${R(r.total!)}` : `cód. ${r?.plu} não cadastrado`}</span>
                </button>
              ))}
              <p className="note">Toque na opção que bateu com o que está impresso na etiqueta.</p>
            </div>
          )}
        </div>

        <CategoriasBox />

        <div className="box">
          <h4>🎫 Comandas e mesas</h4>
          <p className="note">{cartoes.length} comandas · {mesas.length} mesas cadastradas</p>
          <div className="acts mt">
            <button className="btn ghost sm" onClick={() => setImprimir(cartoes.map((c) => c.numero))}>🖨️ Imprimir comandas</button>
            <button className="btn ghost sm" onClick={() => setImprimir(mesas.map((c) => c.numero))}>🖨️ Imprimir mesas</button>
          </div>
          <div className="g3f mt">
            <div className="fld"><label>Tipo</label><select value={novas.tipo} onChange={(e) => setNovas({ ...novas, tipo: e.target.value })}><option value="cartao">Comanda</option><option value="mesa">Mesa</option></select></div>
            <div className="fld"><label>De</label><input inputMode="numeric" value={novas.de} onChange={(e) => setNovas({ ...novas, de: e.target.value })} /></div>
            <div className="fld"><label>Até</label><input inputMode="numeric" value={novas.ate} onChange={(e) => setNovas({ ...novas, ate: e.target.value })} /></div>
          </div>
          <button className="btn gold sm" onClick={criarComandas}>+ Criar</button>
          <p className="note mt">O código de barras da comanda é CMD + número (ex.: CMD0015). Mesa 3 = CMD0903.</p>
        </div>

        <div className="box">
          <h4>🏪 Empresa</h4>
          <div className="fld"><label>Nome fantasia</label><input value={emp.nome_fantasia} onChange={(e) => setEmp({ ...emp, nome_fantasia: e.target.value })} /></div>
          <div className="fld"><label>Razão social</label><input value={emp.razao_social} onChange={(e) => setEmp({ ...emp, razao_social: e.target.value })} /></div>
          <div className="fld"><label>CNPJ</label><input value={emp.cnpj} onChange={(e) => setEmp({ ...emp, cnpj: e.target.value })} /></div>
          <button className="btn gold sm" onClick={() => salvarCfg(emp)}>Salvar</button>
        </div>

        <div className="box">
          <h4>🧾 NFC-e</h4>
          <p className="note">A emissão pela <b>Focus NFe</b> entra na próxima etapa. Até lá, a venda “com NFC-e” fica marcada como pendente.</p>
          <p className="note mt">Vai precisar: certificado digital A1, CSC da NFC-e (SEFAZ-GO) e o token da Focus.</p>
        </div>

        <div className="box">
          <h4>👤 Conta</h4>
          <p className="note">Entrou como <b>{email}</b></p>
          <button className="btn ghost sm mt" onClick={() => sb.auth.signOut()}>Sair</button>
        </div>
      </div>
      {imprimir && <ImprimirComandas numeros={imprimir} onClose={() => setImprimir(null)} />}
    </div>
  )
}

function ImprimirComandas({ numeros, onClose }: { numeros: number[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelectorAll('svg[data-c]').forEach((el) => {
      JsBarcode(el, el.getAttribute('data-c')!, { format: 'CODE128', height: 50, displayValue: false, margin: 0, width: 2 })
    })
  }, [numeros])
  return (
    <Modal open onClose={onClose} title="Imprimir" lead="Imprima em papel firme e plastifique. O leitor lê o código de barras." wide>
      <div className="fin"><button className="btn gold" onClick={() => window.print()}>🖨️ Imprimir</button></div>
      <div className="etqs" id="etqs" ref={ref}>
        {numeros.map((n) => (
          <div key={n} className="etq">
            <img src="/img/logo.png" alt="" />
            <div className="en">{n > 900 ? 'MESA' : 'COMANDA'}<b>{n > 900 ? n - 900 : n}</b></div>
            <svg data-c={codigoComanda(n)} />
            <small>{codigoComanda(n)} · {nomeComanda(n)}</small>
          </div>
        ))}
      </div>
    </Modal>
  )
}
