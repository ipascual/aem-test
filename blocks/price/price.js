import { readBlockConfig } from '../../scripts/aem.js';

// Pega aquí el endpoint que devuelve `aio api-mesh:describe`
const MESH_ENDPOINT = 'https://edge-sandbox-graph.adobe.io/api/f8c351a7-1489-4758-8596-2894b7691426/graphql';

const QUERY = `query Price($sku: String) {
  productPrice(sku: $sku) { sku price currency source ttlSeconds quoteId }
}`;

async function fetchPrice(sku) {
  const response = await fetch(MESH_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { sku } }),
  });
  if (!response.ok) throw new Error(`Mesh HTTP ${response.status}`);
  const { data, errors } = await response.json();
  if (errors?.length || data?.productPrice?.price == null) {
    throw new Error(errors?.[0]?.message || 'Respuesta sin precio');
  }
  return data.productPrice;
}

export default function decorate(block) {
  const config = readBlockConfig(block);
  const sku = new URLSearchParams(window.location.search).get('sku') || config.sku || 'DEMO-001';

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  const label = el('p', 'price-sku', `SKU ${sku}`);
  const amount = el('p', 'price-amount', 'Consultando precio…');
  amount.setAttribute('aria-live', 'polite');
  const meta = el('p', 'price-meta');
  const button = el('button', 'price-refresh', 'Actualizar precio');
  button.type = 'button';
  block.replaceChildren(label, amount, meta, button);

  let timer;
  async function load() {
    button.disabled = true;
    clearInterval(timer);
    const start = performance.now();
    try {
      const quote = await fetchPrice(sku);
      const ms = Math.round(performance.now() - start);
      amount.textContent = new Intl.NumberFormat('es-ES', {
        style: 'currency', currency: quote.currency,
      }).format(quote.price);

      let remaining = quote.ttlSeconds;
      const paint = () => {
        const state = remaining > 0 ? `caduca en ${remaining} s` : 'caducado';
        meta.textContent = `Origen: ${quote.source} · ${ms} ms · ${state} · quote ${quote.quoteId}`;
      };
      paint();
      timer = setInterval(() => {
        remaining -= 1;
        paint();
        if (remaining <= 0) clearInterval(timer);
      }, 1000);
    } catch (error) {
      amount.textContent = 'Precio no disponible';
      meta.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener('click', load);
  load(); // sin await: no retrasa el renderizado de la página
}