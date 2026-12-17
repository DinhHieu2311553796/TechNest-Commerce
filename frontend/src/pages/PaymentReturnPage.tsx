import { Link } from 'react-router-dom';
export function PaymentReturnPage() {
  return <main className="container page-shell empty-state"><h1>Đã quay lại từ MoMo Sandbox</h1><p>Trạng thái thanh toán cuối cùng được xác nhận bởi Backend thông qua IPN từ MoMo. Hãy kiểm tra đơn hàng trong tài khoản để xem trạng thái cập nhật.</p><Link className="primary-button" to="/tai-khoan">Kiểm tra đơn hàng</Link></main>;
}
