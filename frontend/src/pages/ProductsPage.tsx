import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, SearchX, SlidersHorizontal } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { getCatalogBrands, getCatalogCategories, getProductPage } from '../services/api';
import type { Product } from '../types/product';

type Props = { search: string; onAdd: (product: Product) => void };
type PageInfo = { page: number; pageSize: number; total: number; totalPages: number };

export function ProductsPage({ search, onAdd }: Props) {
  const [params] = useSearchParams();
  const categoryParam = params.get('category') ?? '';
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [sort, setSort] = useState('newest');
  const [term, setTerm] = useState(search);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PageInfo>({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { setTerm(search); setPage(1); }, [search]);
  useEffect(() => {
    Promise.all([getCatalogCategories(), getCatalogBrands()]).then(([categoryRows, brandRows]) => {
      setCategories(categoryRows ?? []);
      setBrands(brandRows ?? []);
    }).catch(() => setError('Không thể tải danh mục và thương hiệu.'));
  }, []);

  useEffect(() => {
    if (!categories.length) return;
    if (!categoryParam) {
      if (categoryId) { setCategoryId(''); setPage(1); }
      return;
    }
    const normalized = categoryParam.trim().toLocaleLowerCase('vi-VN');
    const found = categories.find((item: any) =>
      item.name?.trim().toLocaleLowerCase('vi-VN') === normalized ||
      item.slug?.trim().toLocaleLowerCase('vi-VN') === normalized ||
      item.id === categoryParam
    );
    if (found && found.id !== categoryId) { setCategoryId(found.id); setPage(1); }
  }, [categoryParam, categories, categoryId]);

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const result = await getProductPage({
        page, pageSize: 12, q: term.trim() || undefined, categoryId: categoryId || undefined,
        brandId: brandId || undefined, sort,
        minPrice: minPrice === '' ? undefined : Number(minPrice),
        maxPrice: maxPrice === '' ? undefined : Number(maxPrice),
      });
      setItems(result.items); setPagination(result.pagination);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Không thể tải danh sách sản phẩm.');
      setItems([]); setPagination({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
    } finally { setBusy(false); }
  }, [page, term, categoryId, brandId, sort, minPrice, maxPrice]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const pageNumbers = useMemo(() => {
    const first = Math.max(1, Math.min(page - 2, pagination.totalPages - 4));
    return Array.from({ length: Math.max(0, Math.min(5, pagination.totalPages)) }, (_, index) => first + index);
  }, [page, pagination.totalPages]);

  const resetFilters = () => { setTerm(''); setCategoryId(''); setBrandId(''); setMinPrice(''); setMaxPrice(''); setSort('newest'); setPage(1); };

  return <main className="page-shell container">
    <div className="breadcrumbs">Trang chủ <span>/</span> Sản phẩm</div>
    <div className="page-title-row"><div><span className="eyebrow dark">TECHNEST CATALOG</span><h1>Sản phẩm công nghệ</h1><p>Chọn thiết bị phù hợp với nhu cầu của bạn.</p></div><span className="result-count">{pagination.total.toLocaleString('vi-VN')} sản phẩm</span></div>
    <div className="catalog-toolbar">
      <label className="catalog-search"><SlidersHorizontal size={17}/><input value={term} onChange={e => { setTerm(e.target.value); setPage(1); }} placeholder="Tìm theo tên hoặc thương hiệu"/></label>
      <label className="sort-select">Sắp xếp <select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}><option value="newest">Mới nhất</option><option value="price_asc">Giá thấp đến cao</option><option value="price_desc">Giá cao đến thấp</option><option value="name_asc">Tên A–Z</option></select><ChevronDown size={15}/></label>
    </div>
    <div className="catalog-toolbar catalog-advanced-filters">
      <label>Thương hiệu <select value={brandId} onChange={e => { setBrandId(e.target.value); setPage(1); }}><option value="">Tất cả thương hiệu</option>{brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Giá từ (VND) <input type="number" min="0" value={minPrice} onChange={e => { setMinPrice(e.target.value); setPage(1); }}/></label>
      <label>Đến (VND) <input type="number" min="0" value={maxPrice} onChange={e => { setMaxPrice(e.target.value); setPage(1); }}/></label>
      <button type="button" className="secondary-button" onClick={resetFilters}>Xóa bộ lọc</button>
    </div>
    <div className="catalog-layout">
      <aside className="filter-panel"><h3>Danh mục</h3><button className={!categoryId ? 'filter-active' : ''} onClick={() => { setCategoryId(''); setPage(1); }}>Tất cả sản phẩm</button>{categories.map(item => <button key={item.id} className={categoryId === item.id ? 'filter-active' : ''} onClick={() => { setCategoryId(item.id); setPage(1); }}>{item.name}</button>)}</aside>
      <div className="catalog-results">
        {error && <p className="management-alert error" role="alert">{error}</p>}
        {busy ? <div className="empty-state">Đang tải sản phẩm...</div> : items.length ? <div className="product-grid">{items.map(product => <ProductCard key={product.id} product={product} onAdd={onAdd}/>)}</div> : <div className="empty-state"><SearchX size={38}/><h3>Không tìm thấy sản phẩm</h3><p>Thử thay đổi từ khóa hoặc bộ lọc.</p><button className="primary-button" onClick={resetFilters}>Xóa bộ lọc</button></div>}
        {pagination.totalPages > 1 && <nav className="catalog-pagination" aria-label="Phân trang sản phẩm"><button disabled={page <= 1 || busy} onClick={() => setPage(value => Math.max(1, value - 1))}><ChevronLeft size={16}/> Trước</button>{pageNumbers.map(number => <button key={number} className={number === page ? 'active' : ''} disabled={busy} onClick={() => setPage(number)}>{number}</button>)}<button disabled={page >= pagination.totalPages || busy} onClick={() => setPage(value => Math.min(pagination.totalPages, value + 1))}>Sau <ChevronRight size={16}/></button></nav>}
      </div>
    </div>
  </main>;
}
