/**
 * Camada de persistência: conversa com o backend Java (Spring Boot) via API REST.
 * Antes os dados ficavam no LocalStorage; agora ficam no banco H2 do backend.
 *
 * Cada loja tem o seu próprio estoque: produtos, movimentações e orçamentos são buscados
 * e salvos sempre com o lojaId da loja em uso.
 *
 * O script.js continua chamando saveProducts(lista), saveQuotes(lista)... com a lista inteira.
 * Aqui comparamos com a última versão enviada e mandamos só o que mudou:
 *   item novo -> POST, item alterado -> PUT, item removido -> DELETE.
 */

export const API_URL = 'http://localhost:8080/api';

export const DEFAULT_SETTINGS = {
  lojaAtualId: null,
  userName: 'Gerente de Loja',
  userRole: 'Operação Comercial',
  quoteValidityDays: 7,
};

async function request(method, path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const text = await response.text();
    let message = `Erro ${response.status} em ${method} ${path}`;
    try {
      message = JSON.parse(text).message || message;
    } catch {
      // resposta sem JSON: mantém a mensagem genérica
    }
    throw new Error(message);
  }
  return response.status === 204 ? null : response.json();
}

// Loja em uso (definida em loadState / loadStoreData)
let currentLojaId = null;

// Última versão de cada item que o servidor conhece (id -> JSON em texto)
const lastSynced = {
  produtos: new Map(),
  movimentacoes: new Map(),
  orcamentos: new Map(),
};

function remember(resource, list) {
  lastSynced[resource] = new Map(list.map((item) => [item.id, JSON.stringify(item)]));
}

function syncList(resource, list) {
  const previous = lastSynced[resource];
  const current = new Map();
  const calls = [];

  for (const item of list) {
    const json = JSON.stringify(item);
    current.set(item.id, json);
    const body = { ...item, lojaId: item.lojaId ?? currentLojaId };
    if (!previous.has(item.id)) {
      calls.push(request('POST', `/${resource}`, body));
    } else if (previous.get(item.id) !== json) {
      calls.push(request('PUT', `/${resource}/${encodeURIComponent(item.id)}`, body));
    }
  }
  for (const id of previous.keys()) {
    if (!current.has(id)) {
      calls.push(request('DELETE', `/${resource}/${encodeURIComponent(id)}`));
    }
  }

  lastSynced[resource] = current;
  return Promise.all(calls).catch((error) => {
    console.error('[InkStock] Falha ao salvar no servidor:', error);
    window.alert('Não foi possível salvar no servidor. Verifique se o backend está rodando.\n\n' + error.message);
  });
}

function rememberState(state) {
  remember('produtos', state.products);
  remember('movimentacoes', state.movements);
  remember('orcamentos', state.quotes);
  return {
    products: state.products,
    movements: state.movements,
    quotes: state.quotes,
    settings: { ...DEFAULT_SETTINGS, ...state.settings },
    categories: state.categories || [],
    stores: state.stores || [],
  };
}

export const storageRepo = {
  async loadState() {
    try {
      const [settings, categories, stores] = await Promise.all([
        request('GET', '/configuracoes'),
        request('GET', '/categorias'),
        request('GET', '/lojas'),
      ]);
      const lojaId = settings.lojaAtualId ?? stores[0]?.id ?? null;
      const storeData = await this.loadStoreData(lojaId);
      return rememberState({ ...storeData, settings, categories, stores });
    } catch (error) {
      console.error('[InkStock] Backend indisponível:', error);
      window.alert('Não foi possível conectar ao backend em ' + API_URL + '.\nInicie o servidor Java e recarregue a página.');
      return rememberState({ products: [], movements: [], quotes: [], settings: {} });
    }
  },

  /** Busca produtos, movimentações e orçamentos de uma loja (usado ao abrir e ao trocar de loja). */
  async loadStoreData(lojaId) {
    currentLojaId = lojaId;
    const query = `?lojaId=${encodeURIComponent(lojaId)}`;
    const [products, movements, quotes] = await Promise.all([
      request('GET', `/produtos${query}`),
      request('GET', `/movimentacoes${query}`),
      request('GET', `/orcamentos${query}`),
    ]);
    remember('produtos', products);
    remember('movimentacoes', movements);
    remember('orcamentos', quotes);
    return { products, movements, quotes };
  },

  saveProducts(products) {
    return syncList('produtos', products);
  },

  saveMovements(movements) {
    return syncList('movimentacoes', movements);
  },

  saveQuotes(quotes) {
    return syncList('orcamentos', quotes);
  },

  saveSettings(settings) {
    return request('PUT', '/configuracoes', settings).catch((error) => {
      console.error('[InkStock] Falha ao salvar configurações:', error);
    });
  },

  /** Busca os produtos de novo (ex.: depois de renomear uma categoria, o servidor muda os produtos). */
  async reloadProducts() {
    const products = await request('GET', `/produtos?lojaId=${encodeURIComponent(currentLojaId)}`);
    remember('produtos', products);
    return products;
  },

  // ---- Categorias (cada chamada vai direto para a API e devolve a lista atualizada) ----
  async createCategory(name) {
    await request('POST', '/categorias', { name });
    return request('GET', '/categorias');
  },

  async updateCategory(id, name) {
    await request('PUT', `/categorias/${id}`, { name });
    return request('GET', '/categorias');
  },

  async deleteCategory(id) {
    await request('DELETE', `/categorias/${id}`);
    return request('GET', '/categorias');
  },

  // ---- Lojas ----
  async createStore(store) {
    const created = await request('POST', '/lojas', store);
    return { created, stores: await request('GET', '/lojas') };
  },

  async updateStore(id, store) {
    await request('PUT', `/lojas/${id}`, store);
    return request('GET', '/lojas');
  },

  async deleteStore(id) {
    await request('DELETE', `/lojas/${id}`);
    const [stores, settings] = await Promise.all([request('GET', '/lojas'), request('GET', '/configuracoes')]);
    return { stores, settings };
  },

  // ---- Backup ----
  downloadBackup() {
    return request('GET', '/dados/backup');
  },

  restoreBackup(backup) {
    return request('POST', '/dados/restaurar', backup);
  },

  /** Apaga produtos, movimentações e orçamentos da loja em uso. */
  async clearAllData() {
    await request('POST', `/dados/limpar?lojaId=${encodeURIComponent(currentLojaId)}`);
    remember('produtos', []);
    remember('movimentacoes', []);
    remember('orcamentos', []);
    return { products: [], movements: [], quotes: [] };
  },
};
