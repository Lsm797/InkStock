import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStockMovement,
  buildWhatsAppQuoteMessage,
  calculateQuoteTotals,
  computeDashboardMetrics,
  filterProducts,
  getStockStatus,
  validateProductInput,
} from '../js/domain.js';

const sampleProducts = [
  {
    id: 'p1',
    name: 'Acrílico Fosco Branco',
    sku: 'SUV-001',
    category: 'Tinta Acrílica',
    brand: 'Suvinil',
    colorName: 'Branco Neve',
    volume: '18 L',
    costPrice: 250,
    salePrice: 390,
    quantity: 12,
    minStock: 5,
    demoSoldCount: 20,
    createdAt: '2026-01-10T10:00:00Z',
  },
  {
    id: 'p2',
    name: 'Esmalte Sintético Preto',
    sku: 'COR-002',
    category: 'Esmalte Sintético',
    brand: 'Coral',
    colorName: 'Preto',
    volume: '900 ml',
    costPrice: 30,
    salePrice: 55,
    quantity: 3,
    minStock: 5,
    demoSoldCount: 10,
    createdAt: '2026-01-12T10:00:00Z',
  },
  {
    id: 'p3',
    name: 'Massa Corrida PVA',
    sku: 'LUK-003',
    category: 'Textura e Massa',
    brand: 'Lukscolor',
    colorName: 'Branco',
    volume: '18 L',
    costPrice: 50,
    salePrice: 85,
    quantity: 0,
    minStock: 4,
    demoSoldCount: 5,
    createdAt: '2026-01-15T10:00:00Z',
  },
];

test('getStockStatus classifies ok, low and out accurately', () => {
  assert.equal(getStockStatus(12, 5).code, 'ok');
  assert.equal(getStockStatus(5, 5).code, 'low');
  assert.equal(getStockStatus(2, 5).code, 'low');
  assert.equal(getStockStatus(0, 5).code, 'out');
});

test('computeDashboardMetrics aggregates totals, low stock, out of stock and recent items', () => {
  const metrics = computeDashboardMetrics(sampleProducts, []);
  assert.equal(metrics.totalProducts, 3);
  assert.equal(metrics.totalItems, 15);
  assert.equal(metrics.lowStockCount, 1);
  assert.equal(metrics.outOfStockCount, 1);
  assert.equal(metrics.recentProducts[0].id, 'p3');
  assert.equal(metrics.topSelling[0].id, 'p1');
});

test('filterProducts filters by query (name/sku/brand/category), category, brand and stock status', () => {
  assert.equal(filterProducts(sampleProducts, { query: 'COR-002' }).length, 1);
  assert.equal(filterProducts(sampleProducts, { query: 'suvinil' }).length, 1);
  assert.equal(filterProducts(sampleProducts, { category: 'Tinta Acrílica' }).length, 1);
  assert.equal(filterProducts(sampleProducts, { stockFilter: 'low' })[0].id, 'p2');
  assert.equal(filterProducts(sampleProducts, { stockFilter: 'out' })[0].id, 'p3');
  assert.equal(filterProducts(sampleProducts, { stockFilter: 'alerts' }).length, 2);
});

test('validateProductInput enforces required fields and unique SKU', () => {
  const emptyCheck = validateProductInput({}, sampleProducts);
  assert.equal(emptyCheck.valid, false);
  assert.ok(emptyCheck.errors.length > 0);

  const dupSku = validateProductInput(
    {
      name: 'Nova Tinta',
      sku: 'suv-001',
      category: 'Tinta Acrílica',
      brand: 'Suvinil',
      colorName: 'Azul',
      volume: '3,6 L',
      costPrice: 80,
      salePrice: 120,
      quantity: 5,
      minStock: 2,
    },
    sampleProducts
  );
  assert.equal(dupSku.valid, false);
  assert.match(dupSku.errors[0], /SKU/);

  const validEdit = validateProductInput(
    {
      name: 'Acrílico Fosco Branco Atualizado',
      sku: 'SUV-001',
      category: 'Tinta Acrílica',
      brand: 'Suvinil',
      colorName: 'Branco Neve',
      volume: '18 L',
      costPrice: 260,
      salePrice: 410,
      quantity: 10,
      minStock: 5,
    },
    sampleProducts,
    'p1'
  );
  assert.equal(validEdit.valid, true);
  assert.equal(validEdit.normalized.sku, 'SUV-001');
});

test('applyStockMovement updates stock on entrada/saida and blocks negative stock', () => {
  const entrada = applyStockMovement(sampleProducts, {
    productId: 'p3',
    type: 'entrada',
    quantity: 10,
    reason: 'Reposição NF 123',
  });
  assert.equal(entrada.ok, true);
  assert.equal(entrada.updatedProducts.find((p) => p.id === 'p3').quantity, 10);
  assert.equal(entrada.movement.resultingStock, 10);

  const invalidSaida = applyStockMovement(sampleProducts, {
    productId: 'p2',
    type: 'saida',
    quantity: 5,
    reason: 'Venda balcão',
  });
  assert.equal(invalidSaida.ok, false);
  assert.match(invalidSaida.error, /Saldo insuficiente/);
});

test('calculateQuoteTotals computes item subtotals and percent/fixed discounts', () => {
  const items = [
    { productId: 'p1', name: 'Tinta A', volume: '18 L', quantity: 2, unitPrice: 100 },
    { productId: 'p2', name: 'Esmalte B', volume: '900 ml', quantity: 3, unitPrice: 50 },
  ];

  const pct = calculateQuoteTotals(items, 'percent', 10);
  assert.equal(pct.grossTotal, 350);
  assert.equal(pct.discountAmount, 35);
  assert.equal(pct.netTotal, 315);

  const fixed = calculateQuoteTotals(items, 'fixed', 500);
  assert.equal(fixed.discountAmount, 350);
  assert.equal(fixed.netTotal, 0);
});

test('buildWhatsAppQuoteMessage builds valid wa.me link with formatted quote details', () => {
  const wa = buildWhatsAppQuoteMessage(
    {
      clientName: 'João Pedro',
      clientPhone: '(11) 98765-4321',
      items: [{ name: 'Tinta Branca', volume: '18 L', quantity: 2, unitPrice: 200, subtotal: 400 }],
      grossTotal: 400,
      discountAmount: 40,
      netTotal: 360,
      createdAt: '2026-05-10T12:00:00Z',
    },
    { storeName: 'Loja Teste' }
  );

  assert.match(wa.url, /^https:\/\/wa\.me\/5511987654321\?text=/);
  assert.match(wa.text, /Loja Teste/);
  assert.match(wa.text, /João Pedro/);
});
