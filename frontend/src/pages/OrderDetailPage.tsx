import { useEffect, useState } from 'react';
import '../styles/management.css';
import { Link, useParams } from 'react-router-dom';
import { cancelMyOrder, createMomoPayment, getMyOrder, updatePendingOrderAddress } from '../services/api';
const money = (value: unknown) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value ?? 0));
const labels: Record<string, string> = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Đang xử lý', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy', PREPARING: 'Đang chuẩn bị', PICKED_UP: 'Đã lấy hàng', IN_TRANSIT: 'Đang vận chuyển', DELIVERY_FAILED: 'Giao thất bại', RETURNING: 'Đang hoàn về', RETURNED: 'Đã hoàn về kho' };
export function OrderDetailPage() {
  const { id = '' } = useParams(); const [order, setOrder] = useState<any>(null); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const load = async () => { try { setOrder(await getMyOrder(id)); setError(''); } catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tải đơn hàng.'); } };
  useEffect(() => { void load(); }, [id]);
  const retryMomo = async () => {
    setBusy(true); setError('');
    try { const payment = await createMomoPayment(id, crypto.randomUUID()); if (payment.provider === 'MOCK' && payment.paymentUrl) { window.location.assign(payment.paymentUrl); return; } if (payment.paymentUrl) { window.location.assign(payment.paymentUrl); return; } setNotice('Đã tạo yêu cầu thanh toán.'); await load(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể tạo lại lần thanh toán.'); } finally { setBusy(false); }
  };
  const cancel = async () => { const reason = prompt('Lý do hủy đơn hàng:'); if (!reason) return; setBusy(true); try { await cancelMyOrder(id, reason); setNotice('Đã hủy đơn hàng.'); await load(); } catch (e: any) { setError(e.response?.data?.message ?? 'Không thể hủy đơn.'); } finally { setBusy(false); } };
  const editAddress = async () => {
    if (!order) return;
    const recipientName = prompt('Tên người nhận:', order.recipientName); if (recipientName === null) return;
    const recipientPhone = prompt('Số điện thoại:', order.recipientPhone); if (recipientPhone === null) return;
    const province = prompt('Tỉnh / Thành phố:', order.province); if (province === null) return;
    const ward = prompt('Phường / Xã:', order.ward); if (ward === null) return;
    const addressDetail = prompt('Địa chỉ cụ thể:', order.addressDetail); if (addressDetail === null) return;
    setBusy(true); setError('');
    try { await updatePendingOrderAddress(id, { recipientName, recipientPhone, province, ward, addressDetail }); setNotice('Đã cập nhật địa chỉ đơn hàng.'); await load(); }
    catch (e: any) { setError(e.response?.data?.message ?? 'Không thể cập nhật địa chỉ.'); }
    finally { setBusy(false); }
  };
  if (error && !order) return <main className="container page-shell empty-state"><h2>{error}</h2><Link to="/tai-khoan" className="primary-button">Quay lại tài khoản</Link></main>;
  if (!order) return <main className="container page-shell">Đang tải đơn hàng...</main>;
  return <main className="container page-shell management-page"><div className="breadcrumbs"><Link to="/">Trang chủ</Link><span>/</span><Link to="/tai-khoan">Tài khoản</Link><span>/</span>{order.orderNumber}</div><div className="page-title-row"><div><span className="eyebrow dark">CHI TIẾT ĐƠN HÀNG</span><h1>{order.orderNumber}</h1><p>{new Date(order.createdAt).toLocaleString('vi-VN')} · {labels[order.status] ?? order.status}</p></div><span className="state-chip">{labels[order.status] ?? order.status}</span></div>{error&&<p className="management-alert error">{error}</p>}{notice&&<p className="management-alert success">{notice}</p>}
    <div className="order-detail-grid"><section className="management-form"><h2>Sản phẩm</h2>{order.items.map((item: any) => <div className="order-item-row" key={item.id}><div><b>{item.productNameSnapshot}</b><small>SKU: {item.skuSnapshot} · Số lượng: {item.quantity}</small></div><strong>{money(item.lineTotal)}</strong></div>)}<div className="order-total-lines"><div><span>Tạm tính</span><b>{money(order.subtotal)}</b></div><div><span>Giảm giá</span><b>-{money(order.discountAmount)}</b></div><div><span>Phí vận chuyển</span><b>{money(order.shippingFee)}</b></div><div className="summary-total"><span>Tổng thanh toán</span><strong>{money(order.totalAmount)}</strong></div></div></section>
    <section className="management-form"><h2>Địa chỉ nhận hàng</h2><b>{order.recipientName} · {order.recipientPhone}</b><p>{order.addressDetail}, {order.ward}, {order.province}</p>{order.status === 'PENDING'&&<button className="secondary-button" disabled={busy} onClick={() => void editAddress()}>Sửa địa chỉ đơn hàng</button>}<h3>Thanh toán</h3><p>Phương thức: {order.paymentMethod}</p>{order.paymentMethod === 'MOMO' && order.status === 'PENDING' && !order.payments.some((p: any) => p.status === 'SUCCESS') && <button className="secondary-button" disabled={busy} onClick={() => void retryMomo()}>Thử thanh toán MoMo lại</button>}{order.payments.map((p: any)=><p key={p.id}>{p.provider} · {p.status} · {money(p.amount)}</p>)}{order.payments.flatMap((p: any)=>p.refunds ?? []).map((r: any)=><p key={r.id}>Hoàn tiền: {r.status} · {money(r.amount)}</p>)}</section>
    <section className="management-form"><h2>Lịch sử trạng thái</h2><div className="timeline-list">{order.statusHistory.map((h: any)=><div key={h.id}><b>{labels[h.newStatus] ?? h.newStatus}</b><small>{new Date(h.createdAt).toLocaleString('vi-VN')}</small>{h.note&&<p>{h.note}</p>}</div>)}</div></section>
    <section className="management-form"><h2>Vận chuyển</h2>{order.shipments.length===0?<p>Chưa có thông tin vận chuyển.</p>:order.shipments.map((s: any)=><div className="shipment-row" key={s.id}><div><b>{s.trackingCode}</b><small>Lần {s.attemptNumber} · {labels[s.status] ?? s.status}</small></div></div>)}</section></div>{order.status === 'PENDING'&&<button className="danger-button" disabled={busy} onClick={() => void cancel()}>Hủy đơn hàng</button>}</main>;
}
