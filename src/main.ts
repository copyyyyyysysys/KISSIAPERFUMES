import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { z } from 'zod';
import './styles.css';

gsap.registerPlugin(ScrollTrigger);

const WHATSAPP_BASE = 'https://wa.me/559784251653';
const CART_STORAGE_KEY = 'kissia_cart_v1';

interface ProductImage {
  id: string;
  url: string;
  byteSize: number;
  width: number;
  height: number;
}

interface ProductItem {
  id: string;
  categoryId: string;
  name: string;
  brand: string;
  priceCents: number;
  sizeType: 'ml' | 'none';
  sizes: string[];
  isUnique: boolean;
  isFeatured: boolean;
  sortOrder: number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  description: string;
  images: ProductImage[];
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  subtitle: string;
  products: ProductItem[];
}

interface CartEntry {
  productId: string;
  size: string;
  qty: number;
}

interface ShippingOption {
  code: '04510' | '04014';
  serviceName: 'PAC' | 'SEDEX';
  priceCents: number;
  deliveryDays: number | null;
}

interface ShippingQuoteResponse {
  available: boolean;
  source: string;
  message: string;
  whatsappUrl: string;
  options: ShippingOption[];
}

interface CartQuoteResponse {
  items: Array<{
    productId: string;
    name: string;
    brand: string;
    size: string;
    qty: number;
    unitPriceCents: number;
    subtotalCents: number;
  }>;
  itemsSubtotalCents: number;
  shipping: ShippingQuoteResponse | null;
  selectedShipping: ShippingOption | null;
  grandTotalCents: number;
}

const CartEntrySchema = z.array(
  z.object({
    productId: z.string(),
    size: z.string(),
    qty: z.number().int().min(1).max(50),
  })
);

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatCepMask(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

let catalogCategories: CategoryItem[] = [];
const productsById = new Map<string, ProductItem>();
let activeModalProduct: ProductItem | null = null;
let selectedSize: string | null = null;
let modalQty = 1;
let cartCep = '';
let selectedShippingCode: '04510' | '04014' | undefined = undefined;
let lastVerifiedCart: CartQuoteResponse | null = null;

function loadCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = CartEntrySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function saveCart(entries: CartEntry[]): void {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(entries));
  updateCartBadge(entries);
}

function updateCartBadge(entries: CartEntry[]): void {
  const badge = document.getElementById('cart-count');
  if (!badge) return;
  const total = entries.reduce((acc, item) => acc + item.qty, 0);
  badge.textContent = String(total);
}

function renderShippingFallback(container: HTMLElement, message: string, whatsappUrl: string): void {
  container.innerHTML = `
    <div class="shipping-fallback">
      <p style="margin:0;">${escapeHtml(message)}</p>
      <a href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="btn-shiny btn-compact">
        <span>WhatsApp</span>
      </a>
    </div>
  `;
}

function renderCatalog(categories: CategoryItem[], reducedMotion: boolean): void {
  const root = document.getElementById('catalog-categories');
  if (!root) return;

  productsById.clear();
  const activeCategories = categories.filter((c) => c.products.length > 0);
  for (const cat of activeCategories) {
    for (const p of cat.products) {
      productsById.set(p.id, p);
    }
  }

  if (activeCategories.length === 0) {
    root.innerHTML = '';
    ScrollTrigger.refresh();
    return;
  }

  root.innerHTML = activeCategories
    .map(
      (cat) => `
      <section class="category-section reveal-block" id="categoria-${escapeHtml(cat.slug)}">
        <div class="category-header">
          <h3 class="category-title">${escapeHtml(cat.name)}</h3>
        </div>
        <div class="product-strip" role="list" aria-label="${escapeHtml(cat.name)}">
          ${cat.products
            .map((p) => {
              const thumbUrl = p.images[0]?.url || '/assets/logo-kissia.webp';
              return `
                <button
                  type="button"
                  class="product-card"
                  role="listitem"
                  data-product-id="${escapeHtml(p.id)}"
                  aria-label="${escapeHtml(p.brand)} ${escapeHtml(p.name)} — ${escapeHtml(formatBRL(p.priceCents))}"
                >
                  <div class="product-thumb-wrap">
                    <img
                      src="${escapeHtml(thumbUrl)}"
                      alt="${escapeHtml(p.brand)} ${escapeHtml(p.name)}"
                      width="300"
                      height="400"
                      loading="lazy"
                      decoding="async"
                      class="product-thumb"
                    />
                  </div>
                  <p class="product-brand">${escapeHtml(p.brand)}</p>
                  <h4 class="product-name">${escapeHtml(p.name)}</h4>
                  <p class="product-price">${escapeHtml(formatBRL(p.priceCents))}</p>
                  ${
                    p.sizeType !== 'none' && p.sizes.length > 0
                      ? `<div class="product-sizes">
                           ${p.sizes.map((s) => `<span class="size-chip">${escapeHtml(s)}</span>`).join('')}
                         </div>`
                      : ''
                  }
                </button>
              `;
            })
            .join('')}
        </div>
      </section>
    `
    )
    .join('');

  root.querySelectorAll<HTMLButtonElement>('.product-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.productId;
      if (id) {
        const product = productsById.get(id);
        if (product) openProductModal(product);
      }
    });
  });

  bindRevealBlocks(root, reducedMotion);
  refreshTriggersAfterImages(root);
  ScrollTrigger.refresh();
}

function openProductModal(product: ProductItem): void {
  activeModalProduct = product;
  selectedSize = null;
  modalQty = 1;

  const modal = document.getElementById('product-modal');
  const topBrand = document.getElementById('modal-topbar-brand');
  const img = document.getElementById('modal-image') as HTMLImageElement | null;
  const brand = document.getElementById('modal-brand');
  const title = document.getElementById('modal-product-title');
  const price = document.getElementById('modal-price');
  const desc = document.getElementById('modal-description');
  const sizesWrapSection = document.getElementById('modal-sizes-wrap');
  const sizesWrap = document.getElementById('modal-sizes');
  const sizeErr = document.getElementById('modal-size-error');
  const qtyWrap = document.getElementById('modal-qty-wrap');
  const qtyVal = document.getElementById('modal-qty-val');
  const uniqueBadge = document.getElementById('modal-unique-badge');
  const shipResult = document.getElementById('modal-shipping-result');

  if (!modal || !img || !brand || !title || !price || !desc || !sizesWrap || !sizeErr || !shipResult) {
    return;
  }

  if (topBrand) topBrand.textContent = product.brand;
  img.src = product.images[0]?.url || '/assets/logo-kissia.webp';
  img.alt = `${product.brand} ${product.name}`;
  brand.textContent = product.brand;
  title.textContent = product.name;
  price.textContent = formatBRL(product.priceCents);
  desc.textContent = product.description || '';
  desc.hidden = !product.description;
  sizeErr.hidden = true;
  shipResult.innerHTML = '';

  const hasMlSizes = product.sizeType !== 'none' && product.sizes.length > 0;
  if (sizesWrapSection) sizesWrapSection.hidden = !hasMlSizes;

  if (hasMlSizes) {
    sizesWrap.innerHTML = product.sizes
      .map(
        (s) =>
          `<button type="button" class="size-pill" data-size="${escapeHtml(s)}">${escapeHtml(s)}</button>`
      )
      .join('');

    sizesWrap.querySelectorAll<HTMLButtonElement>('.size-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        sizesWrap.querySelectorAll('.size-pill').forEach((p) => p.classList.remove('is-selected'));
        pill.classList.add('is-selected');
        selectedSize = pill.dataset.size || null;
        sizeErr.hidden = true;
      });
    });
  } else {
    sizesWrap.innerHTML = '';
  }

  const isUnique = product.isUnique === true;
  if (qtyWrap) qtyWrap.hidden = isUnique;
  if (uniqueBadge) {
    uniqueBadge.hidden = !isUnique;
    uniqueBadge.textContent = isUnique ? 'Peça única · Quantidade: 1' : '';
  }
  if (qtyVal) qtyVal.textContent = '1';

  const scrollBody = modal.querySelector<HTMLElement>('.modal-scroll-body');
  if (scrollBody) scrollBody.scrollTop = 0;

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeProductModal(): void {
  const modal = document.getElementById('product-modal');
  if (modal) modal.hidden = true;
  activeModalProduct = null;
  selectedSize = null;
  document.body.style.overflow = '';
}

async function refreshCartServerQuote(): Promise<void> {
  const entries = loadCart();
  const itemsWrap = document.getElementById('cart-items-container');
  const totalsWrap = document.getElementById('cart-totals');
  const shipWrap = document.getElementById('cart-shipping-result');
  const sendBtn = document.getElementById('cart-whatsapp-btn') as HTMLButtonElement | null;

  if (!itemsWrap || !totalsWrap || !shipWrap || !sendBtn) return;

  if (entries.length === 0) {
    lastVerifiedCart = null;
    itemsWrap.innerHTML = '<p style="color:var(--white-soft);">Pedido vazio.</p>';
    totalsWrap.innerHTML = '';
    shipWrap.innerHTML = '';
    sendBtn.disabled = true;
    return;
  }

  sendBtn.disabled = false;
  itemsWrap.innerHTML = '<p style="color:var(--white-soft);">Conferindo...</p>';

  const payload: {
    items: CartEntry[];
    cepDestino?: string;
    shippingCode?: '04510' | '04014';
  } = { items: entries };

  const cleanCep = cartCep.replace(/\D/g, '');
  if (cleanCep.length === 8) {
    payload.cepDestino = cleanCep;
    if (selectedShippingCode) payload.shippingCode = selectedShippingCode;
  }

  const res = await fetch('/api/cart/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    itemsWrap.innerHTML = '<p class="field-error">Não foi possível conferir os itens no momento.</p>';
    return;
  }

  const data = (await res.json()) as CartQuoteResponse;
  lastVerifiedCart = data;

  itemsWrap.innerHTML = data.items
    .map((item, idx) => {
      const prodMeta = productsById.get(item.productId);
      const isUnique = prodMeta?.isUnique === true;
      const sizeText = item.size ? `Tamanho: ${escapeHtml(item.size)} · ` : '';
      return `
      <div class="cart-item-row">
        <div class="cart-item-meta">
          <h4>${escapeHtml(item.brand)} — ${escapeHtml(item.name)}</h4>
          <p>${sizeText}Unitário: ${escapeHtml(formatBRL(item.unitPriceCents))} · Qtd: ${item.qty}</p>
          <p><strong>Subtotal: ${escapeHtml(formatBRL(item.subtotalCents))}</strong></p>
        </div>
        <div class="cart-qty-controls">
          ${
            isUnique
              ? ''
              : `<button type="button" class="qty-btn" data-cart-act="dec" data-idx="${idx}" aria-label="Diminuir quantidade">−</button>
                 <span>${item.qty}</span>
                 <button type="button" class="qty-btn" data-cart-act="inc" data-idx="${idx}" aria-label="Aumentar quantidade">+</button>`
          }
          <button type="button" class="qty-btn" data-cart-act="del" data-idx="${idx}" aria-label="Remover item">×</button>
        </div>
      </div>
    `;
    })
    .join('');

  itemsWrap.querySelectorAll<HTMLButtonElement>('.qty-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const act = btn.dataset.cartAct;
      const list = loadCart();
      if (!list[idx]) return;
      if (act === 'inc') list[idx].qty = Math.min(50, list[idx].qty + 1);
      if (act === 'dec') list[idx].qty -= 1;
      if (act === 'del' || list[idx].qty <= 0) list.splice(idx, 1);
      saveCart(list);
      void refreshCartServerQuote();
    });
  });

  if (data.shipping) {
    if (data.shipping.available && data.shipping.options.length > 0) {
      shipWrap.innerHTML = data.shipping.options
        .map((opt) => {
          const isSel = selectedShippingCode === opt.code;
          const days = opt.deliveryDays ? ` · até ${opt.deliveryDays} dias úteis` : '';
          return `
            <button type="button" class="shipping-option-card ${isSel ? 'is-selected' : ''}" data-ship-code="${opt.code}">
              <span><strong>${opt.serviceName} (${opt.code})</strong>${days}</span>
              <span><strong>${escapeHtml(formatBRL(opt.priceCents))}</strong></span>
            </button>
          `;
        })
        .join('');
      shipWrap.querySelectorAll<HTMLButtonElement>('[data-ship-code]').forEach((optBtn) => {
        optBtn.addEventListener('click', () => {
          selectedShippingCode = optBtn.dataset.shipCode as '04510' | '04014';
          void refreshCartServerQuote();
        });
      });
    } else {
      renderShippingFallback(shipWrap, data.shipping.message, data.shipping.whatsappUrl);
    }
  } else {
    shipWrap.innerHTML = '';
  }

  totalsWrap.innerHTML = `
    <div class="cart-total-row">
      <span>Subtotal</span>
      <strong>${escapeHtml(formatBRL(data.itemsSubtotalCents))}</strong>
    </div>
    ${
      data.selectedShipping
        ? `<div class="cart-total-row">
             <span>Frete (${escapeHtml(data.selectedShipping.serviceName)})</span>
             <strong>${escapeHtml(formatBRL(data.selectedShipping.priceCents))}</strong>
           </div>`
        : ''
    }
    <div class="cart-total-row cart-total-grand">
      <span>Total</span>
      <strong>${escapeHtml(formatBRL(data.grandTotalCents))}</strong>
    </div>
  `;
}

function openCartDrawer(): void {
  const drawer = document.getElementById('cart-drawer');
  if (!drawer) return;
  drawer.hidden = false;
  document.body.style.overflow = 'hidden';
  void refreshCartServerQuote();
}

function closeCartDrawer(): void {
  const drawer = document.getElementById('cart-drawer');
  if (drawer) drawer.hidden = true;
  document.body.style.overflow = '';
}

function initInteractions(): void {
  const menu = document.getElementById('mobile-menu');
  const menuToggle = document.getElementById('menu-toggle-btn');
  const menuClose = document.getElementById('menu-close-btn');

  const setMenuOpen = (open: boolean) => {
    if (!menu || !menuToggle) return;
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      menu.removeAttribute('inert');
      document.body.style.overflow = 'hidden';
    } else {
      menu.setAttribute('inert', '');
      document.body.style.overflow = '';
    }
  };

  menuToggle?.addEventListener('click', () => setMenuOpen(true));
  menuClose?.addEventListener('click', () => setMenuOpen(false));
  menu?.querySelectorAll('.mobile-nav-link').forEach((link) => {
    link.addEventListener('click', () => setMenuOpen(false));
  });

  document.getElementById('modal-close-btn')?.addEventListener('click', closeProductModal);
  document.getElementById('product-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeProductModal();
  });

  document.getElementById('open-cart-btn')?.addEventListener('click', openCartDrawer);
  document.getElementById('close-cart-btn')?.addEventListener('click', closeCartDrawer);
  document.getElementById('cart-drawer')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCartDrawer();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeProductModal();
      closeCartDrawer();
      setMenuOpen(false);
    }
  });

  document.getElementById('modal-qty-dec')?.addEventListener('click', () => {
    if (!activeModalProduct || activeModalProduct.isUnique) return;
    modalQty = Math.max(1, modalQty - 1);
    const valEl = document.getElementById('modal-qty-val');
    if (valEl) valEl.textContent = String(modalQty);
  });

  document.getElementById('modal-qty-inc')?.addEventListener('click', () => {
    if (!activeModalProduct || activeModalProduct.isUnique) return;
    modalQty = Math.min(50, modalQty + 1);
    const valEl = document.getElementById('modal-qty-val');
    if (valEl) valEl.textContent = String(modalQty);
  });

  document.getElementById('modal-buy-now-btn')?.addEventListener('click', () => {
    if (!activeModalProduct) return;
    const sizeErr = document.getElementById('modal-size-error');
    const requiresSize = activeModalProduct.sizeType !== 'none' && activeModalProduct.sizes.length > 0;
    if (requiresSize && !selectedSize) {
      if (sizeErr) sizeErr.hidden = false;
      return;
    }
    const qty = activeModalProduct.isUnique ? 1 : modalQty;
    const subtotalCents = activeModalProduct.priceCents * qty;
    const lines = [
      'Olá, Kissia Perfumes! Quero comprar agora:',
      `Produto: ${activeModalProduct.brand} — ${activeModalProduct.name}`,
      ...(requiresSize && selectedSize ? [`Tamanho: ${selectedSize}`] : []),
      `Quantidade: ${qty}`,
      `Unitário: ${formatBRL(activeModalProduct.priceCents)}`,
      `Subtotal: ${formatBRL(subtotalCents)}`,
    ];
    window.open(`${WHATSAPP_BASE}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
  });

  document.getElementById('modal-add-cart-btn')?.addEventListener('click', () => {
    if (!activeModalProduct) return;
    const sizeErr = document.getElementById('modal-size-error');
    const requiresSize = activeModalProduct.sizeType !== 'none' && activeModalProduct.sizes.length > 0;
    if (requiresSize && !selectedSize) {
      if (sizeErr) sizeErr.hidden = false;
      return;
    }
    const effectiveSize = requiresSize && selectedSize ? selectedSize : '';
    const qtyToAdd = activeModalProduct.isUnique ? 1 : modalQty;
    const list = loadCart();
    const existing = list.find(
      (i) => i.productId === activeModalProduct!.id && i.size === effectiveSize
    );
    if (existing) {
      existing.qty = activeModalProduct.isUnique ? 1 : Math.min(50, existing.qty + qtyToAdd);
    } else {
      list.push({ productId: activeModalProduct.id, size: effectiveSize, qty: qtyToAdd });
    }
    saveCart(list);
    closeProductModal();
    openCartDrawer();
  });

  const modalCepInput = document.getElementById('modal-cep-input') as HTMLInputElement | null;
  const cartCepInput = document.getElementById('cart-cep-input') as HTMLInputElement | null;
  modalCepInput?.addEventListener('input', () => {
    modalCepInput.value = formatCepMask(modalCepInput.value);
  });
  cartCepInput?.addEventListener('input', () => {
    cartCepInput.value = formatCepMask(cartCepInput.value);
  });

  document.getElementById('modal-shipping-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeModalProduct || !modalCepInput) return;
    const resultEl = document.getElementById('modal-shipping-result');
    if (!resultEl) return;

    const cep = modalCepInput.value.replace(/\D/g, '');
    if (cep.length !== 8) {
      resultEl.innerHTML = '<p class="field-error">Digite um CEP válido com 8 números.</p>';
      return;
    }

    resultEl.innerHTML = '<p>Consultando Correios...</p>';
    const res = await fetch('/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cepDestino: cep,
        items: [
          {
            productId: activeModalProduct.id,
            qty: 1,
            weightGrams: activeModalProduct.weightGrams,
            lengthCm: activeModalProduct.lengthCm,
            widthCm: activeModalProduct.widthCm,
            heightCm: activeModalProduct.heightCm,
          },
        ],
      }),
    });

    if (!res.ok) {
      renderShippingFallback(
        resultEl,
        'Não foi possível consultar o frete agora. Fale pelo WhatsApp.',
        WHATSAPP_BASE
      );
      return;
    }

    const quote = (await res.json()) as ShippingQuoteResponse;
    if (quote.available && quote.options.length > 0) {
      resultEl.innerHTML = quote.options
        .map((opt) => {
          const days = opt.deliveryDays ? ` · até ${opt.deliveryDays} dias úteis` : '';
          return `
            <div class="shipping-option-card">
              <span><strong>${opt.serviceName} (${opt.code})</strong>${days}</span>
              <strong>${escapeHtml(formatBRL(opt.priceCents))}</strong>
            </div>
          `;
        })
        .join('');
    } else {
      renderShippingFallback(resultEl, quote.message, quote.whatsappUrl);
    }
  });

  document.getElementById('cart-shipping-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cartCepInput) return;
    cartCep = cartCepInput.value.replace(/\D/g, '');
    selectedShippingCode = undefined;
    void refreshCartServerQuote();
  });

  document.getElementById('cart-whatsapp-btn')?.addEventListener('click', async () => {
    await refreshCartServerQuote();
    if (!lastVerifiedCart || lastVerifiedCart.items.length === 0) return;

    const lines: string[] = ['Olá, Kissia Perfumes! Segue meu pedido:', ''];
    lastVerifiedCart.items.forEach((item, index) => {
      const sizeLabel = item.size ? ` (${item.size})` : '';
      lines.push(
        `${index + 1}. ${item.brand} — ${item.name}${sizeLabel}`,
        `   Qtd: ${item.qty} | Unitário: ${formatBRL(item.unitPriceCents)} | Subtotal: ${formatBRL(item.subtotalCents)}`
      );
    });
    lines.push('');
    if (lastVerifiedCart.selectedShipping) {
      lines.push(
        `Frete (${lastVerifiedCart.selectedShipping.serviceName} - CEP ${formatCepMask(cartCep)}): ${formatBRL(lastVerifiedCart.selectedShipping.priceCents)}`
      );
    } else if (cartCep.length === 8) {
      lines.push(`Frete para CEP ${formatCepMask(cartCep)}: a confirmar no atendimento`);
    }
    lines.push(`Total geral: ${formatBRL(lastVerifiedCart.grandTotalCents)}`);

    const url = `${WHATSAPP_BASE}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  });
}

function refreshTriggersAfterImages(scope: ParentNode): void {
  const images = Array.from(scope.querySelectorAll<HTMLImageElement>('img'));
  for (const img of images) {
    if (!img.complete) {
      img.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
      img.addEventListener('error', () => ScrollTrigger.refresh(), { once: true });
    }
  }
}

function bindRevealBlocks(scope: ParentNode, reducedMotion: boolean): void {
  scope.querySelectorAll<HTMLElement>('.reveal-block').forEach((block) => {
    if (block.dataset.revealBound === '1') return;
    block.dataset.revealBound = '1';

    if (reducedMotion) {
      block.style.opacity = '1';
      block.style.transform = 'none';
      return;
    }

    ScrollTrigger.create({
      trigger: block,
      start: 'top 85%',
      once: true,
      onEnter: () => {
        gsap.fromTo(
          block,
          { opacity: 0, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.68,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            overwrite: 'auto',
          }
        );
      },
    });
  });
}

function initMotion(reducedMotion: boolean): void {
  gsap.ticker.lagSmoothing(0);

  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;

  if (!reducedMotion && !isTouchDevice) {
    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
      syncTouch: false,
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
  }

  // Hero entrance (<= 1.8s total, content stays visible even if animation fails)
  try {
    const ring = document.getElementById('hero-gold-ring') as SVGCircleElement | null;
    const ringLen = ring ? 2 * Math.PI * 129 : 811;
    if (ring && !reducedMotion) {
      gsap.set(ring, { strokeDasharray: ringLen, strokeDashoffset: ringLen });
    }

    const heroTl = gsap.timeline({
      defaults: { ease: 'power3.out', clearProps: 'transform,opacity' },
    });

    if (reducedMotion) {
      gsap.set('.hero-seq-logo, .hero-seq-line, .hero-seq-sub, .hero-seq-btn-left, .hero-seq-btn-right', {
        opacity: 1,
        clearProps: 'transform',
      });
    } else {
      heroTl
        .from(
          '.hero-seq-logo',
          {
            scale: 0.84,
            rotation: -8,
            opacity: 0,
            duration: 0.55,
          },
          0
        )
        .to(
          ring,
          {
            strokeDashoffset: 0,
            duration: 0.75,
            ease: 'power2.out',
          },
          0.08
        )
        .from(
          '.hero-seq-line',
          {
            yPercent: 105,
            duration: 0.55,
            stagger: 0.1,
          },
          0.28
        )
        .from(
          '.hero-seq-sub',
          {
            x: -16,
            opacity: 0,
            duration: 0.45,
            stagger: 0.08,
          },
          0.55
        )
        .from(
          '.hero-seq-btn-left',
          {
            x: -14,
            opacity: 0,
            duration: 0.42,
          },
          0.8
        )
        .from(
          '.hero-seq-btn-right',
          {
            x: 14,
            opacity: 0,
            duration: 0.42,
          },
          0.86
        );
    }
  } catch {
    // Keep hero visible on any animation fallback
  }

  bindRevealBlocks(document, reducedMotion);
  refreshTriggersAfterImages(document);

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('resize', () => ScrollTrigger.refresh(), { passive: true });
  window.addEventListener('orientationchange', () => ScrollTrigger.refresh(), { passive: true });
}

async function bootstrap(): Promise<void> {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  updateCartBadge(loadCart());
  initInteractions();
  initMotion(reducedMotion);

  try {
    const res = await fetch('/api/catalog');
    if (res.ok) {
      const data = (await res.json()) as { categories: CategoryItem[] };
      catalogCategories = data.categories || [];
      renderCatalog(catalogCategories, reducedMotion);
      return;
    }
  } catch {
    // Graceful fallback
  }
  renderCatalog([], reducedMotion);
}

void bootstrap();
