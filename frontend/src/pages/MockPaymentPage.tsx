import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { completeMockPayment } from '../services/api';
export function MockPaymentPage() {
  const [params] = useSearchParams(); const paymentId = params.get('paymentId') ?? ''; const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(false);
  const complete = async () => { setBusy(true); setError(''); try { await completeMockPayment(paymentId); setDone(true); } catch (e: any) { setError(e.response?.data?.message ?? 'Không thể hoàn tất giao dịch thử nghiệm.'); } finally { setBusy(false); } };
  return <main className="container page-shell empty-state payment-test-page"><h1>{done ? 'Giao dịch mô phỏng hoàn tất' : 'Thanh toán thử nghiệm TechNest'}</h1><p>{done ? 'Giao dịch được đánh dấu thành công trong cơ sở dữ liệu thử nghiệm. Không có tiền thật được chuyển.' : 'Đây là màn hình Mock Payment dùng để kiểm thử luồng đơn hàng. Không phải cổng thanh toán MoMo.'}</p>{error&&<p role="alert" className="management-alert error">{error}</p>}{!done&&<button className="primary-button" disabled={busy||!paymentId} onClick={() => void complete()}>{busy?'Đang xử lý...':'Xác nhận thanh toán mô phỏng'}</button>}{done&&<button className="primary-button" onClick={() => navigate('/tai-khoan')}>Xem đơn hàng của tôi</button>}<Link to="/tai-khoan">Quay lại tài khoản</Link></main>;
}
