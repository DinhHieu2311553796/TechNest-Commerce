import { useCallback, useEffect, useState, type FormEvent } from 'react';
import '../styles/management.css';
import { Link } from 'react-router-dom';
import { KeyRound, MapPin, Package, UserRound, Trash2, RefreshCw } from 'lucide-react';
import {
  changeMyPassword, cancelMyOrder, createMyAddress, deleteMyAddress, getMyAddresses, getMyOrders,
  getMyProfile, updateMyProfile, updateMyAddress,
} from '../services/api';

type Props = { user: { id: string; fullName: string; email: string; role: 'CUSTOMER' | 'ADMIN' } | null; onLogout: () => Promise<void> };
type Tab = 'profile' | 'addresses' | 'orders' | 'password';
const money = (value: unknown) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value ?? 0));
const statusLabel: Record<string, string> = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Đang xử lý', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy' };

export function AccountPage({ user, onLogout }: Props) {
  const [tab, setTab] = useState<Tab>('profile');
  const [profile, setProfile] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [addressForm, setAddressForm] = useState({ recipientName: '', recipientPhone: '', province: '', ward: '', addressDetail: '', isDefault: false });
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '' });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [p, a, o] = await Promise.all([getMyProfile(), getMyAddresses(), getMyOrders()]);
      setProfile(p); setProfileForm({ fullName: p.fullName, phone: p.phone }); setAddresses(a); setOrders(o);
    } catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải thông tin tài khoản.'); }
  }, []);
  useEffect(() => { void loadAll(); }, [loadAll]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { const updated = await updateMyProfile(profileForm); setProfile(updated); setNotice('Đã cập nhật hồ sơ.'); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể cập nhật hồ sơ.'); }
    finally { setBusy(false); }
  };
  const saveAddress = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { if (editingAddressId) { await updateMyAddress(editingAddressId, addressForm); setNotice('Đã cập nhật địa chỉ nhận hàng.'); } else { await createMyAddress(addressForm); setNotice('Đã thêm địa chỉ nhận hàng.'); } setEditingAddressId(null); setAddressForm({ recipientName: '', recipientPhone: '', province: '', ward: '', addressDetail: '', isDefault: false }); await loadAll(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể lưu địa chỉ.'); }
    finally { setBusy(false); }
  };
  const removeAddress = async (id: string) => {
    if (!window.confirm('Bạn có chắc muốn xóa địa chỉ này?')) return;
    setBusy(true); setError('');
    try { await deleteMyAddress(id); await loadAll(); setNotice('Đã xóa địa chỉ.'); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể xóa địa chỉ.'); }
    finally { setBusy(false); }
  };
  const changePassword = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await changeMyPassword(passwordForm); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setNotice('Đã đổi mật khẩu. Phiên làm việc được thu hồi, vui lòng đăng nhập lại.'); await onLogout(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể đổi mật khẩu.'); }
    finally { setBusy(false); }
  };
  const cancelOrder = async (id: string) => {
    const reason = window.prompt('Lý do hủy đơn hàng:'); if (!reason?.trim()) return;
    setBusy(true); setError('');
    try { await cancelMyOrder(id, reason); await loadAll(); setNotice('Đã gửi yêu cầu hủy đơn.'); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể hủy đơn.'); }
    finally { setBusy(false); }
  };
  if (!user) return <main className="container page-shell empty-state"><h2>Vui lòng đăng nhập</h2><Link className="primary-button" to="/dang-nhap">Đăng nhập</Link></main>;

  return <main className="container page-shell management-page">
    <div className="page-title-row"><div><span className="eyebrow dark">TÀI KHOẢN TECHNEST</span><h1>Xin chào, {profile?.fullName ?? user.fullName}</h1><p>Quản lý thông tin cá nhân, địa chỉ và đơn hàng.</p></div><button className="secondary-button" onClick={() => void loadAll()}><RefreshCw size={15}/> Làm mới</button></div>
    {error && <p className="management-alert error" role="alert">{error}</p>}{notice && <p className="management-alert success" role="status">{notice}</p>}
    <div className="account-layout">
      <aside className="management-nav">
        <button className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}><UserRound size={17}/> Hồ sơ cá nhân</button>
        <button className={tab === 'addresses' ? 'active' : ''} onClick={() => setTab('addresses')}><MapPin size={17}/> Địa chỉ giao hàng</button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}><Package size={17}/> Đơn hàng của tôi</button>
        <button className={tab === 'password' ? 'active' : ''} onClick={() => setTab('password')}><KeyRound size={17}/> Đổi mật khẩu</button>
        <button onClick={() => void onLogout()}>Đăng xuất</button>
      </aside>
      <section className="management-content">
        {tab === 'profile' && <form className="management-form" onSubmit={saveProfile}><h2>Thông tin cá nhân</h2><label>Họ và tên<input required minLength={2} maxLength={100} value={profileForm.fullName} onChange={e => setProfileForm(v => ({ ...v, fullName: e.target.value }))}/></label><label>Email<input disabled value={profile?.email ?? user.email}/></label><label>Số điện thoại<input required minLength={9} maxLength={20} value={profileForm.phone} onChange={e => setProfileForm(v => ({ ...v, phone: e.target.value }))}/></label><button className="primary-button" disabled={busy}>Lưu thay đổi</button></form>}
        {tab === 'addresses' && <div className="management-stack"><h2>Địa chỉ giao hàng</h2><div className="management-cards">{addresses.map(address => <article className="management-card" key={address.id}><div><b>{address.recipientName}</b>{address.isDefault && <span className="state-chip">Mặc định</span>}</div><p>{address.recipientPhone}</p><p>{address.addressDetail}, {address.ward}, {address.province}</p><div className="table-actions"><button type="button" disabled={busy} onClick={() => { setEditingAddressId(address.id); setAddressForm({ recipientName: address.recipientName, recipientPhone: address.recipientPhone, province: address.province, ward: address.ward, addressDetail: address.addressDetail, isDefault: address.isDefault }); }}>Sửa</button><button type="button" className="link-danger" disabled={busy} onClick={() => void removeAddress(address.id)}><Trash2 size={14}/> Xóa địa chỉ</button></div></article>)}</div><form className="management-form" onSubmit={saveAddress}><h3>{editingAddressId ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ mới'}</h3><div className="form-grid"><label>Người nhận<input required value={addressForm.recipientName} onChange={e => setAddressForm(v => ({ ...v, recipientName: e.target.value }))}/></label><label>Số điện thoại<input required value={addressForm.recipientPhone} onChange={e => setAddressForm(v => ({ ...v, recipientPhone: e.target.value }))}/></label><label>Tỉnh / Thành phố<input required value={addressForm.province} onChange={e => setAddressForm(v => ({ ...v, province: e.target.value }))}/></label><label>Phường / Xã<input required value={addressForm.ward} onChange={e => setAddressForm(v => ({ ...v, ward: e.target.value }))}/></label><label className="full-field">Địa chỉ cụ thể<input required value={addressForm.addressDetail} onChange={e => setAddressForm(v => ({ ...v, addressDetail: e.target.value }))}/></label></div><label className="inline-check"><input type="checkbox" checked={addressForm.isDefault} onChange={e => setAddressForm(v => ({ ...v, isDefault: e.target.checked }))}/> Đặt làm địa chỉ mặc định</label><div className="table-actions"><button className="primary-button" disabled={busy}>{editingAddressId ? 'Lưu địa chỉ' : 'Thêm địa chỉ'}</button>{editingAddressId && <button type="button" className="secondary-button" disabled={busy} onClick={() => { setEditingAddressId(null); setAddressForm({ recipientName: '', recipientPhone: '', province: '', ward: '', addressDetail: '', isDefault: false }); }}>Hủy sửa</button>}</div></form></div>}
        {tab === 'orders' && <div className="management-stack"><h2>Lịch sử đơn hàng</h2>{orders.length === 0 ? <p>Bạn chưa có đơn hàng nào.</p> : <div className="table-scroll"><table className="management-table"><thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th>Trạng thái</th><th>Tổng tiền</th><th></th></tr></thead><tbody>{orders.map(order => <tr key={order.id}><td><b>{order.orderNumber}</b></td><td>{new Date(order.createdAt).toLocaleDateString('vi-VN')}</td><td><span className="state-chip">{statusLabel[order.status] ?? order.status}</span></td><td>{money(order.totalAmount)}</td><td className="table-actions"><Link to={`/tai-khoan/don-hang/${order.id}`}>Chi tiết</Link>{order.status === 'PENDING' && <button onClick={() => void cancelOrder(order.id)} disabled={busy}>Hủy</button>}</td></tr>)}</tbody></table></div>}</div>}
        {tab === 'password' && <form className="management-form" onSubmit={changePassword}><h2>Đổi mật khẩu</h2><label>Mật khẩu hiện tại<input required type="password" value={passwordForm.currentPassword} onChange={e => setPasswordForm(v => ({ ...v, currentPassword: e.target.value }))}/></label><label>Mật khẩu mới<input required type="password" minLength={8} value={passwordForm.newPassword} onChange={e => setPasswordForm(v => ({ ...v, newPassword: e.target.value }))}/></label><label>Xác nhận mật khẩu mới<input required type="password" minLength={8} value={passwordForm.confirmPassword} onChange={e => setPasswordForm(v => ({ ...v, confirmPassword: e.target.value }))}/></label><button className="primary-button" disabled={busy}>Đổi mật khẩu</button></form>}
      </section>
    </div>
  </main>;
}
