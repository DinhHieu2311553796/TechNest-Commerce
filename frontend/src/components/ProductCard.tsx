import { ShoppingCart, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Product } from '../types/product';
const money = (value:number) => new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(value);
type Props = { product: Product; onAdd: (product:Product)=>void };
export function ProductCard({product,onAdd}:Props){return <article className="product-card"><Link to={`/san-pham/${product.id}`} className="product-image-wrap"><img src={product.image} alt={product.name} loading="lazy"/><span className="quick-view"><Eye size={15}/> Xem chi tiết</span></Link><div className="product-info"><span className="product-brand">{product.brand}</span><Link to={`/san-pham/${product.id}`} className="product-name">{product.name}</Link><div className="product-price">{money(product.price)}</div><div className="product-card-bottom"><span className="stock-label">{product.stock>0?`Còn ${product.stock}`:'Hết hàng'}</span><button disabled={product.stock<1} className="add-cart-button" aria-label={`Thêm ${product.name} vào giỏ`} onClick={()=>onAdd(product)}><ShoppingCart size={17}/></button></div></div></article>}
