import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, getToken, setToken } from './api';

type Tab = 'analytics' | 'orders' | 'catalog' | 'options';

interface Analytics {
  totalOrders: number;
  paidOrders: number;
  unpaidOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  popularProducts: Array<{ name: string; count: number }>;
  popularColors: Array<{ name: string; count: number }>;
  popularScents: Array<{ name: string; count: number }>;
}

interface Order {
  _id: string;
  orderNumber: number;
  productSnapshot: { name: string; basePrice: number };
  selectionsSnapshot: Array<{
    stepKey: string;
    stepTitle: string;
    optionNames: string[];
    customText?: string;
    skipped?: boolean;
    priceDelta: number;
  }>;
  totalPrice: number;
  paymentStatus: string;
  orderStatus: string;
  customerInfo: { firstName: string; lastName: string; phone: string };
  deliveryInfo: { method: string; city: string; addressOrLocker: string; notes?: string };
  createdAt: string;
}

interface Budget {
  _id: string;
  label: string;
  maxPrice: number;
  sortOrder: number;
  isActive: boolean;
}

interface Product {
  _id: string;
  slug: string;
  name: string;
  description: string;
  safetyWarning: string;
  imageUrl?: string;
  basePrice: number;
  isActive: boolean;
  sortOrder: number;
}

interface Step {
  _id: string;
  key: string;
  title: string;
  promptText: string;
  stepType: 'single_choice' | 'multi_choice' | 'text_input';
  isRequired: boolean;
  isSkippable: boolean;
  isActive: boolean;
  sortOrder: number;
  maxLength?: number;
  additionalPriceForText?: number;
}

interface Option {
  _id: string;
  stepKey: string;
  name: string;
  description?: string;
  colorHex?: string;
  colorEmoji?: string;
  additionalPrice: number;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

const ORDER_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'awaiting_payment', label: 'Очікує оплати' },
  { value: 'awaiting_production', label: 'Очікує виготовлення' },
  { value: 'in_production', label: 'У виробництві' },
  { value: 'ready_for_shipping', label: 'Готовий до відправки' },
  { value: 'shipped', label: 'Відправлено' },
  { value: 'completed', label: 'Виконано' },
  { value: 'cancelled', label: 'Скасовано' },
];

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Очікує',
  paid: 'Сплачено',
  failed: 'Помилка',
  cancelled: 'Скасовано',
  refunded: 'Повернено',
};

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('orders');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [selectedStepKey, setSelectedStepKey] = useState('texture');
  const [toast, setToast] = useState('');

  // Quick create forms
  const [newBudget, setNewBudget] = useState({ label: '', maxPrice: '' });
  const [newProduct, setNewProduct] = useState({
    slug: '',
    name: '',
    description: '',
    basePrice: '199',
    safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
  });
  const [newOption, setNewOption] = useState({
    name: '',
    additionalPrice: '0',
    colorEmoji: '',
    colorHex: '',
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function loadAll() {
    try {
      const [aRes, oRes, bRes, pRes, sRes, optRes] = await Promise.all([
        apiFetch<Analytics>('/api/admin/analytics'),
        apiFetch<{ orders: Order[] }>(
          `/api/admin/orders?search=${encodeURIComponent(orderSearch)}&orderStatus=${encodeURIComponent(orderStatusFilter)}`
        ),
        apiFetch<{ budgets: Budget[] }>('/api/admin/budgets'),
        apiFetch<{ products: Product[] }>('/api/admin/products'),
        apiFetch<{ steps: Step[] }>('/api/admin/steps'),
        apiFetch<{ options: Option[] }>('/api/admin/options'),
      ]);
      setAnalytics(aRes);
      setOrders(oRes.orders);
      setBudgets(bRes.budgets);
      setProducts(pRes.products);
      setSteps(sRes.steps);
      setOptions(optRes.options);
    } catch (err) {
      if ((err as Error).message === 'UNAUTHORIZED') {
        setAuthed(false);
      }
    }
  }

  useEffect(() => {
    if (authed) void loadAll();
  }, [authed, orderStatusFilter]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(res.token);
      setAuthed(true);
    } catch (err) {
      setLoginError((err as Error).message);
    }
  }

  async function handleOrderStatusChange(orderId: string, newStatus: string) {
    try {
      const res = await apiFetch<{ order: Order }>(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus: newStatus }),
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
      if (selectedOrder?._id === orderId) setSelectedOrder(res.order);
      showToast('Статус замовлення оновлено, клієнт отримав сповіщення в Telegram!');
      void loadAll();
    } catch (err) {
      showToast(`Помилка: ${(err as Error).message}`);
    }
  }

  async function toggleBudget(b: Budget) {
    await apiFetch(`/api/admin/budgets/${b._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    void loadAll();
  }

  async function addBudget(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/budgets', {
      method: 'POST',
      body: JSON.stringify({
        label: newBudget.label,
        maxPrice: Number(newBudget.maxPrice),
        sortOrder: budgets.length + 1,
      }),
    });
    setNewBudget({ label: '', maxPrice: '' });
    showToast('Бюджет додано');
    void loadAll();
  }

  async function updateProductPrice(p: Product, price: number) {
    await apiFetch(`/api/admin/products/${p._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ basePrice: price }),
    });
    showToast(`Ціну "${p.name}" оновлено`);
    void loadAll();
  }

  async function toggleProduct(p: Product) {
    await apiFetch(`/api/admin/products/${p._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    void loadAll();
  }

  async function addProduct(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        ...newProduct,
        basePrice: Number(newProduct.basePrice),
        sortOrder: products.length + 1,
      }),
    });
    setNewProduct({
      slug: '',
      name: '',
      description: '',
      basePrice: '199',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
    });
    showToast('Новий продукт додано!');
    void loadAll();
  }

  async function toggleOption(opt: Option) {
    await apiFetch(`/api/admin/options/${opt._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !opt.isActive }),
    });
    void loadAll();
  }

  async function updateOptionPrice(opt: Option, price: number) {
    await apiFetch(`/api/admin/options/${opt._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ additionalPrice: price }),
    });
    showToast(`Ціну опції "${opt.name}" оновлено`);
    void loadAll();
  }

  async function addOption(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/options', {
      method: 'POST',
      body: JSON.stringify({
        stepKey: selectedStepKey,
        name: newOption.name,
        additionalPrice: Number(newOption.additionalPrice || 0),
        colorEmoji: newOption.colorEmoji || undefined,
        colorHex: newOption.colorHex || undefined,
        sortOrder: options.filter((o) => o.stepKey === selectedStepKey).length + 1,
      }),
    });
    setNewOption({ name: '', additionalPrice: '0', colorEmoji: '', colorHex: '' });
    showToast('Опцію додано');
    void loadAll();
  }

  async function deleteOption(id: string) {
    await apiFetch(`/api/admin/options/${id}`, { method: 'DELETE' });
    showToast('Опцію видалено');
    void loadAll();
  }

  async function toggleStep(step: Step, field: 'isActive' | 'isRequired' | 'isSkippable') {
    await apiFetch(`/api/admin/steps/${step._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !step[field] }),
    });
    void loadAll();
  }

  if (!authed) {
    return (
      <div className="login-wrap card">
        <div className="brand" style={{ marginBottom: 14 }}>
          🧁 SLIME FACTORY Адмін
        </div>
        <form onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
          <input
            placeholder="Логін"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            type="password"
            placeholder="Пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {loginError && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{loginError}</div>}
          <button className="btn" type="submit">
            Увійти
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <div className="topbar">
        <div className="brand">🧁 SLIME FACTORY — Панель адміністратора</div>
        <div className="tabs">
          <button
            className={`tab-btn ${tab === 'orders' ? 'active' : ''}`}
            onClick={() => setTab('orders')}
          >
            📦 Замовлення
          </button>
          <button
            className={`tab-btn ${tab === 'analytics' ? 'active' : ''}`}
            onClick={() => setTab('analytics')}
          >
            📊 Аналітика
          </button>
          <button
            className={`tab-btn ${tab === 'catalog' ? 'active' : ''}`}
            onClick={() => setTab('catalog')}
          >
            🍩 Продукти та бюджети
          </button>
          <button
            className={`tab-btn ${tab === 'options' ? 'active' : ''}`}
            onClick={() => setTab('options')}
          >
            🎨 Конструктор і ціни
          </button>
          <button
            className="tab-btn"
            onClick={() => {
              setToken(null);
              setAuthed(false);
            }}
          >
            Вийти
          </button>
        </div>
      </div>

      {toast && (
        <div className="card" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46' }}>
          {toast}
        </div>
      )}

      {tab === 'analytics' && analytics && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Усього замовлень</div>
              <div className="stat-value">{analytics.totalOrders}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Оплачено</div>
              <div className="stat-value">{analytics.paidOrders}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Неоплачені</div>
              <div className="stat-value">{analytics.unpaidOrders}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Виторг</div>
              <div className="stat-value">{analytics.totalRevenue} ₴</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Середній чек</div>
              <div className="stat-value">{analytics.averageOrderValue} ₴</div>
            </div>
          </div>

          <div className="two-col">
            <div className="card">
              <h3>🏆 Популярні продукти</h3>
              {analytics.popularProducts.map((p) => (
                <div key={p.name} className="row-flex" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
                  <span>{p.name}</span>
                  <strong>{p.count}</strong>
                </div>
              ))}
            </div>
            <div className="card">
              <h3>🎨 Популярні кольори та аромати</h3>
              <strong>Кольори:</strong>
              {analytics.popularColors.map((c) => (
                <div key={c.name} className="row-flex" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
                  <span>{c.name}</span>
                  <span>{c.count}</span>
                </div>
              ))}
              <strong style={{ display: 'block', marginTop: 10 }}>Аромати:</strong>
              {analytics.popularScents.map((s) => (
                <div key={s.name} className="row-flex" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
                  <span>{s.name}</span>
                  <span>{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'orders' && (
        <>
          <div className="card">
            <div className="row-flex">
              <input
                placeholder="Пошук за # номером, імʼям чи телефоном..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                style={{ minWidth: 260 }}
              />
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
              >
                <option value="">Усі статуси</option>
                {ORDER_STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button className="btn" onClick={() => void loadAll()}>
                Оновити
              </button>
            </div>
          </div>

          <div className="two-col">
            <div className="card" style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Продукт</th>
                    <th>Клієнт</th>
                    <th>Сума</th>
                    <th>Оплата</th>
                    <th>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr
                      key={o._id}
                      onClick={() => setSelectedOrder(o)}
                      style={{ cursor: 'pointer', background: selectedOrder?._id === o._id ? '#fdf2f8' : undefined }}
                    >
                      <td>
                        <strong>#{o.orderNumber}</strong>
                      </td>
                      <td>{o.productSnapshot.name}</td>
                      <td>
                        {o.customerInfo.firstName} {o.customerInfo.lastName}
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{o.customerInfo.phone}</div>
                      </td>
                      <td>
                        <strong>{o.totalPrice} ₴</strong>
                      </td>
                      <td>
                        <span className={`badge ${o.paymentStatus}`}>
                          {PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus}
                        </span>
                      </td>
                      <td>
                        <select
                          value={o.orderStatus}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => void handleOrderStatusChange(o._id, e.target.value)}
                        >
                          {ORDER_STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedOrder && (
              <div className="card">
                <h3>🧾 Специфікація замовлення #{selectedOrder.orderNumber}</h3>
                <p>
                  <strong>Продукт:</strong> {selectedOrder.productSnapshot.name} ({selectedOrder.productSnapshot.basePrice} ₴)
                </p>
                {selectedOrder.selectionsSnapshot.map((s) => (
                  <p key={s.stepKey} style={{ margin: '6px 0' }}>
                    <strong>{s.stepTitle}:</strong>{' '}
                    {s.skipped
                      ? 'пропущено'
                      : s.customText
                        ? `«${s.customText}» (+${s.priceDelta} ₴)`
                        : `${s.optionNames.join(', ')} (+${s.priceDelta} ₴)`}
                  </p>
                ))}
                <hr />
                <p>
                  <strong>Разом:</strong> {selectedOrder.totalPrice} ₴ ({PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]})
                </p>
                <p>
                  <strong>Покупець:</strong> {selectedOrder.customerInfo.firstName} {selectedOrder.customerInfo.lastName} — {selectedOrder.customerInfo.phone}
                </p>
                <p>
                  <strong>Доставка:</strong> {selectedOrder.deliveryInfo.method}, {selectedOrder.deliveryInfo.city}, {selectedOrder.deliveryInfo.addressOrLocker}
                </p>
                {selectedOrder.deliveryInfo.notes && (
                  <p>
                    <strong>Коментар:</strong> {selectedOrder.deliveryInfo.notes}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'catalog' && (
        <div className="two-col">
          <div className="card">
            <h3>💰 Бюджети</h3>
            <table>
              <thead>
                <tr>
                  <th>Назва</th>
                  <th>Макс. ціна</th>
                  <th>Активний</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => (
                  <tr key={b._id}>
                    <td>{b.label}</td>
                    <td>{b.maxPrice} ₴</td>
                    <td>
                      <button className="btn-secondary" onClick={() => void toggleBudget(b)}>
                        {b.isActive ? '✅ Так' : '⛔ Ні'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form onSubmit={addBudget} className="row-flex" style={{ marginTop: 12 }}>
              <input
                placeholder="Напр. До 599 ₴"
                value={newBudget.label}
                onChange={(e) => setNewBudget({ ...newBudget, label: e.target.value })}
                required
              />
              <input
                type="number"
                placeholder="599"
                value={newBudget.maxPrice}
                onChange={(e) => setNewBudget({ ...newBudget, maxPrice: e.target.value })}
                required
                style={{ width: 90 }}
              />
              <button className="btn" type="submit">
                + Додати
              </button>
            </form>
          </div>

          <div className="card">
            <h3>🍩 Продукти</h3>
            {products.map((p) => (
              <div key={p._id} style={{ borderBottom: '1px solid #f7e6f0', padding: '10px 0' }}>
                <div className="row-flex" style={{ justifyContent: 'space-between' }}>
                  <strong>{p.name}</strong>
                  <div className="row-flex">
                    <input
                      type="number"
                      defaultValue={p.basePrice}
                      style={{ width: 80 }}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (val !== p.basePrice) void updateProductPrice(p, val);
                      }}
                    />
                    <span>₴</span>
                    <button className="btn-secondary" onClick={() => void toggleProduct(p)}>
                      {p.isActive ? '✅ Активний' : '⛔ Вимк.'}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{p.description}</div>
              </div>
            ))}

            <h4 style={{ marginTop: 16 }}>Додати новий продукт</h4>
            <form onSubmit={addProduct} style={{ display: 'grid', gap: 8 }}>
              <input
                placeholder="Slug (напр. slime-waffle)"
                value={newProduct.slug}
                onChange={(e) => setNewProduct({ ...newProduct, slug: e.target.value })}
                required
              />
              <input
                placeholder="Назва (напр. Слайм-вафля)"
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                required
              />
              <input
                placeholder="Короткий опис"
                value={newProduct.description}
                onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
                required
              />
              <input
                type="number"
                placeholder="Базова ціна"
                value={newProduct.basePrice}
                onChange={(e) => setNewProduct({ ...newProduct, basePrice: e.target.value })}
                required
              />
              <button className="btn" type="submit">
                + Додати продукт
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'options' && (
        <>
          <div className="card">
            <h3>🧩 Кроки кастомізації</h3>
            <table>
              <thead>
                <tr>
                  <th>Крок</th>
                  <th>Тип</th>
                  <th>Обовʼязковий</th>
                  <th>Пропуск</th>
                  <th>Активний</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={s._id}>
                    <td>
                      <strong>{s.title}</strong> ({s.key})
                    </td>
                    <td>{s.stepType}</td>
                    <td>
                      <button className="btn-secondary" onClick={() => void toggleStep(s, 'isRequired')}>
                        {s.isRequired ? 'Так' : 'Ні'}
                      </button>
                    </td>
                    <td>
                      <button className="btn-secondary" onClick={() => void toggleStep(s, 'isSkippable')}>
                        {s.isSkippable ? 'Так' : 'Ні'}
                      </button>
                    </td>
                    <td>
                      <button className="btn-secondary" onClick={() => void toggleStep(s, 'isActive')}>
                        {s.isActive ? '✅ Увімк.' : '⛔ Вимк.'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <div className="row-flex" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>🎨 Опції кроку</h3>
              <select
                value={selectedStepKey}
                onChange={(e) => setSelectedStepKey(e.target.value)}
              >
                {steps
                  .filter((s) => s.stepType !== 'text_input')
                  .map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.title}
                    </option>
                  ))}
              </select>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Назва</th>
                  <th>Доплата (₴)</th>
                  <th>Активна</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {options
                  .filter((o) => o.stepKey === selectedStepKey)
                  .map((opt) => (
                    <tr key={opt._id}>
                      <td>
                        {opt.colorHex && (
                          <span className="swatch" style={{ background: opt.colorHex }} />
                        )}
                        {opt.colorEmoji} {opt.name}
                      </td>
                      <td>
                        <input
                          type="number"
                          defaultValue={opt.additionalPrice}
                          style={{ width: 80 }}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val !== opt.additionalPrice) void updateOptionPrice(opt, val);
                          }}
                        />
                      </td>
                      <td>
                        <button className="btn-secondary" onClick={() => void toggleOption(opt)}>
                          {opt.isActive ? '✅' : '⛔'}
                        </button>
                      </td>
                      <td>
                        <button className="btn-danger" onClick={() => void deleteOption(opt._id)}>
                          Видалити
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>

            <form onSubmit={addOption} className="row-flex" style={{ marginTop: 14 }}>
              <input
                placeholder="Назва опції"
                value={newOption.name}
                onChange={(e) => setNewOption({ ...newOption, name: e.target.value })}
                required
              />
              <input
                type="number"
                placeholder="Доплата ₴"
                value={newOption.additionalPrice}
                onChange={(e) => setNewOption({ ...newOption, additionalPrice: e.target.value })}
                style={{ width: 100 }}
              />
              <input
                placeholder="Емодзі (напр. 🍓)"
                value={newOption.colorEmoji}
                onChange={(e) => setNewOption({ ...newOption, colorEmoji: e.target.value })}
                style={{ width: 120 }}
              />
              <input
                placeholder="HEX (напр. #FF85B3)"
                value={newOption.colorHex}
                onChange={(e) => setNewOption({ ...newOption, colorHex: e.target.value })}
                style={{ width: 130 }}
              />
              <button className="btn" type="submit">
                + Додати опцію
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
