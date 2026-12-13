/**
 * Lógica de domínio pura para o InkStock (Sistema de Estoque de Loja de Tintas).
 * Sem dependências de DOM ou LocalStorage para facilitar testes unitários e futura integração com backend.
 */

export const STOCK_STATUS = {
  OK: 'ok',
  LOW: 'low',
  OUT: 'out',
};

export function formatBRL(value) {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe);
}

export function formatDateBR(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeBR(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getStockStatus(quantity, minStock) {
  const qty = Number(quantity) || 0;
  const min = Number(minStock) || 0;
  if (qty <= 0) {
    return {
      code: STOCK_STATUS.OUT,
      label: 'Sem estoque',
      tone: 'danger',
    };
  }
  if (qty <= min) {
    return {
      code: STOCK_STATUS.LOW,
      label: 'Estoque baixo',
      tone: 'warning',
    };
  }
  return {
    code: STOCK_STATUS.OK,
    label: 'Em estoque',
    tone: 'success',
  };
}

export function computeDashboardMetrics(products, movements = []) {
  const list = Array.isArray(products) ? products : [];
  let totalItems = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalInventoryValue = 0;

  for (const product of list) {
    const qty = Math.max(0, Number(product.quantity) || 0);
    const min = Math.max(0, Number(product.minStock) || 0);
    const salePrice = Math.max(0, Number(product.salePrice) || 0);
    totalItems += qty;
    totalInventoryValue += qty * salePrice;

    if (qty === 0) {
      outOfStockCount += 1;
    } else if (qty <= min) {
      lowStockCount += 1;
    }
  }

  const recentProducts = [...list]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 5);

  const alertProducts = list
    .filter((p) => (Number(p.quantity) || 0) <= (Number(p.minStock) || 0))
    .sort((a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0));

  // Calcular produtos mais vendidos a partir de saídas reais ou campo demonstrativo soldCount
  const salesMap = new Map();
  for (const mov of movements) {
    if (mov.type === 'saida') {
      salesMap.set(mov.productId, (salesMap.get(mov.productId) || 0) + (Number(mov.quantity) || 0));
    }
  }

  const topSelling = [...list]
    .map((p) => {
      const realOut = salesMap.get(p.id) || 0;
      const demoSold = Number(p.demoSoldCount) || 0;
      return {
        ...p,
        soldUnits: realOut > 0 ? realOut : demoSold,
        isDemoMetric: realOut === 0,
      };
    })
    .sort((a, b) => b.soldUnits - a.soldUnits)
    .slice(0, 5);

  return {
    totalProducts: list.length,
    totalItems,
    lowStockCount,
    outOfStockCount,
    totalInventoryValue,
    recentProducts,
    alertProducts,
    topSelling,
  };
}

export function filterProducts(products, filters = {}) {
  const list = Array.isArray(products) ? products : [];
  const query = String(filters.query || '').trim().toLowerCase();
  const category = String(filters.category || 'all');
  const brand = String(filters.brand || 'all');
  const stockFilter = String(filters.stockFilter || 'all');

  return list.filter((product) => {
    if (query) {
      const haystack = [
        product.name,
        product.sku,
        product.brand,
        product.category,
        product.colorName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) return false;
    }

    if (category !== 'all' && product.category !== category) {
      return false;
    }

    if (brand !== 'all' && product.brand !== brand) {
      return false;
    }

    const status = getStockStatus(product.quantity, product.minStock).code;
    if (stockFilter === 'low' && status !== STOCK_STATUS.LOW) {
      return false;
    }
    if (stockFilter === 'out' && status !== STOCK_STATUS.OUT) {
      return false;
    }
    if (stockFilter === 'alerts' && status === STOCK_STATUS.OK) {
      return false;
    }
    if (stockFilter === 'ok' && status !== STOCK_STATUS.OK) {
      return false;
    }

    return true;
  });
}

export function validateProductInput(input, existingProducts = [], editingId = null) {
  const errors = [];
  const name = String(input.name || '').trim();
  const sku = String(input.sku || '').trim().toUpperCase();
  const category = String(input.category || '').trim();
  const brand = String(input.brand || '').trim();
  const colorName = String(input.colorName || '').trim();
  const colorHex = String(input.colorHex || '#E2E8F0').trim();
  const volume = String(input.volume || '').trim();
  const description = String(input.description || '').trim();
  const image = String(input.image || '').trim();

  const costPrice = Number(input.costPrice);
  const salePrice = Number(input.salePrice);
  const quantity = Number(input.quantity);
  const minStock = Number(input.minStock);

  if (!name) errors.push('Informe o nome do produto.');
  if (!sku) errors.push('Informe o código ou SKU.');
  if (!category) errors.push('Selecione uma categoria.');
  if (!brand) errors.push('Informe a marca.');
  if (!colorName) errors.push('Informe a cor da tinta.');
  if (!volume) errors.push('Informe o volume da embalagem.');

  if (!Number.isFinite(costPrice) || costPrice < 0) {
    errors.push('O preço de custo deve ser um valor válido maior ou igual a zero.');
  }
  if (!Number.isFinite(salePrice) || salePrice <= 0) {
    errors.push('O preço de venda deve ser maior que zero.');
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    errors.push('A quantidade em estoque deve ser um número inteiro igual ou maior que zero.');
  }
  if (!Number.isInteger(minStock) || minStock < 0) {
    errors.push('O estoque mínimo deve ser um número inteiro igual ou maior que zero.');
  }

  const duplicateSku = existingProducts.some(
    (p) => p.sku.toUpperCase() === sku && p.id !== editingId
  );
  if (sku && duplicateSku) {
    errors.push(`Já existe um produto cadastrado com o SKU "${sku}".`);
  }

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      name,
      sku,
      category,
      brand,
      colorName,
      colorHex,
      volume,
      description,
      image,
      costPrice: Number.isFinite(costPrice) ? Number(costPrice.toFixed(2)) : 0,
      salePrice: Number.isFinite(salePrice) ? Number(salePrice.toFixed(2)) : 0,
      quantity: Number.isFinite(quantity) ? Math.trunc(quantity) : 0,
      minStock: Number.isFinite(minStock) ? Math.trunc(minStock) : 0,
    },
  };
}

export function applyStockMovement(products, movementInput) {
  const { productId, type, quantity, reason, operator } = movementInput;
  const qty = Number(quantity);
  const reasonText = String(reason || '').trim();

  if (!productId) {
    return { ok: false, error: 'Selecione um produto válido.' };
  }
  if (type !== 'entrada' && type !== 'saida') {
    return { ok: false, error: 'Tipo de movimentação inválido.' };
  }
  if (!Number.isInteger(qty) || qty <= 0) {
    return { ok: false, error: 'A quantidade movimentada deve ser um número inteiro maior que zero.' };
  }
  if (!reasonText) {
    return { ok: false, error: 'Informe o motivo ou observação da movimentação.' };
  }

  const target = products.find((p) => p.id === productId);
  if (!target) {
    return { ok: false, error: 'Produto não encontrado no estoque.' };
  }

  const currentQty = Number(target.quantity) || 0;
  if (type === 'saida' && qty > currentQty) {
    return {
      ok: false,
      error: `Saldo insuficiente. Estoque atual de "${target.name}" é ${currentQty} un.`,
    };
  }

  const nextQty = type === 'entrada' ? currentQty + qty : currentQty - qty;
  const now = new Date().toISOString();

  const updatedProducts = products.map((p) =>
    p.id === productId ? { ...p, quantity: nextQty, updatedAt: now } : p
  );

  const movement = {
    id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    productId: target.id,
    productName: target.name,
    productSku: target.sku,
    type,
    quantity: qty,
    previousStock: currentQty,
    resultingStock: nextQty,
    reason: reasonText,
    operator: String(operator || 'Gerente de Loja').trim(),
    createdAt: now,
  };

  return {
    ok: true,
    updatedProducts,
    movement,
  };
}

export function calculateQuoteTotals(items = [], discountType = 'percent', discountValue = 0) {
  const normalizedItems = items.map((item) => {
    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const subtotal = Number((qty * unitPrice).toFixed(2));
    return {
      ...item,
      quantity: qty,
      unitPrice,
      subtotal,
    };
  });

  const grossTotal = Number(
    normalizedItems.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)
  );

  const rawDiscount = Math.max(0, Number(discountValue) || 0);
  let discountAmount = 0;

  if (discountType === 'percent') {
    const pct = Math.min(100, rawDiscount);
    discountAmount = Number(((grossTotal * pct) / 100).toFixed(2));
  } else {
    discountAmount = Number(Math.min(grossTotal, rawDiscount).toFixed(2));
  }

  const netTotal = Number(Math.max(0, grossTotal - discountAmount).toFixed(2));

  return {
    items: normalizedItems,
    grossTotal,
    discountAmount,
    netTotal,
  };
}

export function buildWhatsAppQuoteMessage(quote, storeSettings = {}) {
  const storeName = storeSettings.storeName || 'Casa das Tintas InkStock';
  const lines = [
    `*Orçamento - ${storeName}*`,
    `Data: ${formatDateBR(quote.createdAt || new Date().toISOString())}`,
    quote.clientName ? `Cliente: ${quote.clientName}` : null,
    quote.clientPhone ? `Telefone: ${quote.clientPhone}` : null,
    '',
    '*Itens do Orçamento:*',
    ...quote.items.map(
      (item) =>
        `• ${item.quantity}x ${item.name} (${item.volume}) — ${formatBRL(item.unitPrice)} un. | Subtotal: ${formatBRL(item.subtotal)}`
    ),
    '',
    `Subtotal: ${formatBRL(quote.grossTotal)}`,
    quote.discountAmount > 0 ? `Desconto: -${formatBRL(quote.discountAmount)}` : null,
    `*Total Final: ${formatBRL(quote.netTotal)}*`,
    quote.notes ? `\nObservações: ${quote.notes}` : null,
  ].filter((l) => l !== null);

  const text = lines.join('\n');
  const digits = String(quote.clientPhone || '').replace(/\D/g, '');
  const phonePrefix = digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
  const url = phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return { text, url };
}
