import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, ShoppingCart, Truck, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { Product } from '../types/product';
import { getProduct } from '../services/api';
const money = (v: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(v);
type Props = { onAdd: (product: Product, quantity?: number) => void; products: Product[] };
export function ProductDetailPage({ onAdd, products }: Props) {
  const { id } = useParams(); const listedProduct = products.find(p => p.id === id);
  const [loadedProduct, setLoadedProduct] = useState<Product | null>(null); const [loadError, setLoadError] = useState('');
  const product = listedProduct ?? loadedProduct;
  const [quantity, setQuantity] = useState(1); const [selectedVariantId, setSelectedVariantId] = useState('');
  useEffect(() => { let active = true; if (!listedProduct && id) { getProduct(id).then(p => { if (active) setLoadedProduct(p as Product); }).catch(() => { if (active) setLoadError('Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh.'); }); } else { setLoadedProduct(null); setLoadError(''); } return () => { active = false; }; }, [id, listedProduct]);
  const variants = product?.variants ?? [];
  const selected = useMemo(() => variants.find(v => v.id === (selectedVariantId || product?.variantId)) ?? variants[0], [variants, selectedVariantId, product?.variantId]);
  if (!product) return <main className="container page-shell"><div className="empty-state"><h2>{loadError || 'Đang tải thông tin sản phẩm...'}</h2><Link to="/san-pham" className="primary-button">Quay lại cửa hàng</Link></div></main>;
  const available = selected ? (selected.availableQuantity ?? selected.stockQuantity - selected.reservedQuantity) : 0;
  const selectedProduct: Product = { ...product, variantId: selected?.id ?? '', price: Number(selected?.price ?? product.price), stock: available };
  const attributes = selected?.attributes && typeof selected.attributes === 'object' ? Object.entries(selected.attributes as Record<string, unknown>) : [];
  return <main className="container page-shell"><div className="breadcrumbs"><Link to="/">Trang chủ</Link><span>/</span><Link to="/san-pham">Sản phẩm</Link><span>/</span>{product.name}</div><Link to="/san-pham" className="back-link"><ArrowLeft size={16}/> Quay lại danh sách</Link><div className="detail-layout"><div className="detail-image"><img src={product.image} alt={product.name}/></div><div className="detail-info"><span className="eyebrow dark">{product.brand} · {product.category}</span><h1>{product.name}</h1><p className="detail-description">{product.description}</p><div className="detail-price">{money(selectedProduct.price)}</div><div className="detail-stock"><Check size={16}/> {available > 0 ? `Còn hàng (${available} sản phẩm)` : 'Tạm hết hàng'}</div>
    {variants.length > 0 && <div className="variant-picker"><b>Chọn phiên bản / SKU</b><div className="variant-options">{variants.map(v => { const stock = v.availableQuantity ?? v.stockQuantity - v.reservedQuantity; const attr = v.attributes && typeof v.attributes === 'object' ? Object.values(v.attributes as Record<string, unknown>).join(' / ') : v.sku; return <button type="button" key={v.id} disabled={stock < 1} className={(selected?.id === v.id ? 'selected ' : '') + 'variant-option'} onClick={() => { setSelectedVariantId(v.id); setQuantity(1); }}><span>{String(attr || v.sku)}</span><strong>{money(Number(v.price))}</strong><small>{stock > 0 ? `Còn ${stock}` : 'Hết hàng'}</small></button>; })}</div></div>}
    {attributes.length > 0 && <div className="specification-list"><b>Thông tin phiên bản</b>{attributes.map(([key, value]) => <div key={key}><span>{key}</span><b>{String(value)}</b></div>)}</div>}
    <div className="detail-divider"/><div className="quantity-row"><span>Số lượng</span><div className="quantity-control"><button disabled={quantity <= 1} onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={15}/></button><b>{quantity}</b><button disabled={quantity >= available} onClick={() => setQuantity(Math.min(available, quantity + 1))}><Plus size={15}/></button></div></div><button disabled={available < 1} className="primary-button add-detail-button" onClick={() => onAdd(selectedProduct, quantity)}><ShoppingCart size={18}/> Thêm vào giỏ hàng</button><div className="detail-assurances"><div><Truck/><span><b>Giao hàng</b><small>Phí vận chuyển được tính khi thanh toán</small></span></div><div><ShieldCheck/><span><b>Thông tin sản phẩm</b><small>Giá và tồn kho theo SKU đang chọn</small></span></div></div></div></div></main>;
}
