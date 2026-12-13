import {
  applyStockMovement,
  buildWhatsAppQuoteMessage,
  calculateQuoteTotals,
  computeDashboardMetrics,
  filterProducts,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getStockStatus,
  validateProductInput,
} from './js/domain.js';
import { storageRepo } from './js/storage.js';

// ==========================================================================
// Estado Global da Aplicação
// ==========================================================================

const initialState = await storageRepo.loadState();

const state = {
  currentView: 'dashboard',
  products: initialState.products,
  movements: initialState.movements,
  quotes: initialState.quotes,
  settings: initialState.settings,
  categories: initialState.categories,
  stores: initialState.stores,
  editingCategoryId: null,
  editingStoreId: null,

  filters: {
    query: '',
    category: 'all',
    brand: 'all',
    stockFilter: 'all',
    historyTab: 'movements',
  },

  draftQuote: {
    clientName: '',
    clientPhone: '',
    notes: '',
    discountType: 'percent',
    discountValue: 0,
    productSearch: '',
    items: [],
  },

  pendingConfirmAction: null,
  activePrintQuote: null,
};

/**
 * Copia os dados da loja em uso (nome, CNPJ, telefone, endereço) para state.settings,
 * que é de onde o menu lateral e os orçamentos leem essas informações.
 */
function applyCurrentStore() {
  const current =
    state.stores.find((loja) => loja.id === state.settings.lojaAtualId) || state.stores[0] || {};
  state.settings.lojaAtualId = current.id ?? null;
  state.settings.storeName = current.name || 'Minha Loja';
  state.settings.storeDocument = current.document || '';
  state.settings.storePhone = current.phone || '';
  state.settings.storeAddress = current.address || '';
}

applyCurrentStore();

const VIEW_TITLES = {
  dashboard: 'Dashboard',
  produtos: 'Produtos',
  categorias: 'Categorias',
  estoque: 'Controle de Estoque',
  orcamentos: 'Orçamentos',
  historico: 'Histórico',
  configuracoes: 'Configurações',
};

// ==========================================================================
// Utilitários de Segurança e DOM
// ==========================================================================

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(message, type = 'default') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  container.innerHTML = '';
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 2600);
}

function openModal(backdropId) {
  const backdrop = document.getElementById(backdropId);
  if (!backdrop) return;
  backdrop.hidden = false;
  const firstInput = backdrop.querySelector('input:not([type="hidden"]), select, textarea, button:not([data-close-modal])');
  if (firstInput) {
    window.setTimeout(() => firstInput.focus(), 20);
  }
}

function closeModal(backdropId) {
  const backdrop = document.getElementById(backdropId);
  if (!backdrop) return;
  backdrop.hidden = true;
}

function openConfirmDialog({ title, message, confirmLabel = 'Confirmar', onConfirm }) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  document.getElementById('confirmProceedBtn').textContent = confirmLabel;
  state.pendingConfirmAction = onConfirm;
  openModal('confirmModalBackdrop');
}

function renderProductMedia(product, fallbackLabel = '') {
  if (product.image) {
    return `
      <img
        src="${escapeHtml(product.image)}"
        alt="${escapeHtml(product.name)}"
        referrerpolicy="no-referrer"
        onerror="this.hidden=true; this.nextElementSibling.hidden=false;"
      />
      <div class="product-fallback" hidden>
        <div class="swatch-can" style="background-color: ${escapeHtml(product.colorHex || '#E2E8F0')};"></div>
        <span>${escapeHtml(fallbackLabel || product.colorName)}</span>
      </div>
    `;
  }

  return `
    <div class="product-fallback">
      <div class="swatch-can" style="background-color: ${escapeHtml(product.colorHex || '#E2E8F0')};"></div>
      <span>${escapeHtml(product.colorName)} · ${escapeHtml(product.volume)}</span>
    </div>
  `;
}

// ==========================================================================
// Sincronização do Shell (Topbar, Sidebar, Notificações)
// ==========================================================================

function syncShellUI() {
  const metrics = computeDashboardMetrics(state.products, state.movements);
  const alertsTotal = metrics.lowStockCount + metrics.outOfStockCount;

  // Sidebar & Header
  document.getElementById('sidebarStoreName').textContent = state.settings.storeName;
  document.getElementById('sidebarTotalProducts').textContent = String(metrics.totalProducts);
  document.getElementById('sidebarAlertCount').textContent = String(alertsTotal);

  const userName = state.settings.userName || 'Gerente de Loja';
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'CG';

  document.getElementById('headerUserName').textContent = userName;
  document.getElementById('headerUserRole').textContent = state.settings.userRole || 'Operação Comercial';
  document.getElementById('userAvatar').textContent = initials;

  // Título da página & barra de pesquisa contextual
  document.getElementById('pageTitle').textContent = VIEW_TITLES[state.currentView] || 'Dashboard';

  const searchWrap = document.getElementById('topbarSearchWrap');
  const showTopSearch = ['produtos', 'estoque', 'historico'].includes(state.currentView);
  searchWrap.hidden = !showTopSearch;

  const globalSearchInput = document.getElementById('globalSearchInput');
  if (globalSearchInput.value !== state.filters.query) {
    globalSearchInput.value = state.filters.query;
  }

  // Navegação ativa
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const isActive = btn.dataset.nav === state.currentView;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  // Notificações
  const badge = document.getElementById('notificationsCount');
  badge.textContent = String(alertsTotal);
  badge.hidden = alertsTotal === 0;

  const notifList = document.getElementById('notificationsList');
  if (metrics.alertProducts.length === 0) {
    notifList.innerHTML = '<div class="popover-empty">Todos os produtos estão com estoque em dia.</div>';
  } else {
    notifList.innerHTML = metrics.alertProducts
      .map((product) => {
        const status = getStockStatus(product.quantity, product.minStock);
        return `
          <div class="popover-item">
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <div class="card-meta mono">${escapeHtml(product.sku)} · Mín: ${product.minStock} un.</div>
            </div>
            <span class="status-label tone-${status.tone}">
              ${status.label} (${product.quantity})
            </span>
          </div>
        `;
      })
      .join('');
  }
}

function navigateTo(view) {
  if (!VIEW_TITLES[view]) return;
  state.currentView = view;
  closeMobileSidebar();
  renderCurrentView();
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarBackdrop').hidden = false;
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').hidden = true;
}

// ==========================================================================
// Renderização das Telas
// ==========================================================================

function renderCurrentView() {
  syncShellUI();
  const main = document.getElementById('mainContent');

  switch (state.currentView) {
    case 'dashboard':
      main.innerHTML = renderDashboardView();
      break;
    case 'produtos':
      main.innerHTML = renderProductsView();
      break;
    case 'categorias':
      main.innerHTML = renderCategoriesView();
      break;
    case 'estoque':
      main.innerHTML = renderStockView();
      break;
    case 'orcamentos':
      main.innerHTML = renderQuotesView();
      break;
    case 'historico':
      main.innerHTML = renderHistoryView();
      break;
    case 'configuracoes':
      main.innerHTML = renderSettingsView();
      break;
    default:
      main.innerHTML = renderDashboardView();
  }
}

// --------------------------------------------------------------------------
// 1. Dashboard
// --------------------------------------------------------------------------

function renderDashboardView() {
  const metrics = computeDashboardMetrics(state.products, state.movements);
  const maxSold = Math.max(1, ...metrics.topSelling.map((p) => p.soldUnits || 0));

  const recentRows =
    metrics.recentProducts.length === 0
      ? `<tr><td colspan="4" class="card-meta" style="text-align:center; padding:28px;">Nenhum produto cadastrado no catálogo ainda.</td></tr>`
      : metrics.recentProducts
          .map((p) => {
            const st = getStockStatus(p.quantity, p.minStock);
            return `
              <tr>
                <td>
                  <strong>${escapeHtml(p.name)}</strong>
                  <div class="card-meta">${escapeHtml(p.brand)} · ${escapeHtml(p.volume)}</div>
                </td>
                <td class="mono">${escapeHtml(p.sku)}</td>
                <td class="num mono">${formatBRL(p.salePrice)}</td>
                <td class="num">
                  <span class="status-label tone-${st.tone}">${p.quantity} un. · ${st.label}</span>
                </td>
              </tr>
            `;
          })
          .join('');

  const topSellingHtml =
    metrics.topSelling.length === 0
      ? '<p class="card-meta">Cadastre produtos para acompanhar os itens mais vendidos.</p>'
      : `<div class="top-selling-list">
          ${metrics.topSelling
            .map((p) => {
              const pct = Math.round(((p.soldUnits || 0) / maxSold) * 100);
              return `
                <div class="top-selling-item">
                  <div class="top-selling-row">
                    <span><strong>${escapeHtml(p.name)}</strong> <span class="card-meta">(${escapeHtml(p.volume)})</span></span>
                    <span class="mono">${p.soldUnits} un.</span>
                  </div>
                  <div class="bar-track" aria-hidden="true">
                    <div class="bar-fill" style="width: ${pct}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>`;

  const alertsHtml =
    metrics.alertProducts.length === 0
      ? '<p class="card-meta">Nenhum alerta ativo. Todos os produtos estão acima do estoque mínimo.</p>'
      : `<div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th class="num">Atual</th>
                <th class="num">Mínimo</th>
                <th class="num">Ação</th>
              </tr>
            </thead>
            <tbody>
              ${metrics.alertProducts
                .slice(0, 5)
                .map((p) => {
                  const st = getStockStatus(p.quantity, p.minStock);
                  return `
                    <tr>
                      <td>
                        <strong>${escapeHtml(p.name)}</strong>
                        <div class="card-meta mono">${escapeHtml(p.sku)}</div>
                      </td>
                      <td class="num mono"><span class="status-label tone-${st.tone}">${p.quantity}</span></td>
                      <td class="num mono">${p.minStock}</td>
                      <td class="num">
                        <button type="button" class="btn btn-secondary btn-sm" data-open-movement="${escapeHtml(p.id)}" data-mov-type="entrada">
                          Repor
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Visão Geral do Estoque</h2>
        <p class="section-subtitle">Indicadores atualizados em tempo real para a operação da loja.</p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-secondary" data-action="go-orcamentos">Novo Orçamento</button>
        <button type="button" class="btn btn-primary" data-action="open-new-product">+ Cadastrar Produto</button>
      </div>
    </div>

    <div class="kpi-grid">
      <article class="kpi-card">
        <span class="kpi-label">Total de Produtos Cadastrados</span>
        <strong class="kpi-value tabular-nums" data-testid="kpi-total-products">${metrics.totalProducts}</strong>
        <span class="kpi-note">SKUs ativos no catálogo</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">Itens em Estoque</span>
        <strong class="kpi-value tabular-nums" data-testid="kpi-total-items">${metrics.totalItems}</strong>
        <span class="kpi-note">Valor em venda: <span class="mono">${formatBRL(metrics.totalInventoryValue)}</span></span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">Produtos com Estoque Baixo</span>
        <strong class="kpi-value tabular-nums ${metrics.lowStockCount > 0 ? 'tone-warning' : ''}" data-testid="kpi-low-stock">${metrics.lowStockCount}</strong>
        <span class="kpi-note">Abaixo ou igual ao estoque mínimo</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">Produtos Sem Estoque</span>
        <strong class="kpi-value tabular-nums ${metrics.outOfStockCount > 0 ? 'tone-danger' : ''}" data-testid="kpi-out-stock">${metrics.outOfStockCount}</strong>
        <span class="kpi-note">Indisponíveis para pronta entrega</span>
      </article>
    </div>

    <div class="dashboard-split">
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Últimos Produtos Cadastrados</h3>
          <button type="button" class="text-link" data-nav-link="produtos">Ver todos</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>SKU</th>
                <th class="num">Preço</th>
                <th class="num">Situação</th>
              </tr>
            </thead>
            <tbody>${recentRows}</tbody>
          </table>
        </div>
      </section>

      <div class="dashboard-stack">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Produtos Mais Vendidos</h3>
            <span class="card-meta">${metrics.topSelling.some((p) => p.isDemoMetric) ? 'Resumo demonstrativo' : 'Baseado nas saídas'}</span>
          </div>
          <div class="card-body">
            ${topSellingHtml}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Reposição Prioritária</h3>
            <button type="button" class="text-link" data-nav-link="estoque">Ir para estoque</button>
          </div>
          <div class="card-body" style="padding: ${metrics.alertProducts.length === 0 ? '20px 22px' : '0'};">
            ${alertsHtml}
          </div>
        </section>
      </div>
    </div>
  `;
}

// --------------------------------------------------------------------------
// 2. Produtos
// --------------------------------------------------------------------------

function getUniqueValues(products, key) {
  return [...new Set(products.map((p) => p[key]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
}

function renderProductsView() {
  const categories = getUniqueValues(state.products, 'category');
  const brands = getUniqueValues(state.products, 'brand');
  const filtered = filterProducts(state.products, state.filters);

  const categoryOptions = categories
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${state.filters.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
    )
    .join('');

  const brandOptions = brands
    .map(
      (brand) =>
        `<option value="${escapeHtml(brand)}" ${state.filters.brand === brand ? 'selected' : ''}>${escapeHtml(brand)}</option>`
    )
    .join('');

  let contentHtml = '';
  if (state.products.length === 0) {
    contentHtml = `
      <div class="empty-state">
        <h3>Nenhum produto cadastrado</h3>
        <p>Comece cadastrando as tintas, vernizes e acessórios da loja para controlar o estoque e gerar orçamentos.</p>
        <button type="button" class="btn btn-primary" data-action="open-new-product">+ Cadastrar primeiro produto</button>
      </div>
    `;
  } else if (filtered.length === 0) {
    contentHtml = `
      <div class="empty-state">
        <h3>Nenhum produto encontrado</h3>
        <p>Nenhuma tinta corresponde aos filtros ou termos de pesquisa aplicados.</p>
        <button type="button" class="btn btn-secondary" data-action="clear-filters">Limpar filtros</button>
      </div>
    `;
  } else {
    contentHtml = `
      <div class="products-grid" data-testid="products-grid">
        ${filtered
          .map((product) => {
            const st = getStockStatus(product.quantity, product.minStock);
            return `
              <article class="product-card" data-product-id="${escapeHtml(product.id)}">
                <div class="product-media">
                  ${renderProductMedia(product)}
                </div>
                <div class="product-body">
                  <div class="product-meta-line">
                    <span class="mono">${escapeHtml(product.sku)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${escapeHtml(product.brand)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${escapeHtml(product.volume)}</span>
                  </div>
                  <h3 class="product-title">${escapeHtml(product.name)}</h3>
                  <div class="product-color-row">
                    <span class="color-swatch-square" style="background-color: ${escapeHtml(product.colorHex || '#E2E8F0')};" aria-hidden="true"></span>
                    <span>${escapeHtml(product.colorName)} · ${escapeHtml(product.category)}</span>
                  </div>
                  <div class="product-metrics">
                    <span class="product-price mono">${formatBRL(product.salePrice)}</span>
                    <div class="product-stock-summary">
                      <span class="mono"><strong>${product.quantity}</strong> un.</span>
                      <span class="status-label tone-${st.tone}">${st.label}</span>
                    </div>
                  </div>
                </div>
                <div class="product-actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-view-product="${escapeHtml(product.id)}" aria-label="Ver detalhes de ${escapeHtml(product.name)}">
                    Detalhes
                  </button>
                  <div class="actions-row" style="gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-product="${escapeHtml(product.id)}" aria-label="Editar ${escapeHtml(product.name)}">
                      Editar
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" style="color: var(--status-danger);" data-delete-product="${escapeHtml(product.id)}" aria-label="Excluir ${escapeHtml(product.name)}">
                      Excluir
                    </button>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Catálogo de Produtos</h2>
        <p class="section-subtitle">${filtered.length} de ${state.products.length} produtos exibidos</p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-primary" data-action="open-new-product">+ Novo Produto</button>
      </div>
    </div>

    <div class="toolbar-card">
      <div class="filter-controls">
        <label for="catalogSearchInput" class="sr-only">Pesquisar produtos</label>
        <input
          id="catalogSearchInput"
          type="search"
          class="filter-input"
          value="${escapeHtml(state.filters.query)}"
          placeholder="Buscar nome, SKU, marca ou categoria..."
        />

        <label for="filterCategorySelect" class="sr-only">Filtrar por categoria</label>
        <select id="filterCategorySelect" class="filter-select">
          <option value="all">Todas as categorias</option>
          ${categoryOptions}
        </select>

        <label for="filterBrandSelect" class="sr-only">Filtrar por marca</label>
        <select id="filterBrandSelect" class="filter-select">
          <option value="all">Todas as marcas</option>
          ${brandOptions}
        </select>
      </div>

      <div class="segmented-control" role="group" aria-label="Filtro por situação de estoque">
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'all' ? 'active' : ''}" data-stock-filter="all">Todos</button>
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'low' ? 'active' : ''}" data-stock-filter="low">Estoque baixo</button>
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'out' ? 'active' : ''}" data-stock-filter="out">Sem estoque</button>
      </div>
    </div>

    ${contentHtml}
  `;
}

// --------------------------------------------------------------------------
// 3. Controle de Estoque
// --------------------------------------------------------------------------

function renderStockView() {
  const categories = getUniqueValues(state.products, 'category');
  const brands = getUniqueValues(state.products, 'brand');
  const filtered = filterProducts(state.products, state.filters);

  const categoryOptions = categories
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${state.filters.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
    )
    .join('');

  const brandOptions = brands
    .map(
      (brand) =>
        `<option value="${escapeHtml(brand)}" ${state.filters.brand === brand ? 'selected' : ''}>${escapeHtml(brand)}</option>`
    )
    .join('');

  const rowsHtml =
    filtered.length === 0
      ? `<tr><td colspan="7" style="text-align:center; padding:32px;" class="card-meta">Nenhum produto encontrado para os critérios selecionados.</td></tr>`
      : filtered
          .map((p) => {
            const st = getStockStatus(p.quantity, p.minStock);
            const rowStyle =
              st.code === 'out'
                ? 'background-color: #fef2f2;'
                : st.code === 'low'
                ? 'background-color: #fffbeb;'
                : '';

            return `
              <tr style="${rowStyle}">
                <td>
                  <strong>${escapeHtml(p.name)}</strong>
                  <div class="card-meta">${escapeHtml(p.brand)} · ${escapeHtml(p.colorName)} (${escapeHtml(p.volume)})</div>
                </td>
                <td class="mono">${escapeHtml(p.sku)}</td>
                <td>${escapeHtml(p.category)}</td>
                <td class="num mono"><strong>${p.quantity}</strong></td>
                <td class="num mono">${p.minStock}</td>
                <td><span class="status-label tone-${st.tone}">${st.label}</span></td>
                <td class="num">
                  <div class="actions-row" style="justify-content:flex-end; gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" data-open-movement="${escapeHtml(p.id)}" data-mov-type="entrada">
                      + Entrada
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" data-open-movement="${escapeHtml(p.id)}" data-mov-type="saida" ${p.quantity <= 0 ? 'disabled' : ''}>
                      - Saída
                    </button>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('');

  const recentMovements = state.movements.slice(0, 8);
  const movRowsHtml =
    recentMovements.length === 0
      ? `<tr><td colspan="6" style="text-align:center; padding:24px;" class="card-meta">Nenhuma movimentação registrada ainda.</td></tr>`
      : recentMovements
          .map((m) => `
            <tr>
              <td class="mono">${formatDateTimeBR(m.createdAt)}</td>
              <td>
                <strong>${escapeHtml(m.productName)}</strong>
                <div class="card-meta mono">${escapeHtml(m.productSku)}</div>
              </td>
              <td>
                <span class="status-label ${m.type === 'entrada' ? 'tone-success' : 'tone-warning'}">
                  ${m.type === 'entrada' ? 'Entrada' : 'Saída'}
                </span>
              </td>
              <td class="num mono">${m.type === 'entrada' ? '+' : '-'}${m.quantity}</td>
              <td class="num mono">${m.previousStock} → ${m.resultingStock}</td>
              <td>${escapeHtml(m.reason)}</td>
            </tr>
          `)
          .join('');

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Controle de Estoque</h2>
        <p class="section-subtitle">Monitore níveis mínimos e registre entradas e saídas de mercadorias.</p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-secondary" data-open-movement="" data-mov-type="saida">Registrar Saída</button>
        <button type="button" class="btn btn-primary" data-open-movement="" data-mov-type="entrada">+ Registrar Entrada</button>
      </div>
    </div>

    <div class="toolbar-card">
      <div class="filter-controls">
        <label for="catalogSearchInput" class="sr-only">Pesquisar no estoque</label>
        <input
          id="catalogSearchInput"
          type="search"
          class="filter-input"
          value="${escapeHtml(state.filters.query)}"
          placeholder="Buscar nome, SKU, marca ou categoria..."
        />
        <select id="filterCategorySelect" class="filter-select" aria-label="Filtrar por categoria">
          <option value="all">Todas as categorias</option>
          ${categoryOptions}
        </select>
        <select id="filterBrandSelect" class="filter-select" aria-label="Filtrar por marca">
          <option value="all">Todas as marcas</option>
          ${brandOptions}
        </select>
      </div>

      <div class="segmented-control" role="group" aria-label="Situação de estoque">
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'all' ? 'active' : ''}" data-stock-filter="all">Todos</button>
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'low' ? 'active' : ''}" data-stock-filter="low">Estoque baixo</button>
        <button type="button" class="seg-btn ${state.filters.stockFilter === 'out' ? 'active' : ''}" data-stock-filter="out">Sem estoque</button>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Posição Atual de Estoque</h3>
        <span class="card-meta mono">${filtered.length} produtos</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Produto</th>
              <th>SKU</th>
              <th>Categoria</th>
              <th class="num">Atual</th>
              <th class="num">Mínimo</th>
              <th>Situação</th>
              <th class="num">Movimentar</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Últimas Movimentações</h3>
        <button type="button" class="text-link" data-nav-link="historico">Ver histórico completo</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Data / Hora</th>
              <th>Produto</th>
              <th>Tipo</th>
              <th class="num">Qtd.</th>
              <th class="num">Saldo</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>${movRowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;
}

// --------------------------------------------------------------------------
// 4. Sistema de Orçamentos
// --------------------------------------------------------------------------

function renderQuotesView() {
  const quoteQuery = state.draftQuote.productSearch.trim().toLowerCase();
  const pickerProducts = state.products.filter((p) => {
    if (!quoteQuery) return true;
    return [p.name, p.sku, p.brand, p.category, p.colorName]
      .join(' ')
      .toLowerCase()
      .includes(quoteQuery);
  });

  const totals = calculateQuoteTotals(
    state.draftQuote.items,
    state.draftQuote.discountType,
    state.draftQuote.discountValue
  );

  const previewQuote = {
    number: `ORC-${1001 + state.quotes.length}`,
    clientName: state.draftQuote.clientName.trim(),
    clientPhone: state.draftQuote.clientPhone.trim(),
    notes: state.draftQuote.notes.trim(),
    discountType: state.draftQuote.discountType,
    discountValue: Number(state.draftQuote.discountValue) || 0,
    items: totals.items,
    grossTotal: totals.grossTotal,
    discountAmount: totals.discountAmount,
    netTotal: totals.netTotal,
    createdAt: new Date().toISOString(),
  };

  const whatsapp = buildWhatsAppQuoteMessage(previewQuote, state.settings);

  const pickerHtml =
    pickerProducts.length === 0
      ? '<div style="padding:20px; text-align:center;" class="card-meta">Nenhum produto disponível para adicionar.</div>'
      : pickerProducts
          .map(
            (p) => `
              <div class="catalog-picker-row">
                <div class="catalog-picker-info">
                  <div class="catalog-picker-name">${escapeHtml(p.name)}</div>
                  <div class="catalog-picker-sub mono">${escapeHtml(p.sku)} · ${escapeHtml(p.volume)} · ${formatBRL(p.salePrice)} · Estoque: ${p.quantity}</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-add-quote-item="${escapeHtml(p.id)}">
                  + Adicionar
                </button>
              </div>
            `
          )
          .join('');

  const itemsTableRows =
    totals.items.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding:24px;" class="card-meta">Adicione tintas ou acessórios ao lado para montar o orçamento.</td></tr>`
      : totals.items
          .map(
            (item) => `
              <tr>
                <td>
                  <strong>${escapeHtml(item.name)}</strong>
                  <div class="card-meta">${escapeHtml(item.volume)} · ${escapeHtml(item.colorName)}</div>
                </td>
                <td class="num">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    class="quote-qty-input mono"
                    value="${item.quantity}"
                    data-quote-qty="${escapeHtml(item.productId)}"
                    aria-label="Quantidade de ${escapeHtml(item.name)}"
                  />
                </td>
                <td class="num mono">${formatBRL(item.unitPrice)}</td>
                <td class="num mono"><strong>${formatBRL(item.subtotal)}</strong></td>
                <td class="num">
                  <button
                    type="button"
                    class="icon-btn"
                    style="color:var(--status-danger); width:30px; height:30px;"
                    data-remove-quote-item="${escapeHtml(item.productId)}"
                    aria-label="Remover ${escapeHtml(item.name)} do orçamento"
                    title="Remover item"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </td>
              </tr>
            `
          )
          .join('');

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Gerador de Orçamentos</h2>
        <p class="section-subtitle">Monte propostas profissionais com cálculo automático e envio rápido.</p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-secondary" id="clearQuoteDraftBtn">Limpar orçamento</button>
        <button type="button" class="btn btn-primary" id="saveQuoteBtn">Salvar orçamento</button>
      </div>
    </div>

    <div class="quotes-workspace">
      <!-- Coluna Esquerda: Seleção de Produtos & Dados do Cliente -->
      <div class="quote-builder-col">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">1. Selecionar Produtos</h3>
            <span class="card-meta">${state.products.length} disponíveis</span>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label for="quoteProductSearch">Pesquisar no catálogo</label>
              <input
                id="quoteProductSearch"
                type="search"
                value="${escapeHtml(state.draftQuote.productSearch)}"
                placeholder="Digite nome, SKU, marca ou cor..."
              />
            </div>
            <div class="catalog-picker-list">
              ${pickerHtml}
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h3 class="card-title">2. Dados do Cliente e Desconto</h3>
          </div>
          <div class="card-body">
            <div class="form-row-2">
              <div class="form-group">
                <label for="quoteClientName">Nome do cliente <span class="req">*</span></label>
                <input
                  id="quoteClientName"
                  type="text"
                  value="${escapeHtml(state.draftQuote.clientName)}"
                  placeholder="Ex: Maria Clara Oliveira"
                />
              </div>
              <div class="form-group">
                <label for="quoteClientPhone">Telefone / WhatsApp</label>
                <input
                  id="quoteClientPhone"
                  type="tel"
                  value="${escapeHtml(state.draftQuote.clientPhone)}"
                  placeholder="(11) 99999-9999"
                />
              </div>
            </div>

            <div class="form-row-2">
              <div class="form-group">
                <label for="quoteDiscountType">Tipo de desconto</label>
                <select id="quoteDiscountType">
                  <option value="percent" ${state.draftQuote.discountType === 'percent' ? 'selected' : ''}>Percentual (%)</option>
                  <option value="fixed" ${state.draftQuote.discountType === 'fixed' ? 'selected' : ''}>Valor fixo (R$)</option>
                </select>
              </div>
              <div class="form-group">
                <label for="quoteDiscountValue">Desconto (${state.draftQuote.discountType === 'percent' ? '%' : 'R$'})</label>
                <input
                  id="quoteDiscountValue"
                  type="number"
                  min="0"
                  step="0.01"
                  class="mono"
                  value="${state.draftQuote.discountValue}"
                />
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label for="quoteNotes">Observações</label>
              <textarea
                id="quoteNotes"
                rows="2"
                placeholder="Prazo de entrega, condições de pagamento, validade da proposta..."
              >${escapeHtml(state.draftQuote.notes)}</textarea>
            </div>
          </div>
        </section>
      </div>

      <!-- Coluna Direita: Visualização Profissional do Orçamento -->
      <div class="quote-preview-col">
        <article class="quote-document" id="liveQuotePreview">
          <div class="quote-doc-header">
            <div class="quote-doc-store">
              <h2>${escapeHtml(state.settings.storeName)}</h2>
              <p>${escapeHtml(state.settings.storeAddress)} · ${escapeHtml(state.settings.storePhone)}</p>
              ${state.settings.storeDocument ? `<p class="mono">CNPJ: ${escapeHtml(state.settings.storeDocument)}</p>` : ''}
            </div>
            <div class="quote-doc-meta">
              <div><strong class="mono">${escapeHtml(previewQuote.number)}</strong></div>
              <div>Data: <span class="mono">${formatDateBR(previewQuote.createdAt)}</span></div>
              <div>Validade: ${state.settings.quoteValidityDays || 7} dias</div>
            </div>
          </div>

          <div class="quote-doc-client">
            <div>
              <span class="spec-label">Cliente</span><br />
              <strong>${escapeHtml(previewQuote.clientName || 'Cliente não informado')}</strong>
            </div>
            <div>
              <span class="spec-label">Telefone</span><br />
              <span class="mono">${escapeHtml(previewQuote.clientPhone || '—')}</span>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th class="num">Qtd.</th>
                  <th class="num">Unitário</th>
                  <th class="num">Subtotal</th>
                  <th class="num"></th>
                </tr>
              </thead>
              <tbody>${itemsTableRows}</tbody>
            </table>
          </div>

          <div class="quote-doc-totals">
            <div class="quote-total-row">
              <span>Subtotal dos produtos</span>
              <span class="mono" data-testid="quote-gross-total">${formatBRL(totals.grossTotal)}</span>
            </div>
            <div class="quote-total-row">
              <span>Desconto ${state.draftQuote.discountType === 'percent' && state.draftQuote.discountValue > 0 ? `(${state.draftQuote.discountValue}%)` : ''}</span>
              <span class="mono" data-testid="quote-discount-total">- ${formatBRL(totals.discountAmount)}</span>
            </div>
            <div class="quote-total-row final">
              <span>Valor Total</span>
              <span class="mono" data-testid="quote-net-total">${formatBRL(totals.netTotal)}</span>
            </div>
          </div>

          ${
            previewQuote.notes
              ? `<div style="border-top:1px solid var(--border-hairline); padding-top:12px; font-size:13px; color:var(--text-secondary);">
                  <strong>Observações:</strong> ${escapeHtml(previewQuote.notes)}
                </div>`
              : ''
          }
        </article>

        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="printQuoteBtn">Imprimir</button>
          <button type="button" class="btn btn-secondary" id="pdfQuoteBtn">Gerar PDF</button>
          <a
            id="whatsappQuoteLink"
            href="${escapeHtml(whatsapp.url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-primary"
          >
            Compartilhar WhatsApp
          </a>
        </div>
      </div>
    </div>
  `;
}

// --------------------------------------------------------------------------
// 5. Histórico (Movimentações e Orçamentos Salvos)
// --------------------------------------------------------------------------

function renderHistoryView() {
  const q = state.filters.query.trim().toLowerCase();
  const activeTab = state.filters.historyTab || 'movements';

  const filteredMovements = state.movements.filter((m) => {
    if (!q) return true;
    return [m.productName, m.productSku, m.reason, m.type, m.operator]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const filteredQuotes = state.quotes.filter((qt) => {
    if (!q) return true;
    return [qt.number, qt.clientName, qt.clientPhone, qt.notes]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const tabBody =
    activeTab === 'movements'
      ? filteredMovements.length === 0
        ? `<div class="empty-state"><h3>Nenhuma movimentação encontrada</h3><p>As entradas e saídas de estoque registradas aparecerão aqui.</p></div>`
        : `<section class="card">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Data / Hora</th>
                    <th>Produto</th>
                    <th>Tipo</th>
                    <th class="num">Qtd.</th>
                    <th class="num">Saldo Anterior → Atual</th>
                    <th>Motivo</th>
                    <th>Responsável</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredMovements
                    .map(
                      (m) => `
                        <tr>
                          <td class="mono">${formatDateTimeBR(m.createdAt)}</td>
                          <td>
                            <strong>${escapeHtml(m.productName)}</strong>
                            <div class="card-meta mono">${escapeHtml(m.productSku)}</div>
                          </td>
                          <td>
                            <span class="status-label ${m.type === 'entrada' ? 'tone-success' : 'tone-warning'}">
                              ${m.type === 'entrada' ? 'Entrada' : 'Saída'}
                            </span>
                          </td>
                          <td class="num mono">${m.type === 'entrada' ? '+' : '-'}${m.quantity}</td>
                          <td class="num mono">${m.previousStock} → ${m.resultingStock}</td>
                          <td>${escapeHtml(m.reason)}</td>
                          <td>${escapeHtml(m.operator)}</td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>`
      : filteredQuotes.length === 0
      ? `<div class="empty-state"><h3>Nenhum orçamento salvo</h3><p>Salve orçamentos na aba Orçamentos para consultar, reabrir ou imprimir posteriormente.</p></div>`
      : `<section class="card">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Data</th>
                  <th>Cliente</th>
                  <th class="num">Itens</th>
                  <th class="num">Total</th>
                  <th class="num">Ações</th>
                </tr>
              </thead>
              <tbody>
                ${filteredQuotes
                  .map(
                    (qt) => `
                      <tr>
                        <td class="mono"><strong>${escapeHtml(qt.number)}</strong></td>
                        <td class="mono">${formatDateBR(qt.createdAt)}</td>
                        <td>
                          <strong>${escapeHtml(qt.clientName)}</strong>
                          <div class="card-meta mono">${escapeHtml(qt.clientPhone || '—')}</div>
                        </td>
                        <td class="num mono">${qt.items.length}</td>
                        <td class="num mono"><strong>${formatBRL(qt.netTotal)}</strong></td>
                        <td class="num">
                          <div class="actions-row" style="justify-content:flex-end; gap:6px;">
                            <button type="button" class="btn btn-secondary btn-sm" data-load-quote="${escapeHtml(qt.id)}">Abrir</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-print-saved-quote="${escapeHtml(qt.id)}">Imprimir / PDF</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-delete-quote="${escapeHtml(qt.id)}">Excluir</button>
                          </div>
                        </td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>`;

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Histórico de Operações</h2>
        <p class="section-subtitle">Consulte todas as movimentações de estoque e orçamentos salvos.</p>
      </div>
      <div class="segmented-control" role="tablist" aria-label="Tipo de histórico">
        <button type="button" role="tab" aria-selected="${activeTab === 'movements'}" class="seg-btn ${activeTab === 'movements' ? 'active' : ''}" data-history-tab="movements">
          Movimentações (${filteredMovements.length})
        </button>
        <button type="button" role="tab" aria-selected="${activeTab === 'quotes'}" class="seg-btn ${activeTab === 'quotes' ? 'active' : ''}" data-history-tab="quotes">
          Orçamentos Salvos (${filteredQuotes.length})
        </button>
      </div>
    </div>

    ${tabBody}
  `;
}

// --------------------------------------------------------------------------
// 6. Configurações
// --------------------------------------------------------------------------

function renderSettingsView() {
  const editingStore = state.stores.find((loja) => loja.id === state.editingStoreId) || null;

  const storeRows = state.stores
    .map((loja) => {
      const isCurrent = loja.id === state.settings.lojaAtualId;
      return `
        <tr>
          <td>
            <strong>${escapeHtml(loja.name)}</strong>
            ${isCurrent ? '<span class="card-meta" style="margin-left:6px; color: var(--status-success);">· em uso</span>' : ''}
            <div class="card-meta" style="margin:2px 0 0;">${escapeHtml(loja.address || '')}${loja.phone ? ' · ' + escapeHtml(loja.phone) : ''}</div>
          </td>
          <td class="mono">${escapeHtml(loja.document || '—')}</td>
          <td style="text-align:right; white-space:nowrap;">
            ${isCurrent ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-use-store="${loja.id}">Usar esta loja</button>`}
            <button type="button" class="btn btn-ghost btn-sm" data-edit-store="${loja.id}">Editar</button>
            <button type="button" class="btn btn-ghost btn-sm" style="color: var(--status-danger);" data-delete-store="${loja.id}">Excluir</button>
          </td>
        </tr>`;
    })
    .join('');

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Configurações do Sistema</h2>
        <p class="section-subtitle">Cadastre suas lojas, troque a loja em uso e faça backup dos dados.</p>
      </div>
    </div>

    <div class="settings-grid">
      <section class="card" style="grid-column: 1 / -1;">
        <div class="card-header">
          <h3 class="card-title">Lojas</h3>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:16px;">
          <div class="form-group">
            <label for="currentStoreSelect">Loja em uso (cada loja tem o seu próprio estoque, histórico e orçamentos)</label>
            <select id="currentStoreSelect">
              ${state.stores
                .map((loja) => `<option value="${loja.id}" ${loja.id === state.settings.lojaAtualId ? 'selected' : ''}>${escapeHtml(loja.name)}</option>`)
                .join('')}
            </select>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Loja</th><th>CNPJ</th><th style="text-align:right;">Ações</th></tr></thead>
              <tbody>${storeRows}</tbody>
            </table>
          </div>

          <form id="storeForm" style="display:flex; flex-direction:column; gap:12px;">
            <h4 style="margin:0;">${editingStore ? `Editar loja: ${escapeHtml(editingStore.name)}` : 'Adicionar nova loja'}</h4>
            <div class="form-row-2">
              <div class="form-group">
                <label for="storeName">Nome da loja <span class="req">*</span></label>
                <input id="storeName" type="text" required value="${escapeHtml(editingStore?.name || '')}" />
              </div>
              <div class="form-group">
                <label for="storeDocument">CNPJ</label>
                <input id="storeDocument" type="text" value="${escapeHtml(editingStore?.document || '')}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label for="storePhone">Telefone comercial</label>
                <input id="storePhone" type="text" value="${escapeHtml(editingStore?.phone || '')}" />
              </div>
              <div class="form-group">
                <label for="storeAddress">Endereço</label>
                <input id="storeAddress" type="text" value="${escapeHtml(editingStore?.address || '')}" />
              </div>
            </div>
            <div class="actions-row" style="justify-content:flex-end;">
              ${editingStore ? '<button type="button" class="btn btn-ghost" id="cancelStoreEditBtn">Cancelar</button>' : ''}
              <button type="submit" class="btn btn-primary">${editingStore ? 'Salvar alterações' : 'Adicionar loja'}</button>
            </div>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Operador e Orçamentos</h3>
        </div>
        <form id="settingsForm" class="card-body">
          <div class="form-row-2">
            <div class="form-group">
              <label for="setUserName">Nome do usuário / operador</label>
              <input id="setUserName" type="text" value="${escapeHtml(state.settings.userName)}" />
            </div>
            <div class="form-group">
              <label for="setUserRole">Cargo / função</label>
              <input id="setUserRole" type="text" value="${escapeHtml(state.settings.userRole)}" />
            </div>
          </div>
          <div class="form-group">
            <label for="setQuoteValidity">Validade padrão dos orçamentos (dias)</label>
            <input id="setQuoteValidity" type="number" min="1" max="90" value="${state.settings.quoteValidityDays || 7}" class="mono" />
          </div>
          <div class="actions-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">Salvar configurações</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Backup dos Dados</h3>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:14px;">
          <p class="card-meta" style="margin:0; font-size:13.5px;">
            Os dados ficam no banco MySQL. O backup guarda todas as lojas em um arquivo (.json), que você pode restaurar quando precisar.
          </p>
          <button type="button" class="btn btn-primary" id="exportBackupBtn">Fazer backup (baixar arquivo)</button>
          <button type="button" class="btn btn-secondary" id="restoreBackupBtn">Restaurar a partir de um backup</button>
          <input type="file" id="restoreBackupFile" accept=".json,application/json" hidden />
          <button type="button" class="btn btn-danger" id="clearAllDataBtn">Limpar dados desta loja</button>
        </div>
      </section>
    </div>
  `;
}

// --------------------------------------------------------------------------
// Categorias
// --------------------------------------------------------------------------

function renderCategoriesView() {
  const editing = state.categories.find((c) => c.id === state.editingCategoryId) || null;

  const rows = state.categories
    .map((categoria) => {
      const total = state.products.filter((p) => p.category === categoria.name).length;
      return `
        <tr>
          <td><strong>${escapeHtml(categoria.name)}</strong></td>
          <td class="mono">${total}</td>
          <td style="text-align:right; white-space:nowrap;">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-category="${categoria.id}">Editar</button>
            <button type="button" class="btn btn-ghost btn-sm" style="color: var(--status-danger);" data-delete-category="${categoria.id}">Excluir</button>
          </td>
        </tr>`;
    })
    .join('');

  return `
    <div class="section-header">
      <div>
        <h2 class="section-title">Categorias de Produtos</h2>
        <p class="section-subtitle">Cadastre, renomeie ou exclua as categorias usadas no cadastro de produtos.</p>
      </div>
    </div>

    <div class="settings-grid">
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${editing ? 'Editar categoria' : 'Nova categoria'}</h3>
        </div>
        <form id="categoryForm" class="card-body">
          <div class="form-group">
            <label for="categoryName">Nome da categoria <span class="req">*</span></label>
            <input id="categoryName" type="text" required placeholder="Ex: Tinta Epóxi" value="${escapeHtml(editing?.name || '')}" />
          </div>
          ${editing ? '<p class="card-meta" style="margin:0 0 10px;">Ao renomear, os produtos desta categoria também são atualizados.</p>' : ''}
          <div class="actions-row" style="justify-content:flex-end;">
            ${editing ? '<button type="button" class="btn btn-ghost" id="cancelCategoryEditBtn">Cancelar</button>' : ''}
            <button type="submit" class="btn btn-primary">${editing ? 'Salvar alterações' : 'Cadastrar categoria'}</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Categorias cadastradas (${state.categories.length})</h3>
        </div>
        ${
          state.categories.length === 0
            ? '<div class="empty-state"><h3>Nenhuma categoria</h3><p>Cadastre a primeira categoria ao lado.</p></div>'
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Categoria</th><th>Produtos</th><th style="text-align:right;">Ações</th></tr></thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>`
        }
      </section>
    </div>
  `;
}

// ==========================================================================
// Modais: Produto, Detalhes e Movimentação
// ==========================================================================

function updateImagePreviewBox(imageSrc, colorHex) {
  const img = document.getElementById('prodImagePreview');
  const placeholder = document.getElementById('prodImagePlaceholder');
  const swatch = document.getElementById('prodPreviewSwatch');

  if (swatch) {
    swatch.style.backgroundColor = colorHex || '#F4F4F0';
  }

  if (imageSrc) {
    img.src = imageSrc;
    img.hidden = false;
    placeholder.hidden = true;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    placeholder.hidden = false;
  }
}

function openProductModal(productId = null) {
  const form = document.getElementById('productForm');
  const errorEl = document.getElementById('productFormError');
  errorEl.hidden = true;
  errorEl.textContent = '';
  form.reset();

  // Preenche o select com as categorias cadastradas no banco
  const product = productId ? state.products.find((p) => p.id === productId) : null;
  const categoryNames = state.categories.map((c) => c.name);
  if (product?.category && !categoryNames.includes(product.category)) {
    categoryNames.push(product.category);
  }
  document.getElementById('prodCategory').innerHTML =
    '<option value="">Selecione...</option>' +
    categoryNames.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');

  if (productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    document.getElementById('productModalTitle').textContent = 'Editar Produto';
    document.getElementById('saveProductBtn').textContent = 'Salvar alterações';
    document.getElementById('prodId').value = product.id;
    document.getElementById('prodName').value = product.name;
    document.getElementById('prodSku').value = product.sku;
    document.getElementById('prodCategory').value = product.category;
    document.getElementById('prodBrand').value = product.brand;
    document.getElementById('prodVolume').value = product.volume;
    document.getElementById('prodColorHex').value = product.colorHex || '#F4F4F0';
    document.getElementById('prodColorName').value = product.colorName;
    document.getElementById('prodCostPrice').value = product.costPrice;
    document.getElementById('prodSalePrice').value = product.salePrice;
    document.getElementById('prodQty').value = product.quantity;
    document.getElementById('prodMinQty').value = product.minStock;
    document.getElementById('prodDescription').value = product.description || '';
    document.getElementById('prodImageUrl').value = product.image || '';
    updateImagePreviewBox(product.image, product.colorHex);
  } else {
    document.getElementById('productModalTitle').textContent = 'Cadastrar Produto';
    document.getElementById('saveProductBtn').textContent = 'Cadastrar produto';
    document.getElementById('prodId').value = '';
    document.getElementById('prodColorHex').value = '#1D4ED8';
    updateImagePreviewBox('', '#1D4ED8');
  }

  openModal('productModalBackdrop');
}

function openProductDetailModal(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;

  const st = getStockStatus(product.quantity, product.minStock);
  const margin =
    product.costPrice > 0
      ? (((product.salePrice - product.costPrice) / product.costPrice) * 100).toFixed(1)
      : '—';

  document.getElementById('detailModalTitle').textContent = product.name;
  document.getElementById('detailModalSku').textContent = `SKU: ${product.sku} · ${product.brand}`;

  document.getElementById('productDetailBody').innerHTML = `
    <div class="detail-grid">
      <div class="product-media" style="border-radius: var(--radius-md); border: 1px solid var(--border-hairline);">
        ${renderProductMedia(product)}
      </div>
      <div>
        <div class="detail-specs">
          <div class="spec-item">
            <span class="spec-label">Categoria</span>
            <span class="spec-value">${escapeHtml(product.category)}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Volume</span>
            <span class="spec-value">${escapeHtml(product.volume)}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Cor da tinta</span>
            <span class="spec-value" style="display:flex; align-items:center; gap:8px;">
              <span class="color-swatch-square" style="background-color:${escapeHtml(product.colorHex || '#E2E8F0')};"></span>
              ${escapeHtml(product.colorName)}
            </span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Situação</span>
            <span class="status-label tone-${st.tone}">${st.label} (${product.quantity} un.)</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Preço de custo</span>
            <span class="spec-value mono">${formatBRL(product.costPrice)}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Preço de venda</span>
            <span class="spec-value mono">${formatBRL(product.salePrice)}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Estoque mínimo</span>
            <span class="spec-value mono">${product.minStock} un.</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Margem sobre custo</span>
            <span class="spec-value mono">${margin === '—' ? '—' : `${margin}%`}</span>
          </div>
        </div>
        <div style="margin-top:16px; padding-top:14px; border-top:1px solid var(--border-hairline);">
          <span class="spec-label">Descrição</span>
          <p style="margin:4px 0 0; font-size:13.5px; color:var(--text-secondary);">
            ${escapeHtml(product.description || 'Nenhuma descrição informada.')}
          </p>
        </div>
        <div class="modal-footer" style="padding-left:0; padding-right:0;">
          <button type="button" class="btn btn-secondary" data-open-movement="${escapeHtml(product.id)}" data-mov-type="entrada" data-close-first="productDetailBackdrop">
            Movimentar estoque
          </button>
          <button type="button" class="btn btn-primary" data-add-quote-and-go="${escapeHtml(product.id)}">
            Incluir no orçamento
          </button>
        </div>
      </div>
    </div>
  `;

  openModal('productDetailBackdrop');
}

function openMovementModal(productId = '', type = 'entrada') {
  if (state.products.length === 0) {
    showToast('Cadastre ao menos um produto antes de movimentar o estoque.', 'error');
    return;
  }

  const select = document.getElementById('movProductId');
  select.innerHTML = state.products
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.sku)}) — ${p.quantity} un.</option>`
    )
    .join('');

  if (productId && state.products.some((p) => p.id === productId)) {
    select.value = productId;
  }

  document.getElementById('movType').value = type === 'saida' ? 'saida' : 'entrada';
  document.getElementById('movQty').value = '1';
  document.getElementById('movReason').value = '';
  const errEl = document.getElementById('movementFormError');
  errEl.hidden = true;
  errEl.textContent = '';

  updateMovementStockHelper();
  openModal('movementModalBackdrop');
}

function updateMovementStockHelper() {
  const id = document.getElementById('movProductId').value;
  const prod = state.products.find((p) => p.id === id);
  const helper = document.getElementById('movementCurrentStock');
  if (!prod) {
    helper.textContent = '';
    return;
  }
  helper.textContent = `Saldo atual: ${prod.quantity} un. · Estoque mínimo configurado: ${prod.minStock} un.`;
}

// ==========================================================================
// Impressão / Geração de PDF de Orçamentos
// ==========================================================================

function printQuoteObject(quote) {
  const sheet = document.getElementById('printQuoteSheet');
  sheet.innerHTML = `
    <article class="quote-document">
      <div class="quote-doc-header">
        <div class="quote-doc-store">
          <h2>${escapeHtml(state.settings.storeName)}</h2>
          <p>${escapeHtml(state.settings.storeAddress)} · ${escapeHtml(state.settings.storePhone)}</p>
          ${state.settings.storeDocument ? `<p class="mono">CNPJ: ${escapeHtml(state.settings.storeDocument)}</p>` : ''}
        </div>
        <div class="quote-doc-meta">
          <div><strong class="mono">${escapeHtml(quote.number)}</strong></div>
          <div>Data: <span class="mono">${formatDateBR(quote.createdAt)}</span></div>
          <div>Validade: ${state.settings.quoteValidityDays || 7} dias</div>
        </div>
      </div>

      <div class="quote-doc-client">
        <div>
          <span class="spec-label">Cliente</span><br />
          <strong>${escapeHtml(quote.clientName || 'Cliente não informado')}</strong>
        </div>
        <div>
          <span class="spec-label">Telefone</span><br />
          <span class="mono">${escapeHtml(quote.clientPhone || '—')}</span>
        </div>
      </div>

      <table class="data-table">
        <thead>
          <tr>
            <th>Produto</th>
            <th class="num">Qtd.</th>
            <th class="num">Unitário</th>
            <th class="num">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${quote.items
            .map(
              (item) => `
                <tr>
                  <td>
                    <strong>${escapeHtml(item.name)}</strong>
                    <div class="card-meta">${escapeHtml(item.volume)} · ${escapeHtml(item.colorName)}</div>
                  </td>
                  <td class="num mono">${item.quantity}</td>
                  <td class="num mono">${formatBRL(item.unitPrice)}</td>
                  <td class="num mono"><strong>${formatBRL(item.subtotal)}</strong></td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>

      <div class="quote-doc-totals">
        <div class="quote-total-row">
          <span>Subtotal</span>
          <span class="mono">${formatBRL(quote.grossTotal)}</span>
        </div>
        <div class="quote-total-row">
          <span>Desconto</span>
          <span class="mono">- ${formatBRL(quote.discountAmount)}</span>
        </div>
        <div class="quote-total-row final">
          <span>Valor Total</span>
          <span class="mono">${formatBRL(quote.netTotal)}</span>
        </div>
      </div>

      ${
        quote.notes
          ? `<div style="border-top:1px solid #e2e8f0; padding-top:12px; font-size:13px;">
              <strong>Observações:</strong> ${escapeHtml(quote.notes)}
            </div>`
          : ''
      }
    </article>
  `;

  window.print();
}

function buildCurrentDraftQuote() {
  const totals = calculateQuoteTotals(
    state.draftQuote.items,
    state.draftQuote.discountType,
    state.draftQuote.discountValue
  );
  return {
    number: `ORC-${1001 + state.quotes.length}`,
    clientName: state.draftQuote.clientName.trim(),
    clientPhone: state.draftQuote.clientPhone.trim(),
    notes: state.draftQuote.notes.trim(),
    discountType: state.draftQuote.discountType,
    discountValue: Number(state.draftQuote.discountValue) || 0,
    items: totals.items,
    grossTotal: totals.grossTotal,
    discountAmount: totals.discountAmount,
    netTotal: totals.netTotal,
    createdAt: new Date().toISOString(),
  };
}

function updateQuotePreviewOnly() {
  // Atualiza apenas os números e links da coluna direita sem perder o foco dos inputs à esquerda
  const totals = calculateQuoteTotals(
    state.draftQuote.items,
    state.draftQuote.discountType,
    state.draftQuote.discountValue
  );
  const draft = buildCurrentDraftQuote();
  const whatsapp = buildWhatsAppQuoteMessage(draft, state.settings);

  const previewEl = document.getElementById('liveQuotePreview');
  if (!previewEl) return;

  // Atualiza blocos de cliente, totais e observação sem recriar os inputs da coluna esquerda
  const clientBox = previewEl.querySelector('.quote-doc-client');
  if (clientBox) {
    clientBox.innerHTML = `
      <div>
        <span class="spec-label">Cliente</span><br />
        <strong>${escapeHtml(draft.clientName || 'Cliente não informado')}</strong>
      </div>
      <div>
        <span class="spec-label">Telefone</span><br />
        <span class="mono">${escapeHtml(draft.clientPhone || '—')}</span>
      </div>
    `;
  }

  const grossEl = previewEl.querySelector('[data-testid="quote-gross-total"]');
  const discEl = previewEl.querySelector('[data-testid="quote-discount-total"]');
  const netEl = previewEl.querySelector('[data-testid="quote-net-total"]');
  if (grossEl) grossEl.textContent = formatBRL(totals.grossTotal);
  if (discEl) discEl.textContent = `- ${formatBRL(totals.discountAmount)}`;
  if (netEl) netEl.textContent = formatBRL(totals.netTotal);

  const waLink = document.getElementById('whatsappQuoteLink');
  if (waLink) waLink.href = whatsapp.url;
}

// ==========================================================================
// Handlers de Eventos
// ==========================================================================

// ==========================================================================
// Categorias e Lojas (salvas direto na API)
// ==========================================================================

async function saveCategoryForm() {
  const name = document.getElementById('categoryName').value.trim();
  if (!name) {
    showToast('Informe o nome da categoria.', 'error');
    return;
  }
  try {
    if (state.editingCategoryId) {
      state.categories = await storageRepo.updateCategory(state.editingCategoryId, name);
      // O servidor também atualiza a categoria dos produtos, então buscamos os produtos de novo
      state.products = await storageRepo.reloadProducts();
      showToast('Categoria atualizada.', 'success');
    } else {
      state.categories = await storageRepo.createCategory(name);
      showToast('Categoria cadastrada.', 'success');
    }
    state.editingCategoryId = null;
    renderCurrentView();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function saveStoreForm() {
  const store = {
    name: document.getElementById('storeName').value.trim(),
    document: document.getElementById('storeDocument').value.trim(),
    phone: document.getElementById('storePhone').value.trim(),
    address: document.getElementById('storeAddress').value.trim(),
  };
  if (!store.name) {
    showToast('Informe o nome da loja.', 'error');
    return;
  }
  try {
    if (state.editingStoreId) {
      state.stores = await storageRepo.updateStore(state.editingStoreId, store);
      showToast('Loja atualizada.', 'success');
    } else {
      const result = await storageRepo.createStore(store);
      state.stores = result.stores;
      showToast(`Loja "${result.created.name}" cadastrada. Use "Usar esta loja" para trocar.`, 'success');
    }
    state.editingStoreId = null;
    applyCurrentStore();
    renderCurrentView();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

/** Troca a loja em uso e carrega o estoque, o histórico e os orçamentos dessa loja. */
async function changeCurrentStore(lojaId) {
  state.settings.lojaAtualId = lojaId;
  applyCurrentStore();
  storageRepo.saveSettings(state.settings);
  await reloadCurrentStoreData();
  showToast(`Agora usando a loja "${state.settings.storeName}".`, 'success');
  renderCurrentView();
}

async function reloadCurrentStoreData() {
  try {
    const data = await storageRepo.loadStoreData(state.settings.lojaAtualId);
    state.products = data.products;
    state.movements = data.movements;
    state.quotes = data.quotes;
    state.draftQuote.items = [];
    state.filters.category = 'all';
    state.filters.brand = 'all';
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function bindGlobalEvents() {
  // Navegação da Sidebar e mobile drawer
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  document.getElementById('openSidebarBtn').addEventListener('click', openMobileSidebar);
  document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

  // Notificações
  const notifBtn = document.getElementById('notificationsBtn');
  const notifPopover = document.getElementById('notificationsPopover');
  notifBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = notifPopover.hidden;
    notifPopover.hidden = !isHidden;
    notifBtn.setAttribute('aria-expanded', String(isHidden));
  });

  document.getElementById('goToStockFromAlerts').addEventListener('click', () => {
    notifPopover.hidden = true;
    notifBtn.setAttribute('aria-expanded', 'false');
    state.filters.stockFilter = 'alerts';
    navigateTo('estoque');
  });

  document.addEventListener('click', (e) => {
    if (!notifPopover.hidden && !notifPopover.contains(e.target) && e.target !== notifBtn) {
      notifPopover.hidden = true;
      notifBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Pesquisa global no Topbar (sincronizada em tempo real)
  document.getElementById('globalSearchInput').addEventListener('input', (e) => {
    state.filters.query = e.target.value;
    renderCurrentView();
    const localSearch = document.getElementById('catalogSearchInput');
    if (localSearch && document.activeElement !== e.target) {
      localSearch.value = state.filters.query;
    }
  });

  // Fechar modais
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        backdrop.hidden = true;
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((b) => {
        b.hidden = true;
      });
      notifPopover.hidden = true;
    }
  });

  // Confirmação modal
  document.getElementById('confirmCancelBtn').addEventListener('click', () => {
    state.pendingConfirmAction = null;
    closeModal('confirmModalBackdrop');
  });

  document.getElementById('confirmProceedBtn').addEventListener('click', () => {
    const fn = state.pendingConfirmAction;
    state.pendingConfirmAction = null;
    closeModal('confirmModalBackdrop');
    if (typeof fn === 'function') fn();
  });

  // Form de Produto: Pré-visualização de imagem (upload ou URL) & cor
  document.getElementById('prodColorHex').addEventListener('input', (e) => {
    const url = document.getElementById('prodImageUrl').value.trim();
    updateImagePreviewBox(url, e.target.value);
  });

  document.getElementById('prodImageUrl').addEventListener('input', (e) => {
    const color = document.getElementById('prodColorHex').value;
    updateImagePreviewBox(e.target.value.trim(), color);
  });

  document.getElementById('prodImageFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      document.getElementById('prodImageUrl').value = dataUrl;
      updateImagePreviewBox(dataUrl, document.getElementById('prodColorHex').value);
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('clearProdImageBtn').addEventListener('click', () => {
    document.getElementById('prodImageUrl').value = '';
    document.getElementById('prodImageFile').value = '';
    updateImagePreviewBox('', document.getElementById('prodColorHex').value);
  });

  // Salvar Produto (Cadastro / Edição)
  document.getElementById('productForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const editingId = document.getElementById('prodId').value || null;
    const rawInput = {
      name: document.getElementById('prodName').value,
      sku: document.getElementById('prodSku').value,
      category: document.getElementById('prodCategory').value,
      brand: document.getElementById('prodBrand').value,
      volume: document.getElementById('prodVolume').value,
      colorHex: document.getElementById('prodColorHex').value,
      colorName: document.getElementById('prodColorName').value,
      costPrice: document.getElementById('prodCostPrice').value,
      salePrice: document.getElementById('prodSalePrice').value,
      quantity: document.getElementById('prodQty').value,
      minStock: document.getElementById('prodMinQty').value,
      description: document.getElementById('prodDescription').value,
      image: document.getElementById('prodImageUrl').value,
    };

    const validation = validateProductInput(rawInput, state.products, editingId);
    const errEl = document.getElementById('productFormError');

    if (!validation.valid) {
      errEl.textContent = validation.errors[0];
      errEl.hidden = false;
      return;
    }

    errEl.hidden = true;
    const now = new Date().toISOString();

    if (editingId) {
      state.products = state.products.map((p) =>
        p.id === editingId ? { ...p, ...validation.normalized, updatedAt: now } : p
      );
      storageRepo.saveProducts(state.products);
      closeModal('productModalBackdrop');
      showToast('Produto atualizado com sucesso.', 'success');
    } else {
      const newProduct = {
        id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...validation.normalized,
        demoSoldCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      state.products = [newProduct, ...state.products];
      storageRepo.saveProducts(state.products);

      if (newProduct.quantity > 0) {
        const initMovement = {
          id: `mov_${Date.now()}`,
          productId: newProduct.id,
          productName: newProduct.name,
          productSku: newProduct.sku,
          type: 'entrada',
          quantity: newProduct.quantity,
          previousStock: 0,
          resultingStock: newProduct.quantity,
          reason: 'Saldo inicial no cadastro do produto',
          operator: state.settings.userName || 'Gerente de Loja',
          createdAt: now,
        };
        state.movements = [initMovement, ...state.movements];
        storageRepo.saveMovements(state.movements);
      }

      closeModal('productModalBackdrop');
      showToast('Produto cadastrado com sucesso.', 'success');
    }

    renderCurrentView();
  });

  // Movimentação de Estoque
  document.getElementById('movProductId').addEventListener('change', updateMovementStockHelper);

  document.getElementById('movementForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const result = applyStockMovement(state.products, {
      productId: document.getElementById('movProductId').value,
      type: document.getElementById('movType').value,
      quantity: document.getElementById('movQty').value,
      reason: document.getElementById('movReason').value,
      operator: state.settings.userName,
    });

    const errEl = document.getElementById('movementFormError');
    if (!result.ok) {
      errEl.textContent = result.error;
      errEl.hidden = false;
      return;
    }

    errEl.hidden = true;
    state.products = result.updatedProducts;
    state.movements = [result.movement, ...state.movements];
    storageRepo.saveProducts(state.products);
    storageRepo.saveMovements(state.movements);

    closeModal('movementModalBackdrop');
    showToast(
      result.movement.type === 'entrada'
        ? `Entrada de ${result.movement.quantity} un. registrada.`
        : `Saída de ${result.movement.quantity} un. registrada.`,
      'success'
    );
    renderCurrentView();
  });

  // Delegação de eventos dentro de #mainContent
  const mainContent = document.getElementById('mainContent');

  mainContent.addEventListener('click', (e) => {
    const target = e.target.closest('button, a');
    if (!target) return;

    if (target.dataset.action === 'open-new-product') {
      openProductModal(null);
      return;
    }

    if (target.dataset.action === 'go-orcamentos') {
      navigateTo('orcamentos');
      return;
    }

    if (target.dataset.action === 'clear-filters') {
      state.filters.query = '';
      state.filters.category = 'all';
      state.filters.brand = 'all';
      state.filters.stockFilter = 'all';
      renderCurrentView();
      return;
    }

    if (target.dataset.navLink) {
      navigateTo(target.dataset.navLink);
      return;
    }

    if (target.dataset.viewProduct) {
      openProductDetailModal(target.dataset.viewProduct);
      return;
    }

    if (target.dataset.editProduct) {
      openProductModal(target.dataset.editProduct);
      return;
    }

    if (target.dataset.deleteProduct) {
      const prod = state.products.find((p) => p.id === target.dataset.deleteProduct);
      if (!prod) return;
      openConfirmDialog({
        title: 'Excluir produto',
        message: `Tem certeza que deseja excluir "${prod.name}" (SKU ${prod.sku})? Esta ação não pode ser desfeita.`,
        confirmLabel: 'Excluir produto',
        onConfirm: () => {
          state.products = state.products.filter((p) => p.id !== prod.id);
          state.draftQuote.items = state.draftQuote.items.filter((i) => i.productId !== prod.id);
          storageRepo.saveProducts(state.products);
          showToast(`"${prod.name}" foi excluído.`, 'success');
          renderCurrentView();
        },
      });
      return;
    }

    if (target.dataset.openMovement !== undefined) {
      openMovementModal(target.dataset.openMovement, target.dataset.movType || 'entrada');
      return;
    }

    if (target.dataset.stockFilter) {
      state.filters.stockFilter = target.dataset.stockFilter;
      renderCurrentView();
      return;
    }

    if (target.dataset.historyTab) {
      state.filters.historyTab = target.dataset.historyTab;
      renderCurrentView();
      return;
    }

    // Ações de Orçamentos
    if (target.dataset.addQuoteItem) {
      const prod = state.products.find((p) => p.id === target.dataset.addQuoteItem);
      if (!prod) return;
      const existing = state.draftQuote.items.find((i) => i.productId === prod.id);
      if (existing) {
        existing.quantity += 1;
      } else {
        state.draftQuote.items.push({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          volume: prod.volume,
          colorName: prod.colorName,
          quantity: 1,
          unitPrice: prod.salePrice,
        });
      }
      renderCurrentView();
      showToast(`"${prod.name}" adicionado ao orçamento.`);
      return;
    }

    if (target.dataset.removeQuoteItem) {
      state.draftQuote.items = state.draftQuote.items.filter(
        (i) => i.productId !== target.dataset.removeQuoteItem
      );
      renderCurrentView();
      return;
    }

    if (target.id === 'clearQuoteDraftBtn') {
      state.draftQuote = {
        clientName: '',
        clientPhone: '',
        notes: '',
        discountType: 'percent',
        discountValue: 0,
        productSearch: '',
        items: [],
      };
      renderCurrentView();
      return;
    }

    if (target.id === 'saveQuoteBtn') {
      if (state.draftQuote.items.length === 0) {
        showToast('Adicione pelo menos um produto antes de salvar o orçamento.', 'error');
        return;
      }
      if (!state.draftQuote.clientName.trim()) {
        showToast('Informe o nome do cliente para salvar o orçamento.', 'error');
        document.getElementById('quoteClientName')?.focus();
        return;
      }

      const quoteRecord = {
        id: `orc_${Date.now()}`,
        ...buildCurrentDraftQuote(),
      };
      state.quotes = [quoteRecord, ...state.quotes];
      storageRepo.saveQuotes(state.quotes);
      showToast(`Orçamento ${quoteRecord.number} salvo no histórico.`, 'success');
      renderCurrentView();
      return;
    }

    if (target.id === 'printQuoteBtn' || target.id === 'pdfQuoteBtn') {
      if (state.draftQuote.items.length === 0) {
        showToast('Adicione produtos ao orçamento antes de imprimir ou gerar PDF.', 'error');
        return;
      }
      if (target.id === 'pdfQuoteBtn') {
        showToast('Na janela de impressão, selecione "Salvar como PDF" como destino.');
      }
      printQuoteObject(buildCurrentDraftQuote());
      return;
    }

    if (target.id === 'whatsappQuoteLink') {
      if (state.draftQuote.items.length === 0) {
        e.preventDefault();
        showToast('Adicione produtos ao orçamento antes de compartilhar.', 'error');
      }
      return;
    }

    // Histórico de orçamentos salvos
    if (target.dataset.loadQuote) {
      const saved = state.quotes.find((qt) => qt.id === target.dataset.loadQuote);
      if (!saved) return;
      state.draftQuote = {
        clientName: saved.clientName,
        clientPhone: saved.clientPhone || '',
        notes: saved.notes || '',
        discountType: saved.discountType || 'percent',
        discountValue: saved.discountValue || 0,
        productSearch: '',
        items: saved.items.map((item) => ({ ...item })),
      };
      navigateTo('orcamentos');
      showToast(`Orçamento ${saved.number} carregado para edição.`);
      return;
    }

    if (target.dataset.printSavedQuote) {
      const saved = state.quotes.find((qt) => qt.id === target.dataset.printSavedQuote);
      if (saved) printQuoteObject(saved);
      return;
    }

    if (target.dataset.deleteQuote) {
      const saved = state.quotes.find((qt) => qt.id === target.dataset.deleteQuote);
      if (!saved) return;
      openConfirmDialog({
        title: 'Excluir orçamento',
        message: `Deseja remover o orçamento ${saved.number} de "${saved.clientName}" do histórico?`,
        confirmLabel: 'Excluir',
        onConfirm: () => {
          state.quotes = state.quotes.filter((qt) => qt.id !== saved.id);
          storageRepo.saveQuotes(state.quotes);
          showToast('Orçamento excluído do histórico.', 'success');
          renderCurrentView();
        },
      });
      return;
    }

    // Configurações: Backup, Reset e Limpeza
    if (target.id === 'exportBackupBtn') {
      storageRepo
        .downloadBackup()
        .then((backup) => {
          const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `inkstock-backup-${new Date().toISOString().slice(0, 10)}.json`;
          link.click();
          URL.revokeObjectURL(url);
          showToast('Backup baixado com sucesso.', 'success');
        })
        .catch((error) => showToast(error.message, 'error'));
      return;
    }

    if (target.id === 'restoreBackupBtn') {
      document.getElementById('restoreBackupFile').click();
      return;
    }

    // ---- Lojas ----
    if (target.dataset.editStore) {
      state.editingStoreId = Number(target.dataset.editStore);
      renderCurrentView();
      document.getElementById('storeName')?.focus();
      return;
    }

    if (target.id === 'cancelStoreEditBtn') {
      state.editingStoreId = null;
      renderCurrentView();
      return;
    }

    if (target.dataset.useStore) {
      changeCurrentStore(Number(target.dataset.useStore));
      return;
    }

    if (target.dataset.deleteStore) {
      const loja = state.stores.find((l) => l.id === Number(target.dataset.deleteStore));
      if (!loja) return;
      openConfirmDialog({
        title: 'Excluir loja',
        message: `Deseja excluir a loja "${loja.name}"? Os produtos, movimentações e orçamentos dela também serão apagados.`,
        confirmLabel: 'Excluir loja',
        onConfirm: async () => {
          try {
            const result = await storageRepo.deleteStore(loja.id);
            const changedStore = result.settings.lojaAtualId !== state.settings.lojaAtualId;
            state.stores = result.stores;
            state.settings.lojaAtualId = result.settings.lojaAtualId;
            state.editingStoreId = null;
            applyCurrentStore();
            if (changedStore) {
              await reloadCurrentStoreData();
            }
            showToast('Loja excluída.', 'success');
            renderCurrentView();
          } catch (error) {
            showToast(error.message, 'error');
          }
        },
      });
      return;
    }

    // ---- Categorias ----
    if (target.dataset.editCategory) {
      state.editingCategoryId = Number(target.dataset.editCategory);
      renderCurrentView();
      document.getElementById('categoryName')?.focus();
      return;
    }

    if (target.id === 'cancelCategoryEditBtn') {
      state.editingCategoryId = null;
      renderCurrentView();
      return;
    }

    if (target.dataset.deleteCategory) {
      const categoria = state.categories.find((c) => c.id === Number(target.dataset.deleteCategory));
      if (!categoria) return;
      openConfirmDialog({
        title: 'Excluir categoria',
        message: `Deseja excluir a categoria "${categoria.name}"?`,
        confirmLabel: 'Excluir categoria',
        onConfirm: async () => {
          try {
            state.categories = await storageRepo.deleteCategory(categoria.id);
            state.editingCategoryId = null;
            showToast('Categoria excluída.', 'success');
            renderCurrentView();
          } catch (error) {
            showToast(error.message, 'error');
          }
        },
      });
      return;
    }

    if (target.id === 'clearAllDataBtn') {
      openConfirmDialog({
        title: 'Limpar dados desta loja',
        message: `Todos os produtos, movimentações e orçamentos da loja "${state.settings.storeName}" serão apagados permanentemente.`,
        confirmLabel: 'Apagar tudo',
        onConfirm: async () => {
          const empty = await storageRepo.clearAllData();
          state.products = empty.products;
          state.movements = empty.movements;
          state.quotes = empty.quotes;
          state.draftQuote.items = [];
          showToast('Todos os dados foram removidos.', 'success');
          renderCurrentView();
        },
      });
    }
  });

  // Eventos dentro do modal de detalhes
  document.getElementById('productDetailBody').addEventListener('click', (e) => {
    const movBtn = e.target.closest('[data-open-movement]');
    if (movBtn) {
      closeModal('productDetailBackdrop');
      openMovementModal(movBtn.dataset.openMovement, movBtn.dataset.movType || 'entrada');
      return;
    }

    const addQuoteBtn = e.target.closest('[data-add-quote-and-go]');
    if (addQuoteBtn) {
      const prod = state.products.find((p) => p.id === addQuoteBtn.dataset.addQuoteAndGo);
      if (!prod) return;
      const existing = state.draftQuote.items.find((i) => i.productId === prod.id);
      if (existing) {
        existing.quantity += 1;
      } else {
        state.draftQuote.items.push({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          volume: prod.volume,
          colorName: prod.colorName,
          quantity: 1,
          unitPrice: prod.salePrice,
        });
      }
      closeModal('productDetailBackdrop');
      navigateTo('orcamentos');
      showToast(`"${prod.name}" adicionado ao orçamento.`);
    }
  });

  // Eventos de Input/Change em #mainContent (pesquisa em tempo real, filtros, orçamentos)
  mainContent.addEventListener('input', (e) => {
    const target = e.target;

    if (target.id === 'catalogSearchInput') {
      const caretPos = target.selectionStart;
      state.filters.query = target.value;
      renderCurrentView();
      const restored = document.getElementById('catalogSearchInput');
      if (restored) {
        restored.focus();
        if (caretPos !== null) restored.setSelectionRange(caretPos, caretPos);
      }
      return;
    }

    if (target.id === 'quoteProductSearch') {
      const caretPos = target.selectionStart;
      state.draftQuote.productSearch = target.value;
      renderCurrentView();
      const restored = document.getElementById('quoteProductSearch');
      if (restored) {
        restored.focus();
        if (caretPos !== null) restored.setSelectionRange(caretPos, caretPos);
      }
      return;
    }

    if (target.id === 'quoteClientName') {
      state.draftQuote.clientName = target.value;
      updateQuotePreviewOnly();
      return;
    }

    if (target.id === 'quoteClientPhone') {
      state.draftQuote.clientPhone = target.value;
      updateQuotePreviewOnly();
      return;
    }

    if (target.id === 'quoteNotes') {
      state.draftQuote.notes = target.value;
      renderCurrentView();
      const restored = document.getElementById('quoteNotes');
      if (restored) restored.focus();
      return;
    }

    if (target.id === 'quoteDiscountValue') {
      state.draftQuote.discountValue = Math.max(0, Number(target.value) || 0);
      updateQuotePreviewOnly();
      return;
    }

    if (target.dataset.quoteQty) {
      const qty = Math.max(1, Math.trunc(Number(target.value) || 1));
      const item = state.draftQuote.items.find((i) => i.productId === target.dataset.quoteQty);
      if (item) {
        item.quantity = qty;
        const row = target.closest('tr');
        if (row) {
          const subtotalCell = row.children[3];
          if (subtotalCell) {
            subtotalCell.innerHTML = `<strong>${formatBRL(qty * item.unitPrice)}</strong>`;
          }
        }
        updateQuotePreviewOnly();
      }
    }
  });

  mainContent.addEventListener('change', (e) => {
    const target = e.target;

    if (target.id === 'currentStoreSelect') {
      changeCurrentStore(Number(target.value));
      return;
    }

    if (target.id === 'restoreBackupFile') {
      const file = target.files?.[0];
      if (!file) return;
      openConfirmDialog({
        title: 'Restaurar backup',
        message: `Todos os dados atuais serão substituídos pelo conteúdo de "${file.name}". Deseja continuar?`,
        confirmLabel: 'Restaurar',
        onConfirm: async () => {
          try {
            const backup = JSON.parse(await file.text());
            await storageRepo.restoreBackup(backup);
            showToast('Backup restaurado. Recarregando...', 'success');
            setTimeout(() => window.location.reload(), 800);
          } catch (error) {
            showToast('Não foi possível restaurar: ' + error.message, 'error');
          }
        },
      });
      target.value = '';
      return;
    }

    if (target.id === 'filterCategorySelect') {
      state.filters.category = target.value;
      renderCurrentView();
      return;
    }

    if (target.id === 'filterBrandSelect') {
      state.filters.brand = target.value;
      renderCurrentView();
      return;
    }

    if (target.id === 'quoteDiscountType') {
      state.draftQuote.discountType = target.value;
      renderCurrentView();
      return;
    }

    if (target.dataset.quoteQty) {
      renderCurrentView();
    }
  });

  mainContent.addEventListener('submit', (e) => {
    if (e.target.id === 'categoryForm') {
      e.preventDefault();
      saveCategoryForm();
      return;
    }

    if (e.target.id === 'storeForm') {
      e.preventDefault();
      saveStoreForm();
      return;
    }

    if (e.target.id === 'settingsForm') {
      e.preventDefault();
      state.settings = {
        ...state.settings,
        userName: document.getElementById('setUserName').value.trim() || 'Gerente de Loja',
        userRole: document.getElementById('setUserRole').value.trim() || 'Operação Comercial',
        quoteValidityDays: Math.max(1, Math.trunc(Number(document.getElementById('setQuoteValidity').value) || 7)),
      };
      storageRepo.saveSettings(state.settings);
      syncShellUI();
      showToast('Configurações salvas com sucesso.', 'success');
    }
  });
}

// ==========================================================================
// Inicialização
// ==========================================================================

bindGlobalEvents();
renderCurrentView();
