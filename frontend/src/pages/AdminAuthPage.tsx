import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LockKeyhole, ShieldCheck } from 'lucide-react';

type Props = {
  onAuth: (input: { email: string; password: string }) => Promise<void>;
};

export function AdminAuthPage({ onAuth }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onAuth({ email, password });
    } catch (err: any) {
      setError(err.response?.data?.message ?? err.message ?? 'Không thể đăng nhập quản trị. Vui lòng kiểm tra tài khoản.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-icon"><ShieldCheck size={25} /></div>
        <span className="eyebrow dark">TECHNEST ADMINISTRATION</span>
        <h1>Đăng nhập quản trị</h1>
        <p>Khu vực dành riêng cho tài khoản có quyền ADMIN. Tài khoản khách hàng không thể đăng nhập tại đây.</p>
        <form onSubmit={submit}>
          <label>
            Email quản trị
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="admin@example.test"
            />
          </label>
          <label>
            Mật khẩu
            <div className="password-input">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                minLength={8}
                maxLength={128}
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="Nhập mật khẩu quản trị"
              />
              <button type="button" onClick={() => setShowPassword(value => !value)}>
                {showPassword ? 'Ẩn' : 'Hiện'}
              </button>
            </div>
          </label>
          {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
          <button disabled={busy} className="primary-button auth-submit" type="submit">
            <LockKeyhole size={17} />
            {busy ? 'Đang xác thực...' : 'Đăng nhập quản trị'}
          </button>
        </form>
        <div className="auth-switch">Khu vực khách hàng? <Link to="/dang-nhap">Đăng nhập khách hàng</Link></div>
      </div>
    </main>
  );
}
