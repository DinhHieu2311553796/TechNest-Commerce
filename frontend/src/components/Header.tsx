import { useState, type FormEvent } from 'react';
import { Search, ShoppingCart, UserRound, Menu, X, Headphones, ChevronDown } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';

type HeaderProps = { cartCount: number; onSearch: (value: string) => void; user?: { fullName: string; role: 'CUSTOMER' | 'ADMIN' } | null };
export function Header({ cartCount, onSearch, user = null }: HeaderProps) {
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const submit = (event: FormEvent) => { event.preventDefault(); onSearch(query); navigate('/san-pham'); setMenuOpen(false); };
  return <>
    <div className="top-strip"><div className="container top-strip-inner"><span>TechNest – Công nghệ trong tầm tay</span><span><Headphones size={14}/> Tư vấn sản phẩm: thông tin liên hệ sẽ được cập nhật</span></div></div>
    <header className="site-header"><div className="container header-main">
      <button className="icon-button mobile-menu" aria-label="Mở menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button>
      <Link to="/" className="brand"><span className="brand-mark">T</span><span>Tech<span className="brand-accent">Nest</span><small>TECHNOLOGY STORE</small></span></Link>
      <form className="search-box" onSubmit={submit}><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Bạn đang tìm sản phẩm nào?"/><button type="submit">Tìm kiếm</button></form>
      <div className="header-actions"><Link to={user?.role === 'ADMIN' ? '/admin' : user ? '/tai-khoan' : '/dang-nhap'} className="header-action"><UserRound/><span>{user ? user.fullName : 'Tài khoản'}<small>{user?.role === 'ADMIN' ? 'Quản trị' : user ? 'Tài khoản của tôi' : 'Đăng nhập'}</small></span></Link><Link to="/gio-hang" className="header-action cart-action"><span className="cart-icon"><ShoppingCart/><b>{cartCount}</b></span><span>Giỏ hàng<small>Đơn hàng của bạn</small></span></Link></div>
    </div>
    <nav className={`nav-bar ${menuOpen ? 'nav-open' : ''}`}><div className="container nav-inner">
      <NavLink to="/san-pham" className="nav-category">Danh mục sản phẩm <ChevronDown size={15}/></NavLink>
      <NavLink to="/san-pham?category=Laptop">Laptop</NavLink><NavLink to="/san-pham?category=Điện thoại">Điện thoại</NavLink><NavLink to="/san-pham?category=Máy tính bảng">Máy tính bảng</NavLink><NavLink to="/san-pham?category=Âm thanh">Âm thanh</NavLink><NavLink to="/san-pham?category=Phụ kiện">Phụ kiện</NavLink>
    </div></nav></header>
  </>;
}
