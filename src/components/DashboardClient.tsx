"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface OverviewMetrics {
  totalProducts: number;
  activeProducts: number;
  totalOrders: number;
  newOrders: number;
  todayOrders: number;
}

interface ProductItem {
  id: number;
  name: string;
  keyword: string;
  price: number;
  estimated_delivery: string;
  how_it_works: string;
  cod_notes: string;
  image_url: string;
  video_url: string;
  is_active: boolean;
}

interface OrderItem {
  id: number;
  order_code: string;
  product_name: string;
  customer_phone: string;
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  quantity: number;
  total_price: number;
  status: string;
  created_at: string;
}

interface BotSettings {
  owner_whatsapp: string;
  store_name: string;
  cs_persona: string;
  gdrive_uploader_url: string;
}

type TabKey = "orders" | "products" | "settings";

function formatRupiah(num: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num || 0);
}

function formatDate(iso: string): string {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "Baru":
      return "badge badge-amber";
    case "Diproses":
      return "badge badge-sky";
    case "Dikirim":
      return "badge badge-slate";
    case "Selesai":
      return "badge badge-emerald";
    case "Batal":
      return "badge badge-red";
    default:
      return "badge badge-slate";
  }
}

export default function DashboardClient() {
  const [activeTab, setActiveTab] = useState<TabKey>("orders");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [metrics, setMetrics] = useState<OverviewMetrics>({
    totalProducts: 0,
    activeProducts: 0,
    totalOrders: 0,
    newOrders: 0,
    todayOrders: 0,
  });

  // Orders state
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("Semua");
  const [orderPage, setOrderPage] = useState(0);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [detailOrder, setDetailOrder] = useState<OrderItem | null>(null);

  // Products state
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productsTotal, setProductsTotal] = useState(0);
  const [productSearch, setProductSearch] = useState("");
  const [productPage, setProductPage] = useState(0);
  const [productsLoading, setProductsLoading] = useState(false);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [pName, setPName] = useState("");
  const [pKeyword, setPKeyword] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pDelivery, setPDelivery] = useState("");
  const [pHowItWorks, setPHowItWorks] = useState("");
  const [pCodNotes, setPCodNotes] = useState("");
  const [pImageUrl, setPImageUrl] = useState("");
  const [pVideoUrl, setPVideoUrl] = useState("");
  const [pActive, setPActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<"photo" | "video" | null>(null);

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<{
    type: "product" | "order";
    id: number;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Settings state
  const [settings, setSettings] = useState<BotSettings>({
    owner_whatsapp: "",
    store_name: "Toko Online",
    cs_persona: "",
    gdrive_uploader_url: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");

  // Toast state
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Client-side in-memory cache
  const cacheRef = useRef<{
    overview?: OverviewMetrics;
    orders?: { key: string; items: OrderItem[]; total: number };
    products?: { key: string; items: ProductItem[]; total: number };
    settings?: BotSettings;
  }>({});

  const showToast = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setWebhookUrl(`${window.location.origin}/api/webhook/fonnte`);
    }
  }, []);

  const fetchOverview = useCallback(async (force = false) => {
    if (!force && cacheRef.current.overview) {
      setMetrics(cacheRef.current.overview);
      return;
    }
    try {
      const res = await fetch("/api/admin/overview");
      if (!res.ok) return;
      const data = (await res.json()) as OverviewMetrics;
      cacheRef.current.overview = data;
      setMetrics(data);
    } catch {
      // silent
    }
  }, []);

  const fetchOrders = useCallback(
    async (force = false) => {
      const key = `${orderSearch}|${orderStatusFilter}|${orderPage}`;
      if (!force && cacheRef.current.orders?.key === key) {
        setOrders(cacheRef.current.orders.items);
        setOrdersTotal(cacheRef.current.orders.total);
        return;
      }
      setOrdersLoading(true);
      try {
        const params = new URLSearchParams({
          search: orderSearch,
          status: orderStatusFilter,
          limit: "15",
          offset: String(orderPage * 15),
        });
        const res = await fetch(`/api/admin/orders?${params.toString()}`);
        if (!res.ok) throw new Error("Gagal memuat order");
        const data = (await res.json()) as { items: OrderItem[]; total: number };
        cacheRef.current.orders = { key, items: data.items, total: data.total };
        setOrders(data.items);
        setOrdersTotal(data.total);
      } catch {
        showToast("Gagal memuat daftar order COD.", "error");
      } finally {
        setOrdersLoading(false);
      }
    },
    [orderSearch, orderStatusFilter, orderPage, showToast]
  );

  const fetchProducts = useCallback(
    async (force = false) => {
      const key = `${productSearch}|${productPage}`;
      if (!force && cacheRef.current.products?.key === key) {
        setProducts(cacheRef.current.products.items);
        setProductsTotal(cacheRef.current.products.total);
        return;
      }
      setProductsLoading(true);
      try {
        const params = new URLSearchParams({
          search: productSearch,
          limit: "12",
          offset: String(productPage * 12),
        });
        const res = await fetch(`/api/admin/products?${params.toString()}`);
        if (!res.ok) throw new Error("Gagal memuat produk");
        const data = (await res.json()) as { items: ProductItem[]; total: number };
        cacheRef.current.products = { key, items: data.items, total: data.total };
        setProducts(data.items);
        setProductsTotal(data.total);
      } catch {
        showToast("Gagal memuat daftar produk.", "error");
      } finally {
        setProductsLoading(false);
      }
    },
    [productSearch, productPage, showToast]
  );

  const fetchSettings = useCallback(
    async (force = false) => {
      if (!force && cacheRef.current.settings) {
        setSettings(cacheRef.current.settings);
        return;
      }
      try {
        const res = await fetch("/api/admin/settings");
        if (!res.ok) throw new Error("Gagal memuat pengaturan");
        const data = (await res.json()) as { settings: BotSettings };
        cacheRef.current.settings = data.settings;
        setSettings(data.settings);
      } catch {
        showToast("Gagal memuat pengaturan bot.", "error");
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === "orders") fetchOrders();
    if (activeTab === "products") fetchProducts();
    if (activeTab === "settings") fetchSettings();
  }, [activeTab, fetchOrders, fetchProducts, fetchSettings]);

  function openAddProduct() {
    setEditingProduct(null);
    setPName("");
    setPKeyword("");
    setPPrice("");
    setPDelivery("2-4 hari kerja (Jawa), 4-7 hari (Luar Jawa)");
    setPHowItWorks("");
    setPCodNotes("Bisa COD bayar di tempat saat barang sampai.");
    setPImageUrl("");
    setPVideoUrl("");
    setPActive(true);
    setProductModalOpen(true);
  }

  function openEditProduct(p: ProductItem) {
    setEditingProduct(p);
    setPName(p.name);
    setPKeyword(p.keyword);
    setPPrice(String(p.price));
    setPDelivery(p.estimated_delivery);
    setPHowItWorks(p.how_it_works);
    setPCodNotes(p.cod_notes);
    setPImageUrl(p.image_url || "");
    setPVideoUrl(p.video_url || "");
    setPActive(p.is_active);
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const payload = {
        name: pName.trim(),
        keyword: pKeyword.trim(),
        price: Number(pPrice) || 0,
        estimated_delivery: pDelivery.trim(),
        how_it_works: pHowItWorks.trim(),
        cod_notes: pCodNotes.trim(),
        image_url: pImageUrl.trim(),
        video_url: pVideoUrl.trim(),
        is_active: pActive,
      };

      const url = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : "/api/admin/products";
      const method = editingProduct ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { item?: ProductItem; error?: string };
      if (!res.ok || !data.item) {
        showToast(data.error || "Gagal menyimpan produk.", "error");
        return;
      }

      cacheRef.current.products = undefined;
      cacheRef.current.overview = undefined;
      setProductModalOpen(false);
      showToast(editingProduct ? "Produk berhasil diperbarui." : "Produk baru ditambahkan.");
      await Promise.all([fetchProducts(true), fetchOverview(true)]);
    } catch {
      showToast("Terjadi kesalahan saat menyimpan produk.", "error");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleStatusChange(orderId: number, newStatus: string) {
    // Optimistic UI update
    const prevOrders = [...orders];
    setOrders((curr) =>
      curr.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );

    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Gagal update status");
      cacheRef.current.orders = undefined;
      cacheRef.current.overview = undefined;
      fetchOverview(true);
      showToast(`Status order diubah ke ${newStatus}.`);
    } catch {
      setOrders(prevOrders);
      showToast("Gagal mengubah status order.", "error");
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const endpoint =
        confirmDelete.type === "product"
          ? `/api/admin/products/${confirmDelete.id}`
          : `/api/admin/orders/${confirmDelete.id}`;

      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus");

      if (confirmDelete.type === "product") {
        cacheRef.current.products = undefined;
        await fetchProducts(true);
      } else {
        cacheRef.current.orders = undefined;
        await fetchOrders(true);
      }
      cacheRef.current.overview = undefined;
      await fetchOverview(true);
      setConfirmDelete(null);
      showToast("Data berhasil dihapus.");
    } catch {
      showToast("Gagal menghapus data.", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function handleUploadToDrive(file: File, kind: "photo" | "video") {
    if (file.size > 15 * 1024 * 1024) {
      showToast("Ukuran file maksimal 15 MB agar lancar dikirim ke WhatsApp.", "error");
      return;
    }

    let uploaderUrl = settings.gdrive_uploader_url.trim();
    if (!uploaderUrl) {
      try {
        const res = await fetch("/api/admin/settings");
        if (res.ok) {
          const data = (await res.json()) as { settings: BotSettings };
          cacheRef.current.settings = data.settings;
          setSettings(data.settings);
          uploaderUrl = (data.settings.gdrive_uploader_url || "").trim();
        }
      } catch {
        // ignore
      }
    }

    if (!uploaderUrl) {
      showToast("Isi dulu URL Uploader Google Drive di tab Pengaturan.", "error");
      return;
    }

    setUploadingMedia(kind);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          const commaIdx = result.indexOf(",");
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error("Gagal membaca file"));
        reader.readAsDataURL(file);
      });

      const res = await fetch(uploaderUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || (kind === "video" ? "video/mp4" : "image/jpeg"),
          base64Data,
        }),
      });

      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!data.ok || !data.url) {
        showToast(data.error || "Gagal upload ke Google Drive.", "error");
        return;
      }

      if (kind === "photo") {
        setPImageUrl(data.url);
      } else {
        setPVideoUrl(data.url);
      }
      showToast(`${kind === "photo" ? "Foto" : "Video"} berhasil disimpan ke Google Drive.`);
    } catch {
      showToast("Upload ke Google Drive gagal. Pastikan URL Apps Script benar.", "error");
    } finally {
      setUploadingMedia(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner_whatsapp: settings.owner_whatsapp.trim(),
          store_name: settings.store_name.trim(),
          cs_persona: settings.cs_persona.trim(),
          gdrive_uploader_url: settings.gdrive_uploader_url.trim(),
        }),
      });
      const data = (await res.json()) as { settings?: BotSettings; error?: string };
      if (!res.ok || !data.settings) {
        showToast(data.error || "Gagal menyimpan pengaturan.", "error");
        return;
      }
      cacheRef.current.settings = data.settings;
      setSettings(data.settings);
      showToast("Pengaturan bot berhasil disimpan.");
    } catch {
      showToast("Gagal menyimpan pengaturan.", "error");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.reload();
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} berhasil disalin.`);
    } catch {
      showToast("Gagal menyalin teks.", "error");
    }
  }

  return (
    <div>
      {/* Navbar */}
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
            </div>
            <span>WA CS Dropship</span>
          </div>

          <nav className="nav-links" aria-label="Menu utama">
            <button
              type="button"
              className={`nav-btn ${activeTab === "orders" ? "active" : ""}`}
              onClick={() => setActiveTab("orders")}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
              </svg>
              Order COD
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "products" ? "active" : ""}`}
              onClick={() => setActiveTab("products")}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              </svg>
              Produk
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "settings" ? "active" : ""}`}
              onClick={() => setActiveTab("settings")}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              Pengaturan
            </button>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                fetchOverview(true);
                if (activeTab === "orders") fetchOrders(true);
                if (activeTab === "products") fetchProducts(true);
                if (activeTab === "settings") fetchSettings(true);
                showToast("Data disinkronkan.");
              }}
              title="Refresh Data"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              <span style={{ display: "inline" }}>Refresh</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={handleLogout}>
              Keluar
            </button>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Buka menu"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className={`mobile-drawer ${mobileMenuOpen ? "open" : ""}`}>
          <button
            type="button"
            className={`nav-btn ${activeTab === "orders" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("orders");
              setMobileMenuOpen(false);
            }}
          >
            Order COD
          </button>
          <button
            type="button"
            className={`nav-btn ${activeTab === "products" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("products");
              setMobileMenuOpen(false);
            }}
          >
            Kelola Produk
          </button>
          <button
            type="button"
            className={`nav-btn ${activeTab === "settings" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("settings");
              setMobileMenuOpen(false);
            }}
          >
            Pengaturan Bot & Webhook
          </button>
        </div>
      </header>

      <main className="container">
        {/* Metrics Grid */}
        <section className="metrics-grid">
          <div className="metric-card">
            <div className="metric-label">
              <span>Order Baru</span>
              <span className="badge badge-amber">COD</span>
            </div>
            <div className="metric-value">{metrics.newOrders}</div>
            <div className="metric-sub">Hari ini: {metrics.todayOrders} order</div>
          </div>

          <div className="metric-card">
            <div className="metric-label">
              <span>Total Order Masuk</span>
            </div>
            <div className="metric-value">{metrics.totalOrders}</div>
            <div className="metric-sub">Semua status pesanan</div>
          </div>

          <div className="metric-card">
            <div className="metric-label">
              <span>Produk Aktif</span>
              <span className="badge badge-emerald">AI Ready</span>
            </div>
            <div className="metric-value">{metrics.activeProducts}</div>
            <div className="metric-sub">Dari {metrics.totalProducts} total produk</div>
          </div>
        </section>

        {/* Tab Orders */}
        {activeTab === "orders" && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Daftar Order COD Masuk</h2>
              <div className="toolbar">
                <input
                  type="text"
                  className="input"
                  placeholder="Cari kode, nama, no HP, produk..."
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(0);
                  }}
                />
                <select
                  className="select"
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value);
                    setOrderPage(0);
                  }}
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Baru">Baru</option>
                  <option value="Diproses">Diproses</option>
                  <option value="Dikirim">Dikirim</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Batal">Batal</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kode & Waktu</th>
                    <th>Pelanggan</th>
                    <th>Produk & Total</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {ordersLoading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "2rem" }}>
                        Memuat order COD...
                      </td>
                    </tr>
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "2rem" }}>
                        Belum ada order COD yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{o.order_code}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                            {formatDate(o.created_at)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{o.recipient_name}</div>
                          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                            {o.recipient_phone}
                          </div>
                        </td>
                        <td>
                          <div>
                            {o.product_name} ({o.quantity}x)
                          </div>
                          <div style={{ fontWeight: 600, color: "var(--accent)" }}>
                            {formatRupiah(o.total_price)}
                          </div>
                        </td>
                        <td>
                          <select
                            className="select"
                            value={o.status}
                            onChange={(e) => handleStatusChange(o.id, e.target.value)}
                            style={{ padding: "0.3rem 0.5rem", fontSize: "0.78rem" }}
                          >
                            <option value="Baru">Baru</option>
                            <option value="Diproses">Diproses</option>
                            <option value="Dikirim">Dikirim</option>
                            <option value="Selesai">Selesai</option>
                            <option value="Batal">Batal</option>
                          </select>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setDetailOrder(o)}
                            >
                              Alamat
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() =>
                                setConfirmDelete({
                                  type: "order",
                                  id: o.id,
                                  label: o.order_code,
                                })
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>Total: {ordersTotal} order</span>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={orderPage === 0}
                  onClick={() => setOrderPage((p) => Math.max(0, p - 1))}
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={(orderPage + 1) * 15 >= ordersTotal}
                  onClick={() => setOrderPage((p) => p + 1)}
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Tab Products */}
        {activeTab === "products" && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Katalog Produk Dropship</h2>
              <div className="toolbar">
                <input
                  type="text"
                  className="input"
                  placeholder="Cari nama atau kata kunci..."
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setProductPage(0);
                  }}
                />
                <button type="button" className="btn btn-primary" onClick={openAddProduct}>
                  + Tambah Produk
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Produk & Harga</th>
                    <th>Kata Kunci Template FB</th>
                    <th>Estimasi Kirim</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {productsLoading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "2rem" }}>
                        Memuat produk...
                      </td>
                    </tr>
                  ) : products.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "2rem" }}>
                        Belum ada produk. Klik &quot;+ Tambah Produk&quot; untuk mulai.
                      </td>
                    </tr>
                  ) : (
                    products.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div style={{ color: "var(--accent)", fontWeight: 600 }}>
                            {formatRupiah(p.price)}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-slate">{p.keyword}</span>
                        </td>
                        <td>{p.estimated_delivery || "-"}</td>
                        <td>
                          <span className={p.is_active ? "badge badge-emerald" : "badge badge-red"}>
                            {p.is_active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openEditProduct(p)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() =>
                                setConfirmDelete({
                                  type: "product",
                                  id: p.id,
                                  label: p.name,
                                })
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>Total: {productsTotal} produk</span>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={productPage === 0}
                  onClick={() => setProductPage((p) => Math.max(0, p - 1))}
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={(productPage + 1) * 12 >= productsTotal}
                  onClick={() => setProductPage((p) => p + 1)}
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Tab Settings */}
        {activeTab === "settings" && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Pengaturan Bot AI & Webhook Fonnte</h2>
            </div>

            <div style={{ padding: "1.25rem" }}>
              <div
                style={{
                  background: "var(--bg-base)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  padding: "0.9rem 1rem",
                  marginBottom: "1.25rem",
                }}
              >
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
                  URL Webhook untuk ditempel di Dashboard Fonnte (Menu Device -&gt; Edit -&gt; Webhook URL):
                </div>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <code
                    style={{
                      flex: 1,
                      minWidth: "220px",
                      fontSize: "0.82rem",
                      color: "var(--accent)",
                      wordBreak: "break-all",
                    }}
                  >
                    {webhookUrl}
                  </code>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleCopy(webhookUrl, "URL Webhook")}
                  >
                    Salin URL
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveSettings} className="form-grid" style={{ maxWidth: "640px" }}>
                <div className="field">
                  <label className="field-label" htmlFor="store-name">Nama Toko / Olshop Anda</label>
                  <input
                    id="store-name"
                    type="text"
                    className="input"
                    value={settings.store_name}
                    onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                    placeholder="Contoh: Toko Sehat Nusantara"
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="owner-wa">Nomor WA Owner (Notifikasi Order COD)</label>
                  <input
                    id="owner-wa"
                    type="text"
                    className="input"
                    value={settings.owner_whatsapp}
                    onChange={(e) => setSettings({ ...settings, owner_whatsapp: e.target.value })}
                    placeholder="Contoh: 081234567890"
                  />
                  <span className="field-hint">
                    Setiap ada pelanggan yang selesai memberikan Nama, No HP, dan Alamat COD, laporan otomatis dikirim ke nomor ini.
                  </span>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="cs-persona">Gaya Bahasa & Instruksi Tambahan CS AI</label>
                  <textarea
                    id="cs-persona"
                    className="textarea"
                    value={settings.cs_persona}
                    onChange={(e) => setSettings({ ...settings, cs_persona: e.target.value })}
                    placeholder="Contoh: Ramah, akrab, panggil Kak, jelaskan keunggulan produk dan arahkan ke COD..."
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="gdrive-uploader">URL Uploader Google Drive (Google Apps Script)</label>
                  <input
                    id="gdrive-uploader"
                    type="url"
                    className="input"
                    value={settings.gdrive_uploader_url || ""}
                    onChange={(e) => setSettings({ ...settings, gdrive_uploader_url: e.target.value })}
                    placeholder="https://script.google.com/macros/s/.../exec"
                  />
                  <span className="field-hint">
                    Pasang file gdrive-uploader.gs di script.google.com lalu tempel URL Web App-nya ke sini agar bisa upload foto/video langsung dari aplikasi ke Google Drive Anda.
                  </span>
                </div>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                    {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}
      </main>

      {/* Modal Tambah / Edit Produk */}
      {productModalOpen && (
        <div className="modal-backdrop" onClick={() => !savingProduct && setProductModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>
                {editingProduct ? "Edit Produk" : "Tambah Produk Baru"}
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => !savingProduct && setProductModalOpen(false)}
              >
                Tutup
              </button>
            </div>
            <form onSubmit={handleSaveProduct}>
              <div className="modal-body form-grid">
                <div className="field">
                  <label className="field-label">Nama Produk</label>
                  <input
                    type="text"
                    className="input"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Contoh: Sabuk Terapi Pinggang HNP"
                  />
                </div>

                <div className="field">
                  <label className="field-label">Kata Kunci Template Chat FB (pisahkan dengan koma)</label>
                  <input
                    type="text"
                    className="input"
                    required
                    value={pKeyword}
                    onChange={(e) => setPKeyword(e.target.value)}
                    placeholder="Contoh: hnp, sabuk terapi, terapi pinggang"
                  />
                  <span className="field-hint">
                    Jika template chat dari iklan FB mengandung salah satu kata di atas, AI langsung tahu produk ini yang dimaksud.
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  <div className="field">
                    <label className="field-label">Harga (Rp)</label>
                    <input
                      type="number"
                      className="input"
                      required
                      min={0}
                      value={pPrice}
                      onChange={(e) => setPPrice(e.target.value)}
                      placeholder="149000"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Estimasi Waktu Sampai</label>
                    <input
                      type="text"
                      className="input"
                      value={pDelivery}
                      onChange={(e) => setPDelivery(e.target.value)}
                      placeholder="2-4 hari kerja"
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label">Detail Cara Kerja, Manfaat & Isi Paket</label>
                  <textarea
                    className="textarea"
                    required
                    rows={4}
                    value={pHowItWorks}
                    onChange={(e) => setPHowItWorks(e.target.value)}
                    placeholder="Jelaskan selengkap mungkin cara kerja produk, manfaat, bahan, ukuran, cara pakai, garansi, dll. AI akan menjawab pelanggan berdasarkan teks ini."
                  />
                </div>

                <div className="field">
                  <label className="field-label">Info COD & Ongkir</label>
                  <input
                    type="text"
                    className="input"
                    value={pCodNotes}
                    onChange={(e) => setPCodNotes(e.target.value)}
                    placeholder="Contoh: Bisa COD bayar di tempat, gratis ongkir pulau Jawa"
                  />
                </div>

                <div className="field">
                  <label className="field-label">Foto Produk (Upload ke Google Drive atau Tempel Link)</label>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="url"
                      className="input"
                      style={{ flex: 1, minWidth: "200px" }}
                      value={pImageUrl}
                      onChange={(e) => setPImageUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                    <label className="btn btn-sm" style={{ cursor: uploadingMedia ? "not-allowed" : "pointer" }}>
                      {uploadingMedia === "photo" ? "Mengupload..." : "Upload Foto"}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        disabled={uploadingMedia !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadToDrive(file, "photo");
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label">Video Produk (Upload ke Google Drive atau Tempel Link)</label>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="url"
                      className="input"
                      style={{ flex: 1, minWidth: "200px" }}
                      value={pVideoUrl}
                      onChange={(e) => setPVideoUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                    <label className="btn btn-sm" style={{ cursor: uploadingMedia ? "not-allowed" : "pointer" }}>
                      {uploadingMedia === "video" ? "Mengupload..." : "Upload Video"}
                      <input
                        type="file"
                        accept="video/*"
                        style={{ display: "none" }}
                        disabled={uploadingMedia !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadToDrive(file, "video");
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  <span className="field-hint">
                    Maksimal 15 MB agar cepat terkirim di WhatsApp. File otomatis tersimpan ke Google Drive Anda.
                  </span>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={pActive}
                    onChange={(e) => setPActive(e.target.checked)}
                  />
                  Produk Aktif (ditampilkan & dibalas oleh AI)
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn"
                  disabled={savingProduct}
                  onClick={() => setProductModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingProduct}>
                  {savingProduct ? "Menyimpan..." : "Simpan Produk"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Order COD */}
      {detailOrder && (
        <div className="modal-backdrop" onClick={() => setDetailOrder(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>
                Detail Order {detailOrder.order_code}
              </h3>
              <span className={statusBadgeClass(detailOrder.status)}>{detailOrder.status}</span>
            </div>
            <div className="modal-body form-grid" style={{ fontSize: "0.88rem" }}>
              <div>
                <div className="field-label">Produk</div>
                <div>
                  {detailOrder.product_name} ({detailOrder.quantity} pcs) —{" "}
                  <strong>{formatRupiah(detailOrder.total_price)}</strong>
                </div>
              </div>
              <div>
                <div className="field-label">Nama Penerima</div>
                <div>{detailOrder.recipient_name}</div>
              </div>
              <div>
                <div className="field-label">Nomor HP Penerima</div>
                <div>{detailOrder.recipient_phone}</div>
              </div>
              <div>
                <div className="field-label">Alamat Pengiriman Lengkap</div>
                <div
                  style={{
                    background: "var(--bg-base)",
                    padding: "0.75rem",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border-subtle)",
                    marginTop: "0.25rem",
                  }}
                >
                  {detailOrder.shipping_address}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  handleCopy(
                    `${detailOrder.recipient_name}\n${detailOrder.recipient_phone}\n${detailOrder.shipping_address}\nProduk: ${detailOrder.product_name} (${detailOrder.quantity}x) - ${formatRupiah(detailOrder.total_price)}`,
                    "Data pengiriman"
                  )
                }
              >
                Salin untuk Supplier
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setDetailOrder(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => !deleting && setConfirmDelete(null)}>
          <div className="modal-panel" style={{ maxWidth: "420px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>Konfirmasi Hapus</h3>
            </div>
            <div className="modal-body" style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              Yakin ingin menghapus <strong>{confirmDelete.label}</strong>? Tindakan ini tidak dapat dibatalkan.
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" disabled={deleting} onClick={() => setConfirmDelete(null)}>
                Batal
              </button>
              <button type="button" className="btn btn-danger" disabled={deleting} onClick={handleConfirmDelete}>
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.type}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
