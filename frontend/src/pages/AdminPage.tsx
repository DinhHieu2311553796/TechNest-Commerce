import '../styles/management.css';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, Boxes, ChartColumn, ClipboardList, CreditCard, ImagePlus, LayoutDashboard, Package, Percent, RefreshCw, Settings, ShieldCheck, Users } from 'lucide-react';
import {
  adminAddProductImage, adminCancelOrder, adminConfirmCod, adminConfirmOrder, adminCreateBrand,
  adminCreateCategory, adminCreateProduct, adminCreatePromotion, adminCreateShipment, adminCreateVariant,
  adminDeleteProductImage, adminGetBrands, adminGetCategories, adminGetCloudinarySignature, adminGetCustomer, adminGetVariants,
  adminGetCustomers, adminGetDashboard, adminGetInventory, adminGetOrders, adminGetPayments,
  adminGetProducts, adminGetPromotions, adminGetRefunds, adminGetRevenue, adminGetShipments, adminGetInventoryTransactions, adminGetOrder,
  adminResolveMockRefund, adminRetryRefund, adminSetCustomerStatus, adminSetProductStatus, adminUpdateBrand, adminUpdateCategory, adminUpdateProduct, adminUpdatePromotion, adminUpdateVariant, adminUpdateShipment,
  adminUpdateShippingFee,
} from '../services/api';

type Section = 'overview' | 'products' | 'categories' | 'brands' | 'inventory' | 'orders' | 'customers' | 'promotions' | 'payments' | 'refunds' | 'reports' | 'settings';
const nav: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard }, { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'categories', label: 'Danh mục', icon: Boxes }, { id: 'brands', label: 'Thương hiệu', icon: ShieldCheck },
  { id: 'inventory', label: 'Kho hàng', icon: Activity }, { id: 'orders', label: 'Đơn hàng', icon: ClipboardList },
  { id: 'customers', label: 'Khách hàng', icon: Users }, { id: 'promotions', label: 'Khuyến mãi', icon: Percent },
  { id: 'payments', label: 'Thanh toán', icon: CreditCard }, { id: 'refunds', label: 'Hoàn tiền', icon: RefreshCw },
  { id: 'reports', label: 'Doanh thu', icon: ChartColumn }, { id: 'settings', label: 'Cài đặt', icon: Settings },
];
const money = (value: unknown) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value ?? 0));
const date = (value: string) => new Date(value).toLocaleString('vi-VN');

export function AdminPage() {
  const [section, setSection] = useState<Section>('overview');
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [selectedOrder, setSelectedOrder] = useState('');
  const [orderDetail, setOrderDetail] = useState<any>(null);
  const [customerDetail, setCustomerDetail] = useState<any>(null);
  const [customerDetailLoading, setCustomerDetailLoading] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState('');
  const [shipments, setShipments] = useState<any[]>([]);
  const [inventoryHistory, setInventoryHistory] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const now = new Date();
  const [reportMonth, setReportMonth] = useState(now.getMonth() + 1);
  const [reportYear, setReportYear] = useState(now.getFullYear());
  const [forms, setForms] = useState({
    product: { name: '', slug: '', categoryId: '', brandId: '', description: '', warrantyMonths: 12 },
    category: { name: '', slug: '', description: '' }, brand: { name: '', slug: '', description: '' },
    inventory: { productVariantId: '', quantityChange: 1, note: '' },
    promotion: { code: '', discountType: 'PERCENTAGE', discountValue: 10, minOrderAmount: 0, maxDiscountAmount: '', usageLimit: 100, usagePerUser: 1, startsAt: '', endsAt: '' },
    shippingFee: 30000,
  });

  const load = useCallback(async () => {
    setError('');
    try {
      let next: any;
      if (section === 'overview') next = await adminGetDashboard();
      if (section === 'products') { const [result, c, b] = await Promise.all([adminGetProducts({ q: search || undefined, pageSize: 100 }), adminGetCategories(), adminGetBrands()]); next = result.data; setCategories(c); setBrands(b); }
      if (section === 'categories') next = await adminGetCategories();
      if (section === 'brands') next = await adminGetBrands();
      if (section === 'inventory') { const [inventory, history] = await Promise.all([adminGetInventory({ q: search || undefined, pageSize: 100 }), adminGetInventoryTransactions({ page: 1, pageSize: 50 })]); next = inventory.data; setInventoryHistory(history.data ?? []); }
      if (section === 'orders') next = await adminGetOrders();
      if (section === 'customers') next = (await adminGetCustomers({ q: search || undefined, pageSize: 100 })).data;
      if (section === 'promotions') next = await adminGetPromotions();
      if (section === 'payments') next = await adminGetPayments();
      if (section === 'refunds') next = await adminGetRefunds();
      if (section === 'reports') next = data;
      if (section === 'settings') { const fee = await (await import('../services/api')).getShippingFee(); setForms(v => ({ ...v, shippingFee: fee.amount })); next = fee; }
      setData(next);
    } catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải dữ liệu quản trị.'); }
  }, [section, search]);
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, success: string, reload = true) => {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); setNotice(success); if (reload) await load(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Thao tác không thành công.'); }
    finally { setBusy(false); }
  };
  const formSubmit = (fn: () => Promise<unknown>, success: string) => (event: FormEvent) => { event.preventDefault(); void act(fn, success); };

  const createProduct = () => adminCreateProduct({ ...forms.product, warrantyMonths: Number(forms.product.warrantyMonths) });
  const createCategory = () => adminCreateCategory(forms.category);
  const createBrand = () => adminCreateBrand(forms.brand);
  const createPromotion = () => adminCreatePromotion({ ...forms.promotion, discountValue: Number(forms.promotion.discountValue), minOrderAmount: Number(forms.promotion.minOrderAmount), maxDiscountAmount: forms.promotion.maxDiscountAmount === '' ? null : Number(forms.promotion.maxDiscountAmount), usageLimit: Number(forms.promotion.usageLimit), usagePerUser: Number(forms.promotion.usagePerUser), startsAt: new Date(forms.promotion.startsAt).toISOString(), endsAt: new Date(forms.promotion.endsAt).toISOString() });

  const uploadImage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const fileInput = form.elements.namedItem('image') as HTMLInputElement; const file = fileInput.files?.[0];
    if (!selectedProduct || !file) { setError('Chọn sản phẩm và hình ảnh trước khi tải lên.'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setError('Chỉ chấp nhận JPG, PNG, WebP tối đa 5MB.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const signature = await adminGetCloudinarySignature(); const payload = new FormData(); payload.append('file', file); payload.append('api_key', signature.apiKey); payload.append('timestamp', String(signature.timestamp)); payload.append('folder', signature.folder); payload.append('signature', signature.signature);
      const uploaded = await fetch(signature.uploadUrl, { method: 'POST', body: payload }); const result = await uploaded.json();
      if (!uploaded.ok || !result.secure_url || !result.public_id) throw new Error(result.error?.message ?? 'Cloudinary upload thất bại');
      await adminAddProductImage(selectedProduct, { imageUrl: result.secure_url, publicId: result.public_id, isPrimary: false });
      setNotice('Đã tải ảnh lên Cloudinary và lưu vào sản phẩm.'); fileInput.value = ''; setImagePreview(''); await load();
    } catch (e: any) { setError(e.response?.data?.message ?? e.message ?? 'Không thể tải ảnh.'); }
    finally { setBusy(false); }
  };

  const viewCustomerDetail = async (customerId: string) => {
    setCustomerDetail(null);
    setCustomerDetailLoading(true);
    setError('');
    try { setCustomerDetail(await adminGetCustomer(customerId)); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải chi tiết khách hàng.'); }
    finally { setCustomerDetailLoading(false); }
  };

  const viewOrderDetail = async (orderId: string) => {
    setError(''); setOrderDetail(null);
    try { setOrderDetail(await adminGetOrder(orderId)); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải chi tiết đơn hàng.'); }
  };
  const editPromotion = async (promotion: any) => {
    const discountValueText = prompt('Giá trị giảm:', String(promotion.discountValue)); if (discountValueText === null) return;
    const minimumText = prompt('Giá trị đơn hàng tối thiểu:', String(promotion.minOrderAmount)); if (minimumText === null) return;
    const maximumText = prompt('Giảm tối đa (để trống nếu không giới hạn):', promotion.maxDiscountAmount == null ? '' : String(promotion.maxDiscountAmount)); if (maximumText === null) return;
    const usageLimitText = prompt('Tổng lượt sử dụng:', String(promotion.usageLimit)); if (usageLimitText === null) return;
    const perUserText = prompt('Lượt sử dụng mỗi khách:', String(promotion.usagePerUser)); if (perUserText === null) return;
    const endsAtText = prompt('Thời điểm kết thúc (ISO 8601):', new Date(promotion.endsAt).toISOString()); if (endsAtText === null) return;
    const discountValue = Number(discountValueText), minOrderAmount = Number(minimumText), usageLimit = Number(usageLimitText), usagePerUser = Number(perUserText);
    const maxDiscountAmount = maximumText.trim() === '' ? null : Number(maximumText);
    if (!Number.isFinite(discountValue) || discountValue <= 0 || !Number.isFinite(minOrderAmount) || minOrderAmount < 0 || (maxDiscountAmount !== null && (!Number.isFinite(maxDiscountAmount) || maxDiscountAmount <= 0)) || !Number.isInteger(usageLimit) || usageLimit < 1 || !Number.isInteger(usagePerUser) || usagePerUser < 1 || Number.isNaN(Date.parse(endsAtText))) { setError('Thông tin khuyến mãi không hợp lệ.'); return; }
    await act(() => adminUpdatePromotion(promotion.id, { discountValue, minOrderAmount, maxDiscountAmount, usageLimit, usagePerUser, endsAt: new Date(endsAtText).toISOString() }), 'Đã cập nhật điều kiện mã khuyến mãi.');
  };
  const openShipments = async (orderId: string) => {
    setSelectedOrder(orderId); setSelectedShipment(''); setError('');
    try { const result = await adminGetShipments(orderId); setShipments(result); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải lịch sử vận chuyển.'); }
  };
  const shipmentStatus = async (status: string) => {
    if (!selectedShipment) return;
    await act(() => adminUpdateShipment(selectedShipment, status, 'Cập nhật từ Admin dashboard'), `Đã cập nhật trạng thái vận chuyển thành ${status}.`);
    if (selectedOrder) await openShipments(selectedOrder);
  };
  const createShipment = async () => {
    if (!selectedOrder) return;
    await act(() => adminCreateShipment(selectedOrder), 'Đã tạo lần giao hàng Mock mới.');
    await openShipments(selectedOrder);
  };
  const loadReport = async () => {
    await act(async () => { const report = await adminGetRevenue(reportMonth, reportYear); setData(report); return report; }, 'Đã tải báo cáo doanh thu.', false);
  };

  return <main className="container page-shell management-page admin-page">
    <div className="page-title-row"><div><span className="eyebrow dark">TECHNEST CONTROL CENTER</span><h1>Quản trị hệ thống</h1><p>Quản lý cửa hàng, đơn hàng, kho và các nghiệp vụ vận hành.</p></div><button className="secondary-button" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Làm mới</button></div>
    {error && <p className="management-alert error" role="alert">{error}</p>}{notice && <p className="management-alert success" role="status">{notice}</p>}
    <div className="admin-layout">
      <aside className="management-nav admin-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => { setSection(item.id); setData(null); setSearch(''); }}><Icon size={16}/>{item.label}</button>; })}</aside>
      <section className="management-content admin-content">
        {['products', 'inventory', 'customers'].includes(section) && <div className="management-toolbar"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm kiếm..."/><button className="secondary-button" onClick={() => void load()}>Tìm</button></div>}
        {section === 'overview' && <div className="management-stack"><h2>Tổng quan hoạt động</h2><div className="stat-grid"><Stat label="Sản phẩm đang bán" value={data?.products ?? 0}/><Stat label="Khách hàng" value={data?.customers ?? 0}/><Stat label="Đơn chờ xác nhận" value={data?.pendingOrders ?? 0}/><Stat label="Tổng đơn hàng" value={data?.orders ?? 0}/></div><p className="management-muted">Các chỉ số lấy trực tiếp từ cơ sở dữ liệu hiện tại.</p></div>}

        {section === 'products' && <div className="management-stack"><h2>Quản lý sản phẩm</h2><form className="management-form" onSubmit={formSubmit(createProduct, 'Đã tạo sản phẩm.')}><h3>Thêm sản phẩm</h3><div className="form-grid"><label>Tên sản phẩm<input required value={forms.product.name} onChange={e => setForms(v => ({ ...v, product: { ...v.product, name: e.target.value, slug: slugify(e.target.value) } }))}/></label><label>Slug<input required value={forms.product.slug} onChange={e => setForms(v => ({ ...v, product: { ...v.product, slug: e.target.value } }))}/></label><label>Danh mục<select required value={forms.product.categoryId} onChange={e => setForms(v => ({ ...v, product: { ...v.product, categoryId: e.target.value } }))}><option value="">Chọn danh mục</option>{categories.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Thương hiệu<select required value={forms.product.brandId} onChange={e => setForms(v => ({ ...v, product: { ...v.product, brandId: e.target.value } }))}><option value="">Chọn thương hiệu</option>{brands.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Bảo hành (tháng)<input type="number" min={0} value={forms.product.warrantyMonths} onChange={e => setForms(v => ({ ...v, product: { ...v.product, warrantyMonths: Number(e.target.value) } }))}/></label><label className="full-field">Mô tả<textarea value={forms.product.description} onChange={e => setForms(v => ({ ...v, product: { ...v.product, description: e.target.value } }))}/></label></div><button className="primary-button" disabled={busy}>Tạo sản phẩm</button></form>
          <div className="management-form"><label>Chọn sản phẩm để quản lý SKU và ảnh<select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)}><option value="">Chọn sản phẩm</option>{(Array.isArray(data) ? data : []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div><div className="management-form"><h3>Biến thể SKU</h3><VariantCreator productId={selectedProduct} onCreated={() => void load()}/><VariantManager productId={selectedProduct} onChanged={() => void load()}/></div><div className="management-form"><h3>Ảnh sản phẩm</h3><form onSubmit={uploadImage} className="upload-row"><input ref={imageInputRef} type="file" name="image" accept="image/jpeg,image/png,image/webp" required onChange={e => { const file = e.target.files?.[0]; if (!file) { setImagePreview(''); return; } const reader = new FileReader(); reader.onload = () => setImagePreview(String(reader.result ?? '')); reader.readAsDataURL(file); }}/><button type="button" className="secondary-button" disabled={!imagePreview} onClick={() => { if (imageInputRef.current) imageInputRef.current.value = ''; setImagePreview(''); setError(''); }}>Bỏ chọn ảnh</button><button className="secondary-button" disabled={busy || !selectedProduct}><ImagePlus size={15}/> Tải ảnh Cloudinary</button></form>{imagePreview && <div className="management-form"><b>Xem trước ảnh chuẩn bị tải lên</b><img src={imagePreview} alt="Xem trước ảnh sản phẩm" style={{display:'block',maxWidth:260,maxHeight:220,objectFit:'contain',borderRadius:12,border:'1px solid #e2e8f0',background:'#fff',padding:8}}/></div>}{(() => { const product = (Array.isArray(data) ? data : []).find((p: any) => p.id === selectedProduct); const images = product?.images ?? []; return <div className="management-form"><b>Ảnh đã lưu ({images.length})</b>{images.length ? <div style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:10}}>{images.map((img: any) => <div key={img.id} style={{width:130}}><img src={img.imageUrl} alt={product.name} style={{width:120,height:100,objectFit:'contain',border:'1px solid #e2e8f0',borderRadius:10,background:'#fff'}}/><small style={{display:'block'}}>{img.isPrimary ? 'Ảnh đại diện' : 'Ảnh sản phẩm'}</small></div>)}</div> : <p className="management-muted">Sản phẩm chưa có ảnh. Chọn tệp ảnh ở trên để xem trước và tải lên.</p>}</div>; })()}<small>Chấp nhận JPG, PNG, WebP; tối đa 5MB và 5 ảnh/sản phẩm. Cần cấu hình Cloudinary trong backend/.env để tải ảnh lên dịch vụ.</small></div>
          <h3>Danh sách sản phẩm ({Array.isArray(data) ? data.length : 0})</h3><div className="table-scroll"><table className="management-table"><thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Thương hiệu</th><th>SKU</th><th>Giá</th><th>Trạng thái</th><th></th></tr></thead><tbody>{(Array.isArray(data) ? data : []).map(p => <tr key={p.id}><td><b>{p.name}</b><small>{p.slug}</small></td><td>{p.category?.name}</td><td>{p.brand?.name}</td><td>{p.variants?.length ?? 0}</td><td>{(p.variants?.length ? money(Math.min(...p.variants.map((v: any) => Number(v.price)))) : 'Chưa có SKU')}</td><td><span className="state-chip">{p.status}</span></td><td><div className="table-actions"><button onClick={() => { const name = prompt('Tên sản phẩm:', p.name); if (name === null) return; const slug = prompt('Slug:', p.slug); if (slug === null) return; const description = prompt('Mô tả:', p.description ?? ''); if (description === null) return; const warrantyMonths = Number(prompt('Bảo hành (tháng):', String(p.warrantyMonths ?? 0))); if (!Number.isInteger(warrantyMonths) || warrantyMonths < 0) { setError('Số tháng bảo hành không hợp lệ.'); return; } void act(() => adminUpdateProduct(p.id, { name, slug, description, warrantyMonths }), 'Đã cập nhật sản phẩm.'); }}>Sửa</button><button onClick={() => void act(() => adminSetProductStatus(p.id, p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'), 'Đã cập nhật trạng thái sản phẩm.')}>{p.status === 'ACTIVE' ? 'Ngừng bán' : 'Kích hoạt'}</button>{p.images?.map((img: any) => <button key={img.id} onClick={() => { if (confirm('Xóa hình ảnh này?')) void act(() => adminDeleteProductImage(p.id, img.id), 'Đã xóa ảnh sản phẩm.'); }}>Xóa ảnh</button>)}</div></td></tr>)}</tbody></table></div></div>}

        {section === 'categories' && <div className="management-stack"><h2>Danh mục sản phẩm</h2><form className="management-form" onSubmit={formSubmit(createCategory, 'Đã tạo danh mục.')}><div className="form-grid"><label>Tên danh mục<input required value={forms.category.name} onChange={e => setForms(v => ({ ...v, category: { ...v.category, name: e.target.value, slug: slugify(e.target.value) } }))}/></label><label>Slug<input required value={forms.category.slug} onChange={e => setForms(v => ({ ...v, category: { ...v.category, slug: e.target.value } }))}/></label><label className="full-field">Mô tả<input value={forms.category.description} onChange={e => setForms(v => ({ ...v, category: { ...v.category, description: e.target.value } }))}/></label></div><button className="primary-button">Thêm danh mục</button></form><DataTable headers={['Tên', 'Slug', 'Trạng thái', 'Số sản phẩm', 'Thao tác']} rows={(data ?? []).map((x: any) => [x.name, x.slug, x.status, x._count?.products ?? 0, <div className="table-actions"><button onClick={() => { const name = prompt('Tên danh mục:', x.name); if (name === null) return; const slug = prompt('Slug:', x.slug); if (slug === null) return; const description = prompt('Mô tả:', x.description ?? ''); if (description === null) return; void act(() => adminUpdateCategory(x.id, { name, slug, description }), 'Đã cập nhật danh mục.'); }}>Sửa</button><button onClick={() => void act(() => adminUpdateCategory(x.id, { status: x.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }), 'Đã cập nhật trạng thái danh mục.')}>{x.status === 'ACTIVE' ? 'Ngừng' : 'Kích hoạt'}</button></div>])}/></div>}
        {section === 'brands' && <div className="management-stack"><h2>Thương hiệu</h2><form className="management-form" onSubmit={formSubmit(createBrand, 'Đã tạo thương hiệu.')}><div className="form-grid"><label>Tên thương hiệu<input required value={forms.brand.name} onChange={e => setForms(v => ({ ...v, brand: { ...v.brand, name: e.target.value, slug: slugify(e.target.value) } }))}/></label><label>Slug<input required value={forms.brand.slug} onChange={e => setForms(v => ({ ...v, brand: { ...v.brand, slug: e.target.value } }))}/></label><label className="full-field">Mô tả<input value={forms.brand.description} onChange={e => setForms(v => ({ ...v, brand: { ...v.brand, description: e.target.value } }))}/></label></div><button className="primary-button">Thêm thương hiệu</button></form><DataTable headers={['Tên', 'Slug', 'Trạng thái', 'Số sản phẩm', 'Thao tác']} rows={(data ?? []).map((x: any) => [x.name, x.slug, x.status, x._count?.products ?? 0, <div className="table-actions"><button onClick={() => { const name = prompt('Tên thương hiệu:', x.name); if (name === null) return; const slug = prompt('Slug:', x.slug); if (slug === null) return; const description = prompt('Mô tả:', x.description ?? ''); if (description === null) return; void act(() => adminUpdateBrand(x.id, { name, slug, description }), 'Đã cập nhật thương hiệu.'); }}>Sửa</button><button onClick={() => void act(() => adminUpdateBrand(x.id, { status: x.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }), 'Đã cập nhật trạng thái thương hiệu.')}>{x.status === 'ACTIVE' ? 'Ngừng' : 'Kích hoạt'}</button></div>])}/></div>}

        {section === 'inventory' && <div className="management-stack"><h2>Kho hàng và tồn kho</h2><form className="management-form" onSubmit={formSubmit(() => import('../services/api').then(m => m.adminAdjustInventory({ ...forms.inventory, quantityChange: Number(forms.inventory.quantityChange), idempotencyKey: `inv-${crypto.randomUUID()}` })), 'Đã ghi nhận điều chỉnh tồn kho.')}><div className="form-grid"><label>Biến thể SKU<select required value={forms.inventory.productVariantId} onChange={e => setForms(v => ({ ...v, inventory: { ...v.inventory, productVariantId: e.target.value } }))}><option value="">Chọn SKU</option>{(data ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.product?.name} — {x.sku} (khả dụng: {x.stockQuantity - x.reservedQuantity})</option>)}</select></label><label>Số lượng thay đổi (+/-)<input required type="number" step={1} value={forms.inventory.quantityChange} onChange={e => setForms(v => ({ ...v, inventory: { ...v.inventory, quantityChange: Number(e.target.value) } }))}/></label><label className="full-field">Ghi chú<input value={forms.inventory.note} onChange={e => setForms(v => ({ ...v, inventory: { ...v.inventory, note: e.target.value } }))}/></label></div><button className="primary-button" disabled={busy}>Điều chỉnh kho</button></form><h3>Tồn kho hiện tại</h3><DataTable headers={['Sản phẩm', 'SKU', 'Tồn thực tế', 'Đang giữ', 'Khả dụng', 'Trạng thái']} rows={(data ?? []).map((x: any) => [x.product?.name, x.sku, x.stockQuantity, x.reservedQuantity, x.stockQuantity - x.reservedQuantity, x.status])}/><h3>Lịch sử nhập, giữ, xuất và điều chỉnh kho</h3><DataTable headers={['Thời điểm', 'Sản phẩm', 'SKU', 'Loại', 'Tồn trước → sau', 'Giữ trước → sau', 'Đơn hàng', 'Người thực hiện']} rows={inventoryHistory.map((x: any) => [date(x.createdAt), x.productVariant?.product?.name, x.productVariant?.sku, x.transactionType, `${x.quantityBefore} → ${x.quantityAfter}`, `${x.reservedBefore} → ${x.reservedAfter}`, x.order?.orderNumber ?? '—', x.changedBy?.fullName ?? 'Hệ thống'])}/></div>}

        {section === 'orders' && <div className="management-stack"><h2>Quản lý đơn hàng</h2><div className="table-scroll"><table className="management-table"><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày tạo</th><th>Trạng thái</th><th>Thanh toán</th><th>Tổng</th><th>Thao tác</th></tr></thead><tbody>{(data ?? []).map((o: any) => <tr key={o.id}><td><b>{o.orderNumber}</b></td><td>{o.user?.fullName}</td><td>{date(o.createdAt)}</td><td>{o.status}</td><td>{o.paymentMethod} / {o.payments?.map((p: any) => p.status).join(', ')}</td><td>{money(o.totalAmount)}</td><td className="table-actions"><button onClick={() => void viewOrderDetail(o.id)}>Chi tiết</button>{o.status === 'PENDING' && <button onClick={() => void act(() => adminConfirmOrder(o.id), 'Đã xác nhận đơn.')}>Xác nhận</button>}{o.status !== 'CANCELLED' && o.status !== 'DELIVERED' && <button onClick={() => { const reason = prompt('Lý do hủy đơn:'); if (reason) void act(() => adminCancelOrder(o.id, reason), 'Đã hủy đơn.'); }}>Hủy</button>}<button onClick={() => void openShipments(o.id)}>Vận chuyển</button>{o.status === 'DELIVERED' && o.paymentMethod === 'COD' && o.payments?.some((p: any) => p.status === 'PENDING') && <button onClick={() => void act(() => adminConfirmCod(o.id, Number(o.totalAmount)), 'Đã xác nhận thu tiền COD.')}>Thu COD</button>}</td></tr>)}</tbody></table></div>
          {orderDetail && <div className="management-form"><div className="split-heading"><h3>Chi tiết đơn {orderDetail.orderNumber}</h3><button className="secondary-button" type="button" onClick={() => setOrderDetail(null)}>Đóng</button></div><p>Khách hàng: {orderDetail.user?.fullName} · {orderDetail.user?.email} · {orderDetail.user?.phone}</p><p>Người nhận: {orderDetail.recipientName} · {orderDetail.recipientPhone}</p><p>Địa chỉ: {orderDetail.addressDetail}, {orderDetail.ward}, {orderDetail.province}</p><p>Trạng thái: {orderDetail.status} · Thanh toán: {orderDetail.paymentMethod} · Tổng: {money(orderDetail.totalAmount)}</p><h4>Sản phẩm theo snapshot đơn hàng</h4><DataTable headers={['Tên sản phẩm', 'SKU', 'Thuộc tính', 'Đơn giá', 'Số lượng', 'Thành tiền']} rows={(orderDetail.items ?? []).map((item: any) => [item.productNameSnapshot, item.skuSnapshot, Object.entries(item.variantAttributesSnapshot ?? {}).map(([k, v]) => `${k}: ${String(v)}`).join(', '), money(item.unitPrice), item.quantity, money(item.lineTotal)])}/><h4>Lịch sử trạng thái</h4><DataTable headers={['Thời điểm', 'Trạng thái cũ', 'Trạng thái mới', 'Ghi chú']} rows={(orderDetail.statusHistory ?? []).map((item: any) => [date(item.createdAt), item.oldStatus ?? '—', item.newStatus, item.note ?? '—'])}/><h4>Thanh toán và hoàn tiền</h4><DataTable headers={['Phương thức', 'Provider', 'Lần thử', 'Số tiền', 'Trạng thái', 'Hoàn tiền']} rows={(orderDetail.payments ?? []).map((payment: any) => [payment.method, payment.provider, payment.attemptNumber, money(payment.amount), payment.status, (payment.refunds ?? []).map((refund: any) => `${refund.status}: ${money(refund.amount)}`).join(' · ') || '—'])}/><h4>Vận chuyển</h4><DataTable headers={['Mã vận đơn', 'Lần', 'Trạng thái', 'Ngày giao']} rows={(orderDetail.shipments ?? []).map((shipment: any) => [shipment.trackingCode, shipment.attemptNumber, shipment.status, shipment.deliveredAt ? date(shipment.deliveredAt) : '—'])}/></div>}
          {selectedOrder && <div className="management-form"><div className="split-heading"><h3>Lần vận chuyển: {selectedOrder}</h3><button className="secondary-button" onClick={() => void createShipment()} disabled={busy}>Tạo lần giao mới</button></div><div className="shipment-list">{shipments.map(s => <div key={s.id} className="shipment-row"><div><b>{s.trackingCode}</b><small>Lần {s.attemptNumber} · {s.status}</small></div><button onClick={() => setSelectedShipment(s.id)}>Chọn</button></div>)}</div>{selectedShipment && <div className="management-toolbar"><select id="shipment-state"><option value="PICKED_UP">Đã lấy hàng</option><option value="IN_TRANSIT">Đang vận chuyển</option><option value="DELIVERY_FAILED">Giao thất bại</option><option value="RETURNING">Đang hoàn về</option><option value="RETURNED">Đã hoàn về kho</option><option value="DELIVERED">Đã giao thành công</option></select><button className="secondary-button" onClick={() => { const el = document.getElementById('shipment-state') as HTMLSelectElement; void shipmentStatus(el.value); }}>Cập nhật trạng thái</button></div>}</div>}
        </div>}

        {section === 'customers' && <div className="management-stack"><h2>Khách hàng</h2><DataTable headers={['Họ tên', 'Email', 'Điện thoại', 'Số đơn', 'Trạng thái', 'Thao tác']} rows={(data ?? []).map((x: any) => [x.fullName, x.email, x.phone || 'Chưa cập nhật', x._count?.orders ?? 0, x.status, <div className="table-actions"><button onClick={() => void viewCustomerDetail(x.id)}>Chi tiết</button><button onClick={() => void act(() => adminSetCustomerStatus(x.id, x.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'), 'Đã cập nhật tài khoản khách hàng.')}>{x.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}</button></div>])}/></div>}
        {section === 'customers' && (customerDetailLoading || customerDetail) && <div role="dialog" aria-modal="true" aria-labelledby="customer-detail-title" style={{position:'fixed',inset:0,zIndex:1000,background:'rgba(15,23,42,.58)',display:'grid',placeItems:'center',padding:20}} onClick={() => { if (!customerDetailLoading) setCustomerDetail(null); }}>
          <section className="management-form" style={{width:'min(900px, 100%)',maxHeight:'85vh',overflowY:'auto',boxShadow:'0 24px 80px rgba(0,0,0,.24)'}} onClick={e => e.stopPropagation()}>
            <div className="split-heading"><div><span className="eyebrow dark">HỒ SƠ KHÁCH HÀNG</span><h2 id="customer-detail-title">Chi tiết khách hàng</h2></div><button type="button" className="secondary-button" onClick={() => setCustomerDetail(null)}>Đóng</button></div>
            {customerDetailLoading ? <p className="management-muted">Đang tải thông tin khách hàng...</p> : customerDetail && <>
              <div className="stat-grid"><Stat label="Địa chỉ đã lưu" value={customerDetail.addresses?.length ?? 0}/><Stat label="Đơn hàng" value={customerDetail.orders?.length ?? 0}/></div>
              <h3>Thông tin tài khoản</h3><div className="form-grid">
                <p><b>Họ tên:</b> {customerDetail.fullName || '—'}</p><p><b>Email:</b> {customerDetail.email || '—'}</p>
                <p><b>Điện thoại:</b> {customerDetail.phone || 'Chưa cập nhật'}</p><p><b>Trạng thái:</b> <span className="state-chip">{customerDetail.status || '—'}</span></p>
                <p><b>Ngày tạo:</b> {customerDetail.createdAt ? date(customerDetail.createdAt) : '—'}</p>
              </div>
              <h3>Địa chỉ giao hàng</h3><DataTable headers={['Người nhận','Điện thoại','Địa chỉ','Mặc định']} rows={(customerDetail.addresses ?? []).map((a: any) => [a.recipientName || a.fullName || '—', a.recipientPhone || a.phone || '—', [a.addressDetail || a.address, a.ward, a.province].filter(Boolean).join(', ') || '—', a.isDefault ? 'Có' : 'Không'])}/>
              <h3>Đơn hàng gần đây</h3><DataTable headers={['Mã đơn','Ngày tạo','Trạng thái','Thanh toán','Tổng tiền']} rows={(customerDetail.orders ?? []).map((o: any) => [o.orderNumber || '—', o.createdAt ? date(o.createdAt) : '—', o.status || '—', o.paymentMethod || '—', money(o.totalAmount)])}/>
              {(customerDetail.addresses?.length ?? 0) === 0 && <p className="management-muted">Khách hàng chưa lưu địa chỉ giao hàng.</p>}
              {(customerDetail.orders?.length ?? 0) === 0 && <p className="management-muted">Khách hàng chưa có đơn hàng.</p>}
            </>}
          </section>
        </div>}

        {section === 'promotions' && <div className="management-stack"><h2>Mã giảm giá</h2><form className="management-form" onSubmit={formSubmit(createPromotion, 'Đã tạo mã giảm giá.')}><div className="form-grid"><label>Mã<input required value={forms.promotion.code} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, code: e.target.value.toUpperCase() } }))}/></label><label>Loại giảm<select value={forms.promotion.discountType} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, discountType: e.target.value } }))}><option value="PERCENTAGE">Phần trăm</option><option value="FIXED_AMOUNT">Số tiền cố định</option></select></label><label>Giá trị<input required type="number" min={0.01} step="0.01" value={forms.promotion.discountValue} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, discountValue: Number(e.target.value) } }))}/></label><label>Đơn tối thiểu<input type="number" min={0} value={forms.promotion.minOrderAmount} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, minOrderAmount: Number(e.target.value) } }))}/></label><label>Giảm tối đa<input type="number" min={0} value={forms.promotion.maxDiscountAmount} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, maxDiscountAmount: e.target.value } }))}/></label><label>Tổng lượt dùng<input type="number" min={1} value={forms.promotion.usageLimit} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, usageLimit: Number(e.target.value) } }))}/></label><label>Lượt / khách<input type="number" min={1} value={forms.promotion.usagePerUser} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, usagePerUser: Number(e.target.value) } }))}/></label><label>Bắt đầu<input required type="datetime-local" value={forms.promotion.startsAt} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, startsAt: e.target.value } }))}/></label><label>Kết thúc<input required type="datetime-local" value={forms.promotion.endsAt} onChange={e => setForms(v => ({ ...v, promotion: { ...v.promotion, endsAt: e.target.value } }))}/></label></div><button className="primary-button">Tạo khuyến mãi</button></form><DataTable headers={['Mã', 'Loại', 'Giá trị', 'Đơn tối thiểu', 'Lượt dùng', 'Trạng thái']} rows={(data ?? []).map((x: any) => [x.code, x.discountType, x.discountType === 'PERCENTAGE' ? `${x.discountValue}%` : money(x.discountValue), money(x.minOrderAmount), x._count?.usages ?? 0, <div className="table-actions"><span>{x.status}</span><button onClick={() => void editPromotion(x)}>Sửa điều kiện</button><button onClick={() => void act(() => adminUpdatePromotion(x.id, { status: x.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }), 'Đã cập nhật mã khuyến mãi.')}>{x.status === 'ACTIVE' ? 'Ngừng' : 'Kích hoạt'}</button></div>])}/></div>}

        {section === 'payments' && <div className="management-stack"><h2>Lịch sử thanh toán</h2><DataTable headers={['Đơn hàng', 'Khách hàng', 'Phương thức', 'Provider', 'Lần thử', 'Số tiền', 'Trạng thái']} rows={(data ?? []).map((x: any) => [x.order?.orderNumber, x.order?.user?.fullName, x.method, x.provider, x.attemptNumber, money(x.amount), x.status])}/></div>}
        {section === 'refunds' && <div className="management-stack"><h2>Yêu cầu hoàn tiền</h2><DataTable headers={['Đơn hàng', 'Provider', 'Lần thử', 'Số tiền', 'Trạng thái', 'Thao tác']} rows={(data ?? []).map((x: any) => [x.payment?.order?.orderNumber, x.payment?.provider, x.attemptNumber, money(x.amount), x.status, <div className="table-actions">{x.status === 'FAILED' && <button onClick={() => void act(() => adminRetryRefund(x.id), 'Đã tạo lần thử hoàn tiền mới.')}>Thử lại</button>}{x.status === 'PENDING' && x.payment?.provider === 'MOCK' && <><button onClick={() => void act(() => adminResolveMockRefund(x.id, 'SUCCESS'), 'Đã mô phỏng hoàn tiền thành công.')}>Mock thành công</button><button onClick={() => void act(() => adminResolveMockRefund(x.id, 'FAILED'), 'Đã mô phỏng hoàn tiền thất bại.')}>Mock thất bại</button></>}</div>])}/><p className="management-muted">Refund Mock cho phép kiểm thử kết quả thành công/thất bại. Refund MoMo Sandbox vẫn phải đối soát và xác nhận theo phản hồi thực của nhà cung cấp; không đánh dấu thành công thủ công.</p></div>}

        {section === 'reports' && <div className="management-stack"><h2>Báo cáo doanh thu</h2><div className="management-toolbar"><label>Tháng<select value={reportMonth} onChange={e => setReportMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label><label>Năm<input type="number" min={2020} max={2100} value={reportYear} onChange={e => setReportYear(Number(e.target.value))}/></label><button className="primary-button" onClick={() => void loadReport()}>Xem báo cáo</button></div>{data?.revenue !== undefined && <div className="report-summary"><span>Doanh thu tháng {data.month}/{data.year}</span><strong>{money(data.revenue)}</strong><small>{data.orderCount} đơn giao thành công có thanh toán thành công. Không bao gồm phí vận chuyển.</small></div>}</div>}
        {section === 'settings' && <form className="management-form" onSubmit={formSubmit(() => adminUpdateShippingFee(Number(forms.shippingFee)), 'Đã cập nhật phí vận chuyển.')}><h2>Cài đặt cửa hàng</h2><label>Phí vận chuyển mặc định (VND)<input required type="number" min={0} step={1000} value={forms.shippingFee} onChange={e => setForms(v => ({ ...v, shippingFee: Number(e.target.value) }))}/></label><p className="management-muted">Mức phí mới chỉ áp dụng cho đơn hàng được tạo sau thời điểm cập nhật. Đơn cũ giữ snapshot phí vận chuyển.</p><button className="primary-button" disabled={busy}>Lưu cài đặt</button></form>}
      </section>
    </div>
  </main>;
}

function VariantCreator({ productId, onCreated }: { productId: string; onCreated: () => void }) {
  const [sku, setSku] = useState(''); const [price, setPrice] = useState(0); const [stock, setStock] = useState(0); const [attributes, setAttributes] = useState('{"RAM":"8GB","SSD":"512GB"}'); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); if (!productId) { setError('Chọn sản phẩm trước.'); return; } setBusy(true); setError(''); try { const parsed = JSON.parse(attributes); await adminCreateVariant(productId, { sku, price, stockQuantity: stock, attributes: parsed }); setSku(''); onCreated(); } catch (e: any) { setError(e.response?.data?.message ?? e.message ?? 'Không thể tạo SKU.'); } finally { setBusy(false); } };
  return <form className="management-form compact-form" onSubmit={submit}><div className="form-grid"><label>SKU<input required value={sku} onChange={e => setSku(e.target.value.toUpperCase())}/></label><label>Giá (VND)<input required type="number" min={1} value={price} onChange={e => setPrice(Number(e.target.value))}/></label><label>Tồn kho ban đầu<input type="number" min={0} value={stock} onChange={e => setStock(Number(e.target.value))}/></label><label>Thuộc tính JSON<input value={attributes} onChange={e => setAttributes(e.target.value)}/></label></div>{error&&<p role="alert">{error}</p>}<button className="secondary-button" disabled={busy||!productId}>Thêm SKU</button></form>;
}

function VariantManager({ productId, onChanged }: { productId: string; onChanged: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!productId) { setRows([]); return; }
    try { setRows(await adminGetVariants(productId)); setError(''); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải danh sách SKU.'); }
  }, [productId]);
  useEffect(() => { void load(); }, [load]);
  const edit = async (variant: any) => {
    const sku = prompt('Mã SKU:', variant.sku); if (sku === null) return;
    const priceText = prompt('Giá bán (VND):', String(variant.price)); if (priceText === null) return;
    const stockText = prompt('Tồn kho thực tế:', String(variant.stockQuantity)); if (stockText === null) return;
    const attrsText = prompt('Thuộc tính JSON:', JSON.stringify(variant.attributes)); if (attrsText === null) return;
    try {
      const attributes = JSON.parse(attrsText); const price = Number(priceText); const stockQuantity = Number(stockText);
      if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stockQuantity) || stockQuantity < variant.reservedQuantity) throw new Error('Giá hoặc tồn kho không hợp lệ. Tồn kho không thể thấp hơn số lượng đang giữ.');
      setBusy(true); await adminUpdateVariant(variant.id, { sku, price, stockQuantity, attributes }); await load(); onChanged();
    } catch (e: any) { setError(e.response?.data?.message ?? e.message ?? 'Không thể cập nhật SKU.'); }
    finally { setBusy(false); }
  };
  const toggle = async (variant: any) => {
    try { setBusy(true); await adminUpdateVariant(variant.id, { status: variant.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }); await load(); onChanged(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể cập nhật trạng thái SKU.'); }
    finally { setBusy(false); }
  };
  if (!productId) return <p className="management-muted">Chọn sản phẩm ở phía trên để xem, sửa hoặc ngừng kinh doanh SKU.</p>;
  return <div className="management-stack"><div className="split-heading"><h4>Danh sách biến thể ({rows.length})</h4><button type="button" className="secondary-button" disabled={busy} onClick={() => void load()}>Tải lại SKU</button></div>{error && <p className="management-alert error">{error}</p>}<DataTable headers={['SKU', 'Thuộc tính', 'Giá', 'Tồn', 'Đang giữ', 'Trạng thái', 'Thao tác']} rows={rows.map(v => [v.sku, Object.entries(v.attributes ?? {}).map(([key, value]) => `${key}: ${String(value)}`).join(', '), money(v.price), v.stockQuantity, v.reservedQuantity, v.status, <div className="table-actions"><button disabled={busy} onClick={() => void edit(v)}>Sửa</button><button disabled={busy} onClick={() => void toggle(v)}>{v.status === 'ACTIVE' ? 'Ngừng' : 'Kích hoạt'}</button></div>])}/></div>;
}

function Stat({ label, value }: { label: string; value: number }) { return <article className="stat-card"><small>{label}</small><strong>{value.toLocaleString('vi-VN')}</strong></article>; }
function DataTable({ headers, rows }: { headers: string[]; rows: (string | number | ReactNode | null | undefined)[][] }) { return <div className="table-scroll"><table className="management-table"><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table>{rows.length === 0 && <p className="management-muted">Chưa có dữ liệu.</p>}</div>; }
function slugify(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }
