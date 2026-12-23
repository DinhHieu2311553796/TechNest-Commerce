import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage, type CartLine } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AuthPage } from './pages/AuthPage';
import { AdminAuthPage } from './pages/AdminAuthPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { MockPaymentPage } from './pages/MockPaymentPage';
import { PaymentReturnPage } from './pages/PaymentReturnPage';
import type { Product } from './types/product';
import { addCartItem, createOrder, fallbackProductImage, getCart, getProducts, loginAccount, loginAdminAccount, refreshSession, registerAccount, removeCartItem, setAccessToken, updateCartItem, logoutAccount, createMomoPayment } from './services/api';
import './styles/global.css';

type User = { id:string; fullName:string; email:string; role:'CUSTOMER'|'ADMIN' };
function StoreApp() {
  const [cart,setCart] = useState<CartLine[]>([]);
  const [products,setProducts] = useState<Product[]>([]);
  const [search,setSearch] = useState('');
  const [user,setUser] = useState<User|null>(null);
  const [loading,setLoading] = useState(true);
  const [notice,setNotice] = useState('');
  const navigate = useNavigate();
  const cartCount = useMemo(()=>cart.reduce((n,x)=>n+x.quantity,0),[cart]);

  const loadCart = useCallback(async () => {
    const data = await getCart();
    const lines: CartLine[] = (data.items ?? []).map((item: any) => {
      const variant = item.productVariant;
      const p = variant.product;
      return {
        itemId: item.id,
        product: {
          id: p.id, variantId: variant.id, name: p.name, brand: p.brand?.name ?? '',
          category: p.category?.name ?? '', price: Number(variant.price),
          image: p.images?.find((x:any)=>x.isPrimary)?.imageUrl ?? p.images?.[0]?.imageUrl ?? fallbackProductImage(p.category?.name ?? ''),
          description: p.description ?? '', stock: variant.stockQuantity-variant.reservedQuantity,
          variants: [variant]
        },
        quantity: item.quantity
      };
    });
    setCart(lines);
  },[]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [catalog] = await Promise.all([getProducts()]);
        if (active) setProducts(catalog);
      } catch {
        if (active) setNotice('Chưa kết nối được máy chủ. Hãy kiểm tra Backend và PostgreSQL trước khi sử dụng cửa hàng.');
      }
      try {
        const session = await refreshSession();
        setAccessToken(session.accessToken);
        if (!active) return;
        setUser(session.user);
        await loadCart();
      } catch { setAccessToken(null); }
      finally { if (active) { setLoading(false); } }
    })();
    return () => { active = false; };
  },[loadCart]);

  const add = async (product:Product, quantity=1) => {
    if (!user) { setNotice('Vui lòng đăng nhập trước khi thêm sản phẩm vào giỏ hàng.'); navigate('/dang-nhap'); return; }
    if (!product.variantId) { setNotice('Sản phẩm chưa có biến thể đang kinh doanh.'); return; }
    try { await addCartItem(product.variantId,quantity); await loadCart(); setNotice('Đã thêm sản phẩm vào giỏ hàng.'); }
    catch (e:any) { setNotice(e.response?.data?.message ?? 'Không thể thêm sản phẩm vào giỏ hàng.'); }
  };
  const updateQuantity = async (id:string,quantity:number) => {
    try {
      if (quantity < 1) await removeCartItem(id);
      else await updateCartItem(id,quantity);
      await loadCart();
    } catch (e:any) { setNotice(e.response?.data?.message ?? 'Không thể cập nhật giỏ hàng.'); }
  };
  const remove = async (id:string) => { try { await removeCartItem(id); await loadCart(); } catch { setNotice('Không thể xóa sản phẩm.'); } };
  const authenticate = async (mode:'login'|'register', input:any) => {
    const session = mode === 'login' ? await loginAccount(input) : await registerAccount(input);
    setAccessToken(session.accessToken); setUser(session.user); await loadCart(); setNotice('Đăng nhập thành công.'); navigate('/');
  };

  const authenticateAdmin = async (input:{email:string;password:string}) => {
    const session = await loginAdminAccount(input);
    if (session.user.role !== 'ADMIN') throw new Error('Tài khoản không có quyền quản trị.');
    setAccessToken(session.accessToken);
    setUser(session.user);
    await loadCart();
    setNotice('Đăng nhập quản trị thành công.');
    navigate('/admin');
  };

  const checkout = async (input:any) => {
    const order = await createOrder(input);
    await loadCart();
    if (input.paymentMethod === 'MOMO') {
      const payment = await createMomoPayment(order.id, crypto.randomUUID());
      if (payment.provider === 'MOCK') navigate(`/thanh-toan/mock?paymentId=${encodeURIComponent(payment.id)}`);
      else if (payment.paymentUrl) window.location.assign(payment.paymentUrl);
      else navigate('/payment/return');
      return;
    }
    setNotice(`Đã tạo đơn hàng ${order.orderNumber}.`);
    navigate('/don-hang-thanh-cong', { state: { order } });
  };

  const logout = async () => {
    try { await logoutAccount(); } finally { setAccessToken(null); setUser(null); setCart([]); setNotice('Bạn đã đăng xuất.'); navigate('/'); }
  };

  return <>
    <Header cartCount={cartCount} onSearch={setSearch} user={user}/>
    {notice && <div className="container" role="status" style={{padding:'10px 0',color:'#8b4b12'}}>{notice}<button style={{marginLeft:12}} onClick={()=>setNotice('')}>Đóng</button></div>}
    {loading && <div className="container page-shell">Đang tải dữ liệu cửa hàng...</div>}
    {!loading && <Routes>
      <Route path="/" element={<HomePage onAdd={add} products={products}/>}/>
      <Route path="/san-pham" element={<ProductsPage search={search} onAdd={add}/>}/>
      <Route path="/san-pham/:id" element={<ProductDetailPage onAdd={add} products={products}/>}/>
      <Route path="/gio-hang" element={<CartPage items={cart} onQuantity={updateQuantity} onRemove={remove}/>}/>
      <Route path="/thanh-toan" element={<CheckoutPage items={cart} onCheckout={checkout} user={user}/>}/>
      <Route path="/dang-nhap" element={<AuthPage mode="login" onAuth={authenticate}/>}/>
      <Route path="/admin/dang-nhap" element={<AdminAuthPage onAuth={authenticateAdmin}/>}/>
      <Route path="/dang-ky" element={<AuthPage mode="register" onAuth={authenticate}/>}/>
      <Route path="/tai-khoan" element={<AccountPage user={user} onLogout={logout}/>}/>
      <Route path="/tai-khoan/don-hang/:id" element={<OrderDetailPage/>}/>
      <Route path="/admin" element={user?.role === 'ADMIN' ? <AdminPage/> : <main className="container page-shell empty-state"><h2>Bạn không có quyền truy cập trang quản trị</h2><p>Đăng nhập bằng tài khoản có quyền ADMIN để tiếp tục.</p><button className="primary-button" onClick={() => navigate('/admin/dang-nhap')}>Đăng nhập quản trị</button></main>}/>
      <Route path="/thanh-toan/mock" element={<MockPaymentPage/>}/>
      <Route path="/payment/return" element={<PaymentReturnPage/>}/>
      <Route path="/don-hang-thanh-cong" element={<main className="container page-shell empty-state"><h2>Đặt hàng thành công</h2><p>Đơn hàng đã được ghi nhận trong hệ thống.</p><button className="primary-button" onClick={()=>navigate('/')}>Tiếp tục mua sắm</button></main>}/>
      <Route path="*" element={<HomePage onAdd={add} products={products}/>}/>
    </Routes>}
    <Footer/>
  </>;
}
function App(){return <BrowserRouter><StoreApp/></BrowserRouter>}
export default App;
